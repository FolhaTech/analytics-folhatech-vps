import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { entrar } from "@/lib/auth.functions";
import { useSession } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/ThemeToggle";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar | Folhatech Analytics" },
      {
        name: "description",
        content:
          "Acesse o painel de análise da folha de pagamento: custos, provisões, férias e alertas.",
      },
      { property: "og:title", content: "Entrar | Folhatech Analytics" },
      {
        property: "og:description",
        content: "Acesso restrito ao painel de análise da folha de pagamento.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { session } = useSession();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (session) navigate({ to: "/" });
  }, [session, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await entrar({ data: { email, senha } });
      qc.clear();
      navigate({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível entrar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between border-r border-border bg-sidebar p-12 lg:flex">
        <div className="w-fit rounded-2xl bg-white p-4 shadow-sm">
          <img src="/logo-folhatech.png" alt="Folhatech - Tecnologia em folha de pagamento" className="h-40 w-auto" />
        </div>
        <div>
          <h2 className="font-display text-4xl font-semibold leading-tight">
            A folha de pagamento em três níveis de decisão.
          </h2>
          <p className="mt-4 max-w-md text-sm text-muted-foreground">
            Custo total de pessoal, provisões de férias e 13º, horas extras por
            departamento, conferência de rubricas e simulação de reajustes — tudo a
            partir das planilhas mensais.
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Acesso controlado por perfil: diretoria, gestor, RH, financeiro.
        </p>
      </div>

      <div className="relative flex items-center justify-center p-6">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-sm">
          <img src="/logo-folhatech.png" alt="Folhatech" className="mb-6 h-28 w-auto rounded-xl bg-white p-2 lg:hidden" />
          <h1 className="font-display text-2xl font-semibold">
            Entrar
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Use seu e-mail corporativo.
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4">
                        <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="senha">Senha</Label>
              <Input
                id="senha"
                type="password"
                value={senha}
                minLength={6}
                onChange={(e) => setSenha(e.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              Entrar
            </Button>
          </form>
          <p className="mt-6 text-center text-xs text-muted-foreground">
            O acesso é criado pelo administrador na aba Usuários.
          </p>
        </div>
      </div>
    </div>
  );
}
