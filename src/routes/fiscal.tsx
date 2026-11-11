import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Lock } from "lucide-react";

export const Route = createFileRoute("/fiscal")({
  head: () => ({
    meta: [
      { title: "Fiscal | Folhatech Analytics" },
      { name: "description", content: "Visão fiscal da folha de pagamento." },
      { property: "og:title", content: "Fiscal | Folhatech Analytics" },
      { property: "og:description", content: "Visão fiscal da folha de pagamento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <AppShell title="Fiscal" subtitle="Visão fiscal da folha">
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-muted">
          <Lock className="size-8 text-muted-foreground" />
        </div>
        <p className="font-display text-lg font-semibold">Acesso não autorizado, contate o administrador.</p>
      </div>
    </AppShell>
  ),
});
