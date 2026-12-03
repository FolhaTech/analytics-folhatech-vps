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

export const isEncargo = (m: Movimento) =>
  m.tipo === "I" || m.rubrica.toUpperCase().includes("EMPREGADOR");

export type Resumo = {
  proventos: number;
  descontos: number;
  encargos: number;
  informativaDedutora: number;
  liquido: number;
  custoTotal: number;
  horasExtrasValor: number;
  horasExtrasHoras: number;
  beneficios: number;
  empregados: number;
};

export function resumir(movs: Movimento[]): Resumo {
  let proventos = 0,
    descontos = 0,
    encargos = 0,
    informativaDedutora = 0,
    horasExtrasValor = 0,
    horasExtrasHoras = 0,
    beneficios = 0;
  const pessoas = new Set<string>();
  for (const m of movs) {
    pessoas.add(`${m.cod_epr}|${m.nome_empregado}`);
    if (m.tipo === "ID") informativaDedutora += m.valor_calculado;
    else if (isEncargo(m)) encargos += m.valor_calculado;
    else if (m.tipo === "P") proventos += m.valor_calculado;
    else if (m.tipo === "D") descontos += m.valor_calculado;
    if (m.familia === "HORAS_EXTRAS" && m.tipo === "P") {
      horasExtrasValor += m.valor_calculado;
      if (m.unidade === "Horas") horasExtrasHoras += m.valor_informado;
    }
    if (m.familia === "BENEFICIO" && m.tipo === "P") beneficios += m.valor_calculado;
  }
  return {
    proventos,
    descontos,
    encargos,
    informativaDedutora,
    liquido: proventos - descontos,
    custoTotal: proventos + encargos,
    horasExtrasValor,
    horasExtrasHoras,
    beneficios,
    empregados: pessoas.size,
  };
}

export function agruparPor(
  movs: Movimento[],
  key: (m: Movimento) => string,
): { nome: string; proventos: number; encargos: number; custo: number; he: number }[] {
  const map = new Map<string, { proventos: number; encargos: number; he: number }>();
  for (const m of movs) {
    const k = key(m) || "Não informado";
    const cur = map.get(k) ?? { proventos: 0, encargos: 0, he: 0 };
    if (isEncargo(m)) cur.encargos += m.valor_calculado;
    else if (m.tipo === "P") cur.proventos += m.valor_calculado;
    if (m.familia === "HORAS_EXTRAS" && m.tipo === "P") cur.he += m.valor_calculado;
    map.set(k, cur);
  }
  return [...map.entries()]
    .map(([nome, v]) => ({ nome, ...v, custo: v.proventos + v.encargos }))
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
