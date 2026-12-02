import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { AlertTriangle, CalendarClock, Clock, UserMinus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Kpi, Panel } from "@/components/Kpi";
import {
  useEmpregados,
  useMovimentos,
  useProgramacaoFerias,
  useProvisoesFerias,
  provisoesDaCompetencia,
} from "@/lib/folha";
import { brl, dateBR, num, pct } from "@/lib/format";

export const Route = createFileRoute("/alertas")({
  head: () => ({
    meta: [
      { title: "Alertas | Folhatech Analytics" },
      {
        name: "description",
        content:
          "Férias vencidas ou a vencer, horas extras acima do limite e riscos trabalhistas da folha.",
      },
      { property: "og:title", content: "Alertas | Folhatech Analytics" },
      {
        property: "og:description",
        content: "Riscos de férias, horas extras e desligamentos monitorados.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Alertas,
});

const hoje = () => new Date().toISOString().slice(0, 10);
const emDias = (d: string | null, dias: number) => {
  if (!d) return false;
  const limite = new Date();
  limite.setDate(limite.getDate() + dias);
  return d <= limite.toISOString().slice(0, 10);
};

function Alertas() {
  const { data: movs = [] } = useMovimentos();
  const { data: emps = [] } = useEmpregados();
  const { data: prog = [] } = useProgramacaoFerias();
  const { data: pFerias = [] } = useProvisoesFerias();

  const feriasVencidas = prog.filter((p) => p.vencidas > 0);
  const feriasLimite = prog.filter(
    (p) => p.restante > 0 && p.limite && emDias(p.limite, 90),
  );
  const feriasVencidasCusto = provisoesDaCompetencia(pFerias, "todas")
    .filter((p) => p.vencimento && p.vencimento < hoje())
    .reduce((s, p) => s + p.devido + p.inss + p.fgts, 0);

  const heRisco = useMemo(() => {
    const map = new Map<string, { nome: string; he: number; prov: number }>();
    for (const m of movs) {
      if (m.tipo !== "P") continue;
      const k = `${m.cod_epr}|${m.nome_empregado}`;
      const cur = map.get(k) ?? { nome: m.nome_empregado, he: 0, prov: 0 };
      cur.prov += m.valor_calculado;
      if (m.familia === "HORAS_EXTRAS") cur.he += m.valor_calculado;
      map.set(k, cur);
    }
    return [...map.values()]
      .map((v) => ({ ...v, ratio: v.prov ? v.he / v.prov : 0 }))
      .filter((v) => v.ratio > 0.15)
      .sort((a, b) => b.ratio - a.ratio);
  }, [movs]);

  const rescisoes = useMemo(
    () => movs.filter((m) => m.familia === "RESCISAO"),
    [movs],
  );
  const custoRescisoes = rescisoes
    .filter((m) => m.tipo === "P")
    .reduce((s, m) => s + m.valor_calculado, 0);

  const desligadosRecentes = emps
    .filter((e) => e.data_demissao)
    .sort((a, b) => (b.data_demissao ?? "").localeCompare(a.data_demissao ?? ""))
    .slice(0, 15);

  return (
    <AppShell title="Alertas" subtitle="Riscos trabalhistas e desvios que exigem ação">
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi
            label="Férias vencidas"
            value={num(feriasVencidas.length, 0)}
            hint="Empregados com períodos vencidos"
            tone={feriasVencidas.length ? "negative" : "positive"}
            icon={<AlertTriangle className="size-4" />}
          />
          <Kpi
            label="Limite legal em 90 dias"
            value={num(feriasLimite.length, 0)}
            hint="Programar férias com urgência"
            tone={feriasLimite.length ? "warning" : "positive"}
            icon={<CalendarClock className="size-4" />}
          />
          <Kpi
            label="Passivo de férias vencidas"
            value={brl(feriasVencidasCusto)}
            hint="Provisão com período aquisitivo vencido"
            tone="warning"
          />
          <Kpi
            label="Empregados com HE > 15%"
            value={num(heRisco.length, 0)}
            hint="Horas extras sobre proventos"
            tone={heRisco.length ? "warning" : "positive"}
            icon={<Clock className="size-4" />}
          />
        </div>

        <Panel
          title="Férias — ação imediata"
          description="Períodos vencidos ou próximos do limite legal de concessão"
        >
          {feriasVencidas.length + feriasLimite.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum risco de férias no momento.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2">Empregado</th>
                    <th className="py-2">Vencimento</th>
                    <th className="py-2">Limite legal</th>
                    <th className="py-2 text-right">Vencidas</th>
                    <th className="py-2 text-right">Dias restantes</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {[...new Set([...feriasVencidas, ...feriasLimite])].map((f) => (
                    <tr key={f.id}>
                      <td className="py-2">{f.nome}</td>
                      <td className="py-2 tabular">{dateBR(f.vencimento)}</td>
                      <td className="py-2 tabular">{dateBR(f.limite)}</td>
                      <td className="py-2 text-right tabular">{num(f.vencidas, 0)}</td>
                      <td className="py-2 text-right tabular">{num(f.restante, 0)}</td>
                      <td className="py-2">
                        {f.vencidas > 0 ? (
                          <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-xs text-destructive">
                            Vencidas
                          </span>
                        ) : (
                          <span className="rounded bg-warning/15 px-1.5 py-0.5 text-xs text-warning">
                            Programar
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel
            title="Horas extras acima do limite"
            description="Acima de 15% dos proventos do empregado"
          >
            {heRisco.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum caso identificado.</p>
            ) : (
              <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-border">
                    {heRisco.map((h) => (
                      <tr key={h.nome}>
                        <td className="py-2">{h.nome}</td>
                        <td className="py-2 text-right tabular">{brl(h.he)}</td>
                        <td className="py-2 text-right tabular text-warning">{pct(h.ratio)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel
            title="Rescisões"
            description={`${brl(custoRescisoes)} em verbas rescisórias lançadas`}
          >
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  {desligadosRecentes.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2">
                        <span className="flex items-center gap-2">
                          <UserMinus className="size-3.5 text-muted-foreground" />
                          {e.nome}
                        </span>
                      </td>
                      <td className="py-2 text-muted-foreground">{e.motivo_demissao ?? "—"}</td>
                      <td className="py-2 text-right tabular">{dateBR(e.data_demissao)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
