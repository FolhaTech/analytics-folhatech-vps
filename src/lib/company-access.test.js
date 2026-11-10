import { describe, expect, test } from "bun:test";
import { companyAccessSchema } from "./company-access";

describe("Empresas permitidas", () => {
  test("permite somente a empresa de código 3", () => {
    const access = companyAccessSchema.parse({ allCompanies: false, companyCodes: [3] });
    expect(access.companyCodes).toEqual([3]);
    expect(access.companyCodes.includes(4)).toBe(false);
  });
  test("permite uma ou várias empresas", () => {
    expect(companyAccessSchema.parse({ allCompanies: false, companyCodes: [3, 4] }).companyCodes).toEqual([3, 4]);
  });
  test("não salva acesso restrito sem empresa", () => {
    expect(companyAccessSchema.safeParse({ allCompanies: false, companyCodes: [] }).success).toBe(false);
  });
});