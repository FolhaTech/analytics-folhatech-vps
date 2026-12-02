import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Coins, RotateCcw, TrendingDown, TrendingUp, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Kpi, Panel } from "@/components/Kpi";
import { FiltroMulti } from "@/components/FiltroMulti";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FAMILIA_LABEL,
  provisoesDaCompetencia,
  agruparPor,
  competencias,
  isEncargo,
  resumir,
  useEmpregados,
  useMovimentos,
  useProvisoes13,
  useProvisoesFerias,
  type Empregado,
  type Movimento,
} from "@/lib/folha";
import { brl, brlCompact, competenciaLabel, num, pct, nomeEmpresa } from "@/lib/format";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Painel Estratégico | Folhatech Analytics" },
      {
        name: "description",
        content:
          "Custo total de pessoal, encargos, provisões e headcount da folha de pagamento em visão estratégica.",
      },
      { property: "og:title", content: "Painel Estratégico | Folhatech Analytics" },
      {
        property: "og:description",
        content: "Visão executiva do custo de pessoal, encargos e provisões.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Estrategico,
});

const CORES = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const TODOS = "__todos__";

function opcoes(items: string[]) {
  return [...new Set(items.map((s) => s.trim()).filter(Boolean))].sort((a, b) =>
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

function Estrategico() {
  const { data: movs = [], isLoading } = useMovimentos();
  const { data: emps = [] } = useEmpregados();
  const { data: p13 = [] } = useProvisoes13();
  const { data: pFerias = [] } = useProvisoesFerias();
  const [comp, setComp] = useState<string>("todas");

  const [empresa, setEmpresa] = useState<string[]>([]);
  const [depto, setDepto] = useState(TODOS);
  const [centro, setCentro] = useState(TODOS);
  const [funcao, setFuncao] = useState(TODOS);
  const [cargo, setCargo] = useState(TODOS);
  const [situacao, setSituacao] = useState("todos");

  const empByCod = useMemo(() => {
    const map = new Map<number, Empregado>();
    for (const e of emps) map.set(e.cod_epr, e);
    return map;
  }, [emps]);
  const empByCodNome = useMemo(() => {
    const map = new Map<string, Empregado>();
    for (const e of emps) {
      const k = `${e.cod_epr}|${e.nome.trim().toUpperCase()}`;
      const cur = map.get(k);
      if (!cur || (cur.data_demissao && !e.data_demissao)) map.set(k, e);
    }
    return map;
  }, [emps]);
  const empPorEmpresaCod = useMemo(() => new Map(emps.map((e) => [`${e.cod_emp}|${e.cod_epr}`, e])), [emps]);
  const empDaProvisao = (p: { cod_emp?: number | null; cod_epr: number; nome: string }) =>
    (p.cod_emp != null ? empPorEmpresaCod.get(`${p.cod_emp}|${p.cod_epr}`) : undefined) ??
    empByCodNome.get(`${p.cod_epr}|${p.nome.trim().toUpperCase()}`) ??
    empByCod.get(p.cod_epr);
  const empById = useMemo(() => new Map(emps.map((e) => [e.id, e])), [emps]);

  const empregadoPassa = (e?: Empregado | null) => {
    if (!e) return false;
    if (empresa.length && !empresa.includes((e.empresa || "").trim())) return false;
    if (depto !== TODOS && (e.departamento || "").trim() !== depto) return false;
    if (centro !== TODOS && (e.departamento || "").trim() !== centro) return false;
    if (funcao !== TODOS && (e.funcao || "").trim() !== funcao) return false;
    if (cargo !== TODOS && (e.cargo || "").trim() !== cargo) return false;
    if (situacao === "ativo" && e.data_demissao) return false;
    if (situacao === "demitido" && !e.data_demissao) return false;
    return true;
  };

  const filtrados = useMemo(() => {
    return movs.filter((m) => {
      if (comp !== "todas" && m.competencia !== comp) return false;
      const e = (m.empregado_id ? empById.get(m.empregado_id) : undefined) ?? empByCod.get(m.cod_epr);
      if (empresa.length && !empresa.includes((m.empresa || (e?.empresa ?? "")).trim())) return false;
      if (depto !== TODOS && (m.departamento || (e?.departamento ?? "")).trim() !== depto)
        return false;
      if (centro !== TODOS && (e?.departamento || "").trim() !== centro) return false;
      if (funcao !== TODOS && (e?.funcao || "").trim() !== funcao) return false;
      if (cargo !== TODOS && (e?.cargo || "").trim() !== cargo) return false;
      if (situacao === "ativo" && (!e || e.data_demissao)) return false;
      if (situacao === "demitido" && (!e || !e.data_demissao)) return false;
      return true;
    });
  }, [movs, emps, comp, empresa, depto, centro, funcao, cargo, situacao, empByCod, empById]);

  const empsFiltrados = useMemo(() => emps.filter(empregadoPassa), [emps, empresa, depto, centro, funcao, cargo, situacao]);

  const r = useMemo(() => resumir(filtrados), [filtrados]);

  const porFamilia = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of filtrados) {
      if ((m.tipo === "D" || m.tipo === "ID") && !isEncargo(m)) continue;
      const k = isEncargo(m) ? "ENCARGO" : m.familia;
      map.set(k, (map.get(k) ?? 0) + m.valor_calculado);
    }
    return [...map.entries()]
      .map(([k, v]) => ({ nome: FAMILIA_LABEL[k] ?? k, valor: v }))
      .sort((a, b) => b.valor - a.valor);
  }, [filtrados]);

  const porEmpresa = useMemo(
    () => agruparPor(filtrados, (m) => nomeEmpresa(m.empresa)).slice(0, 6),
    [filtrados],
  );

  // Provisões são por competência: usa a escolhida; em "todas as competências", a mais recente.
  const p13Comp = useMemo(() => provisoesDaCompetencia(p13, comp), [p13, comp]);
  const pFeriasComp = useMemo(() => provisoesDaCompetencia(pFerias, comp), [pFerias, comp]);
  const prov13Filtrado = useMemo(
    () => p13Comp.filter((p) => empregadoPassa(empDaProvisao(p))),
    [p13Comp, empByCodNome, empresa, depto, centro, funcao, cargo, situacao],
  );
  const provFeriasFiltrado = useMemo(
    () => pFeriasComp.filter((p) => empregadoPassa(empDaProvisao(p))),
    [pFeriasComp, empByCodNome, empresa, depto, centro, funcao, cargo, situacao],
  );

  const provisao13 = prov13Filtrado.reduce((s, p) => s + p.devido + p.inss + p.fgts, 0);
  const provisaoFerias = provFeriasFiltrado.reduce(
    (s, p) => s + p.devido + p.inss + p.fgts,
    0,
  );

  const ativos = empsFiltrados.filter((e) => !e.data_demissao).length;
  const desligados = empsFiltrados.filter((e) => e.data_demissao).length;
  const turnover = empsFiltrados.length ? desligados / empsFiltrados.length : 0;

  const comps = useMemo(() => competencias(movs), [movs]);

  const opcoesEmpresa = useMemo(
    () => opcoes([...movs.map((m) => m.empresa ?? ""), ...emps.map((e) => e.empresa ?? "")]),
    [movs, emps],
  );
  const opcoesDepto = useMemo(
    () => opcoes([...movs.map((m) => m.departamento ?? ""), ...emps.map((e) => e.departamento ?? "")]),
    [movs, emps],
  );
  const opcoesCentro = useMemo(() => opcoes(emps.map((e) => e.departamento ?? "")), [emps]);
  const opcoesFuncao = useMemo(() => opcoes(emps.map((e) => e.funcao ?? "")), [emps]);
  const opcoesCargo = useMemo(() => opcoes(emps.map((e) => e.cargo ?? "")), [emps]);

  const limpar = () => {
    setComp("todas");
    setEmpresa([]);
    setDepto(TODOS);
    setCentro(TODOS);
    setFuncao(TODOS);
    setCargo(TODOS);
    setSituacao("todos");
  };

  const haFiltros =
    comp !== "todas" ||
    empresa.length > 0 ||
    depto !== TODOS ||
    centro !== TODOS ||
    funcao !== TODOS ||
    cargo !== TODOS ||
    situacao !== "todos";

  return (
    <AppShell title="Painel Estratégico" subtitle="Visão executiva do custo de pessoal">
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando dados da folha…</p>
      ) : (
        <div className="space-y-6">
          <Panel title="Filtros" description="Refine a visão estratégica por dimensões da folha">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-40 flex-1">
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Competência
                </p>
                <Select value={comp} onValueChange={setComp}>
                  <SelectTrigger className="w-full">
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
              </div>
              <FiltroMulti format={nomeEmpresa} label="Empresa" value={empresa} onChange={setEmpresa} options={opcoesEmpresa} />
              <FiltroSelect label="Departamento" value={depto} onChange={setDepto} options={opcoesDepto} />
              <FiltroSelect label="Centro de custo" value={centro} onChange={setCentro} options={opcoesCentro} />
              <FiltroSelect label="Função" value={funcao} onChange={setFuncao} options={opcoesFuncao} />
              <FiltroSelect label="Cargo" value={cargo} onChange={setCargo} options={opcoesCargo} />
              <div className="min-w-40 flex-1">
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Situação colaborador
                </p>
                <Select value={situacao} onValueChange={setSituacao}>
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
              <Button
                variant="outline"
                size="default"
                disabled={!haFiltros}
                onClick={limpar}
                className="mb-0.5"
              >
                <RotateCcw className="mr-2 size-4" />
                Limpar
              </Button>
            </div>
          </Panel>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi
              label="Proventos"
              value={brl(r.proventos)}
              hint={`Custo total (proventos + encargos): ${brl(r.custoTotal)}`}
              tone="positive"
              icon={<Coins className="size-4" />}
            />
            <Kpi
              label="Encargos patronais"
              value={brl(r.encargos)}
              hint={`${pct(r.proventos ? r.encargos / r.proventos : 0)} sobre proventos`}
              tone="warning"
              icon={<TrendingUp className="size-4" />}
            />
            <Kpi
              label="Líquido a pagar"
              value={brl(r.liquido)}
              hint={`Descontos: ${brl(r.descontos)}`}
              icon={<TrendingDown className="size-4" />}
            />
            <Kpi
              label="Empregados na folha"
              value={num(r.empregados, 0)}
              hint={`Custo médio: ${brl(r.empregados ? r.custoTotal / r.empregados : 0)}`}
              icon={<Users className="size-4" />}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Provisão 13º salário" value={brl(provisao13)} hint={`${prov13Filtrado.length} empregados`} />
            <Kpi label="Provisão de férias" value={brl(provisaoFerias)} hint={`${provFeriasFiltrado.length} empregados`} />
            <Kpi
              label="Horas extras"
              value={brl(r.horasExtrasValor)}
              hint={`${num(r.horasExtrasHoras, 1)} h · ${pct(r.proventos ? r.horasExtrasValor / r.proventos : 0)} dos proventos`}
              tone={r.proventos && r.horasExtrasValor / r.proventos > 0.05 ? "warning" : "default"}
            />
            <Kpi
              label="Turnover acumulado"
              value={pct(turnover)}
              hint={`${ativos} ativos · ${desligados} desligados`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Composição do custo por família de rubrica">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={porFamilia} margin={{ left: 10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="nome"
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                      height={60}
                    />
                    <YAxis
                      tickFormatter={(v: number) => brlCompact(v)}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    />
                    <Tooltip
                      formatter={(v: number) => brl(v)}
                      contentStyle={{
                        background: "var(--popover)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        color: "var(--popover-foreground)",
                      }}
                    />
                    <Bar dataKey="valor" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="Custo por empresa" description="Top 6 unidades por custo total">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={porEmpresa}
                      dataKey="custo"
                      nameKey="nome"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={2}
                    >
                      {porEmpresa.map((_, i) => (
                        <Cell key={i} fill={CORES[i % CORES.length]} />
                      ))}
                    </Pie>
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(v: number) => brl(v)}
                      contentStyle={{
                        background: "var(--popover)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        color: "var(--popover-foreground)",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <Panel title="Resumo financeiro" description="Valores da competência selecionada">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  {[
                    ["Proventos brutos", r.proventos],
                    ["Descontos", -r.descontos],
                    ["Líquido a pagar", r.liquido],
                    ["Encargos patronais", r.encargos],
                    ["Benefícios", r.beneficios],
                    ["Custo total", r.custoTotal],
                  ].map(([label, valor]) => (
                    <tr key={label as string}>
                      <td className="py-2 text-muted-foreground">{label as string}</td>
                      <td className="py-2 text-right tabular">{brl(valor as number)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}
    </AppShell>
  );
}
