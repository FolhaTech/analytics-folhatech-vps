// Colunas gravaveis de cada tabela do painel e helpers de escrita/leitura. Somente servidor.
import { exec, getPool, q, type Conn, type Row } from "@/lib/db.server";
import type { Escopo } from "@/lib/session.server";

export const COLUNAS = {
  empregados: [
    "cod_emp", "cod_epr", "nome", "admissao", "salario", "categoria", "cargo", "cbo", "funcao",
    "empresa", "departamento", "sindicato", "cpf", "pis", "rg", "data_nascimento", "endereco",
    "numero", "bairro", "cep", "cidade", "uf", "telefone", "celular", "email", "sexo",
    "estado_civil", "raca_cor", "grau_instrucao", "situacao", "data_demissao", "motivo_demissao",
    "tipo_empregado", "updated_at",
  ],
  movimentos: [
    "competencia", "cod_emp", "cod_epr", "nome_empregado", "codigo_rubrica", "rubrica", "tipo", "familia",
    "unidade", "valor_calculado", "valor_informado", "empresa", "importacao_id",
  ],
  provisoes_13: [
    "competencia", "cod_emp", "cod_epr", "nome", "admissao", "avos", "valor", "vantagens", "decimo_salario",
    "devido", "do_mes", "inss", "fgts", "pis",
  ],
  provisoes_ferias: [
    "competencia", "cod_emp", "cod_epr", "nome", "vencimento", "dias_vencidos", "dias_proporcionais", "faltas",
    "ferias", "vantagens", "um_terco", "devido", "do_mes", "inss", "fgts", "pis",
  ],
  programacao_ferias: [
    "cod_epr", "nome", "admissao", "vencimento", "vencidas", "avos", "inicio", "fim", "dias_direito",
    "gozados", "restante", "limite", "dias_afast", "dias_faltas",
  ],
  encargos_inss: ["competencia", "cod_emp", "filial", "cod_epr", "proventos", "patronal", "rat", "terceiros"],
} as const;

export type Tabela = keyof typeof COLUNAS;
export const TABELAS = Object.keys(COLUNAS) as [Tabela, ...Tabela[]];

const PADRAO: Record<string, unknown> = { familia: "OUTROS", valor_calculado: 0, valor_informado: 0 };

function valorMySql(v: unknown): unknown {
  if (v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  // ISO 8601 com "Z" (ex.: updated_at) -> formato aceito pelo MySQL
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v)) return v.replace("T", " ").replace("Z", "");
  return v;
}

/** Insere linhas em lotes (empregados: atualiza se já existir cod_emp + cod_epr). */
export async function gravar(tabela: Tabela, linhas: Row[], conn: Conn = getPool()) {
  const cols = [...COLUNAS[tabela]];
  const TAMANHO = 1000;
  const lista = cols.map((c) => `\`${c}\``).join(", ");
  for (let i = 0; i < linhas.length; i += TAMANHO) {
    const valores = linhas.slice(i, i + TAMANHO).map((l) =>
      cols.map((c) => valorMySql(l[c] === undefined ? (PADRAO[c] ?? null) : l[c])),
    );
    if (tabela === "empregados") {
      const atualizar = cols
        .filter((c) => c !== "cod_emp" && c !== "cod_epr")
        .map((c) => `\`${c}\` = new.\`${c}\``)
        .join(", ");
      await exec(`insert into empregados (${lista}) values ? as new on duplicate key update ${atualizar}`, [valores], conn);
    } else {
      await exec(`insert into \`${tabela}\` (${lista}) values ?`, [valores], conn);
    }
  }
}

const ORDEM: Record<Tabela, string> = {
  empregados: "nome",
  movimentos: "competencia",
  provisoes_13: "nome",
  provisoes_ferias: "nome",
  programacao_ferias: "nome",
  encargos_inss: "competencia",
};

