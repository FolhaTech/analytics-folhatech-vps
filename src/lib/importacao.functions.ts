import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth.middleware";
import { TABELAS } from "@/lib/tabelas.shared";

const tipo = z.enum(TABELAS);
const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Limpa o que será sobrescrito: movimentos das competências enviadas; provisões e programação por inteiro. */
export const prepararImportacao = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ tipo, competencias: z.array(dataISO).max(60).optional() }).parse(d))
  .handler(async ({ data }) => {
    const { exec } = await import("@/lib/db.server");
    if (data.tipo === "movimentos") {
      if (data.competencias?.length) await exec("delete from movimentos where competencia in (?)", [data.competencias]);
    } else if (data.tipo !== "empregados") {
      await exec(`delete from \`${data.tipo}\``);
    }
    return { ok: true };
  });

export const inserirLote = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ tipo, linhas: z.array(z.record(z.string(), z.unknown())).max(1000) }).parse(d))
  .handler(async ({ data }) => {
    const { gravar } = await import("@/lib/tabelas.server");
    await gravar(data.tipo, data.linhas);
    return { ok: true, linhas: data.linhas.length };
  });

/** Revincula movimentos ao cadastro e registra a importação. */
export const finalizarImportacao = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ tipo, arquivo: z.string().max(300), competencia: dataISO, linhas: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    const { exec } = await import("@/lib/db.server");
    if (data.tipo === "empregados" || data.tipo === "movimentos") {
      const { revincularMovimentos } = await import("@/lib/dominio-sync.server");
      await revincularMovimentos();
    }
    await exec("insert into importacoes (tipo, arquivo, competencia, linhas, status, user_id) values (?, ?, ?, ?, 'ok', ?)", [
      data.tipo,
      data.arquivo,
      data.competencia,
      data.linhas,
      context.auth.userId,
    ]);
    return { ok: true };
  });

export const zerarBaseImportada = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { exec } = await import("@/lib/db.server");
    // delete (não truncate): movimentos tem chave estrangeira para empregados
    for (const t of ["movimentos", "empregados", "provisoes_13", "provisoes_ferias", "programacao_ferias", "encargos_inss", "importacoes"]) {
      await exec(`delete from \`${t}\``);
    }
    return { ok: true };
  });
