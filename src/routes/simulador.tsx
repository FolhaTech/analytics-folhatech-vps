import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Kpi, Panel } from "@/components/Kpi";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  agruparPor,
  competencias,
  naCompetencia,
  resumir,
  somarInss,
  useEmpregados,
  useEncargosInss,
  useMovimentos,
} from "@/lib/folha";
import { brl, competenciaLabel, num, pct } from "@/lib/format";

export const Route = createFileRoute("/simulador")({
  head: () => ({
    meta: [
      { title: "Simulador de Cenários | Folhatech Analytics" },
      {
        name: "description",
        content:
          "Simule reajustes salariais, redução de horas extras e variação de headcount no custo da folha.",
      },
      { property: "og:title", content: "Simulador de Cenários | Folhatech Analytics" },
      {
        property: "og:description",
        content: "Impacto de reajustes, horas extras e headcount no custo de pessoal.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Simulador,
});

function Simulador() {
  const { data: movs = [] } = useMovimentos();
  const { data: emps = [] } = useEmpregados();
  const { data: encargosInss = [] } = useEncargosInss();
  const [comp, setComp] = useState("todas");
  const [reajuste, setReajuste] = useState(5);
  const [reducaoHE, setReducaoHE] = useState(0);
  const [headcount, setHeadcount] = useState(0);

  const comps = useMemo(() => competencias(movs), [movs]);
  const base = useMemo(
    () => (comp === "todas" ? movs : movs.filter((m) => m.competencia === comp)),
    [movs, comp],
  );

  // INSS patronal, RAT e terceiros da GPS na competência (o simulador não tem outros filtros).
  const encargosComp = useMemo(
    () => encargosInss.filter((l) => naCompetencia(l.competencia, comp)),
    [encargosInss, comp],
  );
  const r = useMemo(() => resumir(base, somarInss(encargosComp)), [base, encargosComp]);
  const salarios = useMemo(
    () =>
      base
        .filter((m) => m.tipo === "P" && ["SALARIO", "FERIAS", "DECIMO_TERCEIRO"].includes(m.familia))
        .reduce((s, m) => s + m.valor_calculado, 0),
    [base],
  );

  const taxaEncargo = r.proventos ? r.encargos / r.proventos : 0;

  const deltaReajuste = salarios * (reajuste / 100) * (1 + taxaEncargo);
  const deltaHE = -r.horasExtrasValor * (reducaoHE / 100) * (1 + taxaEncargo);
  const custoMedio = r.empregados ? r.custoTotal / r.empregados : 0;
  const deltaHeadcount = custoMedio * headcount;

  const novoCusto = r.custoTotal + deltaReajuste + deltaHE + deltaHeadcount;
  const variacao = r.custoTotal ? (novoCusto - r.custoTotal) / r.custoTotal : 0;

  const empPorEmpresaCod = useMemo(() => new Map(emps.map((e) => [`${e.cod_emp}|${e.cod_epr}`, e])), [emps]);
  const porDepto = useMemo(
    () =>
      agruparPor(base, (m) => m.departamento ?? "Não informado", {
        linhas: encargosComp,
        chave: (l) =>
          l.cod_epr == null
            ? "Sem empregado vinculado"
            : (empPorEmpresaCod.get(`${l.cod_emp}|${l.cod_epr}`)?.departamento ?? "Não informado"),
      }),
    [base, encargosComp, empPorEmpresaCod],
  );

  return (
    <AppShell
      title="Simulador de Cenários"
      subtitle="Impacto financeiro de decisões de pessoal"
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
      <div className="space-y-6">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <Panel
            title="Premissas"
            description={`Encargo médio aplicado: ${pct(taxaEncargo)} (FGTS + INSS patronal + RAT + terceiros sobre proventos)`}
          >
            <div className="space-y-6">
              <div>
                <div className="flex items-center justify-between">
                  <Label>Reajuste salarial</Label>
                  <span className="text-sm tabular text-primary">{num(reajuste, 1)}%</span>
                </div>
                <Slider
                  className="mt-3"
                  value={[reajuste]}
                  min={0}
                  max={30}
                  step={0.5}
                  onValueChange={(v) => setReajuste(v[0] ?? 0)}
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label>Redução de horas extras</Label>
                  <span className="text-sm tabular text-primary">{num(reducaoHE, 0)}%</span>
                </div>
                <Slider
                  className="mt-3"
                  value={[reducaoHE]}
                  min={0}
                  max={100}
                  step={5}
                  onValueChange={(v) => setReducaoHE(v[0] ?? 0)}
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label>Variação de headcount</Label>
                  <span className="text-sm tabular text-primary">
                    {headcount > 0 ? "+" : ""}
                    {num(headcount, 0)}
                  </span>
                </div>
                <Slider
                  className="mt-3"
                  value={[headcount]}
                  min={-50}
                  max={50}
                  step={1}
                  onValueChange={(v) => setHeadcount(v[0] ?? 0)}
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  Custo médio por empregado: {brl(custoMedio)}
                </p>
              </div>
            </div>
          </Panel>

          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Kpi label="Custo atual" value={brl(r.custoTotal)} />
              <Kpi
                label="Custo simulado"
                value={brl(novoCusto)}
                hint={`${variacao >= 0 ? "+" : ""}${pct(variacao)} vs. atual`}
                tone={variacao > 0 ? "warning" : "positive"}
              />
            </div>

            <Panel title="Decomposição do impacto">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  {[
                    [`Reajuste de ${num(reajuste, 1)}% sobre salários`, deltaReajuste],
                    [`Redução de ${num(reducaoHE, 0)}% em horas extras`, deltaHE],
                    [`Headcount ${headcount >= 0 ? "+" : ""}${num(headcount, 0)}`, deltaHeadcount],
                    ["Impacto líquido mensal", deltaReajuste + deltaHE + deltaHeadcount],
                    [
                      "Impacto anualizado (13 folhas)",
                      (deltaReajuste + deltaHE + deltaHeadcount) * 13,
                    ],
                  ].map(([label, v]) => (
                    <tr key={label as string}>
                      <td className="py-2 text-muted-foreground">{label as string}</td>
                      <td
                        className={
                          "py-2 text-right tabular " +
                          ((v as number) > 0
                            ? "text-warning"
                            : (v as number) < 0
                              ? "text-primary"
                              : "")
                        }
                      >
                        {(v as number) > 0 ? "+" : ""}
                        {brl(v as number)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          </div>
        </div>

        <Panel
          title="Impacto por departamento"
          description="Reajuste e redução de HE aplicados proporcionalmente"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2">Departamento</th>
                  <th className="py-2 text-right">Custo atual</th>
                  <th className="py-2 text-right">Custo simulado</th>
                  <th className="py-2 text-right">Variação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {porDepto.map((d) => {
                  const novo =
                    d.custo +
                    d.proventos * (reajuste / 100) * (1 + taxaEncargo) -
                    d.he * (reducaoHE / 100) * (1 + taxaEncargo);
                  return (
                    <tr key={d.nome}>
                      <td className="py-2">{d.nome}</td>
                      <td className="py-2 text-right tabular">{brl(d.custo)}</td>
                      <td className="py-2 text-right tabular">{brl(novo)}</td>
                      <td className="py-2 text-right tabular text-muted-foreground">
                        {pct(d.custo ? (novo - d.custo) / d.custo : 0)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
