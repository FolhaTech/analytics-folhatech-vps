import { useQuery } from "@tanstack/react-query";
import { lerPaginaTabela } from "@/lib/dados.functions";
import type { TabelaNome } from "@/lib/tabelas.shared";

export type Movimento = {
  id: string;
  competencia: string;
  cod_epr: number;
  nome_empregado: string;
  empregado_id: string | null;
  codigo_rubrica: number | null;
  rubrica: string;
  tipo: string;
  familia: string;
  unidade: string | null;
  valor_calculado: number;
  valor_informado: number;
  departamento: string | null;
  empresa: string | null;
  /** Empresa (codi_emp) do lançamento; linhas antigas, vindas de planilha, podem não ter. */
  cod_emp?: number | null;
};

export type Empregado = {
  id: string;
  cod_emp: number;
  cod_epr: number;
  nome: string;
  cpf: string | null;
  admissao: string | null;
  data_demissao: string | null;
  motivo_demissao: string | null;
  situacao: string | null;
  salario: number | null;
  categoria: string | null;
  cargo: string | null;
  cbo: string | null;
  funcao: string | null;
  departamento: string | null;
  empresa: string | null;
  sindicato: string | null;
  tipo_empregado: string | null;
  sexo: string | null;
  data_nascimento: string | null;
  cidade: string | null;
  uf: string | null;
  grau_instrucao: string | null;
  pis: string | null;
  rg: string | null;
  endereco: string | null;
  numero: string | null;
  bairro: string | null;
  cep: string | null;
  telefone: string | null;
  celular: string | null;
  email: string | null;
  estado_civil: string | null;
  raca_cor: string | null;
};

export type Provisao13 = {
  id: string;
  competencia: string;
  cod_emp?: number | null;
  cod_epr: number;
  nome: string;
  avos: string | null;
  devido: number;
  inss: number;
  fgts: number;
};

export type ProvisaoFerias = {
  id: string;
  competencia: string;
  cod_emp?: number | null;
  cod_epr: number;
  nome: string;
  vencimento: string | null;
  devido: number;
  inss: number;
  fgts: number;
  um_terco: number;
};

/** INSS patronal, RAT e terceiros da GPS, rateados por empregado (cod_epr null = parte sem empregado). */
export type EncargoInss = {
  id: string;
  competencia: string;
  cod_emp: number;
  filial: number | null;
  cod_epr: number | null;
  proventos: number;
  patronal: number;
  rat: number;
  terceiros: number;
};

export type ProgramacaoFerias = {
  id: string;
  cod_epr: number;
  nome: string;
  admissao: string | null;
  vencimento: string | null;
  vencidas: number;
  avos: string | null;
  inicio: string | null;
  fim: string | null;
  dias_direito: number;
  gozados: number;
  restante: number;
  limite: string | null;
};

async function fetchAll<T>(table: TabelaNome, _order?: string): Promise<T[]> {
  const out: T[] = [];
  // Lê páginas de 1000 linhas em paralelo (4 por vez).
  const lote = 4;
  // Até 200 páginas (200 mil linhas), o mesmo teto aceito pelo servidor; para quando uma página vem incompleta.
  for (let inicio = 0; inicio < 200; inicio += lote) {
    const pages = await Promise.all(
      Array.from({ length: lote }, (_, i) => lerPaginaTabela({ data: { tabela: table, pagina: inicio + i } })),
    );
    let fim = false;
    for (const rows of pages) {
      out.push(...(rows as unknown as T[]));
      if (rows.length < 1000) { fim = true; break; }
    }
    if (fim) break;
  }
  return out;
}

export const useMovimentos = () =>
  useQuery({
    queryKey: ["movimentos"],
    queryFn: () => fetchAll<Movimento>("movimentos", "competencia"),
  });

export const useEmpregados = () =>
  useQuery({
    queryKey: ["empregados"],
    queryFn: () => fetchAll<Empregado>("empregados", "nome"),
  });

export const useProvisoes13 = () =>
  useQuery({
    queryKey: ["provisoes_13"],
    queryFn: () => fetchAll<Provisao13>("provisoes_13", "nome"),
  });

export const useProvisoesFerias = () =>
  useQuery({
    queryKey: ["provisoes_ferias"],
    queryFn: () => fetchAll<ProvisaoFerias>("provisoes_ferias", "nome"),
  });

