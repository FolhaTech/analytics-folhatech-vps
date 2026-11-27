import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth.middleware";
import { companyAccessSchema } from "@/lib/company-access";

const ROLES = ["diretoria", "gestor", "rh", "financeiro", "admin"] as const;

function codigos(v: unknown): number[] {
  const l = typeof v === "string" ? (JSON.parse(v) as unknown) : v;
  return Array.isArray(l) ? l.map(Number).filter(Number.isFinite) : [];
}

async function empresasExistem(codes: number[]) {
  const { q } = await import("@/lib/db.server");
  if (!codes.length) return;
  const rows = await q("select distinct cod_emp from empregados where cod_emp in (?)", [codes]);
  if (rows.length !== new Set(codes).size) throw new Error("Empresa não encontrada");
}

export const listarEmpresas = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { q } = await import("@/lib/db.server");
    const rows = await q(`select c.cod_emp as code,
        regexp_replace(coalesce((select e2.empresa from empregados e2 where e2.cod_emp = c.cod_emp
                                 order by e2.cod_epr limit 1), 'Não informado'), '^[0-9]+[[:space:]]*-[[:space:]]*', '') as name
      from (select distinct cod_emp from empregados) c order by c.cod_emp`);
    return rows as unknown as { code: number; name: string }[];
  });

export const listarUsuarios = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { iso, q } = await import("@/lib/db.server");
    const [users, roles, acc] = await Promise.all([
      q("select id, nome, email, departamento, created_at from users order by nome"),
      q("select user_id, role from user_roles"),
      q("select user_id, all_companies, company_codes from user_company_access"),
    ]);
    return users.map((p) => {
      const a = acc.find((x) => x["user_id"] === p["id"]);
      return {
        id: p["id"] as string,
        nome: p["nome"] as string | null,
        email: p["email"] as string,
        departamento: p["departamento"] as string | null,
        created_at: iso(p["created_at"]) as string,
        access: a ? { all_companies: !!a["all_companies"], company_codes: codigos(a["company_codes"]) } : undefined,
        roles: roles.filter((r) => r["user_id"] === p["id"]).map((r) => r["role"] as (typeof ROLES)[number]),
      };
    });
  });

export const criarUsuario = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) =>
    z
      .object({
        nome: z.string().trim().min(1).max(100),
        email: z.string().trim().email().max(255),
        senha: z.string().min(6).max(72),
        departamento: z.string().trim().max(100).optional(),
        roles: z.array(z.enum(ROLES)).max(5),
        companyAccess: companyAccessSchema,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { exec, q, transacao } = await import("@/lib/db.server");
    const { hashSenha } = await import("@/lib/session.server");
    const { randomUUID } = await import("node:crypto");
    if (!data.companyAccess.allCompanies) await empresasExistem(data.companyAccess.companyCodes);
    const [dup] = await q("select 1 from users where lower(email) = ?", [data.email.toLowerCase()]);
    if (dup) throw new Error("Já existe um usuário com este e-mail");
    const codes = data.companyAccess.allCompanies ? [] : data.companyAccess.companyCodes;
    const uid = randomUUID();
    await transacao(async (tx) => {
      await exec(
        "insert into users (id, email, nome, departamento, senha_hash) values (?, ?, ?, ?, ?)",
        [uid, data.email.toLowerCase(), data.nome, data.departamento || null, hashSenha(data.senha)],
        tx,
      );
      await exec(
        "insert into user_company_access (user_id, all_companies, company_codes) values (?, ?, ?)",
        [uid, data.companyAccess.allCompanies ? 1 : 0, JSON.stringify(codes)],
        tx,
      );
      for (const role of data.roles) {
        await exec("insert into user_roles (id, user_id, role) values (?, ?, ?)", [randomUUID(), uid, role], tx);
      }
    });
    return { id: uid };
  });

export const alterarSenhaUsuario = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), senha: z.string().min(6).max(72) }).parse(d))
  .handler(async ({ data }) => {
    const { exec } = await import("@/lib/db.server");
    const { hashSenha } = await import("@/lib/session.server");
    const r = await exec("update users set senha_hash = ?, session_version = session_version + 1 where id = ?", [
      hashSenha(data.senha),
      data.userId,
    ]);
    if (!r.affectedRows) throw new Error("Usuário não encontrado");
    return { ok: true };
  });

export const alterarPapel = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), role: z.enum(ROLES), conceder: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { exec, q } = await import("@/lib/db.server");
    const { randomUUID } = await import("node:crypto");
    if (data.conceder) {
      await exec("insert ignore into user_roles (id, user_id, role) values (?, ?, ?)", [randomUUID(), data.userId, data.role]);
    } else {
      if (data.role === "admin") {
        const [n] = await q("select count(*) as n from user_roles where role = 'admin' and user_id <> ?", [data.userId]);
        if (!n || Number(n["n"]) === 0) throw new Error("Não é possível remover o último administrador");
      }
      await exec("delete from user_roles where user_id = ? and role = ?", [data.userId, data.role]);
    }
    return { ok: true };
  });

export const definirAcessoEmpresas = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), access: companyAccessSchema }).parse(d))
  .handler(async ({ data }) => {
    const { exec, q } = await import("@/lib/db.server");
    const [u] = await q("select 1 from users where id = ?", [data.userId]);
    if (!u) throw new Error("Usuário não encontrado");
    if (!data.access.allCompanies) await empresasExistem(data.access.companyCodes);
    const codes = data.access.allCompanies ? [] : data.access.companyCodes;
    await exec(
      `insert into user_company_access (user_id, all_companies, company_codes) values (?, ?, ?)
       on duplicate key update all_companies = values(all_companies), company_codes = values(company_codes),
         updated_at = UTC_TIMESTAMP(3)`,
      [data.userId, data.access.allCompanies ? 1 : 0, JSON.stringify(codes)],
    );
    return { ok: true };
  });
