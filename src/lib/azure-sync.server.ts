// Sincronização do banco PostgreSQL na Azure -> base do painel.
// Somente servidor: usa credenciais da Azure e o cliente administrativo.
import postgres from "postgres";
import { classificarFamilia, toDate, toNumber, txt } from "@/lib/payroll-parser";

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

export async function sincronizarAzure(origem: string): Promise<SyncResultado> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin;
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

  // Grava em lotes de 1000, 4 lotes ao mesmo tempo.
  const chunks = async (fn: (rows: Row[]) => PromiseLike<{ error: { message: string } | null }>, rows: Row[]) => {
    const partes: Row[][] = [];
    for (let i = 0; i < rows.length; i += 1000) partes.push(rows.slice(i, i + 1000));
    for (let i = 0; i < partes.length; i += 4) {
      const res = await Promise.all(partes.slice(i, i + 4).map((p) => fn(p)));
      for (const { error } of res) if (error) throw new Error(error.message);
    }
  };

  // Empregados: upsert (preserva ids e vínculos dos movimentos)
  const unicos = new Map<string, Row>();
  for (const r of emp) {
    const m = mapEmpregado(r);
    if (m) unicos.set(`${m.cod_emp}|${m.cod_epr}`, m);
  }
  const empregados = [...unicos.values()];
  await chunks(
    (rows) => db.from("empregados").upsert(rows as never, { onConflict: "cod_emp,cod_epr" }),
    empregados,
  );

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
    if (!linhas.length) continue;
    const { error } = await db.from(tabela).delete().gte("cod_epr", 0);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    await chunks((rows) => db.from(tabela).insert(rows as never), linhas as unknown as Row[]);
  }

  // Movimentos: regrava só os 2 meses mais recentes da Azure e meses que ainda
  // não existem no painel; meses fechados já gravados não são reprocessados.
  if (linhasMov.length) {
    const mesesAzure = [...new Set(linhasMov.map((m) => m.competencia).filter(Boolean) as string[])].sort();
    const recentes = new Set(mesesAzure.slice(-2));
    const existentes = new Set<string>();
    await Promise.all(
      mesesAzure.map(async (mes) => {
        const { count, error } = await db
          .from("movimentos")
          .select("id", { count: "exact", head: true })
          .eq("competencia", mes);
        if (error) throw new Error(`movimentos: ${error.message}`);
        if ((count ?? 0) > 0) existentes.add(mes);
      }),
    );
    const regravar = mesesAzure.filter((m) => recentes.has(m) || !existentes.has(m));
    if (regravar.length) {
      const { error } = await db.from("movimentos").delete().in("competencia", regravar);
      if (error) throw new Error(`movimentos: ${error.message}`);
      const alvo = new Set(regravar);
      await chunks(
        (rows) => db.from("movimentos").insert(rows as never),
        linhasMov.filter((m) => m.competencia && alvo.has(m.competencia)) as unknown as Row[],
      );
    }
  }

  // Revincula movimentos ao cadastro atualizado (código + nome, preferindo ativo).
  // Feito em uma única operação no banco via função revincular_movimentos().
  const { data: vincData, error: vincError } = await db.rpc("revincular_movimentos" as never);
  if (vincError) throw new Error(`movimentos: ${vincError.message}`);
  const vinculados = Number(vincData ?? 0);

  await db.from("importacoes").insert({
    tipo: "azure",
    arquivo: `Sincronização Azure (${origem})`,
    competencia,
    linhas: empregados.length + linhas13.length + linhasFer.length + linhasProg.length + linhasMov.length,
    status: "ok",
  });

  return {
    empregados: empregados.length,
    provisoes_13: linhas13.length,
    provisoes_ferias: linhasFer.length,
    programacao_ferias: linhasProg.length,
    movimentos: linhasMov.length,
    movimentos_vinculados: vinculados,
    competencia,
  };
}