export const useEncargosInss = () =>
  useQuery({
    queryKey: ["encargos_inss"],
    queryFn: () => fetchAll<EncargoInss>("encargos_inss", "competencia"),
  });

export const useProgramacaoFerias = () =>
  useQuery({
    queryKey: ["programacao_ferias"],
    queryFn: () => fetchAll<ProgramacaoFerias>("programacao_ferias", "nome"),
  });

/* ---------------- agregações ---------------- */

export const FAMILIAS = [
  "SALARIO",
  "HORAS_EXTRAS",
  "BENEFICIO",
  "FERIAS",
  "DECIMO_TERCEIRO",
  "RESCISAO",
  "ENCARGO",
  "DESCONTO",
  "FALTAS",
  "OUTROS",
] as const;

export const FAMILIA_LABEL: Record<string, string> = {
  SALARIO: "Salário",
  HORAS_EXTRAS: "Horas extras",
  BENEFICIO: "Benefícios",
  FERIAS: "Férias",
  DECIMO_TERCEIRO: "13º salário",
  RESCISAO: "Rescisão",
  ENCARGO: "Encargos",
  DESCONTO: "Descontos",
  FALTAS: "Faltas/afastamentos",
  OUTROS: "Outros",
};

/** Informativa (tipo I) que é só base de cálculo (ex.: "DEDUCAO BASE FGTS FERIAS"), não um custo. */
export const isDeducaoBase = (m: Movimento) => /DEDU[CÇ][AÃ]O\s+BASE/i.test(m.rubrica);

/**
 * FGTS a cargo da empresa: informativas (tipo I) cuja rubrica é de FGTS ("F.G.T.S DO MES", "FGTS FERIAS",
 * "F.G.T.S 40%" etc.). As demais informativas são custos fornecidos (vale refeição, seguro, EPI...), não FGTS.
 */
export const isFgts = (m: Movimento) =>
  m.tipo === "I" && /F\.?\s*G\.?\s*T\.?\s*S/i.test(m.rubrica) && !isDeducaoBase(m);

/** Custo fornecido pela empresa: informativa que não é FGTS nem base de cálculo (vale refeição, seguro, EPI...). */
export const isCustoFornecido = (m: Movimento) => m.tipo === "I" && !isFgts(m) && !isDeducaoBase(m);

/** INSS patronal, RAT e terceiros (GPS) já filtrados pela tela. */
export type TotaisInss = { patronal: number; rat: number; terceiros: number };

export function somarInss(linhas: EncargoInss[]): TotaisInss {
  const t: TotaisInss = { patronal: 0, rat: 0, terceiros: 0 };
  for (const l of linhas) {
    t.patronal += Number(l.patronal) || 0;
    t.rat += Number(l.rat) || 0;
    t.terceiros += Number(l.terceiros) || 0;
  }
  return t;
}

/** Encargos da GPS de uma linha (patronal + RAT + terceiros). */
export const valorInss = (l: EncargoInss) =>
  (Number(l.patronal) || 0) + (Number(l.rat) || 0) + (Number(l.terceiros) || 0);

/** Mesma competência (AAAA-MM-DD) ou "todas". */
export const naCompetencia = (competencia: string, comp: string) =>
  comp === "todas" || String(competencia).slice(0, 10) === comp.slice(0, 10);

export type Resumo = {
  proventos: number;
  descontos: number;
  /** Encargos da empresa: FGTS + INSS patronal + RAT + terceiros. */
  encargos: number;
  fgts: number;
  inssPatronal: number;
  rat: number;
  terceiros: number;
  /** Informativas que não são FGTS (vale refeição, seguro de vida, EPI...). */
  custosFornecidos: number;
  informativaDedutora: number;
  liquido: number;
  /** Proventos + encargos + custos fornecidos. */
  custoTotal: number;
  horasExtrasValor: number;
  horasExtrasHoras: number;
  beneficios: number;
  empregados: number;
};

/**
 * Totais da folha. Encargos = FGTS (rubricas de FGTS) + INSS patronal, RAT e terceiros da GPS (passados em `inss`,
 * já filtrados pela tela). Custo total = proventos + encargos + custos fornecidos (demais informativas).
 * Descontos são todos os lançamentos tipo D, como no extrato do Domínio.
 */
