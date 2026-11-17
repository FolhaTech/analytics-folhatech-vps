// Sincronização do banco PostgreSQL na Azure -> base do painel.
// Somente servidor: usa credenciais da Azure e o cliente administrativo.
import postgres from "postgres";
import { classificarFamilia, toDate, toNumber, txt } from "@/lib/payroll-parser";
import { getSql } from "@/lib/db.server";
import { gravar } from "@/lib/tabelas.server";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

export type SyncResultado = {
  empregados: number;
  provisoes_13: number;
  provisoes_ferias: number;
  programacao_ferias: number;
  movimentos: number;
  movimentos_vinculados: number;
  competencia: string;
  avisos: string[];
};

function azure() {
  const e = process.env as { [k in "AZURE_PG_HOST" | "AZURE_PG_PORT" | "AZURE_PG_DATABASE" | "AZURE_PG_USER" | "AZURE_PG_PASSWORD"]?: string };
  if (!e.AZURE_PG_HOST || !e.AZURE_PG_DATABASE || !e.AZURE_PG_USER || !e.AZURE_PG_PASSWORD) {
    throw new Error("Credenciais do banco Azure não configuradas");
  }
  return postgres({
    host: e.AZURE_PG_HOST,
    port: Number(e.AZURE_PG_PORT || 5432),
    database: e.AZURE_PG_DATABASE,
    username: e.AZURE_PG_USER,
    password: e.AZURE_PG_PASSWORD,
    ssl: "require",
    max: 1,
    connect_timeout: 20,
    prepare: false,
  });
}

/** Lê as linhas como arrays na ordem das colunas (a tabela de empregados veio
 * da planilha com cabeçalhos deslocados, então o mapeamento é por posição). */
async function lerPosicional(sql: postgres.Sql, tabela: string): Promise<unknown[][]> {
  const rows = (await sql.unsafe(`select * from public."${tabela}"`).values()) as unknown[][];
  return rows;
}

function mapEmpregado(r: unknown[]): Row | null {
  const cod_emp = Number(r[0]);
  const cod_epr = Number(r[1]);
  const nome = String(r[2] ?? "").trim();
  if (!Number.isFinite(cod_emp) || !Number.isFinite(cod_epr) || !nome) return null;
  const codEmpresa = txt(r[16]);
  const descEmpresa = txt(r[17]);
  return {
    cod_emp,
    cod_epr,
    nome,
    admissao: toDate(r[4]),
    salario: toNumber(r[7]) || null,
    categoria: txt(r[8]),
    cargo: txt(r[10]),
    cbo: txt(r[11]),
    funcao: txt(r[13]),
    empresa: descEmpresa ? (codEmpresa ? `${codEmpresa} - ${descEmpresa}` : descEmpresa) : null,
    departamento: txt(r[19]),
    sindicato: txt(r[21]),
    cpf: txt(r[22]),
    pis: txt(r[23]),
    rg: txt(r[24]),
    data_nascimento: toDate(r[28]),
    endereco: txt(r[32]),
    numero: txt(r[33]),
    bairro: txt(r[35]),
    cep: txt(r[36]),
    cidade: txt(r[37]),
    uf: txt(r[38]),
    telefone: txt(r[39]),
    celular: txt(r[40]),
    email: txt(r[41]),
    sexo: txt(r[68]),
    estado_civil: txt(r[69]),
    raca_cor: txt(r[70]),
    grau_instrucao: txt(r[77]),
    situacao: txt(r[78]),
    data_demissao: toDate(r[79]),
    motivo_demissao: txt(r[80]),
    tipo_empregado: txt(r[81]),
    updated_at: new Date().toISOString(),
  };
}

const LOCK_SYNC = 727001;

/** Executa a sincronização com trava (uma por vez) e registra falhas em painel.importacoes. */
export async function sincronizarAzure(origem: string): Promise<SyncResultado> {
  const db = getSql();
  const conexao = await db.reserve(); // a trava de sessão precisa da mesma conexão até o fim
  try {
    const [t] = await conexao`select pg_try_advisory_lock(${LOCK_SYNC}) as ok`;
    if (!t?.["ok"]) throw new Error("Já existe uma sincronização em andamento. Tente novamente em instantes.");
    try {
      return await executarSincronizacao(origem);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await db`insert into painel.importacoes (tipo, arquivo, linhas, status, mensagem)
        values ('azure', ${`Sincronização Azure (${origem})`}, 0, 'erro', ${msg.slice(0, 500)})`.catch(() => undefined);
      throw e;
    } finally {
      await conexao`select pg_advisory_unlock(${LOCK_SYNC})`;
    }
  } finally {
    conexao.release();
  }
}

