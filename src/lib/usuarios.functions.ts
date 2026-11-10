import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { companyAccessSchema } from "@/lib/company-access";

const ROLES = ["diretoria", "gestor", "rh", "financeiro", "admin"] as const;

export const criarUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Apenas administradores podem incluir usuários");
    if (!data.companyAccess.allCompanies) {
      const { data: companies, error: companyError } = await context.supabase.from("empregados").select("cod_emp").in("cod_emp", data.companyAccess.companyCodes);
      if (companyError) throw companyError;
      const codes = new Set((companies ?? []).map((company) => company.cod_emp));
      if (data.companyAccess.companyCodes.some((code) => !codes.has(code))) throw new Error("Empresa não encontrada");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.senha,
      email_confirm: true,
      user_metadata: { nome: data.nome },
    });
    if (error || !created.user) throw new Error(error?.message ?? "Falha ao criar usuário");
    const id = created.user.id;
    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .upsert({ id, nome: data.nome, email: data.email, departamento: data.departamento || null });
    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(id);
      throw profileError;
    }
    const { error: accessError } = await supabaseAdmin.from("user_company_access").insert({
      user_id: id,
      all_companies: data.companyAccess.allCompanies,
      company_codes: data.companyAccess.allCompanies ? [] : data.companyAccess.companyCodes,
    });
    if (accessError) {
      await supabaseAdmin.auth.admin.deleteUser(id);
      throw accessError;
    }
    if (data.roles.length) {
      const { error: e2 } = await supabaseAdmin
        .from("user_roles")
        .insert(data.roles.map((role) => ({ user_id: id, role })));
      if (e2) {
        await supabaseAdmin.from("user_company_access").delete().eq("user_id", id);
        await supabaseAdmin.auth.admin.deleteUser(id);
        throw new Error(e2.message);
      }
    }
    return { id };
  });

export const alterarSenhaUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), senha: z.string().min(6).max(72) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Apenas administradores podem alterar senhas");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: data.senha });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
