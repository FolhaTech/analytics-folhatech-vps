import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth } from "@/lib/auth.middleware";

export type Eu = {
  user: { id: string; email: string };
  roles: ("diretoria" | "gestor" | "rh" | "financeiro" | "admin")[];
  profile: { id: string; nome: string | null; email: string; departamento: string | null; created_at: string };
};

/** Usuário logado (ou null). */
export const obterEu = createServerFn({ method: "GET" }).handler(async (): Promise<Eu | null> => {
  const { carregarContexto } = await import("@/lib/session.server");
  const c = await carregarContexto();
  if (!c) return null;
  return {
    user: { id: c.userId, email: c.email },
    roles: c.roles,
    profile: { id: c.userId, nome: c.nome, email: c.email, departamento: c.departamento, created_at: c.createdAt },
  };
});

export const entrar = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().trim().email().max(255), senha: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const { exec, q } = await import("@/lib/db.server");
    const { checarBloqueioLogin, conferirSenha, criarSessao, limparFalhasLogin, registrarFalhaLogin } = await import(
      "@/lib/session.server"
    );
    const { getRequestIP } = await import("@tanstack/react-start/server");
    const email = data.email.toLowerCase();
    const ip = getRequestIP({ xForwardedFor: true });
    const chaves = [`email:${email}`, ...(ip ? [`ip:${ip}`] : [])];
    await checarBloqueioLogin(chaves);
    const [u] = await q("select id, senha_hash, session_version from users where lower(email) = ?", [email]);
    const ok = conferirSenha(data.senha, u?.["senha_hash"] as string | undefined);
    if (!u || !ok) {
      await registrarFalhaLogin(chaves);
      await new Promise((r) => setTimeout(r, 600));
      throw new Error("E-mail ou senha inválidos");
    }
    await limparFalhasLogin([`email:${email}`]);
    criarSessao(u["id"] as string, u["session_version"] as number);
    return { ok: true };
  });

export const sair = createServerFn({ method: "POST" }).handler(async () => {
  const { limparSessao } = await import("@/lib/session.server");
  limparSessao();
  return { ok: true };
});

/** Troca a senha do próprio usuário (exige a senha atual). */
export const alterarMinhaSenha = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) => z.object({ atual: z.string().min(1).max(200), nova: z.string().min(8).max(72) }).parse(d))
  .handler(async ({ data, context }) => {
    const { exec, q } = await import("@/lib/db.server");
    const { conferirSenha, criarSessao, hashSenha } = await import("@/lib/session.server");
    const [u] = await q("select senha_hash from users where id = ?", [context.auth.userId]);
    if (!conferirSenha(data.atual, u?.["senha_hash"] as string | undefined)) {
      await new Promise((r) => setTimeout(r, 600));
      throw new Error("Senha atual incorreta");
    }
    if (data.atual === data.nova) throw new Error("A nova senha deve ser diferente da atual");
    // Invalida as outras sessões e mantém esta ativa com a nova versão.
    await exec("update users set senha_hash = ?, session_version = session_version + 1 where id = ?", [
      hashSenha(data.nova),
      context.auth.userId,
    ]);
    const [novo] = await q("select session_version from users where id = ?", [context.auth.userId]);
    criarSessao(context.auth.userId, novo?.["session_version"] as number);
    return { ok: true };
  });
