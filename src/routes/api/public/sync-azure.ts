import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";

function igual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// Chamado pelo agendamento periódico. Exige o token AZURE_SYNC_TOKEN (Authorization: Bearer ...).
// Somente POST: a sincronização altera dados.
async function tratar(request: Request): Promise<Response> {
  const tokens = [process.env["AZURE_SYNC_TOKEN"], process.env["AZURE_CRON_TOKEN"], process.env["CRON_SECRET"]].filter(
    (t): t is string => !!t,
  );
  const auth = request.headers.get("authorization") ?? "";
  if (!tokens.some((t) => igual(auth, `Bearer ${t}`))) {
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
    },
  },
});
