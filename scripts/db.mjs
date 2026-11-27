// Uso:
//   node scripts/db.mjs migrar
//   ADMIN_SENHA=... node scripts/db.mjs admin <email> <nome>
// Le MYSQL_* do ambiente (ou de .env / .env.local na raiz). O banco MYSQL_DATABASE (folhatech) e criado se nao existir.
import mysql from "mysql2/promise";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { scryptSync, randomBytes, randomUUID } from "node:crypto";

for (const f of [".env", ".env.local"]) {
  if (!existsSync(f)) continue;
  for (const l of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(l);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}
const e = process.env;
if (!/^[A-Za-z0-9_]+$/.test(e.MYSQL_DATABASE ?? "")) throw new Error("MYSQL_DATABASE invalido");
const base = {
  host: e.MYSQL_HOST,
  port: Number(e.MYSQL_PORT || 3306),
  user: e.MYSQL_USER,
  password: e.MYSQL_PASSWORD,
  ssl: { rejectUnauthorized: false },
  charset: "utf8mb4",
  multipleStatements: true,
};
const [cmd, email, nome] = process.argv.slice(2);
try {
  if (cmd === "migrar") {
    const c0 = await mysql.createConnection(base);
    await c0.query(`CREATE DATABASE IF NOT EXISTS \`${e.MYSQL_DATABASE}\` CHARACTER SET utf8mb4`);
    await c0.end();
    const c = await mysql.createConnection({ ...base, database: e.MYSQL_DATABASE });
    for (const f of readdirSync("drizzle/mysql").filter((n) => n.endsWith(".sql")).sort()) {
      await c.query(readFileSync(`drizzle/mysql/${f}`, "utf8"));
    }
    const [t] = await c.query("select table_name as n from information_schema.tables where table_schema = database() order by 1");
    console.log("Tabelas em", e.MYSQL_DATABASE + ":", t.map((r) => r.n).join(", "));
    await c.end();
  } else if (cmd === "admin") {
    const senha = e.ADMIN_SENHA;
    if (!email || !senha || senha.length < 8) throw new Error("Informe e-mail e ADMIN_SENHA (min. 8)");
    const c = await mysql.createConnection({ ...base, database: e.MYSQL_DATABASE });
    const salt = randomBytes(16);
    const hash = `scrypt$${salt.toString("hex")}$${scryptSync(senha, salt, 64).toString("hex")}`;
    const mail = email.toLowerCase();
    const [ex] = await c.query("select id from users where lower(email) = ?", [mail]);
    let id;
    if (ex.length) {
      id = ex[0].id;
      await c.query("update users set senha_hash = ?, session_version = session_version + 1 where id = ?", [hash, id]);
    } else {
      id = randomUUID();
      await c.query("insert into users (id, email, nome, senha_hash) values (?, ?, ?, ?)", [id, mail, nome ?? email, hash]);
    }
    await c.query("insert ignore into user_roles (id, user_id, role) values (?, ?, 'admin')", [randomUUID(), id]);
    await c.query("insert ignore into user_company_access (user_id, all_companies, company_codes) values (?, 1, '[]')", [id]);
    console.log("Administrador pronto:", mail);
    await c.end();
  } else {
    throw new Error("Comandos: migrar | admin");
  }
} catch (err) {
  console.error("Erro:", String(err.message).replace(e.MYSQL_PASSWORD ?? "\u0000", "***"));
  process.exitCode = 1;
}
