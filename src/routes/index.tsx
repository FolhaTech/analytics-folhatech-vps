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
import {
  Building2,
  CalendarDays,
  Clock,
  Coins,
  Gift,
  Landmark,
  PiggyBank,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  TrendingDown,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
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
  competencias,
  isDeducaoBase,
  isFgts,
  resumir,
  useEmpregados,
  useEncargosInss,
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
      { title: "Painel Gerencial | Folhatech Analytics" },
      {
        name: "description",
        content:
          "Custo total de pessoal, encargos, provisões e headcount da folha de pagamento em visão gerencial.",
      },
      { property: "og:title", content: "Painel Gerencial | Folhatech Analytics" },
      {
        property: "og:description",
        content: "Visão executiva do custo de pessoal, encargos e provisões.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Gerencial,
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

function Gerencial() {
  const { data: movs = [], isLoading } = useMovimentos();
  const { data: emps = [] } = useEmpregados();
  const { data: p13 = [] } = useProvisoes13();
  const { data: pFerias = [] } = useProvisoesFerias();
  const { data: encargosInss = [] } = useEncargosInss();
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

  // FGTS: só as informativas de FGTS (mês, férias, 13º, rescisão, multa). As demais informativas são
  // custos fornecidos (vale refeição, seguro de vida, EPI...) e não entram aqui.
  const fgts = useMemo(
    () => filtrados.reduce((s, m) => (isFgts(m) ? s + m.valor_calculado : s), 0),
    [filtrados],
  );

  // INSS patronal, RAT e terceiros: GPS do Domínio rateada por empregado (proporcional aos proventos).
  // Segue competência e filtros como os movimentos; a parte sem empregado (ex.: pró-labore) só entra sem filtros de empregado.
  const filtroEmpregadoAtivo =
    empresa.length > 0 || depto !== TODOS || centro !== TODOS || funcao !== TODOS || cargo !== TODOS || situacao !== "todos";
  const encargosFiltrados = useMemo(() => {
    const alvo = comp !== "todas" ? comp.slice(0, 10) : null;
    return encargosInss.filter((l) => {
      if (alvo && String(l.competencia).slice(0, 10) !== alvo) return false;
      if (l.cod_epr == null) return !filtroEmpregadoAtivo;
      return empregadoPassa(empPorEmpresaCod.get(`${l.cod_emp}|${l.cod_epr}`));
    });
  }, [encargosInss, comp, empresa, depto, centro, funcao, cargo, situacao, empPorEmpresaCod, filtroEmpregadoAtivo]);
  const inss = useMemo(() => {
    let patronal = 0;
    let rat = 0;
    let terceiros = 0;
    for (const l of encargosFiltrados) {
      patronal += Number(l.patronal) || 0;
      rat += Number(l.rat) || 0;
      terceiros += Number(l.terceiros) || 0;
    }
    return { patronal, rat, terceiros };
  }, [encargosFiltrados]);

  // Composição do custo: proventos por família, custos informativos fornecidos (vale refeição, seguro...) na família
  // da rubrica, e os encargos separados em FGTS, INSS patronal, RAT e Terceiros (estes três vêm da GPS).
  // Descontos, informativas dedutoras e bases de cálculo não são custo e ficam de fora.
  const porFamilia = useMemo(() => {
    const map = new Map<string, number>();
    const somar = (k: string, v: number) => map.set(k, (map.get(k) ?? 0) + v);
    for (const m of filtrados) {
      if (isFgts(m)) continue; // entra abaixo, como FGTS
      if (m.tipo === "I") {
        if (!isDeducaoBase(m)) somar(FAMILIA_LABEL[m.familia === "ENCARGO" ? "OUTROS" : m.familia] ?? m.familia, m.valor_calculado);
      } else if (m.tipo === "P") {
        somar(FAMILIA_LABEL[m.familia === "ENCARGO" ? "OUTROS" : m.familia] ?? m.familia, m.valor_calculado);
      }
    }
    const custos = [...map.entries()].map(([nome, valor]) => ({ nome, valor, encargo: false }));
    const encargos = [
      { nome: "FGTS", valor: fgts, encargo: true },
      { nome: "INSS patronal", valor: inss.patronal, encargo: true },
      { nome: "RAT", valor: inss.rat, encargo: true },
      { nome: "Terceiros", valor: inss.terceiros, encargo: true },
    ];
    return [...custos, ...encargos].filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor);
  }, [filtrados, fgts, inss]);

  // Custos fornecidos: informativas que não são FGTS nem base de cálculo (vale refeição, seguro de vida, EPI...).
  const custosFornecidos = useMemo(
    () => filtrados.reduce((s, m) => (m.tipo === "I" && !isFgts(m) && !isDeducaoBase(m) ? s + m.valor_calculado : s), 0),
    [filtrados],
  );
  // Custo total da empresa = proventos + FGTS + INSS patronal + RAT + terceiros + custos fornecidos.
  const custoTotal = r.proventos + fgts + inss.patronal + inss.rat + inss.terceiros + custosFornecidos;

  // Custo por empresa com a mesma regra do custo total (encargos da GPS pela empresa/serviço do empregado).
  const porEmpresa = useMemo(() => {
    const map = new Map<string, number>();
    const somar = (k: string, v: number) => map.set(k, (map.get(k) ?? 0) + v);
    for (const m of filtrados) {
      if (m.tipo === "P" || (m.tipo === "I" && !isDeducaoBase(m))) somar(nomeEmpresa(m.empresa), m.valor_calculado);
    }
    for (const l of encargosFiltrados) {
      const e = l.cod_epr == null ? undefined : empPorEmpresaCod.get(`${l.cod_emp}|${l.cod_epr}`);
      const valor = (Number(l.patronal) || 0) + (Number(l.rat) || 0) + (Number(l.terceiros) || 0);
      somar(e ? nomeEmpresa(e.empresa) : "Sem empregado vinculado", valor);
    }
    return [...map.entries()]
      .map(([nome, custo]) => ({ nome, custo }))
      .filter((x) => x.custo > 0)
      .sort((a, b) => b.custo - a.custo)
      .slice(0, 6);
  }, [filtrados, encargosFiltrados, empPorEmpresaCod]);

  const comps = useMemo(() => competencias(movs), [movs]);

  // Período (AAAA-MM) da competência escolhida; em "todas", da primeira à última competência da base.
  const periodo = useMemo(() => {
    const mes = (c: string) => String(c).slice(0, 7);
    if (comp !== "todas") return { de: mes(comp), ate: mes(comp) };
    if (!comps.length) return null;
    return { de: mes(comps[0]!), ate: mes(comps[comps.length - 1]!) };
  }, [comp, comps]);
  const periodoLabel = periodo
    ? periodo.de === periodo.ate
      ? competenciaLabel(`${periodo.de}-01`)
      : `${competenciaLabel(`${periodo.de}-01`)} a ${competenciaLabel(`${periodo.ate}-01`)}`
    : "todo o histórico";

  const movimentacao = useMemo(() => {
    const mes = (d: string | null) => (d ? String(d).slice(0, 7) : "");
    const noPeriodo = (d: string | null) =>
      !!d && (!periodo || (mes(d) >= periodo.de && mes(d) <= periodo.ate));
    let admitidos = 0;
    let demitidos = 0;
    let ativosFim = 0;
    for (const e of empsFiltrados) {
      if (noPeriodo(e.admissao)) admitidos++;
      if (noPeriodo(e.data_demissao)) demitidos++;
      // Ativo no fim do período: admitido até o fim e sem demissão até o fim.
      const admitidoAte = !periodo || !e.admissao || mes(e.admissao) <= periodo.ate;
      const desligadoAte = !!e.data_demissao && (!periodo || mes(e.data_demissao) <= periodo.ate);
      if (admitidoAte && !desligadoAte) ativosFim++;
    }
    // Turnover = média entre admissões e desligamentos ÷ quadro ativo no fim do período.
    const turnover = ativosFim ? (admitidos + demitidos) / 2 / ativosFim : 0;
    return { admitidos, demitidos, ativosFim, turnover };
  }, [empsFiltrados, periodo]);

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
    <AppShell title="Painel Gerencial" subtitle="Visão gerencial da folha de pagamento">
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando dados da folha…</p>
      ) : (
        <div className="space-y-6">
          <Panel title="Filtros" description="Refine a visão gerencial por dimensões da folha">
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
              hint={`${num(r.empregados, 0)} empregados na folha`}
              tone="positive"
              icon={<Coins className="size-4" />}
            />
            <Kpi
              label="Descontos"
              value={brl(r.descontos)}
              hint={`${pct(r.proventos ? r.descontos / r.proventos : 0)} sobre proventos`}
              tone="negative"
              icon={<TrendingDown className="size-4" />}
            />
            <Kpi
              label="Líquido a pagar"
              value={brl(r.liquido)}
              hint="Proventos − descontos"
              icon={<Wallet className="size-4" />}
            />
            <Kpi
              label="Horas extras"
              value={brl(r.horasExtrasValor)}
              hint={`${num(r.horasExtrasHoras, 1)} h · ${pct(r.proventos ? r.horasExtrasValor / r.proventos : 0)} dos proventos`}
              tone={r.proventos && r.horasExtrasValor / r.proventos > 0.05 ? "warning" : "default"}
              icon={<Clock className="size-4" />}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi
              label="FGTS"
              value={brl(fgts)}
              hint={`${pct(r.proventos ? fgts / r.proventos : 0)} sobre proventos`}
              tone="warning"
              icon={<PiggyBank className="size-4" />}
            />
            <Kpi
              label="INSS patronal"
              value={brl(inss.patronal)}
              hint={`${pct(r.proventos ? inss.patronal / r.proventos : 0)} sobre proventos · GPS do Domínio`}
              tone="warning"
              icon={<Building2 className="size-4" />}
            />
            <Kpi
              label="RAT"
              value={brl(inss.rat)}
              hint={`${pct(r.proventos ? inss.rat / r.proventos : 0)} sobre proventos · risco de acidente de trabalho`}
              tone="warning"
              icon={<ShieldAlert className="size-4" />}
            />
            <Kpi
              label="Terceiros"
              value={brl(inss.terceiros)}
              hint={`${pct(r.proventos ? inss.terceiros / r.proventos : 0)} sobre proventos · Sistema S, salário-educação`}
              tone="warning"
              icon={<Landmark className="size-4" />}
            />
          </div>
          {filtroEmpregadoAtivo && (inss.patronal || inss.rat || inss.terceiros) ? (
            <p className="-mt-3 text-xs text-muted-foreground">
              Com filtros, INSS patronal, RAT e terceiros são a parte da guia de cada empresa rateada pelos proventos
              dos empregados filtrados.
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Kpi
              label="Provisão de férias"
              value={brl(provisaoFerias)}
              hint={`${provFeriasFiltrado.length} empregados`}
              icon={<CalendarDays className="size-4" />}
            />
            <Kpi
              label="Provisão de 13º salário"
              value={brl(provisao13)}
              hint={`${prov13Filtrado.length} empregados`}
              icon={<Gift className="size-4" />}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi
              label="Colaboradores"
              value={num(movimentacao.ativosFim, 0)}
              hint={`Ativos no fim do período · ${num(r.empregados, 0)} com lançamento na folha`}
              icon={<Users className="size-4" />}
            />
            <Kpi
              label="Admitidos"
              value={num(movimentacao.admitidos, 0)}
              hint={periodoLabel}
              tone="positive"
              icon={<UserPlus className="size-4" />}
            />
            <Kpi
              label="Demitidos"
              value={num(movimentacao.demitidos, 0)}
              hint={periodoLabel}
              tone="negative"
              icon={<UserMinus className="size-4" />}
            />
            <Kpi
              label="Turnover acumulado"
              value={pct(movimentacao.turnover)}
              hint={`(admitidos + demitidos) ÷ 2 ÷ ${num(movimentacao.ativosFim, 0)} colaboradores`}
              icon={<RefreshCw className="size-4" />}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel
              title="Composição do custo por família de rubrica"
              description="Encargos (em destaque): FGTS, INSS patronal, RAT e Terceiros"
            >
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
                    <Bar dataKey="valor" fill="var(--chart-1)" radius={[4, 4, 0, 0]}>
                      {porFamilia.map((f) => (
                        <Cell key={f.nome} fill={f.encargo ? "var(--chart-3)" : "var(--chart-1)"} />
                      ))}
                    </Bar>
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

          <Panel
            title="Resumo financeiro"
            description="Custo total = proventos + FGTS + INSS patronal + RAT + terceiros + custos fornecidos"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  {(
                    [
                      ["Proventos brutos", r.proventos],
                      ["Descontos", -r.descontos],
                      ["Líquido a pagar", r.liquido],
                      ["FGTS", fgts],
                      ["INSS patronal", inss.patronal],
                      ["RAT", inss.rat],
                      ["Terceiros", inss.terceiros],
                      ["Custos fornecidos (vale refeição, seguro, EPI...)", custosFornecidos],
                      ["Benefícios pagos na folha (já nos proventos)", r.beneficios],
                    ] as [string, number][]
                  ).map(([label, valor]) => (
                    <tr key={label}>
                      <td className="py-2 text-muted-foreground">{label}</td>
                      <td className="py-2 text-right tabular">{brl(valor)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="py-2">Custo total</td>
                    <td className="py-2 text-right tabular">{brl(custoTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}
    </AppShell>
  );
}
