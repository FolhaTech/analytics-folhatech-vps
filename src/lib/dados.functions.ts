import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth } from "@/lib/auth.middleware";
import { TABELAS } from "@/lib/tabelas.shared";

/** Uma página (até 1000 linhas) de uma tabela, já filtrada pela empresa/departamento do usuário. */
export const lerPaginaTabela = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((d) => z.object({ tabela: z.enum(TABELAS), pagina: z.number().int().min(0).max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const { lerPagina } = await import("@/lib/tabelas.server");
    const rows = await lerPagina(data.tabela, data.pagina, context.auth.escopo, context.auth.isAdmin);
    return rows as unknown as Record<string, string | number | boolean | null>[];
  });
