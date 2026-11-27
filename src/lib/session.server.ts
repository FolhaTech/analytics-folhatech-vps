// Senhas (scrypt), sessão em cookie assinado (HMAC-SHA256) e contexto do usuário. Somente servidor.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { exec, iso, q } from "@/lib/db.server";

const COOKIE = "folha_session";
const TTL = 60 * 60 * 24 * 7;
export type AppRole = "diretoria" | "gestor" | "rh" | "financeiro" | "admin";
const VISAO_TOTAL: AppRole[] = ["diretoria", "rh", "financeiro", "admin"];

function segredo(): string {
  const s = process.env["AUTH_SECRET"];
  if (!s || s.length < 32) throw new Error("AUTH_SECRET não configurado");
  return s;
}

export function hashSenha(senha: string): string {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${scryptSync(senha, salt, 64).toString("hex")}`;
}

export function conferirSenha(senha: string, hash: string | null | undefined): boolean {
  const [alg, salt, h] = (hash ?? "").split("$");
  if (alg !== "scrypt" || !salt || !h) {
    // Gasta o mesmo tempo quando o usuário não existe.
    scryptSync(senha, "0000000000000000", 64);
    return false;
  }
  const esperado = Buffer.from(h, "hex");
  const obtido = scryptSync(senha, Buffer.from(salt, "hex"), 64);
  return esperado.length === obtido.length && timingSafeEqual(esperado, obtido);
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const assinar = (dados: string) => createHmac("sha256", segredo()).update(dados).digest("base64url");

export function criarSessao(userId: string, versao = 0) {
  const corpo = b64u(JSON.stringify({ sub: userId, v: versao, exp: Math.floor(Date.now() / 1000) + TTL }));
  setCookie(COOKIE, `${corpo}.${assinar(corpo)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env["NODE_ENV"] === "production",
    path: "/",
    maxAge: TTL,
  });
}

export function limparSessao() {
  deleteCookie(COOKIE, { path: "/" });
}

function lerSessao(): { id: string; versao: number } | null {
  const token = getCookie(COOKIE);
  if (!token) return null;
  const [corpo, assinatura] = token.split(".");
  if (!corpo || !assinatura) return null;
  const esperado = Buffer.from(assinar(corpo));
  const obtido = Buffer.from(assinatura);
  if (esperado.length !== obtido.length || !timingSafeEqual(esperado, obtido)) return null;
  try {
    const p = JSON.parse(Buffer.from(corpo, "base64url").toString()) as { sub?: string; v?: number; exp?: number };
    if (!p.sub || !p.exp || p.exp < Date.now() / 1000) return null;
    return { id: p.sub, versao: p.v ?? 0 };
  } catch {
    return null;
  }
}

export type Escopo = {
  /** true = todas as empresas */
  allCompanies: boolean;
  codes: number[];
  /** true = vê todos os departamentos */
  fullDept: boolean;
  dept: string | null;
  /** true = vê CPF, RG e PIS (rh e admin) */
  dadosSensiveis: boolean;
};

export type Contexto = {
  userId: string;
  email: string;
  nome: string | null;
  departamento: string | null;
  createdAt: string;
  roles: AppRole[];
  isAdmin: boolean;
  escopo: Escopo;
};

/** Lê o usuário logado e suas permissões a cada chamada (mudanças valem na hora). */
export async function carregarContexto(): Promise<Contexto | null> {
  const sessao = lerSessao();
  if (!sessao) return null;
  const id = sessao.id;
  const [u] = await q("select id, email, nome, departamento, created_at, session_version from users where id = ?", [id]);
  if (!u || (u["session_version"] as number) !== sessao.versao) return null;
  const roles = (await q("select role from user_roles where user_id = ?", [id])).map((r) => r["role"] as AppRole);
  const [acc] = await q("select all_companies, company_codes from user_company_access where user_id = ?", [id]);
  const isAdmin = roles.includes("admin");
  return {
    userId: u["id"] as string,
    email: u["email"] as string,
    nome: (u["nome"] as string | null) ?? null,
    departamento: (u["departamento"] as string | null) ?? null,
    createdAt: iso(u["created_at"]) as string,
    roles,
    isAdmin,
    escopo: {
      // Sem registro de escopo = acesso legado a todas as empresas.
      allCompanies: isAdmin || !acc || !!acc["all_companies"],
      codes: codigosEmpresa(acc?.["company_codes"]),
      fullDept: roles.some((r) => VISAO_TOTAL.includes(r)),
      dept: (u["departamento"] as string | null) ?? null,
      dadosSensiveis: isAdmin || roles.includes("rh"),
    },
  };
}

function codigosEmpresa(v: unknown): number[] {
  const lista = typeof v === "string" ? (JSON.parse(v) as unknown) : v;
  return Array.isArray(lista) ? lista.map(Number).filter(Number.isFinite) : [];
}

const MAX_TENTATIVAS = 5;
const JANELA_MIN = 15;

/** Lança erro se alguma chave (e-mail ou IP) estiver bloqueada por excesso de tentativas. */
export async function checarBloqueioLogin(chaves: string[]) {
  const [b] = await q(
    "select max(bloqueado_ate) as ate from login_tentativas where chave in (?) and bloqueado_ate > UTC_TIMESTAMP(3)",
    [chaves],
  );
  if (b?.["ate"]) throw new Error("Muitas tentativas de login. Tente novamente em alguns minutos.");
}

export async function registrarFalhaLogin(chaves: string[]) {
  // No MySQL as atribuições valem na ordem escrita: bloqueado_ate e tentativas usam os valores antigos
  // porque atualizado_em (a última) só muda no fim.
  for (const chave of chaves) {
    await exec(
      `insert into login_tentativas (chave, tentativas, atualizado_em) values (?, 1, UTC_TIMESTAMP(3))
      on duplicate key update
        bloqueado_ate = case
          when atualizado_em >= UTC_TIMESTAMP(3) - interval ? minute and tentativas + 1 >= ?
          then UTC_TIMESTAMP(3) + interval ? minute else null end,
        tentativas = case when atualizado_em < UTC_TIMESTAMP(3) - interval ? minute then 1 else tentativas + 1 end,
        atualizado_em = UTC_TIMESTAMP(3)`,
      [chave, JANELA_MIN, MAX_TENTATIVAS, JANELA_MIN, JANELA_MIN],
    );
  }
}

export async function limparFalhasLogin(chaves: string[]) {
  await exec("delete from login_tentativas where chave in (?)", [chaves]);
}
