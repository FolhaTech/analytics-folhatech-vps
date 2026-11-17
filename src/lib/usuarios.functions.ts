import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth.middleware";
import { companyAccessSchema } from "@/lib/company-access";

const ROLES = ["diretoria", "gestor", "rh", "financeiro", "admin"] as const;

async function empresasExistem(codes: number[]) {
  const { getSql } = await import("@/lib/db.server");
  const sql = getSql();
  const rows = await sql`select distinct cod_emp from painel.empregados where cod_emp in ${sql(codes)}`;
  if (rows.length !== new Set(codes).size) throw new Error("Empresa não encontrada");
}

export const listarEmpresas = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { getSql } = await import("@/lib/db.server");
    const rows = await getSql()`select e.cod_emp as code,
        (array_agg(regexp_replace(coalesce(e.empresa,'Não informado'), '^\d+\s*-\s*', '') order by e.cod_epr))[1] as name
      from painel.empregados e group by e.cod_emp order by e.cod_emp`;
    return rows as unknown as { code: number; name: string }[];
  });

export const listarUsuarios = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { getSql } = await import("@/lib/db.server");
    const sql = getSql();
    const [users, roles, acc] = await Promise.all([
      sql`select id, nome, email, departamento, created_at from painel.users order by nome`,
      sql`select user_id, role from painel.user_roles`,
      sql`select user_id, all_companies, company_codes from painel.user_company_access`,
    ]);
    return users.map((p) => {
      const a = acc.find((x) => x["user_id"] === p["id"]);
      return {
        id: p["id"] as string,
        nome: p["nome"] as string | null,
        email: p["email"] as string,
        departamento: p["departamento"] as string | null,
        created_at: p["created_at"] as string,
        access: a ? { all_companies: a["all_companies"] as boolean, company_codes: a["company_codes"] as number[] } : undefined,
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
    const { getSql } = await import("@/lib/db.server");
    const { hashSenha } = await import("@/lib/session.server");
    const sql = getSql();
    if (!data.companyAccess.allCompanies) await empresasExistem(data.companyAccess.companyCodes);
    const [dup] = await sql`select 1 from painel.users where lower(email) = ${data.email.toLowerCase()}`;
    if (dup) throw new Error("Já existe um usuário com este e-mail");
    const codes = data.companyAccess.allCompanies ? [] : data.companyAccess.companyCodes;
    const id = await sql.begin(async (tx) => {
      const [u] = await tx`insert into painel.users (email, nome, departamento, senha_hash)
        values (${data.email.toLowerCase()}, ${data.nome}, ${data.departamento || null}, ${hashSenha(data.senha)}) returning id`;
      const uid = u!["id"] as string;
      await tx`insert into painel.user_company_access (user_id, all_companies, company_codes)
        values (${uid}, ${data.companyAccess.allCompanies}, ${tx.array(codes, 23)})`;
      for (const role of data.roles) await tx`insert into painel.user_roles (user_id, role) values (${uid}, ${role})`;
      return uid;
    });
    return { id };
  });

export const alterarSenhaUsuario = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), senha: z.string().min(6).max(72) }).parse(d))
  .handler(async ({ data }) => {
    const { getSql } = await import("@/lib/db.server");
    const { hashSenha } = await import("@/lib/session.server");
    const r = await getSql()`update painel.users set senha_hash = ${hashSenha(data.senha)}, session_version = session_version + 1 where id = ${data.userId} returning id`;
    if (!r.length) throw new Error("Usuário não encontrado");
    return { ok: true };
  });

export const alterarPapel = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), role: z.enum(ROLES), conceder: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { getSql } = await import("@/lib/db.server");
    const sql = getSql();
    if (data.conceder) {
      await sql`insert into painel.user_roles (user_id, role) values (${data.userId}, ${data.role}) on conflict do nothing`;
    } else {
      if (data.role === "admin") {
        const [n] = await sql`select count(*)::int as n from painel.user_roles where role = 'admin' and user_id <> ${data.userId}`;
        if (!n || (n["n"] as number) === 0) throw new Error("Não é possível remover o último administrador");
      }
      await sql`delete from painel.user_roles where user_id = ${data.userId} and role = ${data.role}`;
    }
    return { ok: true };
  });

export const definirAcessoEmpresas = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), access: companyAccessSchema }).parse(d))
  .handler(async ({ data }) => {
    const { getSql } = await import("@/lib/db.server");
    const sql = getSql();
    const [u] = await sql`select 1 from painel.users where id = ${data.userId}`;
    if (!u) throw new Error("Usuário não encontrado");
    if (!data.access.allCompanies) await empresasExistem(data.access.companyCodes);
    const codes = data.access.allCompanies ? [] : data.access.companyCodes;
    await sql`insert into painel.user_company_access (user_id, all_companies, company_codes)
      values (${data.userId}, ${data.access.allCompanies}, ${sql.array(codes, 23)})
      on conflict (user_id) do update set all_companies = excluded.all_companies,
        company_codes = excluded.company_codes, updated_at = now()`;
    return { ok: true };
  });
