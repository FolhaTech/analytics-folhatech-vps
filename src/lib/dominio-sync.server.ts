// Sincronização: banco "bethadba" (réplica do Domínio no MySQL da VPS) -> tabelas do painel (banco "folhatech").
// Somente servidor. As consultas ficam em sql/*.sql (somente SELECT) e são lidas com o mesmo usuário do MySQL.
import { classificarFamilia } from "@/lib/payroll-parser";
import { exec, getPool, getPoolOrigem, iso, q, qo, transacao, type Row } from "@/lib/db.server";
import { gravar } from "@/lib/tabelas.server";
import empregadosSql from "../../sql/empregados.sql?raw";
import encargosInssSql from "../../sql/encargos_inss.sql?raw";
import movimentosSql from "../../sql/movimentos.sql?raw";
import programacaoSql from "../../sql/programacao_de_ferias.sql?raw";
import provFeriasSql from "../../sql/provisao_de_ferias.sql?raw";
import prov13Sql from "../../sql/provisao_decimo_terc_salario.sql?raw";

export type SyncResultado = {
  empregados: number;
  empregados_removidos: number;
  provisoes_13: number;
  provisoes_ferias: number;
  programacao_ferias: number;
  movimentos: number;
  movimentos_vinculados: number;
  encargos_inss: number;
  competencia: string;
  meses_movimentos: string[];
  segundos: number;
  avisos: string[];
};

