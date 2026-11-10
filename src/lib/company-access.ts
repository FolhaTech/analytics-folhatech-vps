import { z } from "zod";

export const companyAccessSchema = z.object({
  allCompanies: z.boolean(),
  companyCodes: z.array(z.number().int()).max(500),
}).refine((v) => v.allCompanies || v.companyCodes.length > 0, {
  message: "Selecione pelo menos uma empresa",
  path: ["companyCodes"],
});

export type CompanyAccess = z.infer<typeof companyAccessSchema>;
export type CompanyOption = { code: number; name: string };