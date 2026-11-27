// Conexão com o MySQL da VPS (banco "folhatech": login, permissões e cópia dos dados). Somente servidor.
// O banco "bethadba" (réplica do Domínio) é lido pela sincronização, com consultas SELECT.
import mysql from "mysql2/promise";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
export type Conn = Pick<mysql.PoolConnection, "query">;

let pool: mysql.Pool | null = null;

export function getPool(): mysql.Pool {
  if (pool) return pool;
  const e = process.env;
  if (!e["MYSQL_HOST"] || !e["MYSQL_DATABASE"] || !e["MYSQL_USER"] || !e["MYSQL_PASSWORD"]) {
    throw new Error("Credenciais do banco MySQL não configuradas");
  }
  pool = mysql.createPool({
    host: e["MYSQL_HOST"],
    port: Number(e["MYSQL_PORT"] || 3306),
    database: e["MYSQL_DATABASE"],
    user: e["MYSQL_USER"],
    password: e["MYSQL_PASSWORD"],
    // TLS ligado (o servidor usa certificado próprio, por isso não validamos a cadeia).
    ssl: { rejectUnauthorized: false },
    charset: "utf8mb4",
    connectionLimit: 5,
    connectTimeout: 20000,
    waitForConnections: true,
    // Datas voltam como texto (AAAA-MM-DD) e decimais como número, no formato que o painel já espera.
    dateStrings: true,
    decimalNumbers: true,
    supportBigNumbers: true,
    bigNumberStrings: false,
    timezone: "Z",
  });
  return pool;
}

/** SELECT: devolve as linhas. Use "?" para parâmetros (listas viram "a, b, c"). */
export async function q(sql: string, params: unknown[] = [], conn: Conn = getPool()): Promise<Row[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Row[];
}

/** INSERT/UPDATE/DELETE: devolve o resultado (affectedRows etc.). */
export async function exec(sql: string, params: unknown[] = [], conn: Conn = getPool()) {
  const [res] = await conn.query(sql, params);
  return res as mysql.ResultSetHeader;
}

/** Executa em transação (commit se terminar, rollback se lançar erro). */
export async function transacao<T>(fn: (c: mysql.PoolConnection) => Promise<T>): Promise<T> {
  const c = await getPool().getConnection();
  try {
    await c.beginTransaction();
    const r = await fn(c);
    await c.commit();
    return r;
  } catch (e) {
    await c.rollback().catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

/** "2026-11-27 12:00:00.000" (UTC, como o MySQL devolve) -> ISO 8601. */
export function iso(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v);
  return /[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(" ", "T") + "Z";
}

/** Data/hora atual no formato que o MySQL aceita (UTC). */
export function agoraUtc(): string {
  return new Date().toISOString().replace("T", " ").replace("Z", "");
}
