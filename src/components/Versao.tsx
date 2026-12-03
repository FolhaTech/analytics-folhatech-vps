import { cn } from "@/lib/utils";
import { VERSAO_CURTA, VERSAO_DETALHE } from "@/lib/versao";

/** Indicador discreto da versão do painel (versão + commit; detalhes no tooltip). */
export function Versao({ className }: { className?: string }) {
  return (
    <p
      className={cn("font-mono text-[11px] text-muted-foreground/80", className)}
      title={VERSAO_DETALHE}
    >
      {VERSAO_CURTA}
    </p>
  );
}
