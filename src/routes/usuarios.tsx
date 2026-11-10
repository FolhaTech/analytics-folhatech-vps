import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Panel } from "@/components/Kpi";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useRoles, useSession, type AppRole } from "@/hooks/useAuth";
import { dateBR } from "@/lib/format";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Input } from "@/components/ui/input";
import { criarUsuario, alterarSenhaUsuario } from "@/lib/usuarios.functions";
import { CompanyAccessSelector } from "@/components/CompanyAccessSelector";
import { companyAccessSchema, type CompanyAccess } from "@/lib/company-access";
import { useEmpregados } from "@/lib/folha";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export const Route = createFileRoute("/usuarios")({
  head: () => ({
    meta: [
      { title: "Usuários e Acessos | Folha Analytics" },
      {
        name: "description",
        content:
          "Gerencie perfis e papéis de acesso ao painel da folha: diretoria, gestor, RH, financeiro.",
      },
      { property: "og:title", content: "Usuários e Acessos | Folha Analytics" },
      {
        property: "og:description",
        content: "Controle de papéis e permissões do painel da folha de pagamento.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Usuarios,
});

const PAPEIS: AppRole[] = ["diretoria", "gestor", "rh", "financeiro", "admin"];

function Usuarios() {
  const { user } = useSession();
  const { data: roles = [] } = useRoles(user?.id);
  const qc = useQueryClient();
  const admin = roles.includes("admin");
  const { data: empresas = [] } = useQuery({
    queryKey: ["empresas-opcoes"],
    enabled: admin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("listar_empresas");
      if (error) throw error;
      return (data ?? []) as { code: number; name: string }[];
    },
  });
  const [acessoNovo, setAcessoNovo] = useState<CompanyAccess>({ allCompanies: false, companyCodes: [] });
  const [editando, setEditando] = useState<{ id: string; nome: string; access: CompanyAccess } | null>(null);
  const [salvandoAcesso, setSalvandoAcesso] = useState(false);

  const { data: pessoas = [] } = useQuery({
    queryKey: ["usuarios"],
    enabled: admin,
    queryFn: async () => {
      const [{ data: profiles, error: e1 }, { data: userRoles, error: e2 }, { data: accesses, error: e3 }] =
        await Promise.all([
          supabase.from("profiles").select("*"),
          supabase.from("user_roles").select("user_id, role"),
          supabase.from("user_company_access").select("*"),
        ]);
      if (e1) throw e1;
      if (e2) throw e2;
      if (e3) throw e3;
      return (profiles ?? []).map((p) => ({
        ...p,
        access: accesses?.find((a) => a.user_id === p.id),
        roles: (userRoles ?? [])
          .filter((r) => r.user_id === p.id)
          .map((r) => r.role as AppRole),
      }));
    },
  });

  async function alternar(userId: string, role: AppRole, ativo: boolean) {
    try {
      if (ativo) {
        const { error } = await supabase
          .from("user_roles")
          .delete()
          .eq("user_id", userId)
          .eq("role", role);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("user_roles").insert({ user_id: userId, role });
        if (error) throw error;
      }
      await qc.invalidateQueries({ queryKey: ["usuarios"] });
      await qc.invalidateQueries({ queryKey: ["roles"] });
      toast.success("Permissões atualizadas");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível alterar o papel");
    }
  }

  const criar = useServerFn(criarUsuario);
  const [novo, setNovo] = useState({ nome: "", email: "", senha: "", departamento: "" });
  const [novosPapeis, setNovosPapeis] = useState<AppRole[]>([]);
  const [salvando, setSalvando] = useState(false);

  async function incluir(e: { preventDefault: () => void }) {
    e.preventDefault();
    setSalvando(true);
    try {
      const companyAccess = companyAccessSchema.parse(acessoNovo);
      await criar({ data: { ...novo, roles: novosPapeis, companyAccess } });
      toast.success("Usuário incluído");
      setNovo({ nome: "", email: "", senha: "", departamento: "" });
      setNovosPapeis([]);
      setAcessoNovo({ allCompanies: false, companyCodes: [] });
      await qc.invalidateQueries({ queryKey: ["usuarios"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível incluir");
    } finally {
      setSalvando(false);
    }
  }

  async function salvarAcesso() {
    if (!editando) return;
    setSalvandoAcesso(true);
    try {
      const access = companyAccessSchema.parse(editando.access);
      const { error } = await supabase.rpc("set_user_company_access", { _user_id: editando.id, _all_companies: access.allCompanies, _company_codes: access.companyCodes });
      if (error) throw error;
      await qc.invalidateQueries();
      setEditando(null);
      toast.success("Empresas permitidas atualizadas");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar as empresas");
    } finally {
      setSalvandoAcesso(false);
    }
  }

  const alterarSenha = useServerFn(alterarSenhaUsuario);
  const [senhaDe, setSenhaDe] = useState<{ id: string; nome: string } | null>(null);
  const [novaSenha, setNovaSenha] = useState("");
  const [salvandoSenha, setSalvandoSenha] = useState(false);
  async function salvarSenha() {
    if (!senhaDe) return;
    setSalvandoSenha(true);
    try {
      await alterarSenha({ data: { userId: senhaDe.id, senha: novaSenha } });
      toast.success("Senha alterada");
      setSenhaDe(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível alterar a senha");
    } finally {
      setSalvandoSenha(false);
    }
  }

  async function zerarBase() {
    if (!window.confirm("Tem certeza? Todos os dados importados serão apagados definitivamente.")) return;
    const txt = window.prompt("Digite ZERAR para confirmar:");
    if (txt !== "ZERAR") { toast.info("Operação cancelada"); return; }
    const { error } = await supabase.rpc("zerar_base_importada" as never);
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries();
    toast.success("Base importada zerada");
  }

  return (
    <AppShell title="Usuários e acessos" subtitle="Papéis que controlam o que cada pessoa vê">
      {admin && (
        <Panel title="Incluir novo usuário" description="Crie o acesso e escolha os papéis. O usuário entra com o e-mail e a senha definidos.">
          <form onSubmit={incluir} className="space-y-3">
            <div className="grid gap-3 md:grid-cols-4">
              <Input required placeholder="Nome" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
              <Input required type="email" placeholder="E-mail" value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} />
              <Input required type="password" minLength={6} placeholder="Senha inicial (mín. 6)" value={novo.senha} onChange={(e) => setNovo({ ...novo, senha: e.target.value })} />
              <Input placeholder="Departamento (para gestor)" value={novo.departamento} onChange={(e) => setNovo({ ...novo, departamento: e.target.value })} />
            </div>
            <CompanyAccessSelector options={empresas} value={acessoNovo} onChange={setAcessoNovo} disabled={salvando} />
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-2 text-xs uppercase text-muted-foreground">Papéis:</span>
              {PAPEIS.map((role) => {
                const on = novosPapeis.includes(role);
                return (
                  <Button key={role} type="button" size="sm" variant={on ? "default" : "outline"} className="h-7 px-2 text-xs capitalize"
                    onClick={() => setNovosPapeis(on ? novosPapeis.filter((r) => r !== role) : [...novosPapeis, role])}>
                    {role}
                  </Button>
                );
              })}
              <Button type="submit" className="ml-auto" disabled={salvando}>{salvando ? "Incluindo..." : "Incluir usuário"}</Button>
            </div>
          </form>
        </Panel>
      )}
      <Panel
        title="Equipe"
        description={
          admin
            ? "Clique em um papel para conceder ou revogar o acesso."
            : "Somente administradores podem alterar papéis."
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                <th className="py-2">Nome</th>
                <th className="py-2">E-mail</th>
                <th className="py-2">Departamento</th>
                <th className="py-2">Desde</th>
                <th className="py-2">Papéis</th>
                <th className="py-2">Empresas permitidas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {pessoas.map((p) => (
                <tr key={p.id}>
                  <td className="py-3">{p.nome ?? "—"}</td>
                  <td className="py-3 text-muted-foreground">{p.email}</td>
                  <td className="py-3 text-muted-foreground">{p.departamento ?? "—"}</td>
                  <td className="py-3 tabular text-muted-foreground">
                    {dateBR(p.created_at?.slice(0, 10) ?? null)}
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {PAPEIS.map((role) => {
                        const ativo = p.roles.includes(role);
                        return (
                          <Button
                            key={role}
                            size="sm"
                            variant={ativo ? "default" : "outline"}
                            className="h-7 px-2 text-xs capitalize"
                            disabled={!admin}
                            onClick={() => alternar(p.id, role, ativo)}
                          >
                            {role}
                          </Button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="min-w-48 py-3">
                    <p className="mb-2 text-xs text-muted-foreground">{p.roles.includes("admin") ? "Todas (administrador)" : !p.access || p.access.all_companies ? "Todas as empresas" : p.access.company_codes.map((code) => `Código ${code}`).join(", ")}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <Button variant="outline" size="sm" disabled={!admin || p.roles.includes("admin")} onClick={() => setEditando({ id: p.id, nome: p.nome ?? p.email ?? "Usuário", access: { allCompanies: p.access?.all_companies ?? true, companyCodes: p.access?.company_codes ?? [] } })}>Editar empresas</Button>
                      {admin && <Button variant="outline" size="sm" onClick={() => { setNovaSenha(""); setSenhaDe({ id: p.id, nome: p.nome ?? p.email ?? "Usuário" }); }}>Alterar senha</Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Dialog open={editando !== null} onOpenChange={(open) => { if (!open && !salvandoAcesso) setEditando(null); }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>Empresas de {editando?.nome}</DialogTitle></DialogHeader>
          {editando && <CompanyAccessSelector options={empresas} value={editando.access} disabled={salvandoAcesso} onChange={(access) => setEditando({ ...editando, access })} />}
          <DialogFooter>
            <Button variant="outline" disabled={salvandoAcesso} onClick={() => setEditando(null)}>Cancelar</Button>
            <Button disabled={salvandoAcesso} onClick={salvarAcesso}>{salvandoAcesso ? "Salvando…" : "Salvar empresas"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={senhaDe !== null} onOpenChange={(open) => { if (!open && !salvandoSenha) setSenhaDe(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova senha de {senhaDe?.nome}</DialogTitle></DialogHeader>
          <Input type="password" minLength={6} placeholder="Nova senha (mín. 6)" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" disabled={salvandoSenha} onClick={() => setSenhaDe(null)}>Cancelar</Button>
            <Button disabled={salvandoSenha || novaSenha.length < 6} onClick={salvarSenha}>{salvandoSenha ? "Salvando…" : "Salvar senha"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {admin && (
        <Panel
          title="Zerar base importada"
          description="Apaga todos os dados importados (movimentos, empregados, provisões, férias e histórico de importações). Usuários e permissões são mantidos."
        >
          <Button variant="destructive" onClick={zerarBase}>
            Zerar base importada
          </Button>
        </Panel>
      )}
    </AppShell>
  );
}
