import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, FileSpreadsheet, Loader2, RefreshCw, Trash2, Upload } from "lucide-react";
import { obterStatusSincronizacao, sincronizarAzureAgora } from "@/lib/azure.functions";
import { AppShell } from "@/components/AppShell";
import { Panel } from "@/components/Kpi";
import { Button } from "@/components/ui/button";
import { finalizarImportacao, inserirLote, prepararImportacao } from "@/lib/importacao.functions";
import { useRoles, useSession } from "@/hooks/useAuth";
import {
  parsePlanilha,
  TIPO_LABEL,
  type ParseResult,
  type TipoPlanilha,
} from "@/lib/payroll-parser";
import { competenciaLabel, num } from "@/lib/format";

export const Route = createFileRoute("/importar")({
  head: () => ({
    meta: [
      { title: "Importar Folha | Folhatech Analytics" },
      {
        name: "description",
        content:
          "Importe as 5 planilhas da folha: movimentos, empregados, provisões de 13º e férias e programação de férias.",
      },
      { property: "og:title", content: "Importar Folha | Folhatech Analytics" },
      {
        property: "og:description",
        content: "Carga mensal das planilhas da folha de pagamento em um único envio.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Importar,
});

type Arquivo = ParseResult & { nome: string; gravado?: boolean };

const ORDEM: TipoPlanilha[] = [
  "empregados",
  "movimentos",
  "provisoes_13",
  "provisoes_ferias",
  "programacao_ferias",
];

function Importar() {
  const { user } = useSession();
  const { data: roles = [] } = useRoles(user?.id);
  const qc = useQueryClient();
  const [arquivos, setArquivos] = useState<Arquivo[]>([]);
  const [competencia, setCompetencia] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [salvando, setSalvando] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [ultimaSync, setUltimaSync] = useState<Awaited<
    ReturnType<typeof sincronizarAzureAgora>
  > | null>(null);

  async function sincronizar() {
    setSincronizando(true);
    try {
      const r = await sincronizarAzureAgora();
      setUltimaSync(r);
      qc.invalidateQueries();
      toast.success("Dados do Domínio (VPS) sincronizados.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao sincronizar");
    } finally {
      setSincronizando(false);
    }
  }

  const autorizado = roles.includes("admin");
  const { data: status } = useQuery({
    queryKey: ["sync-status"],
    enabled: autorizado,
    queryFn: () => obterStatusSincronizacao(),
    refetchInterval: 60_000,
  });
  const quando = (iso: string | null | undefined) =>
    iso
      ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })
      : "—";
  const compISO = `${competencia}-01`;

  async function onFiles(files: FileList) {
    const novos: Arquivo[] = [];
    for (const file of Array.from(files)) {
      try {
        const buf = await file.arrayBuffer();
        const res = parsePlanilha(buf, file.name, compISO);
        if (!res) {
          toast.error(`Não reconheci o layout de ${file.name}.`);
          continue;
        }
        novos.push({ ...res, nome: file.name });
      } catch {
        toast.error(`Falha ao ler ${file.name}. Use .xlsx ou .xls.`);
      }
    }
    if (!novos.length) return;
    setArquivos((prev) => [
      ...prev.filter((p) => !novos.some((n) => n.tipo === p.tipo)),
      ...novos,
    ]);
    toast.success(`${novos.length} planilha(s) reconhecida(s).`);
  }

  async function gravarTudo() {
    if (!arquivos.length) return;
    setSalvando(true);
    const enviar = async (tipo: TipoPlanilha, linhas: Record<string, unknown>[]) => {
      for (let i = 0; i < linhas.length; i += 500) {
        await inserirLote({ data: { tipo, linhas: linhas.slice(i, i + 500) } });
      }
    };

    try {
      for (const tipo of ORDEM) {
        const arq = arquivos.find((a) => a.tipo === tipo);
        if (!arq) continue;
        let linhas: Record<string, unknown>[] = arq.linhas;

        if (tipo === "empregados") {
          // remove duplicados (mesmo cod_emp + cod_epr) para evitar conflito no upsert
          const unicos = new Map<string, Record<string, unknown>>();
          for (const l of arq.linhas) unicos.set(`${l["cod_emp"]}|${l["cod_epr"]}`, l);
          linhas = [...unicos.values()];
        }

        // movimentos: apaga as competências enviadas; provisões e programação sobrescrevem tudo
        const competencias = tipo === "movimentos" ? [...new Set(linhas.map((l) => String(l["competencia"])))] : undefined;
        await prepararImportacao({ data: { tipo, competencias } });
        await enviar(tipo, linhas);
        // vínculo movimento ↔ colaborador (código + nome, preferindo ativo) é feito no servidor
        await finalizarImportacao({ data: { tipo, arquivo: arq.nome, competencia: compISO, linhas: linhas.length } });
      }

      qc.invalidateQueries();
      setArquivos((prev) => prev.map((a) => ({ ...a, gravado: true })));
      toast.success("Planilhas importadas com sucesso.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gravar os dados");
    } finally {
      setSalvando(false);
    }
  }

  const pendentes = ORDEM.filter((t) => !arquivos.some((a) => a.tipo === t));

  return (
    <AppShell title="Importar folha" subtitle="Carga mensal das 5 planilhas da folha">
      {!autorizado ? (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-6 text-sm">
          Apenas RH, financeiro e administradores podem importar planilhas.
        </div>
      ) : (
        <div className="space-y-6">
          <Panel
            title="Banco de dados da VPS (Domínio)"
            description="Empregados, provisões de 13º e férias e programação de férias vêm do banco do Domínio na VPS, sincronizados automaticamente. Movimentos continuam por planilha."
            actions={
              <Button onClick={sincronizar} disabled={sincronizando}>
                {sincronizando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                Sincronizar agora
              </Button>
            }
          >
            <dl className="mb-3 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs uppercase text-muted-foreground">Última sincronização</dt>
                <dd className="mt-0.5 font-medium">
                  {status?.ultimaSincronizacao ? quando(status.ultimaSincronizacao) : "Ainda não sincronizado"}
                  {status?.origemSincronizacao ? (
                    <span className="ml-1 font-normal text-muted-foreground">({status.origemSincronizacao})</span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">Última alteração na origem</dt>
                <dd className="mt-0.5 font-medium">
                  {quando(status?.ultimaAlteracaoOrigem)}
                  {status?.alteracoesPendentes ? (
                    <span className="ml-2 rounded bg-warning/20 px-1.5 py-0.5 text-xs font-normal text-warning-foreground">
                      há alterações novas na origem
                    </span>
                  ) : null}
                </dd>
                <dd className="text-xs text-muted-foreground">Percebida na sincronização; pode ter ocorrido desde a anterior.</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">Último mês de movimentos</dt>
                <dd className="mt-0.5 font-medium">
                  {status?.ultimoMesMovimentos ? competenciaLabel(status.ultimoMesMovimentos.slice(0, 7)) : "—"}
                </dd>
              </div>
            </dl>
            {ultimaSync ? (
              <p className="text-sm text-muted-foreground">
                Última sincronização: {num(ultimaSync.empregados, 0)} colaboradores ·{" "}
                {num(ultimaSync.movimentos, 0)} movimentos ({num(ultimaSync.movimentos_vinculados, 0)}{" "}
                vinculados) · {num(ultimaSync.provisoes_13, 0)} provisões 13º ·{" "}
                {num(ultimaSync.provisoes_ferias, 0)} provisões férias ·{" "}
                {num(ultimaSync.programacao_ferias, 0)} programações ·{" "}
                {num(ultimaSync.encargos_inss, 0)} linhas de encargos INSS
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Clique em sincronizar para trazer os dados atuais do Domínio na VPS.
              </p>
            )}
          </Panel>
          <Panel
            title="Envio das planilhas"
            description="Selecione até 5 arquivos de uma vez (.xlsx ou .xls). O layout é reconhecido automaticamente."
            actions={
              <label className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Competência das provisões</span>
                <input
                  type="month"
                  value={competencia}
                  onChange={(e) => setCompetencia(e.target.value)}
                  className="rounded-md border border-border bg-background px-2 py-1 text-sm"
                />
              </label>
            }
          >
            <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-background/40 px-6 py-12 text-center transition-colors hover:border-primary/60">
              <Upload className="size-6 text-muted-foreground" />
              <span className="text-sm">
                Clique para selecionar as planilhas <strong>.xlsx / .xls</strong>
              </span>
              <span className="text-xs text-muted-foreground">
                Movimentos · Empregados · Provisão de 13º · Provisão de férias · Programação de
                férias
              </span>
              <input
                type="file"
                multiple
                accept=".xlsx,.xlsm,.xls"
                className="hidden"
                onChange={(e) => {
                  const fs = e.target.files;
                  if (fs?.length) void onFiles(fs);
                  e.target.value = "";
                }}
              />
            </label>

            {pendentes.length ? (
              <p className="mt-4 text-xs text-muted-foreground">
                Ainda não enviadas: {pendentes.map((t) => TIPO_LABEL[t]).join(" · ")}
              </p>
            ) : null}
          </Panel>

          {arquivos.length > 0 ? (
            <Panel
              title="Planilhas reconhecidas"
              description={`Provisões serão gravadas na competência ${competenciaLabel(compISO)}. Dados existentes nessas competências são substituídos.`}
              actions={
                <Button onClick={gravarTudo} disabled={salvando}>
                  {salvando ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="size-4" />
                  )}
                  Gravar no banco
                </Button>
              }
            >
              <div className="space-y-3">
                {ORDEM.filter((t) => arquivos.some((a) => a.tipo === t)).map((t) => {
                  const a = arquivos.find((x) => x.tipo === t)!;
                  return (
                    <div
                      key={t}
                      className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-background/40 p-4"
                    >
                      <div className="min-w-56 flex-1">
                        <p className="text-sm font-medium">{TIPO_LABEL[t]}</p>
                        <p className="text-xs text-muted-foreground">{a.nome}</p>
                      </div>
                      <span className="tabular text-sm">
                        {num(a.linhas.length, 0)} linhas
                      </span>
                      {a.erros.length ? (
                        <span className="text-xs text-destructive">
                          {num(a.erros.length, 0)} linha(s) ignorada(s)
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <CheckCircle2 className="size-3.5 text-primary" /> sem erros
                        </span>
                      )}
                      {a.gravado ? (
                        <span className="text-xs text-primary">gravado</span>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setArquivos((p) => p.filter((x) => x.tipo !== t))}
                        aria-label={`Remover ${TIPO_LABEL[t]}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>

              {arquivos.some((a) => a.erros.length) ? (
                <div className="mt-4 max-h-40 overflow-y-auto rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                  {arquivos.flatMap((a) =>
                    a.erros.slice(0, 10).map((e) => (
                      <p key={`${a.tipo}-${e}`}>
                        {TIPO_LABEL[a.tipo]}: {e}
                      </p>
                    )),
                  )}
                </div>
              ) : null}
            </Panel>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}
