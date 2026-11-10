import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, FileSpreadsheet, Loader2, RefreshCw, Trash2, Upload } from "lucide-react";
import { sincronizarAzureAgora } from "@/lib/azure.functions";
import { AppShell } from "@/components/AppShell";
import { Panel } from "@/components/Kpi";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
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
      { title: "Importar Folha | Folha Analytics" },
      {
        name: "description",
        content:
          "Importe as 5 planilhas da folha: movimentos, empregados, provisões de 13º e férias e programação de férias.",
      },
      { property: "og:title", content: "Importar Folha | Folha Analytics" },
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

type Sb = {
  from: (t: string) => {
    select: (s: string) => {
      range: (
        a: number,
        b: number,
      ) => Promise<{ data: unknown[] | null; error: { message: string } | null }>;
    };
    delete: () => {
      in: (c: string, v: string[]) => Promise<{ error: { message: string } | null }>;
      gte: (c: string, v: number) => Promise<{ error: { message: string } | null }>;
    };
    insert: (v: unknown) => Promise<{ error: { message: string } | null }>;
    upsert: (
      v: unknown,
      o: { onConflict: string },
    ) => Promise<{ error: { message: string } | null }>;
  };
};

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
      toast.success("Dados da Azure sincronizados.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao sincronizar");
    } finally {
      setSincronizando(false);
    }
  }

  const autorizado = roles.includes("admin");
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
    const sb = supabase as unknown as Sb;

    const insertChunks = async (table: string, rows: unknown[]) => {
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await sb.from(table).insert(rows.slice(i, i + 500));
        if (error) throw new Error(`${table}: ${error.message}`);
      }
    };

    try {
      for (const tipo of ORDEM) {
        const arq = arquivos.find((a) => a.tipo === tipo);
        if (!arq) continue;

        if (tipo === "empregados") {
          // remove duplicados (mesmo cod_emp + cod_epr) para evitar erro no upsert
          const unicos = new Map<string, Record<string, unknown>>();
          for (const l of arq.linhas) unicos.set(`${l["cod_emp"]}|${l["cod_epr"]}`, l);
          const rows = [...unicos.values()];
          for (let i = 0; i < rows.length; i += 500) {
            const { error } = await sb
              .from("empregados")
              .upsert(rows.slice(i, i + 500), { onConflict: "cod_emp,cod_epr" });
            if (error) throw new Error(`empregados: ${error.message}`);
          }
        }

        if (tipo === "movimentos") {
          // enriquece com departamento/empresa/vínculo do cadastro
          const cadastro: {
            id: string;
            cod_epr: number;
            nome: string;
            departamento: string | null;
            empresa: string | null;
            data_demissao: string | null;
          }[] = [];
          for (let p = 0; p < 30; p++) {
            const { data, error } = await sb
              .from("empregados")
              .select("id,cod_epr,nome,departamento,empresa,data_demissao")
              .range(p * 1000, p * 1000 + 999);
            if (error) throw new Error(`empregados: ${error.message}`);
            const rows = (data ?? []) as typeof cadastro;
            cadastro.push(...rows);
            if (rows.length < 1000) break;
          }
          const norm = (n: string) => n.trim().toUpperCase();
          const porChave = new Map<string, (typeof cadastro)[number]>();
          for (const e of cadastro) {
            const k = `${e.cod_epr}|${norm(e.nome)}`;
            const cur = porChave.get(k);
            if (!cur || (cur.data_demissao && !e.data_demissao)) porChave.set(k, e);
          }
          const porCod = new Map<number, (typeof cadastro)[number]>();
          for (const e of cadastro) if (!porCod.has(e.cod_epr)) porCod.set(e.cod_epr, e);

          const linhas: Record<string, unknown>[] = arq.linhas.map((l) => {
            const cod = Number(l["cod_epr"]);
            const nome = String(l["nome_empregado"] ?? "").trim();
            const e = porChave.get(`${cod}|${norm(nome)}`) ?? porCod.get(cod);
            return {
              ...l,
              empregado_id: e?.id ?? null,
              departamento: e?.departamento ?? null,
              empresa: e?.empresa ?? null,
            };
          });
          const comps = [...new Set(linhas.map((l) => String(l["competencia"])))];
          const { error } = await sb.from("movimentos").delete().in("competencia", comps);
          if (error) throw new Error(`movimentos: ${error.message}`);
          await insertChunks("movimentos", linhas);
        }

        if (tipo === "provisoes_13" || tipo === "provisoes_ferias") {
          // provisões sempre sobrescrevem tudo: representam o cenário atualizado
          const { error } = await sb.from(tipo).delete().gte("cod_epr", 0);
          if (error) throw new Error(`${tipo}: ${error.message}`);
          await insertChunks(tipo, arq.linhas);
        }

        if (tipo === "programacao_ferias") {
          const { error } = await sb.from(tipo).delete().gte("cod_epr", 0);
          if (error) throw new Error(`${tipo}: ${error.message}`);
          await insertChunks(tipo, arq.linhas);
        }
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
            title="Banco de dados Azure"
            description="Empregados, provisões de 13º e férias e programação de férias vêm do banco na Azure, sincronizados automaticamente. Movimentos continuam por planilha."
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
            {ultimaSync ? (
              <p className="text-sm text-muted-foreground">
                Última sincronização: {num(ultimaSync.empregados, 0)} colaboradores ·{" "}
                {num(ultimaSync.movimentos, 0)} movimentos ({num(ultimaSync.movimentos_vinculados, 0)}{" "}
                vinculados) · {num(ultimaSync.provisoes_13, 0)} provisões 13º ·{" "}
                {num(ultimaSync.provisoes_ferias, 0)} provisões férias ·{" "}
                {num(ultimaSync.programacao_ferias, 0)} programações
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Clique em sincronizar para trazer os dados atuais da Azure.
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
