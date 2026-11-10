// Conexão com o PostgreSQL da Azure (schema "painel"). Somente servidor.
import postgres from "postgres";

let cliente: postgres.Sql | null = null;

export function getSql(): postgres.Sql {
  if (cliente) return cliente;
  const e = process.env;
  if (!e["AZURE_PG_HOST"] || !e["AZURE_PG_DATABASE"] || !e["AZURE_PG_USER"] || !e["AZURE_PG_PASSWORD"]) {
    throw new Error("Credenciais do banco Azure não configuradas");
  }
  cliente = postgres({
    host: e["AZURE_PG_HOST"],
    port: Number(e["AZURE_PG_PORT"] || 5432),
    database: e["AZURE_PG_DATABASE"],
    username: e["AZURE_PG_USER"],
    password: e["AZURE_PG_PASSWORD"],
    ssl: "require",
    max: 5,
    idle_timeout: 20,
    connect_timeout: 20,
    prepare: false,
    // Datas e valores voltam no mesmo formato que o painel já espera (texto / número).
    types: {
      date: { to: 1082, from: [1082], serialize: (x: unknown) => String(x), parse: (x: string) => x },
      timestamptz: {
        to: 1184,
        from: [1184],
        serialize: (x: unknown) => (x instanceof Date ? x.toISOString() : String(x)),
        parse: (x: string) => new Date(x).toISOString(),
      },
      numeric: { to: 1700, from: [1700], serialize: (x: unknown) => String(x), parse: (x: string) => parseFloat(x) },
    },
  });
  return cliente;
}
