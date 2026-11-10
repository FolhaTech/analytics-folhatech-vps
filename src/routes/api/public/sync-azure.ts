import { createFileRoute } from "@tanstack/react-router";

// Chamado pelo agendamento periódico. Exige o token AZURE_SYNC_TOKEN.
export const Route = createFileRoute("/api/public/sync-azure")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const envTokens = [process.env["AZURE_SYNC_TOKEN"], process.env["AZURE_CRON_TOKEN"]].filter(
          (t): t is string => !!t,
        );
        const auth = request.headers.get("authorization") ?? "";
        // Token também pode vir do banco (usado pelo agendamento automático).
        let dbToken: string | null = null;
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data } = await (supabaseAdmin as any)
            .schema("public")
            .from("azure_sync_config")
            .select("token")
            .eq("id", true)
            .maybeSingle();
          dbToken = (data as { token?: string } | null)?.token ?? null;
        } catch {
          dbToken = null;
        }
        if (!envTokens.some((t) => auth === `Bearer ${t}`) && !(dbToken && auth === `Bearer ${dbToken}`)) {
          return new Response("Unauthorized", { status: 401 });
        }
        try {
          const { sincronizarAzure } = await import("@/lib/azure-sync.server");
          const r = await sincronizarAzure("agendada");
          return Response.json(r);
        } catch (e) {
          return Response.json({ error: e instanceof Error ? e.message : "erro" }, { status: 500 });
        }
      },
    },
  },
});