const txt = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const mesStr = (ano: number, mes0: number) => {
  const d = new Date(Date.UTC(ano, mes0, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
};

/** Troca {{PARAMETROS}} (datas AAAA-MM-DD) no texto da consulta. */
function montar(sql: string, parametros: Record<string, string> = {}): string {
  let s = sql;
  for (const [chave, valor] of Object.entries(parametros)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) throw new Error(`Parâmetro ${chave} inválido`);
    s = s.split(`{{${chave}}}`).join(valor);
  }
  const falta = /\{\{(\w+)\}\}/.exec(s);
  if (falta) throw new Error(`Parâmetro ${falta[1]} não informado`);
  return s;
}

/** Tabelas de origem observadas para saber se o Domínio mudou desde a última sincronização. */
const TABELAS_ORIGEM = ["foempregados", "fomovtoserv", "foprovisoes", "foprovisoes_valores", "foferias_aquisitivos", "foferias_programacao", "foguiainss"];

export async function assinaturaOrigem(): Promise<string> {
  const c = await getPoolOrigem().getConnection();
  try {
    await c.query("set session information_schema_stats_expiry = 0");
    const rows = await q(
      "select max(update_time) as u, sum(table_rows) as n from information_schema.tables where table_schema = 'bethadba' and table_name in (?)",
      [TABELAS_ORIGEM],
      c,
    );
    return `${rows[0]?.["u"] ?? ""}|${rows[0]?.["n"] ?? ""}`;
  } finally {
    c.release();
  }
}

const LOCK = "folhatech_sync";

/** Executa a sincronização com trava (uma por vez) e registra falhas em importacoes. */
export async function sincronizarDominio(origem: string): Promise<SyncResultado> {
  // Carga da VPS em andamento: os dados de origem estão incompletos, então não sincroniza.
  // A flag vale por até 12 h (se a carga morrer sem desligar, o painel não fica bloqueado para sempre).
  const [carga] = await q(
    "select em_andamento, timestampdiff(minute, iniciado_em, utc_timestamp()) as min from controle_carga where id = 1",
  ).catch(() => [] as Row[]);
  if (carga && Number(carga["em_andamento"]) === 1 && Number(carga["min"] ?? 0) < 720) {
    throw new Error("Há uma carga de dados do Domínio em andamento na VPS. A sincronização foi adiada; tente novamente quando ela terminar.");
  }
  const c = await getPool().getConnection(); // a trava é da sessão: precisa da mesma conexão até o fim
  try {
    const [t] = await q("select get_lock(?, 0) as ok", [LOCK], c);
    if (Number(t?.["ok"]) !== 1) throw new Error("Já existe uma sincronização em andamento. Tente novamente em instantes.");
    try {
      return await executar(origem);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await exec(
        "insert into importacoes (tipo, arquivo, linhas, status, mensagem) values ('dominio', ?, 0, 'erro', ?)",
        [`Sincronização Domínio (${origem})`, msg.slice(0, 500)],
      ).catch(() => undefined);
      throw e;
    } finally {
      await q("select release_lock(?)", [LOCK], c).catch(() => undefined);
    }
  } finally {
    c.release();
  }
}

async function executar(origem: string): Promise<SyncResultado> {
  const t0 = Date.now();
  const avisos: string[] = [];
  const assinatura = await assinaturaOrigem(); // lida antes de copiar: o que mudar depois entra na próxima

  const fixa = process.env["COMPETENCIA"]; // opcional: AAAA-MM
  let competencia: string;
  if (fixa && /^\d{4}-\d{2}$/.test(fixa)) competencia = `${fixa}-01`;
  else {
    const [r] = await qo("select max(competencia) as c from bethadba.foprovisoes where tipo = 1");
    const cmp = txt(r?.["c"]);
    if (!cmp) throw new Error("Não encontrei competência de provisão no banco do Domínio.");
    competencia = cmp.slice(0, 8) + "01";
  }

  const [emp, prog] = await Promise.all([qo(montar(empregadosSql)), qo(montar(programacaoSql))]);

  const unicos = new Map<string, Row>();
  for (const r of emp) {
    const m = mapEmpregado(r);
    if (m) unicos.set(`${m["cod_emp"]}|${m["cod_epr"]}`, m);
  }
  const empregados = [...unicos.values()];
  if (!empregados.length) throw new Error("O banco do Domínio não trouxe empregados; sincronização interrompida.");
  await transacao(async (tx) => {
    await gravar("empregados", empregados, tx);
  });

  // Remove do painel quem não vem mais da origem (os movimentos ligados ficam sem vínculo e são revinculados abaixo).
  // Trava de segurança: se for mais de 10% do cadastro, não apaga e avisa.
  const noPainel = await q("select id, cod_emp, cod_epr from empregados");
  const obsoletos = noPainel.filter((r) => !unicos.has(`${r["cod_emp"]}|${r["cod_epr"]}`)).map((r) => r["id"] as string);
  let removidos = 0;
  if (obsoletos.length) {
    if (obsoletos.length > noPainel.length * 0.1) {
      avisos.push(`${obsoletos.length} empregados do painel não estão na origem (mais de 10%); nada foi removido.`);
    } else {
      for (let i = 0; i < obsoletos.length; i += 500) {
        await exec("delete from empregados where id in (?)", [obsoletos.slice(i, i + 500)]);
      }
      removidos = obsoletos.length;
    }
  }

  const mapa13 = (p13: Row[], competencia: string) =>
    p13
    .filter((r) => txt(r["nome"]))
    .map((r) => ({
      competencia,
      cod_emp: num(r["cod_emp"]),
      cod_epr: num(r["cod"]),
      nome: String(r["nome"]).trim(),
      admissao: txt(r["admissao"]),
      avos: txt(r["avos"]),
      valor: num(r["decimo_terc_salario"]),
      vantagens: num(r["medias"]),
      decimo_salario: num(r["adto_decimo_terceiro"]),
      devido: num(r["valor_devido"]),
      do_mes: num(r["mes"]),
      inss: num(r["inss"]),
      fgts: num(r["fgts"]),
      pis: 0,
    }));
  const mapaFer = (pfer: Row[], competencia: string) =>
    pfer
    .filter((r) => txt(r["nome"]))
    .map((r) => ({
      competencia,
      cod_emp: num(r["cod_emp"]),
      cod_epr: num(r["cod"]),
      nome: String(r["nome"]).trim(),
      vencimento: txt(r["vcto_ferias"]),
      dias_vencidos: num(r["dias_ferias"]),
      dias_proporcionais: num(r["proporcional"]),
      faltas: num(r["faltas"]),
      ferias: num(r["ferias"]),
      vantagens: num(r["medias"]),
      um_terco: num(r["decimo_terc_ferias"]),
      devido: num(r["devido"]),
      do_mes: num(r["mes"]),
      inss: num(r["inss"]),
      fgts: num(r["fgts"]),
      pis: 0,
    }));
  const linhasProg = prog
    .filter((r) => txt(r["nome"]))
    .map((r) => ({
      cod_epr: num(r["cod"]),
      nome: String(r["nome"]).trim(),
      admissao: txt(r["admissao"]),
      vencimento: txt(r["vecto_ferias"]),
      vencidas: num(r["ferias_vencidas"]),
      avos: txt(r["proporcional"]),
      inicio: txt(r["inicio_gozo_ferias"]),
      fim: txt(r["fim_aquisitivo"]),
      dias_direito: num(r["direito"]),
      gozados: num(r["dias_gozados"]),
      restante: num(r["dias_restante"]),
      limite: txt(r["limite"]),
      dias_afast: num(r["dias_afastado"]),
      dias_faltas: num(r["quantidade_faltas"]),
    }));

  if (!linhasProg.length) {
    avisos.push("Origem sem linhas para programacao_ferias; dados anteriores mantidos.");
  } else {
    // Apaga e regrava na mesma transação: se falhar, a tabela anterior é preservada.
    await transacao(async (tx) => {
      await exec("delete from `programacao_ferias`", [], tx);
      await gravar("programacao_ferias", linhasProg as unknown as Row[], tx);
    });
  }

  // Provisões (13º e férias): uma competência por vez, nos mesmos meses da janela de movimentos, para o painel
  // poder mostrar o mês escolhido. Regrava os 2 meses mais recentes e os que ainda não existem; meses sem dados na origem são ignorados.
  const mesesJanela = Math.min(24, Math.max(1, Number(process.env["MOVIMENTOS_MESES"]) || 6));
  const agora = new Date();
  const janelaProv: string[] = [];
  for (let i = mesesJanela - 1; i >= 0; i--) janelaProv.push(mesStr(agora.getFullYear(), agora.getMonth() - i));
  if (!janelaProv.includes(competencia)) janelaProv.push(competencia);
  const provExistentes = new Set(
    (await q("select distinct competencia from provisoes_ferias")).map((r) => String(r["competencia"]).slice(0, 10)),
  );
  const provRecentes = new Set([...janelaProv].sort().slice(-2));
  let linhas13Total = 0;
  let linhasFerTotal = 0;
  for (const cmp of janelaProv) {
    if (!provRecentes.has(cmp) && provExistentes.has(cmp)) continue;
    const [p13, pfer] = await Promise.all([
      qo(montar(prov13Sql, { COMPETENCIA: cmp })),
      qo(montar(provFeriasSql, { COMPETENCIA: cmp })),
    ]);
    const l13 = mapa13(p13, cmp);
    const lFer = mapaFer(pfer, cmp);
    if (!l13.length && !lFer.length) {
      if (cmp === competencia) avisos.push(`Origem sem provisões em ${cmp.slice(0, 7)}; dados anteriores mantidos.`);
      continue;
    }
    await transacao(async (tx) => {
      await exec("delete from `provisoes_13` where competencia = ?", [cmp], tx);
      await exec("delete from `provisoes_ferias` where competencia = ?", [cmp], tx);
      if (l13.length) await gravar("provisoes_13", l13 as unknown as Row[], tx);
      if (lFer.length) await gravar("provisoes_ferias", lFer as unknown as Row[], tx);
    });
    if (cmp === competencia) {
      linhas13Total = l13.length;
      linhasFerTotal = lFer.length;
    }
  }

  // Movimentos: janela dos últimos N meses (MOVIMENTOS_MESES, padrão 6). Regrava os 2 meses mais
  // recentes e os meses da janela que ainda não existem no painel; meses fechados já gravados ficam.
  const meses = Math.min(24, Math.max(1, Number(process.env["MOVIMENTOS_MESES"]) || 6));
  const hoje = new Date();
  const janela: string[] = [];
  for (let i = meses - 1; i >= 0; i--) janela.push(mesStr(hoje.getFullYear(), hoje.getMonth() - i));
  const existentes = new Set(
    (await q("select distinct competencia from movimentos")).map((r) => String(r["competencia"]).slice(0, 10)),
  );
  const recentes = new Set(janela.slice(-2));
  const regravar = janela.filter((m) => recentes.has(m) || !existentes.has(m));
  let totalMov = 0;
  for (const mes of regravar) {
    const [ano, m] = [Number(mes.slice(0, 4)), Number(mes.slice(5, 7))];
    const fim = mesStr(ano, m); // mês seguinte (m já é 1-based)
    const mov = await qo(montar(movimentosSql, { MOV_INICIO: mes, MOV_FIM: fim }));
    const linhas = mov
      .filter((r) => txt(r["nome_colaborador"]) && txt(r["rubrica"]))
      .map((r) => {
        const tipoBruto = String(r["tipo"] ?? "").trim().toUpperCase();
        const tipo = tipoBruto === "ID" ? "ID" : tipoBruto.slice(0, 1);
        return {
          competencia: txt(r["competencia"]),
          cod_emp: num(r["cod_empresa"]),
          cod_epr: num(r["cod_empregado"]),
          nome_empregado: String(r["nome_colaborador"]).trim(),
          codigo_rubrica: Number.isFinite(Number(r["codigo"])) ? Number(r["codigo"]) : null,
          rubrica: String(r["rubrica"]).trim(),
          tipo,
          familia: classificarFamilia(String(r["rubrica"] ?? ""), tipo),
          unidade: txt(r["unidade"]),
          valor_calculado: num(r["valor"]),
          valor_informado: num(r["referencia"]),
          empresa: txt(r["empresa"]),
          importacao_id: null,
        };
      });
    if (!linhas.length) {
      avisos.push(`Origem sem movimentos em ${mes.slice(0, 7)}; dados anteriores mantidos.`);
      continue;
    }
    await transacao(async (tx) => {
      await exec("delete from movimentos where competencia = ?", [mes], tx);
      await gravar("movimentos", linhas as unknown as Row[], tx);
    });
    totalMov += linhas.length;
  }

  // Encargos de INSS (patronal, RAT e terceiros) da GPS, rateados por empregado: mesmos meses regravados dos movimentos,
  // mais os meses da janela que ainda não têm encargos no painel (ex.: logo depois de criar a tabela).
  // Se a tabela ainda não existe (falta rodar "node scripts/db.mjs migrar"), pula com aviso em vez de derrubar a sincronização.
  const encargosLidos = await q("select distinct competencia from encargos_inss").catch(() => null);
  if (!encargosLidos) avisos.push('Tabela encargos_inss não existe; rode "node scripts/db.mjs migrar" para trazer INSS patronal, RAT e terceiros.');
  const encargosExistentes = new Set((encargosLidos ?? []).map((r) => String(r["competencia"]).slice(0, 10)));
  const mesesEncargos = encargosLidos ? janela.filter((m) => regravar.includes(m) || !encargosExistentes.has(m)) : [];
  let totalEncargos = 0;
  for (const mes of mesesEncargos) {
    const [ano, m] = [Number(mes.slice(0, 4)), Number(mes.slice(5, 7))];
    const fim = mesStr(ano, m);
    const enc = await qo(montar(encargosInssSql, { MOV_INICIO: mes, MOV_FIM: fim }));
    const linhas = enc.map((r) => ({
      competencia: mes,
      cod_emp: num(r["cod_empresa"]),
      filial: r["filial"] == null ? null : num(r["filial"]),
      cod_epr: r["cod_empregado"] == null ? null : num(r["cod_empregado"]),
      proventos: num(r["proventos"]),
      patronal: num(r["patronal"]),
      rat: num(r["rat"]),
      terceiros: num(r["terceiros"]),
    }));
    if (!linhas.length) {
      if (regravar.includes(mes)) avisos.push(`Origem sem guia de INSS em ${mes.slice(0, 7)}; encargos anteriores mantidos.`);
      continue;
    }
    await transacao(async (tx) => {
      await exec("delete from encargos_inss where competencia = ?", [mes], tx);
      await gravar("encargos_inss", linhas as unknown as Row[], tx);
    });
    totalEncargos += linhas.length;
  }

  const vinculados = await revincularMovimentos();

  await exec(
    "insert into importacoes (tipo, arquivo, competencia, linhas, status, mensagem) values ('dominio', ?, ?, ?, ?, ?)",
    [
      `Sincronização Domínio (${origem})`,
      competencia,
      empregados.length + linhas13Total + linhasFerTotal + linhasProg.length + totalMov + totalEncargos,
      avisos.length ? "aviso" : "ok",
      avisos.length ? avisos.join(" ").slice(0, 1000) : null,
    ],
  );
  await registrarAssinatura(assinatura);

  return {
    empregados: empregados.length,
    empregados_removidos: removidos,
    provisoes_13: linhas13Total,
    provisoes_ferias: linhasFerTotal,
    programacao_ferias: linhasProg.length,
    movimentos: totalMov,
    movimentos_vinculados: vinculados,
    encargos_inss: totalEncargos,
    competencia,
    meses_movimentos: regravar,
    segundos: Math.round((Date.now() - t0) / 100) / 10,
    avisos,
  };
}

/** Vincula movimentos ao cadastro: por empresa + código quando há cod_emp; senão por código + nome (preferindo ativo). */
export async function revincularMovimentos(): Promise<number> {
  await exec(
    `update movimentos m join empregados e on e.cod_emp = m.cod_emp and e.cod_epr = m.cod_epr
     set m.empregado_id = e.id, m.departamento = e.departamento, m.empresa = coalesce(e.empresa, m.empresa)
     where m.cod_emp is not null`,
  );
  await exec(
    `update movimentos m
     set m.empregado_id = (select e.id from empregados e where e.cod_epr = m.cod_epr
                            and upper(trim(e.nome)) = upper(trim(m.nome_empregado))
                          order by (e.data_demissao is null) desc, e.cod_emp limit 1)
     where m.cod_emp is null`,
  );
  await exec(
    `update movimentos m join empregados e on e.id = m.empregado_id
     set m.departamento = e.departamento, m.empresa = coalesce(e.empresa, m.empresa)
     where m.cod_emp is null`,
  );
  const [r] = await q("select count(*) as n from movimentos where empregado_id is not null");
  return Number(r?.["n"] ?? 0);
}

async function registrarAssinatura(assinatura: string) {
  await exec(
    `insert into sync_estado (id, assinatura, alterado_em, verificado_em)
     values (1, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))
     on duplicate key update
       alterado_em = case when assinatura <=> values(assinatura) then alterado_em else UTC_TIMESTAMP(3) end,
       assinatura = values(assinatura),
       verificado_em = UTC_TIMESTAMP(3)`,
    [assinatura],
  );
}

export async function statusSincronizacao() {
  const [ult] = await q(
    "select arquivo, created_at, linhas from importacoes where tipo = 'dominio' and status in ('ok', 'aviso') order by created_at desc limit 1",
  );
  const [est] = await q("select assinatura, alterado_em from sync_estado where id = 1");
  const [mov] = await q("select max(competencia) as ultimo from movimentos");
  const atual = await assinaturaOrigem().catch(() => null);
  const origem = /\(([^)]+)\)/.exec(String(ult?.["arquivo"] ?? ""))?.[1] ?? null;
  return {
    ultimaSincronizacao: iso(ult?.["created_at"]),
    origemSincronizacao: origem,
    ultimaAlteracaoOrigem: iso(est?.["alterado_em"]),
    alteracoesPendentes: !!est && atual !== null && est["assinatura"] !== atual,
    ultimoMesMovimentos: (mov?.["ultimo"] as string | undefined) ?? null,
  };
}