export function resumir(movs: Movimento[], inss: TotaisInss = { patronal: 0, rat: 0, terceiros: 0 }): Resumo {
  let proventos = 0,
    descontos = 0,
    fgts = 0,
    custosFornecidos = 0,
    informativaDedutora = 0,
    horasExtrasValor = 0,
    horasExtrasHoras = 0,
    beneficios = 0;
  const pessoas = new Set<string>();
  for (const m of movs) {
    pessoas.add(`${m.cod_epr}|${m.nome_empregado}`);
    if (m.tipo === "ID") informativaDedutora += m.valor_calculado;
    else if (m.tipo === "P") proventos += m.valor_calculado;
    else if (m.tipo === "D") descontos += m.valor_calculado;
    else if (isFgts(m)) fgts += m.valor_calculado;
    else if (isCustoFornecido(m)) custosFornecidos += m.valor_calculado;
    if (m.familia === "HORAS_EXTRAS" && m.tipo === "P") {
      horasExtrasValor += m.valor_calculado;
      if (m.unidade === "Horas") horasExtrasHoras += m.valor_informado;
    }
    if (m.familia === "BENEFICIO" && m.tipo === "P") beneficios += m.valor_calculado;
  }
  const encargos = fgts + inss.patronal + inss.rat + inss.terceiros;
  return {
    proventos,
    descontos,
    encargos,
    fgts,
    inssPatronal: inss.patronal,
    rat: inss.rat,
    terceiros: inss.terceiros,
    custosFornecidos,
    informativaDedutora,
    liquido: proventos - descontos,
    custoTotal: proventos + encargos + custosFornecidos,
    horasExtrasValor,
    horasExtrasHoras,
    beneficios,
    empregados: pessoas.size,
  };
}

export type Grupo = {
  nome: string;
  proventos: number;
  /** FGTS + INSS patronal + RAT + terceiros. */
  encargos: number;
  custosFornecidos: number;
  custo: number;
  he: number;
};

/**
 * Agrupa custo por uma chave (empresa, cargo, departamento...). Os encargos da GPS entram pelas linhas de
 * `inss` (já filtradas pela tela), agrupadas por `inssChave`, que normalmente olha o empregado da linha.
 */
export function agruparPor(
  movs: Movimento[],
  key: (m: Movimento) => string,
  inss?: { linhas: EncargoInss[]; chave: (l: EncargoInss) => string },
): Grupo[] {
  const map = new Map<string, { proventos: number; encargos: number; custosFornecidos: number; he: number }>();
  const pegar = (k: string) => {
    const cur = map.get(k) ?? { proventos: 0, encargos: 0, custosFornecidos: 0, he: 0 };
    map.set(k, cur);
    return cur;
  };
  for (const m of movs) {
    const cur = pegar(key(m) || "Não informado");
    if (m.tipo === "P") cur.proventos += m.valor_calculado;
    else if (isFgts(m)) cur.encargos += m.valor_calculado;
    else if (isCustoFornecido(m)) cur.custosFornecidos += m.valor_calculado;
    if (m.familia === "HORAS_EXTRAS" && m.tipo === "P") cur.he += m.valor_calculado;
  }
  if (inss) for (const l of inss.linhas) pegar(inss.chave(l) || "Não informado").encargos += valorInss(l);
  return [...map.entries()]
    .map(([nome, v]) => ({ nome, ...v, custo: v.proventos + v.encargos + v.custosFornecidos }))
    .filter((g) => g.custo !== 0 || g.proventos !== 0)
    .sort((a, b) => b.custo - a.custo);
}

/** Provisões de uma competência (AAAA-MM-DD). Em "todas", só a mais recente (as competências não se somam). */
export function provisoesDaCompetencia<T extends { competencia: string }>(linhas: T[], comp: string): T[] {
  const dia = (p: T) => String(p.competencia).slice(0, 10);
  const alvo = comp !== "todas" ? comp.slice(0, 10) : linhas.reduce((m, p) => (dia(p) > m ? dia(p) : m), "");
  return linhas.filter((p) => dia(p) === alvo);
}

export function competencias(movs: Movimento[]) {
  return [...new Set(movs.map((m) => m.competencia))].sort();
}

export const ativo = (e: Empregado) => !e.data_demissao;
