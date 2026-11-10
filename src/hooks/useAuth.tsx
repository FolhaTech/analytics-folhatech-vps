import { useQuery } from "@tanstack/react-query";
import { obterEu } from "@/lib/auth.functions";

export type AppRole = "diretoria" | "gestor" | "rh" | "financeiro" | "admin";

const useEu = () =>
  useQuery({
    queryKey: ["me"],
    queryFn: () => obterEu(),
    staleTime: 60_000,
  });

/** Sessão atual: `session` é verdadeiro quando há usuário logado. */
export function useSession() {
  const { data, isLoading } = useEu();
  return { session: data ? { user: data.user } : null, loading: isLoading, user: data?.user ?? null };
}

export function useRoles(userId?: string) {
  const q = useEu();
  return { ...q, data: userId ? ((q.data?.roles ?? []) as AppRole[]) : undefined };
}

export function useProfile(userId?: string) {
  const q = useEu();
  return { ...q, data: userId ? (q.data?.profile ?? null) : undefined };
}

export const podeGerenciar = (roles: AppRole[]) =>
  roles.includes("rh") || roles.includes("admin");
export const vePainelEstrategico = (roles: AppRole[]) =>
  roles.some((r) => ["diretoria", "rh", "financeiro", "admin"].includes(r));