/** Condição de empresa/departamento do usuário sobre empregados (alias informado). */
function escopoSql(alias: string, esc: Escopo, params: unknown[]): string {
  const partes: string[] = [];
  if (!esc.allCompanies) {
    if (!esc.codes.length) partes.push("1 = 0");
    else {
      partes.push(`${alias}.cod_emp in (?)`);
      params.push(esc.codes);
    }
  }
  if (!esc.fullDept) {
    partes.push(`${alias}.departamento = ?`);
    params.push(esc.dept);
  }
  return partes.join(" and ") || "1 = 1";
}

/** Lê uma página de 1000 linhas respeitando empresa/departamento do usuário. */
export async function lerPagina(tabela: Tabela, pagina: number, esc: Escopo, admin: boolean) {
  const off = Math.max(0, Math.floor(pagina)) * 1000;
  const irrestrito = admin || (esc.allCompanies && esc.fullDept);
  const params: unknown[] = [];

  // Pessoa identificada por código + nome; ambiguidade entre empresas nega acesso.
  const pessoa = (cod: string, nome: string) => `(
    exists (select 1 from empregados e where e.cod_epr = ${cod}
      and upper(trim(e.nome)) = upper(trim(${nome})) and ${escopoSql("e", esc, params)})
    and (select count(distinct x.cod_emp) from empregados x where x.cod_epr = ${cod}
      and upper(trim(x.nome)) = upper(trim(${nome}))) = 1)`;

  if (tabela === "empregados") {
    const where = irrestrito ? "1 = 1" : escopoSql("t", esc, params);
    const rows = await q(`select t.* from empregados t where ${where} order by t.nome, t.id limit 1000 offset ${off}`, params);
    // CPF, RG e PIS só saem do servidor para admin e RH.
    if (!admin && !esc.dadosSensiveis) for (const r of rows) r["cpf"] = r["rg"] = r["pis"] = null;
    return rows;
  }
  let filtro: string;
  if (irrestrito) filtro = "1 = 1";
  else if (tabela === "movimentos") {
    const a = escopoSql("e", esc, params);
    filtro = `((t.empregado_id is not null and exists (select 1 from empregados e
      where e.id = t.empregado_id and ${a}))
      or (t.empregado_id is null and ${pessoa("t.cod_epr", "t.nome_empregado")}))`;
  } else if (tabela === "provisoes_13" || tabela === "provisoes_ferias") {
    // Com a empresa na linha, o vínculo é exato; linhas antigas (sem cod_emp) seguem por código + nome.
    const a = escopoSql("e", esc, params);
    filtro = `((t.cod_emp is not null and exists (select 1 from empregados e
      where e.cod_emp = t.cod_emp and e.cod_epr = t.cod_epr and ${a}))
      or (t.cod_emp is null and ${pessoa("t.cod_epr", "t.nome")}))`;
  } else if (tabela === "encargos_inss") {
    // Rateio da guia por empregado: segue o escopo do empregado. A parte sem empregado é da empresa inteira:
    // só aparece para quem vê a empresa toda (todas as empresas ou a empresa no escopo, sem restrição de departamento).
    const a = escopoSql("e", esc, params);
    let semEmpregado = "1 = 0";
    if (esc.fullDept) {
      if (esc.allCompanies) semEmpregado = "1 = 1";
      else if (esc.codes.length) {
        semEmpregado = "t.cod_emp in (?)";
        params.push(esc.codes);
      }
    }
    filtro = `((t.cod_epr is not null and exists (select 1 from empregados e
      where e.cod_emp = t.cod_emp and e.cod_epr = t.cod_epr and ${a}))
      or (t.cod_epr is null and ${semEmpregado}))`;
  } else filtro = pessoa("t.cod_epr", "t.nome");

  return q(`select t.* from \`${tabela}\` t where ${filtro} order by t.${ORDEM[tabela]}, t.id limit 1000 offset ${off}`, params);
}
