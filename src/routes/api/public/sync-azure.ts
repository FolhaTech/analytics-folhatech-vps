import { createFileRoute } from "@tanstack/react-router";

// Chamado pelo agendamento periódico. Exige o token AZURE_SYNC_TOKEN (Authorization: Bearer ...).
// Aceita POST e GET (o cron da Vercel chama com GET e envia CRON_SECRET se configurado).
async function tratar(request: Request): Promise<Response> {
  const tokens = [process.env["AZURE_SYNC_TOKEN"], process.env["AZURE_CRON_TOKEN"], process.env["CRON_SECRET"]].filter(
    (t): t is string => !!t,
  );
  const auth = request.headers.get("authorization") ?? "";
  if (!tokens.some((t) => auth === `Bearer ${t}`)) {
    return new Response("Unauthorized", { status: 401 });
  }
  try {
    const { sincronizarAzure } = await import("@/lib/azure-sync.server");
    return Response.json(await sincronizarAzure("agendada"));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "erro" }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/public/sync-azure")({
  server: {
    handlers: {
      POST: ({ request }) => tratar(request),
      GET: ({ request }) => tratar(request),
    },
  },
});
