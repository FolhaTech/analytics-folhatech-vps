// Valores injetados pelo Vite no build (ver vite.config.ts).
declare const __APP_VERSION__: string;
declare const __APP_COMMIT__: string;
declare const __APP_BUILD_DATE__: string;

export const VERSAO = __APP_VERSION__;
export const COMMIT = __APP_COMMIT__;
export const DATA_BUILD = __APP_BUILD_DATE__;

/** Ex.: "v1.0.0 · a1b2c3d" */
export const VERSAO_CURTA = COMMIT ? `v${VERSAO} · ${COMMIT}` : `v${VERSAO}`;

/** Texto completo para tooltip, com a data do build no fuso de Brasília. */
export const VERSAO_DETALHE = `Versão ${VERSAO}${COMMIT ? ` (commit ${COMMIT})` : ""} — build de ${new Date(
  DATA_BUILD,
).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}`;
