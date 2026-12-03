import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import {
  BarChart3,
  Users,
  LayoutGrid,
  Bell,
  Calculator,
  IdCard,
  Upload,
  Shield,
  LogOut,
  Loader2,
  BookOpen,
  Receipt,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { sair } from "@/lib/auth.functions";
import { useProfile, useRoles, useSession } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Marca } from "@/components/Marca";
import { AlterarSenhaDialog } from "@/components/AlterarSenhaDialog";
import { Versao } from "@/components/Versao";

const NAV: { to: string; label: string; icon: typeof BarChart3; adminOnly?: boolean }[] = [
  { to: "/", label: "Estratégico", icon: BarChart3 },
  { to: "/tatico", label: "Tático", icon: LayoutGrid },
  { to: "/operacional", label: "Operacional", icon: Users },
  { to: "/conferencia", label: "Conferência", icon: Receipt },
  { to: "/alertas", label: "Alertas", icon: Bell },
  { to: "/simulador", label: "Simulador", icon: Calculator },
  { to: "/importar", label: "Importar", icon: Upload, adminOnly: true },
  { to: "/rh", label: "RH", icon: Users },
  { to: "/contabil", label: "Contábil", icon: BookOpen },
  { to: "/fiscal", label: "Fiscal", icon: Receipt },
  { to: "/colaborador", label: "Colaborador", icon: IdCard },
  { to: "/usuarios", label: "Usuários", icon: Shield, adminOnly: true },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { session, loading, user } = useSession();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: roles = [], isLoading: loadingRoles } = useRoles(user?.id);
  const { data: profile } = useProfile(user?.id);
  const isAdmin = roles.includes("admin");
  const navItens = NAV.filter((i) => !i.adminOnly || isAdmin);

  useEffect(() => {
    if (!loading && !session) navigate({ to: "/auth" });
  }, [loading, session, navigate]);

  if (loading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  const semPapel = !loadingRoles && roles.length === 0;

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="px-5 py-6">
          <p className="font-display text-lg font-semibold text-sidebar-foreground">
            <Marca />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Gestão de pessoal</p>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3">
          {navItens.map((item) => {
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                )}
              >
                <item.icon className="size-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border px-4 py-4">
          <p className="truncate text-sm text-sidebar-foreground">
            {profile?.nome ?? user?.email}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {roles.length ? roles.join(", ") : "sem papel definido"}
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="mt-3 w-full justify-start px-2 text-muted-foreground"
            onClick={async () => {
              await sair();
              qc.clear();
              navigate({ to: "/auth" });
            }}
          >
            <LogOut className="size-4" /> Sair
          </Button>
          <AlterarSenhaDialog />
          <Versao className="mt-3 px-2" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border px-6 py-5">
          <div>
            <h1 className="font-display text-2xl font-semibold">{title}</h1>
            {subtitle ? (
              <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
            ) : null}
            <Versao className="mt-1 md:hidden" />
          </div>
          <div className="flex items-center gap-2">
            {actions}
            <ThemeToggle />
          </div>
        </header>

        <nav className="flex gap-1 overflow-x-auto border-b border-border px-3 py-2 md:hidden">
          {navItens.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "whitespace-nowrap rounded-md px-3 py-1.5 text-xs",
                pathname === item.to
                  ? "bg-secondary text-secondary-foreground"
                  : "text-muted-foreground",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <main className="min-w-0 flex-1 p-6">
          {semPapel ? (
            <div className="rounded-lg border border-warning/40 bg-warning/10 p-6">
              <h2 className="font-display text-lg font-semibold text-warning">
                Acesso pendente de liberação
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Sua conta foi criada, mas ainda não tem um papel atribuído. Peça a um
                administrador para liberar seu acesso na tela de Usuários.
              </p>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
