import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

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
  cod_epr: number;
  nome: string;
  vencimento: string | null;
  devido: number;
  inss: number;
  fgts: number;
  um_terco: number;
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

async function fetchAll<T>(table: string, order: string): Promise<T[]> {
  const out: T[] = [];
  const size = 1000;
  type Q = {
    order: (o: string) => Q;
    range: (a: number, b: number) => Promise<{ data: unknown[] | null; error: { message: string } | null }>;
  };
  const sb = supabase as unknown as { from: (t: string) => { select: (s: string) => Q } };
  // Lê páginas em paralelo (4 por vez) em vez de uma após a outra.
  const pagina = async (page: number) => {
    const { data, error } = await sb
      .from(table)
      .select("*")
      .order(order)
      .order("id")
      .range(page * size, page * size + size - 1);
    if (error) throw error;
    return (data ?? []) as T[];
  };
  const lote = 4;
  for (let inicio = 0; inicio < 40; inicio += lote) {
    const pages = await Promise.all(
      Array.from({ length: lote }, (_, i) => pagina(inicio + i)),
    );
    let fim = false;
    for (const rows of pages) {
      out.push(...rows);
      if (rows.length < size) { fim = true; break; }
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

export const isEncargo = (m: Movimento) =>
  m.tipo === "I" || m.rubrica.toUpperCase().includes("EMPREGADOR");

export type Resumo = {
  proventos: number;
  descontos: number;
  encargos: number;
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
    horasExtrasValor = 0,
    horasExtrasHoras = 0,
    beneficios = 0;
  const pessoas = new Set<string>();
  for (const m of movs) {
    pessoas.add(`${m.cod_epr}|${m.nome_empregado}`);
    if (isEncargo(m)) encargos += m.valor_calculado;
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

export function competencias(movs: Movimento[]) {
  return [...new Set(movs.map((m) => m.competencia))].sort();
}

export const ativo = (e: Empregado) => !e.data_demissao;
