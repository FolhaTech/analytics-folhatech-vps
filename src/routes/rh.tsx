import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Download,
  UserMinus,
  UserPlus,
  Users,
  Clock,
  CalendarX,
  Wallet,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { Kpi, Panel } from "@/components/Kpi";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  competencias,
  useEmpregados,
  useMovimentos,
  useProgramacaoFerias,
  type Empregado,
  type Movimento,
} from "@/lib/folha";
import {
  brl,
  brlCompact,
  competenciaLabel,
  csvDownload,
  dateBR,
  num,
  pct,
  nomeEmpresa,
} from "@/lib/format";

export const Route = createFileRoute("/rh")({
  head: () => ({
    meta: [
      { title: "Indicadores de RH | Folhatech Analytics" },
      {
        name: "description",
        content:
          "Headcount, turnover, absenteísmo e horas extras com filtros por empresa, departamento, centro de custo, função e cargo.",
      },
      { property: "og:title", content: "Indicadores de RH | Folhatech Analytics" },
      {
        property: "og:description",
        content: "Painel de RH com headcount, turnover, absenteísmo e horas extras.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RH,
});

const TODOS = "todos";
const JORNADA_MES = 220;

type Filtros = {
  empresa: string;
  departamento: string;
  centro: string;
  funcao: string;
  cargo: string;
  situacao: string;
};

const centroDe = (e: Empregado) => e.departamento ?? "Não informado";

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

function DistTabela({
  linhas,
  coluna,
}: {
  linhas: { nome: string; qtd: number; share: number }[];
  coluna: string;
}) {
  if (!linhas.length)
    return <p className="text-sm text-muted-foreground">Sem informação no recorte.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
            <th className="py-2">{coluna}</th>
            <th className="py-2 text-right">Qtd.</th>
            <th className="py-2 text-right">%</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {linhas.map((l) => (
            <tr key={l.nome}>
              <td className="py-2">
                <p className="truncate">{l.nome}</p>
                <div className="mt-1 h-1.5 w-full rounded-full bg-muted">
                  <div
                    className="h-1.5 rounded-full bg-[var(--chart-1)]"
                    style={{ width: `${Math.max(l.share * 100, 2)}%` }}
                  />
                </div>
              </td>
              <td className="py-2 text-right tabular">{num(l.qtd, 0)}</td>
              <td className="py-2 text-right tabular text-muted-foreground">
                {pct(l.share)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}


function RH() {
  const { data: emps = [] } = useEmpregados();
  const { data: movs = [] } = useMovimentos();
  const { data: prog = [] } = useProgramacaoFerias();

  const [comp, setComp] = useState("todas");
  const [f, setF] = useState<Filtros>({
    empresa: TODOS,
    departamento: TODOS,
    centro: TODOS,
    funcao: TODOS,
    cargo: TODOS,
    situacao: TODOS,
  });

  const comps = useMemo(() => competencias(movs), [movs]);

  const empresas = useMemo(() => opcoes(emps, (e) => e.empresa), [emps]);
  const departamentos = useMemo(() => opcoes(emps, (e) => e.departamento), [emps]);
  const centros = useMemo(() => opcoes(emps, centroDe), [emps]);
  const funcoes = useMemo(() => opcoes(emps, (e) => e.funcao), [emps]);
  const cargos = useMemo(() => opcoes(emps, (e) => e.cargo), [emps]);

  const empregadosFiltrados = useMemo(
    () =>
      emps.filter(
        (e) =>
          (f.empresa === TODOS || (e.empresa ?? "") === f.empresa) &&
          (f.departamento === TODOS || (e.departamento ?? "") === f.departamento) &&
          (f.centro === TODOS || centroDe(e) === f.centro) &&
          (f.funcao === TODOS || (e.funcao ?? "") === f.funcao) &&
          (f.cargo === TODOS || (e.cargo ?? "") === f.cargo) &&
          (f.situacao === TODOS ||
            (f.situacao === "ativo" ? !e.data_demissao : Boolean(e.data_demissao))),
      ),
    [emps, f],
  );

  const chavesFiltradas = useMemo(
    () => new Set(empregadosFiltrados.map((e) => e.cod_epr)),
    [empregadosFiltrados],
  );
  const chavesFiltradasIds = useMemo(
    () => new Set(empregadosFiltrados.map((e) => e.id)),
    [empregadosFiltrados],
  );

  const feriasOrdenadas = useMemo(
    () =>
      prog
        .filter((p) => chavesFiltradas.has(p.cod_epr))
        .sort((a, b) => (a.inicio ?? "").localeCompare(b.inicio ?? "")),
    [prog, chavesFiltradas],
  );


  const movsFiltrados = useMemo(
    () =>
      movs.filter(
        (m: Movimento) =>
          (m.empregado_id ? chavesFiltradasIds.has(m.empregado_id) : chavesFiltradas.has(m.cod_epr)) &&
          (comp === "todas" || m.competencia === comp),
      ),
    [movs, chavesFiltradas, chavesFiltradasIds, comp],
  );

  const periodo = comp === "todas" ? null : comp;

  const headcount = empregadosFiltrados.filter((e) => !e.data_demissao).length;

  const admissoes = useMemo(
    () =>
      empregadosFiltrados.filter((e) =>
        periodo ? (e.admissao ?? "").slice(0, 7) === periodo : Boolean(e.admissao),
      ),
    [empregadosFiltrados, periodo],
  );
  const demissoes = useMemo(
    () =>
      empregadosFiltrados.filter((e) =>
        periodo
          ? (e.data_demissao ?? "").slice(0, 7) === periodo
          : Boolean(e.data_demissao),
      ),
    [empregadosFiltrados, periodo],
  );

  const admPeriodo = periodo ? admissoes.length : 0;
  const demPeriodo = demissoes.length;
  const baseHeadcount = headcount + demPeriodo;
  const turnover = baseHeadcount ? (admPeriodo + demPeriodo) / 2 / baseHeadcount : 0;
  const turnoverDesl = baseHeadcount ? demPeriodo / baseHeadcount : 0;

  const ausencias = useMemo(() => {
    let horas = 0;
    let dias = 0;
    let valor = 0;
    for (const m of movsFiltrados) {
      if (m.familia !== "FALTAS" || m.tipo !== "D") continue;
      valor += m.valor_calculado;
      if (m.unidade === "Horas") horas += m.valor_informado;
      else if (m.unidade === "Dias") dias += m.valor_informado;
    }
    const horasTotais = horas + dias * 7.33;
    const mesesNoFiltro = comp === "todas" ? Math.max(comps.length, 1) : 1;
    const base = headcount * JORNADA_MES * mesesNoFiltro;
    return { horas, dias, valor, horasTotais, taxa: base ? horasTotais / base : 0 };
  }, [movsFiltrados, headcount, comp, comps.length]);

  const he = useMemo(() => {
    let horas = 0;
    let valor = 0;
    const pessoas = new Set<number>();
    for (const m of movsFiltrados) {
      if (m.familia !== "HORAS_EXTRAS" || m.tipo !== "P") continue;
      valor += m.valor_calculado;
      pessoas.add(m.cod_epr);
      if (m.unidade === "Horas") horas += m.valor_informado;
    }
    return { horas, valor, pessoas: pessoas.size };
  }, [movsFiltrados]);

  const porDepto = useMemo(() => {
    const map = new Map<
      string,
      { ativos: number; adm: number; dem: number; he: number; faltas: number }
    >();
    const get = (k: string) =>
      map.get(k) ?? { ativos: 0, adm: 0, dem: 0, he: 0, faltas: 0 };
    for (const e of empregadosFiltrados) {
      const k = e.departamento || "Não informado";
      const cur = get(k);
      if (!e.data_demissao) cur.ativos++;
      if (periodo ? (e.admissao ?? "").slice(0, 7) === periodo : false) cur.adm++;
      if (
        periodo
          ? (e.data_demissao ?? "").slice(0, 7) === periodo
          : Boolean(e.data_demissao)
      )
        cur.dem++;
      map.set(k, cur);
    }
    for (const m of movsFiltrados) {
      const k = m.departamento || "Não informado";
      const cur = get(k);
      if (m.familia === "HORAS_EXTRAS" && m.tipo === "P" && m.unidade === "Horas")
        cur.he += m.valor_informado;
      if (m.familia === "FALTAS" && m.tipo === "D")
        cur.faltas +=
          m.unidade === "Horas"
            ? m.valor_informado
            : m.unidade === "Dias"
              ? m.valor_informado * 7.33
              : 0;
      map.set(k, cur);
    }
    return [...map.entries()]
      .map(([nome, v]) => ({
        nome,
        ...v,
        absenteismo: v.ativos ? v.faltas / (v.ativos * JORNADA_MES) : 0,
      }))
      .sort((a, b) => b.ativos - a.ativos);
  }, [empregadosFiltrados, movsFiltrados, periodo]);

  const rankingHE = useMemo(() => {
    const map = new Map<string, { horas: number; valor: number; depto: string }>();
    for (const m of movsFiltrados) {
      if (m.familia !== "HORAS_EXTRAS" || m.tipo !== "P") continue;
      const k = `${m.cod_epr} - ${m.nome_empregado}`;
      const cur = map.get(k) ?? {
        horas: 0,
        valor: 0,
        depto: m.departamento ?? "Não informado",
      };
      cur.valor += m.valor_calculado;
      if (m.unidade === "Horas") cur.horas += m.valor_informado;
      map.set(k, cur);
    }
    return [...map.entries()]
      .map(([nome, v]) => ({ nome, ...v }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 15);
  }, [movsFiltrados]);

  const faixasTempoCasa = useMemo(() => {
    const hoje = new Date();
    const faixas = [
      { nome: "< 1 ano", qtd: 0 },
      { nome: "1 a 3 anos", qtd: 0 },
      { nome: "3 a 5 anos", qtd: 0 },
      { nome: "5 a 10 anos", qtd: 0 },
      { nome: "> 10 anos", qtd: 0 },
    ];
    for (const e of empregadosFiltrados) {
      if (e.data_demissao || !e.admissao) continue;
      const anos =
        (hoje.getTime() - new Date(e.admissao).getTime()) / (365.25 * 24 * 3600 * 1000);
      const i = anos < 1 ? 0 : anos < 3 ? 1 : anos < 5 ? 2 : anos < 10 ? 3 : 4;
      faixas[i]!.qtd++;
    }
    return faixas;
  }, [empregadosFiltrados]);

  const salarios = useMemo(() => {
    const vals = empregadosFiltrados
      .filter((e) => !e.data_demissao && (e.salario ?? 0) > 0)
      .map((e) => Number(e.salario));
    if (!vals.length) return { media: 0, mediana: 0, min: 0, max: 0, qtd: 0, folha: 0 };
    const ord = [...vals].sort((a, b) => a - b);
    const soma = ord.reduce((s, v) => s + v, 0);
    const meio = Math.floor(ord.length / 2);
    return {
      media: soma / ord.length,
      mediana: ord.length % 2 ? ord[meio]! : (ord[meio - 1]! + ord[meio]!) / 2,
      min: ord[0]!,
      max: ord[ord.length - 1]!,
      qtd: ord.length,
      folha: soma,
    };
  }, [empregadosFiltrados]);

  const contar = (
    lista: Empregado[],
    get: (e: Empregado) => string | null | undefined,
  ) => {
    const map = new Map<string, number>();
    for (const e of lista) {
      const k = (get(e) || "").trim() || "Não informado";
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    const total = lista.length || 1;
    return [...map.entries()]
      .map(([nome, qtd]) => ({ nome, qtd, share: qtd / total }))
      .sort((a, b) => b.qtd - a.qtd);
  };

  const porSituacao = useMemo(
    () =>
      contar(empregadosFiltrados, (e) =>
        e.situacao || (e.data_demissao ? "Demitido" : "Trabalhando"),
      ),
    [empregadosFiltrados],
  );

  const porEscolaridade = useMemo(
    () => contar(empregadosFiltrados, (e) => e.grau_instrucao),
    [empregadosFiltrados],
  );

  const motivosDesligamento = useMemo(
    () => contar(demissoes, (e) => e.motivo_demissao),
    [demissoes],
  );

  const evolucaoHeadcount = useMemo(() => {
    const datas = empregadosFiltrados
      .map((e) => e.admissao)
      .filter(Boolean)
      .sort() as string[];
    if (!datas.length) return [];
    const hoje = new Date();
    const fim = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    const primeiro = new Date(datas[0]!);
    let inicio = new Date(primeiro.getFullYear(), primeiro.getMonth(), 1);
    const maxMeses = 36;
    const limite = new Date(fim.getFullYear(), fim.getMonth() - (maxMeses - 1), 1);
    if (inicio < limite) inicio = limite;
    const serie: { mes: string; ativos: number; adm: number; dem: number }[] = [];
    for (let d = new Date(inicio); d <= fim; d.setMonth(d.getMonth() + 1)) {
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      let ativos = 0;
      let adm = 0;
      let dem = 0;
      for (const e of empregadosFiltrados) {
        const a = (e.admissao ?? "").slice(0, 7);
        const s = (e.data_demissao ?? "").slice(0, 7);
        if (a && a === ym) adm++;
        if (s && s === ym) dem++;
        if (a && a <= ym && (!s || s > ym)) ativos++;
      }
      serie.push({ mes: ym, ativos, adm, dem });
    }
    return serie;
  }, [empregadosFiltrados]);



  return (
    <AppShell
      title="Indicadores de RH"
      subtitle="Headcount, turnover, absenteísmo e horas extras"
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
        <Panel
          title="Filtros"
          description="Recorte por empresa, departamento, centro de custo, função, cargo e situação"
          actions={
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setF({
                  empresa: TODOS,
                  departamento: TODOS,
                  centro: TODOS,
                  funcao: TODOS,
                  cargo: TODOS,
                  situacao: TODOS,
                })
              }
            >
              Limpar
            </Button>
          }
        >
          <div className="flex flex-wrap gap-3">
            <FiltroSelect
              format={nomeEmpresa}
              label="Empresa"
              value={f.empresa}
              onChange={(v) => setF((s) => ({ ...s, empresa: v }))}
              options={empresas}
            />
            <FiltroSelect
              label="Departamento"
              value={f.departamento}
              onChange={(v) => setF((s) => ({ ...s, departamento: v }))}
              options={departamentos}
            />
            <FiltroSelect
              label="Centro de custo"
              value={f.centro}
              onChange={(v) => setF((s) => ({ ...s, centro: v }))}
              options={centros}
            />
            <FiltroSelect
              label="Função"
              value={f.funcao}
              onChange={(v) => setF((s) => ({ ...s, funcao: v }))}
              options={funcoes}
            />
            <FiltroSelect
              label="Cargo"
              value={f.cargo}
              onChange={(v) => setF((s) => ({ ...s, cargo: v }))}
              options={cargos}
            />
            <div className="min-w-40 flex-1">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Situação
              </p>
              <Select
                value={f.situacao}
                onValueChange={(v) => setF((s) => ({ ...s, situacao: v }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos</SelectItem>
                  <SelectItem value="ativo">Ativo</SelectItem>
                  <SelectItem value="dem">Demitido</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {empregadosFiltrados.length} empregados no recorte •{" "}
            {movsFiltrados.length} lançamentos considerados
          </p>
        </Panel>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <Kpi
            label="Headcount ativo"
            value={num(headcount, 0)}
            hint={`${empregadosFiltrados.length} no cadastro`}
            icon={<Users className="size-4" />}
          />
          <Kpi
            label="Admissões"
            value={num(admPeriodo, 0)}
            hint={periodo ? competenciaLabel(periodo) : "selecione uma competência"}
            tone="positive"
            icon={<UserPlus className="size-4" />}
          />
          <Kpi
            label="Desligamentos"
            value={num(demPeriodo, 0)}
            hint={periodo ? competenciaLabel(periodo) : "acumulado"}
            tone="negative"
            icon={<UserMinus className="size-4" />}
          />
          <Kpi
            label="Turnover"
            value={pct(turnover)}
            hint={`Desligamento: ${pct(turnoverDesl)}`}
            tone={turnover > 0.03 ? "warning" : "default"}
          />
          <Kpi
            label="Absenteísmo"
            value={pct(ausencias.taxa)}
            hint={`${num(ausencias.horasTotais, 1)} h de ausência`}
            tone={ausencias.taxa > 0.02 ? "warning" : "default"}
            icon={<CalendarX className="size-4" />}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <Kpi
            label="Média salarial"
            value={brl(salarios.media)}
            hint={`Mediana ${brlCompact(salarios.mediana)} • ${num(salarios.qtd, 0)} salários`}
            icon={<Wallet className="size-4" />}
          />

          <Kpi
            label="Horas extras"
            value={num(he.horas, 1)}
            hint="horas lançadas no recorte"
            icon={<Clock className="size-4" />}
          />
          <Kpi label="Valor de horas extras" value={brl(he.valor)} hint="proventos de HE" />
          <Kpi
            label="Pessoas com HE"
            value={num(he.pessoas, 0)}
            hint={headcount ? `${pct(he.pessoas / headcount)} do quadro` : "sem quadro ativo"}
          />
          <Kpi
            label="Custo de faltas"
            value={brl(ausencias.valor)}
            hint={`${num(ausencias.dias, 1)} dias + ${num(ausencias.horas, 1)} h`}
            tone="negative"
          />
        </div>

        <Panel
          title="Evolução do headcount"
          description="Quadro ativo ao fim de cada mês, com admissões e desligamentos"
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                csvDownload(
                  "evolucao-headcount.csv",
                  evolucaoHeadcount.map((p) => ({
                    mes: p.mes,
                    ativos: p.ativos,
                    admissoes: p.adm,
                    desligamentos: p.dem,
                  })),
                )
              }
            >
              <Download className="size-4" /> CSV
            </Button>
          }
        >
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={evolucaoHeadcount}>
                <defs>
                  <linearGradient id="gradHeadcount" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="mes"
                  tickFormatter={(v: string) => competenciaLabel(v)}
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  minTickGap={16}
                />
                <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <Tooltip
                  labelFormatter={(v: string) => competenciaLabel(v)}
                  formatter={(v: number) => num(v, 0)}
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="ativos"
                  name="Headcount"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  fill="url(#gradHeadcount)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {!evolucaoHeadcount.length ? (
            <p className="text-sm text-muted-foreground">
              Sem datas de admissão suficientes para montar a série.
            </p>
          ) : null}
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Situação do quadro" description="Trabalhando, demitido, afastado etc.">
            <DistTabela linhas={porSituacao} coluna="Situação" />
          </Panel>
          <Panel title="Escolaridade" description="Grau de instrução do cadastro">
            <DistTabela linhas={porEscolaridade} coluna="Grau de instrução" />
          </Panel>
        </div>

        <Panel
          title="Motivos de desligamento"
          description={
            periodo
              ? `Desligamentos de ${competenciaLabel(periodo)}`
              : "Desligamentos acumulados no cadastro"
          }
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                csvDownload(
                  "motivos-desligamento.csv",
                  motivosDesligamento.map((m) => ({
                    motivo: m.nome,
                    quantidade: m.qtd,
                    participacao: (m.share * 100).toFixed(1),
                  })),
                )
              }
            >
              <Download className="size-4" /> CSV
            </Button>
          }
        >
          {motivosDesligamento.length ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={motivosDesligamento.slice(0, 8)} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      allowDecimals={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="nome"
                      width={150}
                      tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                    />
                    <Tooltip
                      formatter={(v: number) => `${num(v, 0)} desligamentos`}
                      contentStyle={{
                        background: "var(--popover)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                      }}
                    />
                    <Bar dataKey="qtd" name="Quantidade" fill="var(--chart-3)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <DistTabela linhas={motivosDesligamento} coluna="Motivo" />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nenhum desligamento no recorte selecionado.
            </p>
          )}
        </Panel>



        <Panel
          title="Indicadores por departamento"
          description="Quadro, movimentação, horas extras e absenteísmo"
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                csvDownload(
                  "indicadores-rh.csv",
                  porDepto.map((d) => ({
                    departamento: d.nome,
                    ativos: d.ativos,
                    admissoes: d.adm,
                    desligamentos: d.dem,
                    horas_extras: d.he.toFixed(2),
                    horas_ausencia: d.faltas.toFixed(2),
                    absenteismo: (d.absenteismo * 100).toFixed(2),
                  })),
                )
              }
            >
              <Download className="size-4" /> CSV
            </Button>
          }
        >
          <div className="mb-6 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={porDepto.slice(0, 10)}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="nome"
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={70}
                />
                <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <Tooltip
                  formatter={(v: number, n: string) =>
                    n === "he" ? `${num(v, 1)} h` : num(v, 0)
                  }
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                  }}
                />
                <Bar dataKey="ativos" name="Ativos" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="he" name="Horas extras" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2">Departamento</th>
                  <th className="py-2 text-right">Ativos</th>
                  <th className="py-2 text-right">Admissões</th>
                  <th className="py-2 text-right">Desligamentos</th>
                  <th className="py-2 text-right">Horas extras</th>
                  <th className="py-2 text-right">Absenteísmo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {porDepto.map((d) => (
                  <tr key={d.nome}>
                    <td className="py-2">{d.nome}</td>
                    <td className="py-2 text-right tabular">{num(d.ativos, 0)}</td>
                    <td className="py-2 text-right tabular">{num(d.adm, 0)}</td>
                    <td className="py-2 text-right tabular">{num(d.dem, 0)}</td>
                    <td className="py-2 text-right tabular">{num(d.he, 1)}</td>
                    <td
                      className={
                        "py-2 text-right tabular " +
                        (d.absenteismo > 0.02 ? "text-warning" : "text-muted-foreground")
                      }
                    >
                      {pct(d.absenteismo)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Ranking de horas extras" description="15 maiores no recorte">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2">Empregado</th>
                    <th className="py-2 text-right">Horas</th>
                    <th className="py-2 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rankingHE.map((r) => (
                    <tr key={r.nome}>
                      <td className="py-2">
                        <p className="truncate">{r.nome}</p>
                        <p className="text-xs text-muted-foreground">{r.depto}</p>
                      </td>
                      <td className="py-2 text-right tabular">{num(r.horas, 1)}</td>
                      <td className="py-2 text-right tabular">{brlCompact(r.valor)}</td>
                    </tr>
                  ))}
                  {!rankingHE.length ? (
                    <tr>
                      <td className="py-4 text-sm text-muted-foreground" colSpan={3}>
                        Nenhuma hora extra no recorte selecionado.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title="Tempo de casa" description="Distribuição do quadro ativo">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={faixasTempoCasa}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="nome"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <Tooltip
                    formatter={(v: number) => `${num(v, 0)} empregados`}
                    contentStyle={{
                      background: "var(--popover)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                    }}
                  />
                  <Bar dataKey="qtd" name="Empregados" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        <Panel
          title="Calendário de férias"
          description={`${feriasOrdenadas.length} períodos programados`}
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                csvDownload(
                  "calendario-ferias.csv",
                  feriasOrdenadas.map((f2) => ({
                    empregado: f2.nome,
                    inicio: f2.inicio ?? "",
                    fim: f2.fim ?? "",
                    dias_direito: f2.dias_direito,
                    gozados: f2.gozados,
                    restante: f2.restante,
                    limite: f2.limite ?? "",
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
                  <th className="py-2">Empregado</th>
                  <th className="py-2">Início</th>
                  <th className="py-2">Fim</th>
                  <th className="py-2 text-center">Dias de direito</th>
                  <th className="py-2 text-center">Gozados</th>
                  <th className="py-2 text-center">Restante</th>
                  <th className="py-2 text-center">Limite</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {feriasOrdenadas.map((fe) => (
                  <tr key={fe.id}>
                    <td className="py-2">{fe.nome}</td>
                    <td className="py-2 tabular">{dateBR(fe.inicio)}</td>
                    <td className="py-2 tabular">{dateBR(fe.fim)}</td>
                    <td className="py-2 text-center tabular">{num(fe.dias_direito, 0)}</td>
                    <td className="py-2 text-center tabular">{num(fe.gozados, 0)}</td>
                    <td className="py-2 text-center tabular">{num(fe.restante, 0)}</td>
                    <td className="py-2 text-center tabular text-muted-foreground">
                      {dateBR(fe.limite)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
