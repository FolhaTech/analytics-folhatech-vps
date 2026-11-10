import * as XLSX from "xlsx";

export type MovimentoImport = {
  competencia: string;
  cod_epr: number;
  nome_empregado: string;
  codigo_rubrica: number | null;
  rubrica: string;
  tipo: string;
  familia: string;
  unidade: string | null;
  valor_calculado: number;
  valor_informado: number;
};

export type EmpregadoImport = {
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
  empresa: string | null;
};

export type Provisao13Import = {
  competencia: string;
  cod_epr: number;
  nome: string;
  admissao: string | null;
  avos: string | null;
  valor: number;
  vantagens: number;
  decimo_salario: number;
  devido: number;
  do_mes: number;
  inss: number;
  fgts: number;
  pis: number;
};

export type ProvisaoFeriasImport = {
  competencia: string;
  cod_epr: number;
  nome: string;
  vencimento: string | null;
  dias_vencidos: number;
  dias_proporcionais: number;
  faltas: number;
  ferias: number;
  vantagens: number;
  um_terco: number;
  devido: number;
  do_mes: number;
  inss: number;
  fgts: number;
  pis: number;
};

export type ProgramacaoFeriasImport = {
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
  dias_afast: number;
  dias_faltas: number;
};

export type TipoPlanilha =
  | "movimentos"
  | "empregados"
  | "provisoes_13"
  | "provisoes_ferias"
  | "programacao_ferias";

export const TIPO_LABEL: Record<TipoPlanilha, string> = {
  movimentos: "Movimentos da folha",
  empregados: "Cadastro de empregados",
  provisoes_13: "Provisão de 13º salário",
  provisoes_ferias: "Provisão de férias",
  programacao_ferias: "Programação de férias",
};

export function classificarFamilia(rubrica: string, tipo: string): string {
  const r = rubrica.toUpperCase();
  if (r.includes("EMPREGADOR") || r.includes("FGTS") || r.includes("PATRONAL")) return "ENCARGO";
  if (r.includes("HORA") && (r.includes("EXTRA") || r.includes("REFLEXO"))) return "HORAS_EXTRAS";
  if (r.includes("EXTRAS")) return "HORAS_EXTRAS";
  if (r.includes("FERIAS") || r.includes("FÉRIAS")) return "FERIAS";
  if (r.includes("13") || r.includes("DECIMO") || r.includes("DÉCIMO")) return "DECIMO_TERCEIRO";
  if (r.includes("RESCIS") || r.includes("AVISO PREVIO") || r.includes("AVISO PRÉVIO"))
    return "RESCISAO";
  if (
    r.includes("TICKET") ||
    r.includes("VALE") ||
    r.includes("CESTA") ||
    r.includes("PLANO") ||
    r.includes("ALIMENT") ||
    r.includes("TRANSPORTE") ||
    r.includes("ODONTO") ||
    r.includes("SAUDE") ||
    r.includes("SAÚDE")
  )
    return "BENEFICIO";
  if (r.includes("FALTA") || r.includes("ATRASO") || r.includes("AFASTAMENTO")) return "FALTAS";
  if (r.includes("SALARIO") || r.includes("SALÁRIO") || r.includes("ORDENADO")) return "SALARIO";
  if (tipo === "D") return "DESCONTO";
  if (tipo === "P") return "SALARIO";
  return "OUTROS";
}

export const toNumber = (v: unknown): number => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string") {
    const s = v.trim().replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, "");
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
};

export const txt = (v: unknown): string | null => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};

