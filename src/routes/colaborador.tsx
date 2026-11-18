import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Download, Search, Users } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { Kpi, Panel } from "@/components/Kpi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEmpregados, type Empregado } from "@/lib/folha";
import { brl, csvDownload, dateBR, num, nomeEmpresa } from "@/lib/format";

export const Route = createFileRoute("/colaborador")({
  head: () => ({
    meta: [
      { title: "Colaboradores | Folhatech Analytics" },
      {
        name: "description",
        content:
          "Ficha completa dos colaboradores: dados cadastrais, contrato, contato, documentos e situação com filtros e exportação.",
      },
      { property: "og:title", content: "Colaboradores | Folhatech Analytics" },
      {
        property: "og:description",
        content:
          "Consulte a ficha completa de cada colaborador: admissão, cargo, salário, documentos, contato e situação.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ColaboradorPage,
});

const TODOS = "__todos__";

const ativoDe = (e: Empregado) => !e.data_demissao;

const situacaoDe = (e: Empregado) =>
  (e.situacao || "").trim() || (e.data_demissao ? "Demitido" : "Trabalhando");

function anosEntre(inicio?: string | null, fim?: string | null) {
  if (!inicio) return null;
  const a = new Date(inicio);
  const b = fim ? new Date(fim) : new Date();
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return (b.getTime() - a.getTime()) / (365.25 * 24 * 3600 * 1000);
}

const tempoLabel = (e: Empregado) => {
  const anos = anosEntre(e.admissao, e.data_demissao);
  if (anos === null) return "—";
  const meses = Math.max(0, Math.round(anos * 12));
  return `${Math.floor(meses / 12)}a ${meses % 12}m`;
};

const idadeDe = (e: Empregado) => {
  const anos = anosEntre(e.data_nascimento);
  return anos === null ? "—" : `${Math.floor(anos)}`;
};

const enderecoDe = (e: Empregado) =>
  [
    [e.endereco, e.numero].filter(Boolean).join(", "),
    e.bairro,
    [e.cidade, e.uf].filter(Boolean).join("/"),
    e.cep,
  ]
    .filter(Boolean)
    .join(" — ") || "—";

function opcoes(emps: Empregado[], get: (e: Empregado) => string | null | undefined) {
  return [...new Set(emps.map((e) => (get(e) || "").trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
}

function FiltroSelect({
  label,
  value,
  onChange,
  options,
  format,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  format?: (v: string) => string;
}) {
  return (
    <div className="min-w-40 flex-1">
      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={TODOS}>Todos</SelectItem>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {format ? format(o) : o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Campo({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 break-words text-sm">{value || "—"}</p>
    </div>
  );
}

function ColaboradorPage() {
  const { data: empregados = [], isLoading } = useEmpregados();

  const [busca, setBusca] = useState("");
  const [empresa, setEmpresa] = useState(TODOS);
  const [depto, setDepto] = useState(TODOS);
  const [centro, setCentro] = useState(TODOS);
  const [funcao, setFuncao] = useState(TODOS);
  const [cargo, setCargo] = useState(TODOS);
  const [sit, setSit] = useState("todos");
  const [aberto, setAberto] = useState<Empregado | null>(null);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return empregados.filter((e) => {
      if (empresa !== TODOS && (e.empresa || "").trim() !== empresa) return false;
      if (depto !== TODOS && (e.departamento || "").trim() !== depto) return false;
      if (centro !== TODOS && (e.departamento || "").trim() !== centro) return false;
      if (funcao !== TODOS && (e.funcao || "").trim() !== funcao) return false;
      if (cargo !== TODOS && (e.cargo || "").trim() !== cargo) return false;
      if (sit === "ativo" && !ativoDe(e)) return false;
      if (sit === "demitido" && ativoDe(e)) return false;
      if (q) {
        const alvo = `${e.nome} ${e.cod_epr} ${e.cpf ?? ""} ${e.cargo ?? ""} ${
          e.departamento ?? ""
        }`.toLowerCase();
        if (!alvo.includes(q)) return false;
      }
      return true;
    });
  }, [empregados, busca, empresa, depto, centro, funcao, cargo, sit]);

  const ordenados = useMemo(
    () => [...filtrados].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [filtrados],
  );

  const ativos = ordenados.filter(ativoDe).length;
  const comSalario = ordenados.filter((e) => ativoDe(e) && (e.salario ?? 0) > 0);
  const mediaSalarial = comSalario.length
    ? comSalario.reduce((s, e) => s + (e.salario ?? 0), 0) / comSalario.length
    : 0;

  const linhasCsv = () =>
    ordenados.map((e) => ({
      Nome: e.nome,
      "Cód Emp": e.cod_emp,
      "Cód Epr": e.cod_epr,
      Admissão: dateBR(e.admissao),
      "Tempo de empresa": tempoLabel(e),
      Salário: e.salario ?? "",
      Categoria: e.categoria ?? "",
      Cargo: e.cargo ?? "",
      CBO: e.cbo ?? "",
      Função: e.funcao ?? "",
      Departamento: e.departamento ?? "",
      Sindicato: e.sindicato ?? "",
      CPF: e.cpf ?? "",
      RG: e.rg ?? "",
      PIS: e.pis ?? "",
      "Data de nascimento": dateBR(e.data_nascimento),
      Idade: idadeDe(e),
      Endereço: enderecoDe(e),
      Celular: e.celular ?? "",
      Telefone: e.telefone ?? "",
      "E-mail": e.email ?? "",
      Sexo: e.sexo ?? "",
      "Estado civil": e.estado_civil ?? "",
      "Raça/Cor": e.raca_cor ?? "",
      "Grau de instrução": e.grau_instrucao ?? "",
      Situação: situacaoDe(e),
      "Data de demissão": dateBR(e.data_demissao),
      "Motivo da demissão": e.motivo_demissao ?? "",
    }));

  return (
    <AppShell
      title="Colaboradores"
      subtitle="Ficha cadastral completa a partir da planilha de empregados"
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => csvDownload("colaboradores.csv", linhasCsv())}
          disabled={!ordenados.length}
        >
          <Download className="size-4" /> Exportar CSV
        </Button>
      }
    >
      <div className="space-y-6">
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap gap-3">
            <div className="min-w-56 flex-1">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Buscar
              </p>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={busca}
                  onChange={(ev) => setBusca(ev.target.value)}
                  placeholder="Nome, código, CPF, cargo…"
                  className="pl-9"
                />
              </div>
            </div>
            <FiltroSelect
              format={nomeEmpresa}
              label="Empresa"
              value={empresa}
              onChange={setEmpresa}
              options={opcoes(empregados, (e) => e.empresa)}
            />
            <FiltroSelect
              label="Departamento"
              value={depto}
              onChange={setDepto}
              options={opcoes(empregados, (e) => e.departamento)}
            />
            <FiltroSelect
              label="Centro de custo"
              value={centro}
              onChange={setCentro}
              options={opcoes(empregados, (e) => e.departamento)}
            />
            <FiltroSelect
              label="Função"
              value={funcao}
              onChange={setFuncao}
              options={opcoes(empregados, (e) => e.funcao)}
            />
            <FiltroSelect
              label="Cargo"
              value={cargo}
              onChange={setCargo}
              options={opcoes(empregados, (e) => e.cargo)}
            />
            <div className="min-w-40 flex-1">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Situação
              </p>
              <Select value={sit} onValueChange={setSit}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="ativo">Ativo</SelectItem>
                  <SelectItem value="demitido">Demitido</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setBusca("");
                  setEmpresa(TODOS);
                  setDepto(TODOS);
                  setCentro(TODOS);
                  setFuncao(TODOS);
                  setCargo(TODOS);
                  setSit("todos");
                }}
              >
                Limpar
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi
            label="Colaboradores listados"
            value={num(ordenados.length, 0)}
            icon={<Users className="size-4" />}
          />
          <Kpi label="Ativos" value={num(ativos, 0)} tone="positive" />
          <Kpi label="Desligados" value={num(ordenados.length - ativos, 0)} />
          <Kpi
            label="Média salarial (ativos)"
            value={brl(mediaSalarial)}
            hint={`${num(comSalario.length, 0)} com salário informado`}
          />
        </div>

        <Panel
          title="Lista de colaboradores"
          description="Clique em uma linha para ver a ficha completa"
        >
          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Carregando…</p>
          ) : !ordenados.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Nenhum colaborador encontrado com os filtros atuais.
            </p>
          ) : (
            <div className="max-h-[32rem] overflow-auto">
              <table className="w-full min-w-[68rem] text-sm">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-2 py-2 text-left">Nome</th>
                    <th className="px-2 py-2 text-center">Cód Epr</th>
                    <th className="px-2 py-2 text-center">Admissão</th>
                    <th className="px-2 py-2 text-center">Tempo</th>
                    <th className="px-2 py-2 text-right">Salário</th>
                    <th className="px-2 py-2 text-left">Cargo</th>
                    <th className="px-2 py-2 text-left">Departamento</th>
                    <th className="px-2 py-2 text-center">Idade</th>
                    <th className="px-2 py-2 text-center">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {ordenados.slice(0, 500).map((e) => (
                    <tr
                      key={e.id}
                      onClick={() => setAberto(e)}
                      className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-muted/40"
                    >
                      <td className="px-2 py-2">{e.nome}</td>
                      <td className="px-2 py-2 text-center tabular">{e.cod_epr}</td>
                      <td className="px-2 py-2 text-center tabular">{dateBR(e.admissao)}</td>
                      <td className="px-2 py-2 text-center tabular">{tempoLabel(e)}</td>
                      <td className="px-2 py-2 text-right tabular">
                        {e.salario ? brl(e.salario) : "—"}
                      </td>
                      <td className="px-2 py-2">{e.cargo ?? "—"}</td>
                      <td className="px-2 py-2">{e.departamento ?? "—"}</td>
                      <td className="px-2 py-2 text-center tabular">{idadeDe(e)}</td>
                      <td className="px-2 py-2 text-center">{situacaoDe(e)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {ordenados.length > 500 ? (
                <p className="px-2 py-3 text-xs text-muted-foreground">
                  Mostrando os 500 primeiros de {num(ordenados.length, 0)}. Refine os filtros
                  ou exporte o CSV completo.
                </p>
              ) : null}
            </div>
          )}
        </Panel>
      </div>

      <Dialog open={!!aberto} onOpenChange={(o) => !o && setAberto(null)}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-auto">
          {aberto ? (
            <>
              <DialogHeader>
                <DialogTitle className="font-display">{aberto.nome}</DialogTitle>
                <DialogDescription>
                  {situacaoDe(aberto)} · {aberto.cargo ?? "sem cargo"} ·{" "}
                  {aberto.departamento ?? "sem departamento"}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5">
                <section>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">
                    Contrato
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Campo label="Cód Emp" value={String(aberto.cod_emp)} />
                    <Campo label="Cód Epr" value={String(aberto.cod_epr)} />
                    <Campo label="Admissão" value={dateBR(aberto.admissao)} />
                    <Campo label="Tempo de empresa" value={tempoLabel(aberto)} />
                    <Campo
                      label="Salário"
                      value={aberto.salario ? brl(aberto.salario) : "—"}
                    />
                    <Campo label="Categoria" value={aberto.categoria ?? ""} />
                    <Campo label="Cargo" value={aberto.cargo ?? ""} />
                    <Campo label="CBO" value={aberto.cbo ?? ""} />
                    <Campo label="Função" value={aberto.funcao ?? ""} />
                    <Campo label="Departamento" value={aberto.departamento ?? ""} />
                    <Campo label="Sindicato" value={aberto.sindicato ?? ""} />
                    <Campo label="Tipo de empregado" value={aberto.tipo_empregado ?? ""} />
                  </div>
                </section>

                <section>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">
                    Documentos e dados pessoais
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Campo label="CPF" value={aberto.cpf ?? ""} />
                    <Campo label="RG" value={aberto.rg ?? ""} />
                    <Campo label="PIS" value={aberto.pis ?? ""} />
                    <Campo
                      label="Data de nascimento"
                      value={dateBR(aberto.data_nascimento)}
                    />
                    <Campo label="Idade" value={`${idadeDe(aberto)} anos`} />
                    <Campo label="Sexo" value={aberto.sexo ?? ""} />
                    <Campo label="Estado civil" value={aberto.estado_civil ?? ""} />
                    <Campo label="Raça/Cor" value={aberto.raca_cor ?? ""} />
                    <Campo label="Grau de instrução" value={aberto.grau_instrucao ?? ""} />
                  </div>
                </section>

                <section>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">
                    Contato
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Campo label="Endereço" value={enderecoDe(aberto)} />
                    <Campo label="Celular" value={aberto.celular ?? ""} />
                    <Campo label="Telefone" value={aberto.telefone ?? ""} />
                    <Campo label="E-mail" value={aberto.email ?? ""} />
                  </div>
                </section>

                <section>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">
                    Situação
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Campo label="Situação" value={situacaoDe(aberto)} />
                    <Campo label="Data de demissão" value={dateBR(aberto.data_demissao)} />
                    <Campo label="Motivo da demissão" value={aberto.motivo_demissao ?? ""} />
                  </div>
                </section>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
