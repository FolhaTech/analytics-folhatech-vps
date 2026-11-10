import { createMiddleware } from "@tanstack/react-start";

/** Exige usuário logado (cookie de sessão) e entrega o contexto com papéis e escopo. */
export const requireAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { carregarContexto } = await import("@/lib/session.server");
  const ctx = await carregarContexto();
  if (!ctx) throw new Error("Não autenticado");
  return next({ context: { auth: ctx } });
});

/** Exige usuário administrador. */
export const requireAdmin = createMiddleware({ type: "function" })
  .middleware([requireAuth])
  .server(async ({ next, context }) => {
    if (!context.auth.isAdmin) throw new Error("Apenas administradores podem executar esta ação");
    return next();
  });
