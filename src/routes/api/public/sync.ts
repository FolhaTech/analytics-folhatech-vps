import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";

function igual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// Chamado pelo agendamento periódico. Exige o token SYNC_TOKEN (Authorization: Bearer ...).
// Somente POST: a sincronização altera dados.
async function tratar(request: Request): Promise<Response> {
  const tokens = [process.env["SYNC_TOKEN"], process.env["CRON_SECRET"]].filter((t): t is string => !!t);
  const auth = request.headers.get("authorization") ?? "";
  if (!tokens.some((t) => igual(auth, `Bearer ${t}`))) {
    return new Response("Unauthorized", { status: 401 });
  }
  try {
    const { sincronizarDominio } = await import("@/lib/dominio-sync.server");
    return Response.json(await sincronizarDominio("agendada"));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "erro";
    return Response.json({ error: msg }, { status: msg.startsWith("Há uma carga") ? 423 : 500 });
  }
}

export const Route = createFileRoute("/api/public/sync")({
  server: {
    handlers: {
      POST: ({ request }) => tratar(request),
    },
  },
});