/** Aceita serial do Excel, dd/mm/aaaa e aaaa-mm-dd. Retorna ISO (aaaa-mm-dd). */
export const toDate = (v: unknown): string | null => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number" && Number.isFinite(v) && v > 1000) {
    const d = XLSX.SSF.parse_date_code(v);
    if (!d) return null;
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.y}-${p(d.m)}-${p(d.d)}`;
  }
  const s = String(v).trim();
  let m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const n = Number(s);
  if (Number.isFinite(n) && n > 1000) return toDate(n);
  return null;
};

const competenciaDe = (ref: unknown): string | null => {
  const s = String(ref ?? "").trim();
  const m = /^(\d{2})\/(\d{4})$/.exec(s);
  if (m) return `${m[2]}-${m[1]}-01`;
  return null;
};

function sheetRows(buffer: ArrayBuffer): { obj: Record<string, unknown>[]; matrix: unknown[][] } {
  const wb = XLSX.read(buffer, { type: "array" });
  const name = wb.SheetNames[0];
  const sheet = name ? wb.Sheets[name] : undefined;
  if (!sheet) return { obj: [], matrix: [] };
  return {
    obj: XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" }),
    matrix: XLSX.utils.sheet_to_json<unknown[]>(sheet, { defval: "", header: 1 }),
  };
}

/** Detecta o tipo da planilha pelos cabeçalhos e pelo nome do arquivo. */
export function detectarTipo(buffer: ArrayBuffer, fileName = ""): TipoPlanilha | null {
  const { matrix } = sheetRows(buffer);
  const head = (matrix[0] ?? []).map((c) => String(c ?? "").toLowerCase().trim());
  const has = (s: string) => head.some((h) => h.includes(s));
  if (has("empregados") && has("valor calculado")) return "movimentos";
  if (has("colaborador") && has("rubrica")) return "movimentos";
  if (has("cód emp") || (has("cód epr") && has("descrição cargo"))) return "empregados";
  if (has("13ºsalário") || (has("comp") && has("devido") && has("valor"))) return "provisoes_13";
  if (has("dias direito") || (has("código") && has("gozados"))) return "programacao_ferias";
  if (has("férias") && has("devido")) return "provisoes_ferias";

  const f = fileName.toLowerCase();
  if (f.includes("moviment")) return "movimentos";
  if (f.includes("empregado")) return "empregados";
  if (f.includes("terceiro") || f.includes("13")) return "provisoes_13";
  if (f.includes("programa")) return "programacao_ferias";
  if (f.includes("f") && f.includes("rias")) return "provisoes_ferias";
  return null;
}

const normKey = (k: string) =>
  k
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const competenciaFlex = (ref: unknown): string | null => {
  if (ref === null || ref === undefined || ref === "") return null;
  if (typeof ref === "number") {
    const iso = toDate(ref);
    return iso ? `${iso.slice(0, 7)}-01` : null;
  }
  const s = String(ref).trim();
  let m = /^(\d{1,2})[/-](\d{4})$/.exec(s);
  if (m) return `${m[2]}-${m[1]!.padStart(2, "0")}-01`;
  m = /^(\d{4})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2]!.padStart(2, "0")}-01`;
  m = /^\d{1,2}\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return `${m[2]}-${m[1]!.padStart(2, "0")}-01`;
  return competenciaDe(s);
};

export function parseMovimentos(
  buffer: ArrayBuffer,
  competenciaPadrao?: string,
): {
  linhas: MovimentoImport[];
  erros: string[];
} {
  const { obj: raw } = sheetRows(buffer);
  const linhas: MovimentoImport[] = [];
  const erros: string[] = [];

  raw.forEach((orig, i) => {
    const row: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(orig)) row[normKey(k)] = v;
    const g = (...ks: string[]) => {
      for (const k of ks) {
        const v = row[k];
        if (v !== undefined && v !== "") return v;
      }
      return "";
    };

    const empregado = String(g("empregados", "colaborador", "empregado", "funcionario")).trim();
    let cod = NaN;
    let nome = empregado;
    const m = /^(\d+)\s*-\s*(.*)$/.exec(empregado);
    if (m) {
      cod = Number(m[1]);
      nome = m[2]!.trim();
    } else {
      cod = Number(g("cod nome", "cod epr", "cod. epr", "codigo empregado", "cod empregado"));
    }
    const competencia =
      competenciaFlex(g("referencia", "competencia", "comp")) ?? competenciaPadrao ?? null;
    const rubrica = String(g("rubrica", "nome", "descricao", "evento")).trim();

    if (!empregado && !rubrica) return; // linha vazia/total
    if (!empregado || !rubrica || !competencia || !Number.isFinite(cod)) {
      erros.push(`Linha ${i + 2}: dados incompletos (empregado, rubrica ou referência).`);
      return;
    }

    const tipo = String(g("tipo") || "P").trim().toUpperCase().slice(0, 1);
    linhas.push({
      competencia,
      cod_epr: cod,
      nome_empregado: nome,
      codigo_rubrica: Number(g("codigo", "cod rubrica")) || null,
      rubrica,
      tipo,
      familia: classificarFamilia(rubrica, tipo),
      unidade: String(g("unidade")).trim() || null,
      valor_calculado: toNumber(g("valor calculado", "valor")),
      valor_informado: toNumber(g("valor informado", "ref", "quantidade")),
    });
  });

  return { linhas, erros };
}

