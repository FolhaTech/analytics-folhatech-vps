import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Filtro de seleção múltipla. Lista vazia = todos. */
export function FiltroMulti({
  label,
  value,
  onChange,
  options,
  format,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  options: string[];
  format?: (v: string) => string;
}) {
  const nome = (o: string) => (format ? format(o) : o);
  const resumo =
    value.length === 0 ? "Todos" : value.length === 1 ? nome(value[0]!) : `${value.length} selecionados`;
  const alternar = (o: string) =>
    onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);

  return (
    <div className="min-w-40 flex-1">
      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="w-full justify-between font-normal">
            <span className="truncate">{resumo}</span>
            <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 p-2">
          <div className="mb-1 flex items-center justify-between px-1">
            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => onChange([...options])}
            >
              Selecionar todas
            </button>
            <button
              type="button"
              className="text-xs text-muted-foreground hover:underline"
              onClick={() => onChange([])}
            >
              Limpar
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto">
            {options.map((o) => (
              <label
                key={o}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent"
              >
                <Checkbox checked={value.includes(o)} onCheckedChange={() => alternar(o)} />
                <span>{nome(o)}</span>
              </label>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
