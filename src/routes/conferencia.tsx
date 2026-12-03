import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { FiltroMulti } from "@/components/FiltroMulti";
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
  isDeducaoBase,
  isFgts,
  useEmpregados,
  useEncargosInss,
  useMovimentos,
  type Empregado,
  type Movimento,
} from "@/lib/folha";
import { brl, competenciaLabel, csvDownload, nomeEmpresa, num } from "@/lib/format";

export const Route = createFileRoute("/conferencia")({
  head: () => ({
    meta: [
      { title: "Conferência da folha | Folhatech Analytics" },
      {
        name: "description",
        content:
          "Totais, resumo por rubrica, situações e informativas da folha por empresa e serviço, no formato do extrato mensal do Domínio.",
      },
      { property: "og:title", content: "Conferência da folha | Folhatech Analytics" },
      { property: "og:description", content: "Conferência da folha por empresa e serviço." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Conferencia,
});

// Mesma classificação do extrato do Domínio: P provento, D desconto, I informativa, ID informativa dedutora.
// As informativas trazem o FGTS e também custos fornecidos (vale refeição, seguro de vida, EPI...).
const TIPO_LABEL: Record<string, string> = {
  P: "Provento",
  D: "Desconto",
  I: "Informativa",
  ID: "Informativa dedutora",
};
const ORDEM_TIPO: Record<string, number> = { P: 0, D: 1, I: 2, ID: 3 };

type Totais = {
  proventos: number;
  descontos: number;
  informativa: number;
  fgts: number;
  fornecidos: number;
  dedutora: number;
  pessoas: Set<string>;
};

const vazio = (): Totais => ({
  proventos: 0,
  descontos: 0,
  informativa: 0,
  fgts: 0,
  fornecidos: 0,
  dedutora: 0,
  pessoas: new Set(),
});

function somar(t: Totais, m: Movimento) {
  if (m.tipo === "P") t.proventos += m.valor_calculado;
  else if (m.tipo === "D") t.descontos += m.valor_calculado;
  else if (m.tipo === "I") {
    t.informativa += m.valor_calculado;
    if (isFgts(m)) t.fgts += m.valor_calculado;
    else if (!isDeducaoBase(m)) t.fornecidos += m.valor_calculado;
  } else if (m.tipo === "ID") t.dedutora += m.valor_calculado;
  t.pessoas.add(`${m.empresa ?? ""}|${m.cod_epr}`);
}

function Conferencia() {
  const { data: movs = [], isLoading } = useMovimentos();
  const { data: emps = [] } = useEmpregados();
  const { data: encargosInss = [] } = useEncargosInss();
  const [comp, setComp] = useState<string>("");
  const [empresas, setEmpresas] = useState<string[]>([]);

  const comps = useMemo(() => competencias(movs), [movs]);
  const compAtual = comp || comps[comps.length - 1] || "";

  const opcoesEmpresa = useMemo(
    () => [...new Set(movs.map((m) => (m.empresa ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [movs],
  );

  const base = useMemo(
    () =>
      movs.filter(
        (m) =>
          String(m.competencia).slice(0, 10) === compAtual.slice(0, 10) &&
          (empresas.length === 0 || empresas.includes((m.empresa ?? "").trim())),
      ),
    [movs, compAtual, empresas],
  );

  const empById = useMemo(() => new Map(emps.map((e) => [e.id, e])), [emps]);
  const empPorCod = useMemo(() => {
    const map = new Map<number, Empregado>();
    for (const e of emps) map.set(e.cod_epr, e);
    return map;
  }, [emps]);
  const empDe = (m: Movimento) => (m.empregado_id ? empById.get(m.empregado_id) : undefined) ?? empPorCod.get(m.cod_epr);

  const geral = useMemo(() => {
    const t = vazio();
    for (const m of base) somar(t, m);
    return t;
  }, [base]);

  const porServico = useMemo(() => {
    const map = new Map<string, Totais>();
    for (const m of base) {
      const k = (m.empresa ?? "").trim() || "Não informado";
      const t = map.get(k) ?? vazio();
      somar(t, m);
      map.set(k, t);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
  }, [base]);

  const porRubrica = useMemo(() => {
    const map = new Map<
      string,
      { codigo: number | null; rubrica: string; tipo: string; valor: number; referencia: number; unidade: string | null; pessoas: Set<number> }
    >();
    for (const m of base) {
      const k = `${m.tipo}|${m.codigo_rubrica ?? ""}|${m.rubrica}`;
      const cur = map.get(k) ?? {
        codigo: m.codigo_rubrica,
        rubrica: m.rubrica,
        tipo: m.tipo,
        valor: 0,
        referencia: 0,
        unidade: m.unidade,
        pessoas: new Set<number>(),
      };
      cur.valor += m.valor_calculado;
      cur.referencia += m.valor_informado;
      cur.pessoas.add(m.cod_epr);
      map.set(k, cur);
    }
    return [...map.values()].sort(
      (a, b) => (ORDEM_TIPO[a.tipo] ?? 9) - (ORDEM_TIPO[b.tipo] ?? 9) || (a.codigo ?? 0) - (b.codigo ?? 0),
    );
  }, [base]);

  const situacoes = useMemo(() => {
    const vistos = new Map<string, Empregado | undefined>();
    for (const m of base) {
      const k = `${m.empresa ?? ""}|${m.cod_epr}`;
      if (!vistos.has(k)) vistos.set(k, empDe(m));
    }
    const contagem = new Map<string, number>();
    let admissoes = 0;
    let demissoes = 0;
    const mes = compAtual.slice(0, 7);
    for (const e of vistos.values()) {
      const s = e?.situacao?.trim() || "Não informado";
      contagem.set(s, (contagem.get(s) ?? 0) + 1);
      if (e?.admissao && String(e.admissao).slice(0, 7) === mes) admissoes++;
      if (e?.data_demissao && String(e.data_demissao).slice(0, 7) === mes) demissoes++;
    }
    return { total: vistos.size, contagem: [...contagem.entries()].sort((a, b) => b[1] - a[1]), admissoes, demissoes };
  }, [base, compAtual, empById, empPorCod]);

  // INSS patronal, RAT e terceiros da GPS (rateados por empregado), na competência e empresas/serviços escolhidos.
  const empPorEmpresaCod = useMemo(() => new Map(emps.map((e) => [`${e.cod_emp}|${e.cod_epr}`, e])), [emps]);
  const inss = useMemo(() => {
    const t = { patronal: 0, rat: 0, terceiros: 0 };
    for (const l of encargosInss) {
      if (String(l.competencia).slice(0, 10) !== compAtual.slice(0, 10)) continue;
      if (empresas.length) {
        const e = l.cod_epr == null ? undefined : empPorEmpresaCod.get(`${l.cod_emp}|${l.cod_epr}`);
        if (!e || !empresas.includes((e.empresa ?? "").trim())) continue;
      }
      t.patronal += Number(l.patronal) || 0;
      t.rat += Number(l.rat) || 0;
      t.terceiros += Number(l.terceiros) || 0;
    }
    return t;
  }, [encargosInss, compAtual, empresas, empPorEmpresaCod]);

  const liquido = (t: Totais) => t.proventos - t.descontos;

  return (
    <AppShell title="Conferência da folha" subtitle="Totais, rubricas e situações no formato do extrato mensal">
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando dados da folha…</p>
      ) : (
        <div className="space-y-6">
          <Panel title="Filtros" description="Escolha a competência e as empresas/serviços a conferir">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-40 flex-1">
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Competência</p>
                <Select value={compAtual} onValueChange={setComp}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[...comps].reverse().map((c) => (
                      <SelectItem key={c} value={c}>
                        {competenciaLabel(c)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <FiltroMulti label="Empresa / serviço" value={empresas} onChange={setEmpresas} options={opcoesEmpresa} format={(o) => o} />
            </div>
          </Panel>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Kpi label="Proventos" value={brl(geral.proventos)} tone="positive" />
            <Kpi label="Descontos" value={brl(geral.descontos)} />
            <Kpi label="Líquido da folha" value={brl(liquido(geral))} hint="Proventos − descontos" />
            <Kpi
              label="FGTS"
              value={brl(geral.fgts)}
              tone="warning"
              hint={`Total de informativas: ${brl(geral.informativa)} · dedutora: ${brl(geral.dedutora)}`}
            />
            <Kpi label="Empregados na folha" value={num(geral.pessoas.size, 0)} hint={`${situacoes.admissoes} admissões · ${situacoes.demissoes} demissões no mês`} />
          </div>

          <Panel title="Resumo por serviço" description="Totais de cada empresa/serviço selecionado">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2">Empresa / serviço</th>
                    <th className="py-2 text-right">Empregados</th>
                    <th className="py-2 text-right">Proventos</th>
                    <th className="py-2 text-right">Descontos</th>
                    <th className="py-2 text-right">Líquido</th>
                    <th className="py-2 text-right">Informativas</th>
                    <th className="py-2 text-right">FGTS</th>
                    <th className="py-2 text-right">Inf. dedutora</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {porServico.map(([nome, t]) => (
                    <tr key={nome}>
                      <td className="py-2">{nome}</td>
                      <td className="py-2 text-right tabular">{t.pessoas.size}</td>
                      <td className="py-2 text-right tabular">{brl(t.proventos)}</td>
                      <td className="py-2 text-right tabular">{brl(t.descontos)}</td>
                      <td className="py-2 text-right tabular font-medium">{brl(liquido(t))}</td>
                      <td className="py-2 text-right tabular">{brl(t.informativa)}</td>
                      <td className="py-2 text-right tabular">{brl(t.fgts)}</td>
                      <td className="py-2 text-right tabular">{brl(t.dedutora)}</td>
                    </tr>
                  ))}
                  {porServico.length > 1 ? (
                    <tr className="font-semibold">
                      <td className="py-2">Total</td>
                      <td className="py-2 text-right tabular">{geral.pessoas.size}</td>
                      <td className="py-2 text-right tabular">{brl(geral.proventos)}</td>
                      <td className="py-2 text-right tabular">{brl(geral.descontos)}</td>
                      <td className="py-2 text-right tabular">{brl(liquido(geral))}</td>
                      <td className="py-2 text-right tabular">{brl(geral.informativa)}</td>
                      <td className="py-2 text-right tabular">{brl(geral.fgts)}</td>
                      <td className="py-2 text-right tabular">{brl(geral.dedutora)}</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel
              className="lg:col-span-2"
              title="Resumo por rubrica"
              description={`${porRubrica.length} rubricas`}
              actions={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    csvDownload(
                      `conferencia-${compAtual.slice(0, 7)}.csv`,
                      porRubrica.map((r) => ({
                        codigo: r.codigo,
                        rubrica: r.rubrica,
                        tipo: TIPO_LABEL[r.tipo] ?? r.tipo,
                        empregados: r.pessoas.size,
                        referencia: r.referencia.toFixed(2),
                        unidade: r.unidade,
                        valor: r.valor.toFixed(2),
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
                      <th className="py-2">Tipo</th>
                      <th className="py-2 text-right">Empregados</th>
                      <th className="py-2 text-right">Referência</th>
                      <th className="py-2 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {porRubrica.map((r) => (
                      <tr key={`${r.tipo}|${r.codigo}|${r.rubrica}`}>
                        <td className="py-2 tabular text-muted-foreground">{r.codigo}</td>
                        <td className="py-2">{r.rubrica}</td>
                        <td className="py-2 text-muted-foreground">{TIPO_LABEL[r.tipo] ?? r.tipo}</td>
                        <td className="py-2 text-right tabular">{r.pessoas.size}</td>
                        <td className="py-2 text-right tabular text-muted-foreground">
                          {r.referencia ? `${num(r.referencia)}${r.unidade ? ` ${r.unidade.toLowerCase()}` : ""}` : "—"}
                        </td>
                        <td className="py-2 text-right tabular">{brl(r.valor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <div className="space-y-4">
              <Panel title="Situações" description="Empregados da folha por situação">
                <ul className="divide-y divide-border text-sm">
                  <li className="flex justify-between py-2 font-medium">
                    <span>Número de empregados</span>
                    <span className="tabular">{situacoes.total}</span>
                  </li>
                  {situacoes.contagem.map(([s, n]) => (
                    <li key={s} className="flex justify-between py-2">
                      <span>{s}</span>
                      <span className="tabular">{n}</span>
                    </li>
                  ))}
                  <li className="flex justify-between py-2">
                    <span>Admissões no mês</span>
                    <span className="tabular">{situacoes.admissoes}</span>
                  </li>
                  <li className="flex justify-between py-2">
                    <span>Demissões no mês</span>
                    <span className="tabular">{situacoes.demissoes}</span>
                  </li>
                </ul>
              </Panel>

              <Panel title="Encargos e informativas" description="Custos da empresa no mês">
                <ul className="divide-y divide-border text-sm">
                  <li className="flex justify-between py-2">
                    <span>FGTS (rubricas de FGTS)</span>
                    <span className="tabular">{brl(geral.fgts)}</span>
                  </li>
                  <li className="flex justify-between py-2">
                    <span>INSS patronal</span>
                    <span className="tabular">{brl(inss.patronal)}</span>
                  </li>
                  <li className="flex justify-between py-2">
                    <span>RAT</span>
                    <span className="tabular">{brl(inss.rat)}</span>
                  </li>
                  <li className="flex justify-between py-2">
                    <span>Terceiros</span>
                    <span className="tabular">{brl(inss.terceiros)}</span>
                  </li>
                  <li className="flex justify-between py-2">
                    <span>Custos fornecidos (outras informativas)</span>
                    <span className="tabular">{brl(geral.fornecidos)}</span>
                  </li>
                  <li className="flex justify-between py-2">
                    <span>Informativa dedutora (dependentes IRRF)</span>
                    <span className="tabular">{brl(geral.dedutora)}</span>
                  </li>
                </ul>
                <p className="mt-3 text-xs text-muted-foreground">
                  INSS patronal, RAT e terceiros vêm da GPS do Domínio; ao escolher serviços, é a parte da guia rateada
                  pelos proventos dos empregados. Custos fornecidos: vale refeição, seguro de vida, EPI e outras
                  informativas que não são FGTS. Empresas: {empresas.length ? empresas.map(nomeEmpresa).join(", ") : "todas"}.
                </p>
              </Panel>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