export function parseEmpregados(buffer: ArrayBuffer): {
  linhas: EmpregadoImport[];
  erros: string[];
} {
  const { obj: rows } = sheetRows(buffer);
  const linhas: EmpregadoImport[] = [];
  const erros: string[] = [];

  rows.forEach((row, i) => {
    const cod_emp = Number(row["Cód Emp"]);
    const cod_epr = Number(row["Cód Epr"]);
    const nome = String(row["Nome"] ?? "").trim();
    if (!Number.isFinite(cod_emp) || !Number.isFinite(cod_epr) || !nome) {
      erros.push(`Linha ${i + 2}: código da empresa, do empregado ou nome ausente.`);
      return;
    }
    // empresa: colunas Q (Cód Serviço) e R (Descrição Serviço) -> "código - descrição"
    const codEmpresa = txt(row["Cód Serviço"]);
    const descEmpresa = txt(row["Descrição Serviço"]);
    const empresa = descEmpresa
      ? codEmpresa
        ? `${codEmpresa} - ${descEmpresa}`
        : descEmpresa
      : null;
    linhas.push({
      cod_emp,
      cod_epr,
      nome,
      cpf: txt(row["CPF"]),
      admissao: toDate(row["Admissão"]),
      data_demissao: toDate(row["Data Demissão"]),
      motivo_demissao: txt(row["Motivo Demissão"]),
      situacao: txt(row["Situação"]),
      salario: toNumber(row["Salário"]) || null,
      categoria: txt(row["Categoria"]),
      cargo: txt(row["Descrição cargo"]),
      cbo: txt(row["CBO"]),
      funcao: txt(row["Descrição Função"]),
      departamento: txt(row["Descrição Dpto"]),
      sindicato: txt(row["Sindicato"]),
      tipo_empregado: txt(row["Tipo Empregado"]),
      sexo: txt(row["Sexo"]),
      data_nascimento: toDate(row["Data nascimento"]),
      cidade: txt(row["Cidade"]),
      uf: txt(row["UF End"]),
      grau_instrucao: txt(row["Grau instrução"]),
      pis: txt(row["PIS"]),
      rg: txt(row["RG"]),
      endereco: txt(row["Endereço"]),
      numero: txt(row["Numero"] ?? row["Número"]),
      bairro: txt(row["Bairro"]),
      cep: txt(row["Cep"] ?? row["CEP"]),
      telefone: txt(row["Telefone"]),
      celular: txt(row["Celular"]),
      email: txt(row["Email"] ?? row["E-mail"]),
      estado_civil: txt(row["Estado Civil"]),
      raca_cor: txt(row["Raça/Cor"]),
      empresa,
    });
  });

  return { linhas, erros };
}

