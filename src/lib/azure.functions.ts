import { createServerFn } from "@tanstack/react-start";
import { requireAdmin } from "@/lib/auth.middleware";

// Nomes mantidos (a tela de importação já os usa); agora a origem é o banco "bethadba" na VPS.
export const sincronizarAzureAgora = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { sincronizarDominio } = await import("@/lib/dominio-sync.server");
    return sincronizarDominio("manual");
  });

export const obterStatusSincronizacao = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { statusSincronizacao } = await import("@/lib/dominio-sync.server");
    return statusSincronizacao();
  });
