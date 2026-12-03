import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Kpi, Panel } from "@/components/Kpi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FAMILIA_LABEL,
  competencias,
  isCustoFornecido,
  isFgts,
  naCompetencia,
  resumir,
  somarInss,
  useEmpregados,
  useEncargosInss,
  useMovimentos,
  valorInss,
  type EncargoInss,
} from "@/lib/folha";
import { brl, competenciaLabel, csvDownload, dateBR, nomeEmpresa, num } from "@/lib/format";

export const Route = createFileRoute("/operacional")({
  head: () => ({
    meta: [
      { title: "Painel Operacional | Folhatech Analytics" },
      {
        name: "description",
        content:
          "Conferência de rubricas lançamento a lançamento e ficha completa de cada empregado.",
      },
      { property: "og:title", content: "Painel Operacional | Folhatech Analytics" },
      {
        property: "og:description",
        content: "Conferência de lançamentos e ficha do empregado.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Operacional,
});

function Operacional() {
  const { data: movs = [] } = useMovimentos();
  const { data: emps = [] } = useEmpregados();
  const { data: encargosInss = [] } = useEncargosInss();
  const [comp, setComp] = useState("todas");
  const [busca, setBusca] = useState("");
  const [selecionado, setSelecionado] = useState<string | null>(null);

  const comps = useMemo(() => competencias(movs), [movs]);

  const base = useMemo(
    () => (comp === "todas" ? movs : movs.filter((m) => m.competencia === comp)),
    [movs, comp],
  );

  // INSS patronal, RAT e terceiros (GPS rateada) de cada pessoa da lista, pela empresa + código do lançamento.
  const inssPorPessoa = useMemo(() => {
    const chavePorEmpresaCod = new Map<string, string>();
    for (const m of base) {
      if (m.cod_emp != null) chavePorEmpresaCod.set(`${m.cod_emp}|${m.cod_epr}`, `${m.cod_epr}|${m.nome_empregado}`);
    }
    const map = new Map<string, EncargoInss[]>();
    for (const l of encargosInss) {
      if (l.cod_epr == null || !naCompetencia(l.competencia, comp)) continue;
      const chave = chavePorEmpresaCod.get(`${l.cod_emp}|${l.cod_epr}`);
      if (!chave) continue;
      const lista = map.get(chave) ?? [];
      lista.push(l);
      map.set(chave, lista);
    }
    return map;
  }, [base, encargosInss, comp]);

  // Custo = proventos + FGTS + custos fornecidos + INSS patronal, RAT e terceiros (mesma regra do custo total).
  const pessoas = useMemo(() => {
    const map = new Map<string, { chave: string; cod: number; nome: string; custo: number }>();
    for (const m of base) {
      const chave = `${m.cod_epr}|${m.nome_empregado}`;
      const cur = map.get(chave) ?? { chave, cod: m.cod_epr, nome: m.nome_empregado, custo: 0 };
      if (m.tipo === "P" || isFgts(m) || isCustoFornecido(m)) cur.custo += m.valor_calculado;
      map.set(chave, cur);
    }
    for (const [chave, linhas] of inssPorPessoa) {
      const cur = map.get(chave);
      if (cur) cur.custo += linhas.reduce((s, l) => s + valorInss(l), 0);
    }
    return [...map.values()].sort((a, b) => a.nome.localeCompare(b.nome));
  }, [base, inssPorPessoa]);

  const filtradas = pessoas.filter(
    (p) =>
      p.nome.toLowerCase().includes(busca.toLowerCase()) ||
      String(p.cod).includes(busca.trim()),
  );

  const atual = selecionado ?? filtradas[0]?.chave ?? null;
  const lancamentos = base.filter((m) => `${m.cod_epr}|${m.nome_empregado}` === atual);
  const resumo = resumir(lancamentos, somarInss(atual ? (inssPorPessoa.get(atual) ?? []) : []));
  const ficha = emps.find(
    (e) =>
      atual !== null &&
      `${e.cod_epr}|${e.nome.toUpperCase()}` === atual.toUpperCase(),
  );

  const divergencias = base.filter(
    (m) => m.valor_calculado === 0 && m.valor_informado !== 0,
  );

  return (
    <AppShell
      title="Painel Operacional"
      subtitle="Conferência de lançamentos e ficha do empregado"
      actions={
        <Select value={comp} onValueChange={setComp}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as competências</SelectItem>
            {comps.map((c) => (
              <SelectItem key={c} value={c}>
                {competenciaLabel(c)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Panel title="Empregados" description={`${filtradas.length} na folha`}>
          <div className="relative mb-3">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Nome ou código"
              className="pl-8"
            />
          </div>
          <div className="max-h-[520px] space-y-1 overflow-y-auto pr-1">
            {filtradas.map((p) => (
              <button
                key={p.chave}
                onClick={() => setSelecionado(p.chave)}
                className={
                  "w-full rounded-md px-3 py-2 text-left text-sm transition-colors " +
                  (p.chave === atual
                    ? "bg-secondary text-secondary-foreground"
                    : "hover:bg-accent/60")
                }
              >
                <span className="block truncate">{p.nome}</span>
                <span className="block text-xs text-muted-foreground tabular">
                  #{p.cod} · {brl(p.custo)}
                </span>
              </button>
            ))}
          </div>
        </Panel>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <Kpi label="Proventos" value={brl(resumo.proventos)} />
            <Kpi label="Descontos" value={brl(resumo.descontos)} tone="negative" />
            <Kpi label="Líquido" value={brl(resumo.liquido)} tone="positive" />
            <Kpi
              label="Encargos"
              value={brl(resumo.encargos)}
              tone="warning"
              hint={`FGTS ${brl(resumo.fgts)} · INSS/RAT/terceiros ${brl(resumo.inssPatronal + resumo.rat + resumo.terceiros)}`}
            />
          </div>

          {ficha ? (
            <Panel title="Ficha do empregado">
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
                {[
                  ["Cargo", ficha.cargo],
                  ["Departamento", ficha.departamento],
                  ["Empresa", ficha.empresa ? nomeEmpresa(ficha.empresa) : ficha.empresa],
                  ["Admissão", dateBR(ficha.admissao)],
                  ["Salário base", ficha.salario ? brl(ficha.salario) : "—"],
                  ["Situação", ficha.data_demissao ? `Desligado em ${dateBR(ficha.data_demissao)}` : "Ativo"],
                  ["Sindicato", ficha.sindicato],
                  ["Categoria", ficha.categoria],
                  ["Local", [ficha.cidade, ficha.uf].filter(Boolean).join("/")],
                ].map(([k, v]) => (
                  <div key={k as string}>
                    <dt className="text-xs uppercase text-muted-foreground">{k as string}</dt>
                    <dd className="mt-0.5">{(v as string) || "—"}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
          ) : null}

          <Panel
            title="Lançamentos"
            description={`${lancamentos.length} rubricas`}
            actions={
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  csvDownload(
                    "lancamentos.csv",
                    lancamentos.map((m) => ({
                      competencia: m.competencia,
                      codigo: m.codigo_rubrica,
                      rubrica: m.rubrica,
                      tipo: m.tipo,
                      familia: m.familia,
                      unidade: m.unidade,
                      valor_informado: m.valor_informado,
                      valor_calculado: m.valor_calculado,
                    })),
                  )
                }
              >
                <Download className="size-4" /> CSV
              </Button>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2">Cód.</th>
                    <th className="py-2">Rubrica</th>
                    <th className="py-2">Família</th>
                    <th className="py-2">Tipo</th>
                    <th className="py-2 text-right">Referência</th>
                    <th className="py-2 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lancamentos.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 tabular text-muted-foreground">{m.codigo_rubrica}</td>
                      <td className="py-2">{m.rubrica}</td>
                      <td className="py-2 text-muted-foreground">
                        {FAMILIA_LABEL[m.familia] ?? m.familia}
                      </td>
                      <td className="py-2">
                        <span
                          className={
                            "rounded px-1.5 py-0.5 text-xs " +
                            (m.tipo === "P"
                              ? "bg-primary/15 text-primary"
                              : m.tipo === "D"
                                ? "bg-destructive/15 text-destructive"
                                : "bg-warning/15 text-warning")
                          }
                        >
                          {m.tipo === "P" ? "Provento" : m.tipo === "D" ? "Desconto" : "Informativo"}
                        </span>
                      </td>
                      <td className="py-2 text-right tabular text-muted-foreground">
                        {m.valor_informado ? `${num(m.valor_informado)} ${m.unidade ?? ""}` : "—"}
                      </td>
                      <td className="py-2 text-right tabular">{brl(m.valor_calculado)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel
            title="Pontos de conferência"
            description="Lançamentos com referência informada e valor calculado zerado"
          >
            {divergencias.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma divergência encontrada.</p>
            ) : (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-border">
                    {divergencias.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2">{m.nome_empregado}</td>
                        <td className="py-2 text-muted-foreground">{m.rubrica}</td>
                        <td className="py-2 text-right tabular">
                          {num(m.valor_informado)} {m.unidade ?? ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
