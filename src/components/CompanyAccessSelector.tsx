import { Checkbox } from "@/components/ui/checkbox";
import type { CompanyAccess, CompanyOption } from "@/lib/company-access";

export function CompanyAccessSelector({ value, onChange, options, disabled = false }: {
  value: CompanyAccess;
  onChange: (value: CompanyAccess) => void;
  options: CompanyOption[];
  disabled?: boolean;
}) {
  return <fieldset className="space-y-3" disabled={disabled}>
    <legend className="mb-2 text-sm font-medium">Empresas permitidas</legend>
    <label className="flex items-center gap-2 text-sm">
      <Checkbox checked={value.allCompanies} disabled={disabled} onCheckedChange={(checked) => onChange({ ...value, allCompanies: checked === true })} />
      Todas as empresas
    </label>
    {!value.allCompanies && <div className="grid max-h-64 gap-2 overflow-y-auto border border-border p-3 sm:grid-cols-2">
      {options.map((company) => <label key={company.code} className="flex items-start gap-2 text-sm">
        <Checkbox className="mt-0.5" disabled={disabled} checked={value.companyCodes.includes(company.code)} onCheckedChange={(checked) => onChange({ ...value, companyCodes: checked === true ? [...value.companyCodes, company.code] : value.companyCodes.filter((code) => code !== company.code) })} />
        <span className="min-w-0 break-words">Código {company.code} — {company.name}</span>
      </label>)}
      {!options.length && <p className="text-muted-foreground">Nenhuma empresa disponível.</p>}
    </div>}
  </fieldset>;
}