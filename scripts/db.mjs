// Uso:
//   node scripts/db.mjs migrar
//   ADMIN_SENHA=... node scripts/db.mjs admin <email> <nome>
// Le AZURE_PG_* do ambiente (ou de .env / .env.local na raiz).
import postgres from "postgres";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { scryptSync, randomBytes } from "node:crypto";

for (const f of [".env", ".env.local"]) {
  if (!existsSync(f)) continue;
  for (const l of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(l);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}
const e = process.env;
const sql = postgres({
  host: e.AZURE_PG_HOST,
  port: Number(e.AZURE_PG_PORT || 5432),
  database: e.AZURE_PG_DATABASE,
  username: e.AZURE_PG_USER,
  password: e.AZURE_PG_PASSWORD,
  ssl: "require",
  max: 1,
  prepare: false,
});
try {
  const [cmd, email, nome] = process.argv.slice(2);
  if (cmd === "migrar") {
    for (const f of readdirSync("drizzle/azure").filter((n) => n.endsWith(".sql")).sort()) await sql.file(`drizzle/azure/${f}`);
    const t = await sql`select table_name from information_schema.tables where table_schema='painel' order by 1`;
    console.log("Tabelas no schema painel:", t.map((r) => r.table_name).join(", "));
  } else if (cmd === "admin") {
    const senha = e.ADMIN_SENHA;
    if (!email || !senha || senha.length < 8) throw new Error("Informe e-mail e ADMIN_SENHA (min. 8)");
    const salt = randomBytes(16);
    const hash = `scrypt$${salt.toString("hex")}$${scryptSync(senha, salt, 64).toString("hex")}`;
    const [u] = await sql`insert into painel.users (email, nome, senha_hash)
      values (${email.toLowerCase()}, ${nome ?? email}, ${hash})
      on conflict ((lower(email))) do update set senha_hash = excluded.senha_hash returning id`;
    await sql`insert into painel.user_roles (user_id, role) values (${u.id}, 'admin') on conflict do nothing`;
    await sql`insert into painel.user_company_access (user_id, all_companies) values (${u.id}, true) on conflict (user_id) do nothing`;
    console.log("Administrador pronto:", email.toLowerCase());
  } else {
    throw new Error("Comandos: migrar | admin");
  }
} finally {
  await sql.end();
}