async function executarSincronizacao(origem: string): Promise<SyncResultado> {
  const db = getSql();
  const avisos: string[] = [];
  const assinatura = await assinaturaOrigem(); // lida antes de copiar: o que mudar depois entra na próxima
  const d = new Date();
  const competencia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;

  const sql = azure();
  let emp: unknown[][], p13: Row[], pfer: Row[], prog: Row[], mov: Row[];
  try {
    emp = await lerPosicional(sql, "empregados");
    p13 = (await sql`select * from public.provisao_decimo_terc_salario`) as unknown as Row[];
    pfer = (await sql`select * from public.provisao_de_ferias`) as unknown as Row[];
    prog = (await sql`select * from public.programacao_de_ferias`) as unknown as Row[];
    mov = (await sql`select * from public.movimentos`) as unknown as Row[];
  } finally {
    await sql.end({ timeout: 5 });
  }

  // Empregados: upsert (preserva ids e vínculos dos movimentos)
  const unicos = new Map<string, Row>();
  for (const r of emp) {
    const m = mapEmpregado(r);
    if (m) unicos.set(`${m.cod_emp}|${m.cod_epr}`, m);
  }
  const empregados = [...unicos.values()];
  if (!empregados.length) throw new Error("A origem não trouxe empregados válidos; sincronização interrompida.");
  await db.begin(async (tx) => {
    await gravar("empregados", empregados, tx as unknown as typeof db);
  });

  // Provisões e programação: sempre sobrescritas pelo cenário atual
  const linhas13 = p13
    .filter((r) => Number.isFinite(Number(r.cod)) && txt(r.nome))
    .map((r) => ({
      competencia,
      cod_epr: Number(r.cod),
      nome: String(r.nome).trim(),
      admissao: toDate(r.admissao),
      avos: txt(r.avos),
      valor: toNumber(r.decimo_terc_salario),
      vantagens: toNumber(r.medias),
      decimo_salario: toNumber(r.adto_decimo_terceiro),
      devido: toNumber(r.valor_devido),
      do_mes: toNumber(r.mes),
      inss: toNumber(r.inss),
      fgts: toNumber(r.fgts),
      pis: 0,
    }));
  const linhasFer = pfer
    .filter((r) => Number.isFinite(Number(r.cod)) && txt(r.nome))
    .map((r) => ({
      competencia,
      cod_epr: Number(r.cod),
      nome: String(r.nome).trim(),
      vencimento: toDate(r.vcto_ferias),
      dias_vencidos: toNumber(r.dias_ferias),
      dias_proporcionais: toNumber(r.proporcional),
      faltas: toNumber(r.faltas),
      ferias: toNumber(r.ferias),
      vantagens: toNumber(r.medias),
      um_terco: toNumber(r.decimo_terc_ferias),
      devido: toNumber(r.devido),
      do_mes: toNumber(r.mes),
      inss: toNumber(r.inss),
      fgts: toNumber(r.fgts),
      pis: 0,
    }));
  const linhasProg = prog
    .filter((r) => Number.isFinite(Number(r.cod)) && txt(r.nome))
    .map((r) => ({
      cod_epr: Number(r.cod),
      nome: String(r.nome).trim(),
      admissao: toDate(r.admissao),
      vencimento: toDate(r.vecto_ferias),
      vencidas: toNumber(r.ferias_vencidas),
      avos: txt(r.proporcional),
      inicio: toDate(r.inicio_gozo_ferias),
      fim: toDate(r.fim_aquisitivo),
      dias_direito: toNumber(r.direito),
      gozados: toNumber(r.dias_gozados),
      restante: toNumber(r.dias_restante),
      limite: toDate(r.limite),
      dias_afast: toNumber(r.dias_afastado),
      dias_faltas: toNumber(r.quantidade_faltas),
    }));
  const competenciaDe = (ref: unknown): string | null => {
    const m = /^(\d{1,2})\/(\d{4})$/.exec(String(ref ?? "").trim());
    return m ? `${m[2]}-${m[1]!.padStart(2, "0")}-01` : null;
  };
  const linhasMov = mov
    .filter((r) => Number.isFinite(Number(r.cod_nome)) && txt(r.nome_colaborador) && txt(r.rubrica))
    .map((r) => {
      const tipo = String(r.tipo ?? "").trim().toUpperCase().slice(0, 1);
      return {
        competencia: competenciaDe(r.competencia),
        cod_epr: Number(r.cod_nome),
        nome_empregado: String(r.nome_colaborador).trim(),
        codigo_rubrica: Number.isFinite(Number(r.codigo)) ? Number(r.codigo) : null,
        rubrica: String(r.rubrica).trim(),
        tipo,
        familia: classificarFamilia(String(r.rubrica ?? ""), tipo),
        unidade: txt(r.unidade),
        valor_calculado: toNumber(r.valor),
        valor_informado: toNumber(r.referencia),
        empresa: txt(r.nome) ?? (r.nome_empresa ? (r.cod_empresa ? `${r.cod_empresa} - ${r.nome_empresa}` : String(r.nome_empresa)) : null),
        importacao_id: null,
      };
    });

  for (const [tabela, linhas] of [
    ["provisoes_13", linhas13],
    ["provisoes_ferias", linhasFer],
    ["programacao_ferias", linhasProg],
  ] as const) {
    if (!linhas.length) {
      avisos.push(`Origem sem linhas para ${tabela}; dados anteriores mantidos.`);
      continue;
    }
    // Apaga e regrava na mesma transação: se falhar, a tabela anterior é preservada.
    await db.begin(async (tx) => {
      await tx`delete from painel.${tx(tabela)}`;
      await gravar(tabela, linhas as unknown as Row[], tx as unknown as typeof db);
    });
  }

  // Movimentos: regrava só os 2 meses mais recentes da Azure e meses que ainda
  // não existem no painel; meses fechados já gravados não são reprocessados.
  if (linhasMov.length) {
    const mesesAzure = [...new Set(linhasMov.map((m) => m.competencia).filter(Boolean) as string[])].sort();
    const recentes = new Set(mesesAzure.slice(-2));
    const existentes = new Set<string>();
    const contagens = await db`select competencia, count(*)::int as n from painel.movimentos group by competencia`;
    for (const c of contagens) if ((c["n"] as number) > 0) existentes.add(c["competencia"] as string);
    const regravar = mesesAzure.filter((m) => recentes.has(m) || !existentes.has(m));
    if (regravar.length) {
      const alvo = new Set(regravar);
      await db.begin(async (tx) => {
        await tx`delete from painel.movimentos where competencia in ${tx(regravar)}`;
        await gravar(
          "movimentos",
          linhasMov.filter((m) => m.competencia && alvo.has(m.competencia)) as unknown as Row[],
          tx as unknown as typeof db,
        );
      });
    }
  }

  // Revincula movimentos ao cadastro atualizado (código + nome, preferindo ativo).
  // Feito em uma única operação no banco via função painel.revincular_movimentos().
  const [vinc] = await db`select painel.revincular_movimentos() as n`;
  const vinculados = Number(vinc?.["n"] ?? 0);

  if (!linhasMov.length) avisos.push("Origem sem movimentos; movimentos anteriores mantidos.");
  await db`insert into painel.importacoes (tipo, arquivo, competencia, linhas, status, mensagem) values
    ('azure', ${`Sincronização Azure (${origem})`}, ${competencia},
     ${empregados.length + linhas13.length + linhasFer.length + linhasProg.length + linhasMov.length},
     ${avisos.length ? "aviso" : "ok"}, ${avisos.length ? avisos.join(" ") : null})`;

  await registrarAssinatura(assinatura);

  return {
    empregados: empregados.length,
    provisoes_13: linhas13.length,
    provisoes_ferias: linhasFer.length,
    programacao_ferias: linhasProg.length,
    movimentos: linhasMov.length,
    movimentos_vinculados: vinculados,
    competencia,
    avisos,
  };
}

