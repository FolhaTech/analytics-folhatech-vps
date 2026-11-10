import { createServerFn } from "@tanstack/react-start";
import { requireAdmin } from "@/lib/auth.middleware";

export const sincronizarAzureAgora = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { sincronizarAzure } = await import("@/lib/azure-sync.server");
    return sincronizarAzure("manual");
  });
