export const TABELAS = ["empregados", "movimentos", "provisoes_13", "provisoes_ferias", "programacao_ferias", "encargos_inss"] as const;
export type TabelaNome = (typeof TABELAS)[number];
