import { useState } from "react";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { alterarMinhaSenha } from "@/lib/auth.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function AlterarSenhaDialog() {
  const [aberto, setAberto] = useState(false);
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirma, setConfirma] = useState("");
  const [salvando, setSalvando] = useState(false);

  function fechar() {
    setAberto(false);
    setAtual("");
    setNova("");
    setConfirma("");
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (nova !== confirma) {
      toast.error("A confirmação não confere com a nova senha");
      return;
    }
    setSalvando(true);
    try {
      await alterarMinhaSenha({ data: { atual, nova } });
      toast.success("Senha alterada");
      fechar();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível alterar a senha");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="mt-1 w-full justify-start px-2 text-muted-foreground"
        onClick={() => setAberto(true)}
      >
        <KeyRound className="size-4" /> Alterar senha
      </Button>
      <Dialog open={aberto} onOpenChange={(o) => (o ? setAberto(true) : !salvando && fechar())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alterar minha senha</DialogTitle>
          </DialogHeader>
          <form onSubmit={salvar} className="space-y-3">
            <Input type="password" required autoComplete="current-password" placeholder="Senha atual" value={atual} onChange={(e) => setAtual(e.target.value)} />
            <Input type="password" required minLength={8} autoComplete="new-password" placeholder="Nova senha (mín. 8)" value={nova} onChange={(e) => setNova(e.target.value)} />
            <Input type="password" required minLength={8} autoComplete="new-password" placeholder="Repita a nova senha" value={confirma} onChange={(e) => setConfirma(e.target.value)} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={salvando} onClick={fechar}>Cancelar</Button>
              <Button type="submit" disabled={salvando}>{salvando ? "Salvando…" : "Salvar senha"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
