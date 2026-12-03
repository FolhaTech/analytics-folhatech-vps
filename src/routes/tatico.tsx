import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Panel } from "@/components/Kpi";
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
  agruparPor,
  competencias,
  naCompetencia,
  useEmpregados,
  useEncargosInss,
  useMovimentos,
  useProgramacaoFerias,
  type Empregado,
} from "@/lib/folha";
import { brl, brlCompact, competenciaLabel, csvDownload, dateBR, num, pct, nomeEmpresa } from "@/lib/format";

export const Route = createFileRoute("/tatico")({
  head: () => ({
    meta: [
      { title: "Painel Tático | Folhatech Analytics" },
      {
        name: "description",
        content:
          "Custo por empresa e cargo, horas extras e calendário de férias da equipe.",
      },
      { property: "og:title", content: "Painel Tático | Folhatech Analytics" },
      {
        property: "og:description",
        content: "Custo por empresa, horas extras e planejamento de férias.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Tatico,
});

const TODOS = "todos";

type Filtros = {
  empresa: string[];
  departamento: string;
  centro: string;
  funcao: string;
  cargo: string;
  situacao: string;
};

const FILTROS_VAZIOS: Filtros = {
  empresa: [],
  departamento: TODOS,
  centro: TODOS,
  funcao: TODOS,
  cargo: TODOS,
  situacao: TODOS,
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

function Tatico() {
  const { data: movs = [] } = useMovimentos();
  const { data: emps = [] } = useEmpregados();
  const { data: prog = [] } = useProgramacaoFerias();
  const { data: encargosInss = [] } = useEncargosInss();
  const [comp, setComp] = useState("todas");
  const [f, setF] = useState<Filtros>(FILTROS_VAZIOS);

  const comps = useMemo(() => competencias(movs), [movs]);

  const empresas = useMemo(() => opcoes(emps, (e) => e.empresa), [emps]);
  const departamentos = useMemo(() => opcoes(emps, (e) => e.departamento), [emps]);
  const centros = useMemo(() => opcoes(emps, centroDe), [emps]);
  const funcoes = useMemo(() => opcoes(emps, (e) => e.funcao), [emps]);
  const cargos = useMemo(() => opcoes(emps, (e) => e.cargo), [emps]);

  const semFiltro = useMemo(
    () => Object.values(f).every((v) => (Array.isArray(v) ? v.length === 0 : v === TODOS)),
    [f],
  );

  const empregadosFiltrados = useMemo(
    () =>
      emps.filter(
        (e) =>
          (f.empresa.length === 0 || f.empresa.includes(e.empresa ?? "")) &&
          (f.departamento === TODOS || (e.departamento ?? "") === f.departamento) &&
          (f.centro === TODOS || centroDe(e) === f.centro) &&
          (f.funcao === TODOS || (e.funcao ?? "") === f.funcao) &&
          (f.cargo === TODOS || (e.cargo ?? "") === f.cargo) &&
          (f.situacao === TODOS ||
            (f.situacao === "ativo" ? !e.data_demissao : Boolean(e.data_demissao))),
      ),
    [emps, f],
  );

  const chaves = useMemo(
    () => new Set(empregadosFiltrados.map((e) => e.cod_epr)),
    [empregadosFiltrados],
  );
  const chavesIds = useMemo(
    () => new Set(empregadosFiltrados.map((e) => e.id)),
    [empregadosFiltrados],
  );

  const filtrados = useMemo(() => {
    const porComp = comp === "todas" ? movs : movs.filter((m) => m.competencia === comp);
    return semFiltro ? porComp : porComp.filter((m) => (m.empregado_id ? chavesIds.has(m.empregado_id) : chaves.has(m.cod_epr)));
  }, [movs, comp, semFiltro, chaves, chavesIds]);

  const cargoPorPessoa = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of emps) map.set(`${e.cod_epr}|${e.nome.toUpperCase()}`, e.cargo ?? "Não informado");
    return map;
  }, [emps]);

  // INSS patronal, RAT e terceiros (GPS rateada por empregado), na competência e nos filtros da tela.
  // A parte da guia sem empregado (ex.: pró-labore) só entra sem filtros.
  const empPorEmpresaCod = useMemo(() => new Map(emps.map((e) => [`${e.cod_emp}|${e.cod_epr}`, e])), [emps]);
  const empDoEncargo = (l: { cod_emp: number; cod_epr: number | null }) =>
    l.cod_epr == null ? undefined : empPorEmpresaCod.get(`${l.cod_emp}|${l.cod_epr}`);
  const encargosFiltrados = useMemo(
    () =>
      encargosInss.filter((l) => {
        if (!naCompetencia(l.competencia, comp)) return false;
        if (semFiltro) return true;
        const e = empDoEncargo(l);
        return !!e && chavesIds.has(e.id);
      }),
    [encargosInss, comp, semFiltro, chavesIds, empPorEmpresaCod],
  );

  const porEmpresa = useMemo(
    () =>
      agruparPor(filtrados, (m) => nomeEmpresa(m.empresa), {
        linhas: encargosFiltrados,
        chave: (l) => {
          const e = empDoEncargo(l);
          return e ? nomeEmpresa(e.empresa) : "Sem empregado vinculado";
        },
      }),
    [filtrados, encargosFiltrados, empPorEmpresaCod],
  );
  const porCargo = useMemo(
    () =>
      agruparPor(
        filtrados,
        (m) => cargoPorPessoa.get(`${m.cod_epr}|${m.nome_empregado.toUpperCase()}`) ?? "Não informado",
        { linhas: encargosFiltrados, chave: (l) => empDoEncargo(l)?.cargo ?? "Não informado" },
      ).slice(0, 12),
    [filtrados, cargoPorPessoa, encargosFiltrados, empPorEmpresaCod],
  );

  const totalCusto = porEmpresa.reduce((s, d) => s + d.custo, 0);

  const feriasOrdenadas = useMemo(
    () =>
      [...prog]
        .filter((p) => (semFiltro ? true : chaves.has(p.cod_epr)))
        .sort((a, b) => (a.inicio ?? "").localeCompare(b.inicio ?? "")),
    [prog, semFiltro, chaves],
  );

  return (
    <AppShell
      title="Painel Tático"
      subtitle="Custo por empresa, horas extras e planejamento de férias"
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
            <Button variant="ghost" size="sm" onClick={() => setF(FILTROS_VAZIOS)}>
              Limpar
            </Button>
          }
        >
          <div className="flex flex-wrap gap-3">
            <FiltroMulti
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
        </Panel>

        <Panel
          title="Custo por empresa"
          description="Proventos, encargos (FGTS, INSS patronal, RAT e terceiros), custos fornecidos e participação no custo total"
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                csvDownload(
                  "custo-por-empresa.csv",
                  porEmpresa.map((d) => ({
                    empresa: d.nome,
                    proventos: d.proventos.toFixed(2),
                    encargos: d.encargos.toFixed(2),
                    custos_fornecidos: d.custosFornecidos.toFixed(2),
                    horas_extras: d.he.toFixed(2),
                    custo_total: d.custo.toFixed(2),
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
              <BarChart data={porEmpresa.slice(0, 10)}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="nome"
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={70}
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
                  }}
                />
                <Bar dataKey="proventos" name="Proventos" stackId="a" fill="var(--chart-1)" />
                <Bar dataKey="encargos" name="Encargos" stackId="a" fill="var(--chart-2)" />
                <Bar
                  dataKey="custosFornecidos"
                  name="Custos fornecidos"
                  stackId="a"
                  fill="var(--chart-3)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2">Empresa</th>
                  <th className="py-2 text-right">Proventos</th>
                  <th className="py-2 text-right">Encargos</th>
                  <th className="py-2 text-right">Custos fornecidos</th>
                  <th className="py-2 text-right">Horas extras</th>
                  <th className="py-2 text-right">Custo total</th>
                  <th className="py-2 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {porEmpresa.map((d) => (
                  <tr key={d.nome}>
                    <td className="py-2">{d.nome}</td>
                    <td className="py-2 text-right tabular">{brl(d.proventos)}</td>
                    <td className="py-2 text-right tabular">{brl(d.encargos)}</td>
                    <td className="py-2 text-right tabular">{brl(d.custosFornecidos)}</td>
                    <td className="py-2 text-right tabular">{brl(d.he)}</td>
                    <td className="py-2 text-right tabular font-medium">{brl(d.custo)}</td>
                    <td className="py-2 text-right tabular text-muted-foreground">
                      {pct(totalCusto ? d.custo / totalCusto : 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Custo por cargo" description="12 cargos mais representativos">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  {porCargo.map((c) => (
                    <tr key={c.nome}>
                      <td className="py-2">{c.nome}</td>
                      <td className="py-2 text-right tabular">{brl(c.custo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel
            title="Horas extras por empresa"
            description="Peso das horas extras no custo da empresa"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2">Empresa</th>
                    <th className="py-2 text-right">HE</th>
                    <th className="py-2 text-right">% custo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {porEmpresa
                    .filter((d) => d.he > 0)
                    .sort((a, b) => b.he - a.he)
                    .map((d) => {
                      const p = d.custo ? d.he / d.custo : 0;
                      return (
                        <tr key={d.nome}>
                          <td className="py-2">{d.nome}</td>
                          <td className="py-2 text-right tabular">{brl(d.he)}</td>
                          <td
                            className={
                              "py-2 text-right tabular " +
                              (p > 0.1 ? "text-warning" : "text-muted-foreground")
                            }
                          >
                            {pct(p)}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

      </div>
    </AppShell>
  );
}
