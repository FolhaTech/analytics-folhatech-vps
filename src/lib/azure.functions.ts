import { createServerFn } from "@tanstack/react-start";
import { requireAdmin } from "@/lib/auth.middleware";

export const sincronizarAzureAgora = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { sincronizarAzure } = await import("@/lib/azure-sync.server");
    return sincronizarAzure("manual");
  });

export const obterStatusSincronizacao = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { statusSincronizacao } = await import("@/lib/azure-sync.server");
    return statusSincronizacao();
  });