export function parseProvisao13(
  buffer: ArrayBuffer,
  competencia: string,
): { linhas: Provisao13Import[]; erros: string[] } {
  const { matrix } = sheetRows(buffer);
  const linhas: Provisao13Import[] = [];
  const erros: string[] = [];

  matrix.slice(1).forEach((r, i) => {
    const cod = Number(r[0]);
    const nome = String(r[1] ?? "").trim();
    if (!Number.isFinite(cod) || !nome) {
      if (String(r[0] ?? "").trim() || nome) erros.push(`Linha ${i + 2}: código ou nome inválido.`);
      return;
    }
    linhas.push({
      competencia,
      cod_epr: cod,
      nome,
      admissao: toDate(r[2]),
      avos: txt(r[3]),
      valor: toNumber(r[4]),
      vantagens: toNumber(r[5]),
      decimo_salario: toNumber(r[6]),
      devido: toNumber(r[7]),
      do_mes: toNumber(r[8]),
      inss: toNumber(r[9]),
      fgts: toNumber(r[10]),
      pis: toNumber(r[11]),
    });
  });

  return { linhas, erros };
}

export function parseProvisaoFerias(
  buffer: ArrayBuffer,
  competencia: string,
): { linhas: ProvisaoFeriasImport[]; erros: string[] } {
  const { matrix } = sheetRows(buffer);
  const linhas: ProvisaoFeriasImport[] = [];
  const erros: string[] = [];

  matrix.slice(1).forEach((r, i) => {
    const cod = Number(r[0]);
    const nome = String(r[1] ?? "").trim();
    if (!Number.isFinite(cod) || !nome) {
      if (String(r[0] ?? "").trim() || nome) erros.push(`Linha ${i + 2}: código ou nome inválido.`);
      return;
    }
    linhas.push({
      competencia,
      cod_epr: cod,
      nome,
      vencimento: toDate(r[2]),
      dias_vencidos: toNumber(r[3]),
      dias_proporcionais: toNumber(r[4]),
      faltas: toNumber(r[5]),
      ferias: toNumber(r[6]),
      vantagens: toNumber(r[7]),
      um_terco: toNumber(r[8]),
      devido: toNumber(r[9]),
      do_mes: toNumber(r[10]),
      inss: toNumber(r[11]),
      fgts: toNumber(r[12]),
      pis: toNumber(r[13]),
    });
  });

  return { linhas, erros };
}

export function parseProgramacaoFerias(buffer: ArrayBuffer): {
  linhas: ProgramacaoFeriasImport[];
  erros: string[];
} {
  const { matrix } = sheetRows(buffer);
  const linhas: ProgramacaoFeriasImport[] = [];
  const erros: string[] = [];

  matrix.slice(1).forEach((r, i) => {
    const cod = Number(r[0]);
    const nome = String(r[1] ?? "").trim();
    if (!Number.isFinite(cod) || !nome) {
      if (String(r[0] ?? "").trim() || nome) erros.push(`Linha ${i + 2}: código ou nome inválido.`);
      return;
    }
    linhas.push({
      cod_epr: cod,
      nome,
      admissao: toDate(r[2]),
      vencimento: toDate(r[3]),
      vencidas: toNumber(r[4]),
      avos: txt(r[5]),
      inicio: toDate(r[6]),
      fim: toDate(r[7]),
      dias_direito: toNumber(r[8]),
      gozados: toNumber(r[9]),
      restante: toNumber(r[10]),
      limite: toDate(r[11]),
      dias_afast: toNumber(r[12]),
      dias_faltas: toNumber(r[13]),
    });
  });

  return { linhas, erros };
}

export type ParseResult = {
  tipo: TipoPlanilha;
  linhas: Record<string, unknown>[];
  erros: string[];
};

export function parsePlanilha(
  buffer: ArrayBuffer,
  fileName: string,
  competencia: string,
  tipoForcado?: TipoPlanilha | null,
): ParseResult | null {
  const tipo = tipoForcado ?? detectarTipo(buffer, fileName);
  if (!tipo) return null;
  switch (tipo) {
    case "movimentos":
      return { tipo, ...parseMovimentos(buffer, competencia) };
    case "empregados":
      return { tipo, ...parseEmpregados(buffer) };
    case "provisoes_13":
      return { tipo, ...parseProvisao13(buffer, competencia) };
    case "provisoes_ferias":
      return { tipo, ...parseProvisaoFerias(buffer, competencia) };
    case "programacao_ferias":
      return { tipo, ...parseProgramacaoFerias(buffer) };
  }
}
