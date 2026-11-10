import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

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
    const { getSql } = await import("@/lib/db.server");
    const { conferirSenha, criarSessao } = await import("@/lib/session.server");
    const [u] = await getSql()`select id, senha_hash from painel.users where lower(email) = ${data.email.toLowerCase()}`;
    const ok = conferirSenha(data.senha, u?.["senha_hash"] as string | undefined);
    if (!u || !ok) {
      await new Promise((r) => setTimeout(r, 600));
      throw new Error("E-mail ou senha inválidos");
    }
    criarSessao(u["id"] as string);
    return { ok: true };
  });

export const sair = createServerFn({ method: "POST" }).handler(async () => {
  const { limparSessao } = await import("@/lib/session.server");
  limparSessao();
  return { ok: true };
});