/** Empresas que operam com mais de um serviço e devem aparecer separadas por serviço nos painéis. */
const EMPRESAS_POR_SERVICO = new Set([3, 11]);

/** Rótulo da "empresa" do painel: nome do serviço; nas empresas 3 e 11 acrescenta "Serviço N" para não juntar os dois serviços. */
function rotuloEmpresa(codEmp: number, codServico: string | null, descServico: string | null): string | null {
  if (!descServico) return null;
  if (EMPRESAS_POR_SERVICO.has(codEmp) && codServico) return `${descServico} - Serviço ${codServico}`;
  return codServico ? `${codServico} - ${descServico}` : descServico;
}

function mapEmpregado(r: Row): Row | null {
  const cod_emp = Number(r["cod_empresa"]);
  const cod_epr = Number(r["cod_empregado"]);
  const nome = String(r["nome_colaborador"] ?? "").trim();
  if (!Number.isFinite(cod_emp) || !Number.isFinite(cod_epr) || !nome) return null;
  const codServico = txt(r["cod_servico"]);
  const descServico = txt(r["descricao_servico"]);
  return {
    cod_emp,
    cod_epr,
    nome,
    admissao: txt(r["admissao"]),
    salario: num(r["salario"]) || null,
    categoria: txt(r["categoria"]),
    cargo: txt(r["descricao"]),
    cbo: txt(r["cbo"]),
    funcao: txt(r["descricao_funcao"]),
    empresa: rotuloEmpresa(cod_emp, codServico, descServico),
    departamento: txt(r["descricao_dpto"]),
    sindicato: txt(r["sindicato"]),
    cpf: txt(r["cpf"]),
    pis: txt(r["pis"]),
    rg: txt(r["rg"]),
    data_nascimento: txt(r["data_nascimento"]),
    endereco: txt(r["endereco"]),
    numero: txt(r["numero"]),
    bairro: txt(r["bairro"]),
    cep: txt(r["cep"]),
    cidade: txt(r["cidade"]),
    uf: txt(r["uf_endereco"]),
    telefone: txt(r["telefone"]),
    celular: txt(r["celular"]),
    email: txt(r["email"]),
    sexo: txt(r["sexo"]),
    estado_civil: txt(r["estado_civil"]),
    raca_cor: txt(r["raca_cor"]),
    grau_instrucao: txt(r["grau_instrucao"]),
    situacao: txt(r["situacao"]),
    data_demissao: txt(r["data_demissao"]),
    motivo_demissao: txt(r["motivo_demissao"]),
    tipo_empregado: txt(r["tipo_empregado"]),
    updated_at: new Date().toISOString(),
  };
}