const TABELAS_ORIGEM = [
  "empregados",
  "movimentos",
  "provisao_decimo_terc_salario",
  "provisao_de_ferias",
  "programacao_de_ferias",
];

/** Soma dos contadores de escrita (inserções + atualizações + exclusões) das tabelas de origem.
 * O Postgres não guarda a data de modificação, então uma mudança é percebida quando este número muda. */
export async function assinaturaOrigem(): Promise<string> {
  const db = getSql();
  const [r] = await db`select coalesce(sum(n_tup_ins + n_tup_upd + n_tup_del), 0)::text as s
    from pg_stat_user_tables where schemaname = 'public' and relname in ${db(TABELAS_ORIGEM)}`;
  return String(r?.["s"] ?? "0");
}

/** Registra a assinatura vista na sincronização; guarda quando a origem mudou pela última vez. */
export async function registrarAssinatura(assinatura: string) {
  const db = getSql();
  await db`insert into painel.sync_estado (id, assinatura, alterado_em, verificado_em)
    values (true, ${assinatura}, now(), now())
    on conflict (id) do update set
      alterado_em = case when painel.sync_estado.assinatura is distinct from excluded.assinatura
                         then now() else painel.sync_estado.alterado_em end,
      assinatura = excluded.assinatura,
      verificado_em = now()`;
}

export async function statusSincronizacao() {
  const db = getSql();
  const [ult] = await db`select arquivo, created_at, linhas from painel.importacoes
    where tipo = 'azure' and status in ('ok', 'aviso') order by created_at desc limit 1`;
  const [est] = await db`select assinatura, alterado_em from painel.sync_estado where id`;
  const [mov] = await db`select max(competencia) as ultimo from painel.movimentos`;
  const atual = await assinaturaOrigem();
  const origem = /\(([^)]+)\)/.exec(String(ult?.["arquivo"] ?? ""))?.[1] ?? null;
  return {
    ultimaSincronizacao: (ult?.["created_at"] as string | undefined) ?? null,
    origemSincronizacao: origem,
    ultimaAlteracaoOrigem: (est?.["alterado_em"] as string | undefined) ?? null,
    alteracoesPendentes: !!est && est["assinatura"] !== atual,
    ultimoMesMovimentos: (mov?.["ultimo"] as string | undefined) ?? null,
  };
}
