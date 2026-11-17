// Senhas (scrypt), sessão em cookie assinado (HMAC-SHA256) e contexto do usuário. Somente servidor.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { getSql } from "@/lib/db.server";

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
  const sql = getSql();
  const [u] = await sql`select id, email, nome, departamento, created_at, session_version from painel.users where id = ${id}`;
  if (!u || (u["session_version"] as number) !== sessao.versao) return null;
  const roles = (await sql`select role from painel.user_roles where user_id = ${id}`).map((r) => r["role"] as AppRole);
  const [acc] = await sql`select all_companies, company_codes from painel.user_company_access where user_id = ${id}`;
  const isAdmin = roles.includes("admin");
  return {
    userId: u["id"] as string,
    email: u["email"] as string,
    nome: (u["nome"] as string | null) ?? null,
    departamento: (u["departamento"] as string | null) ?? null,
    createdAt: u["created_at"] as string,
    roles,
    isAdmin,
    escopo: {
      // Sem registro de escopo = acesso legado a todas as empresas.
      allCompanies: isAdmin || !acc || (acc["all_companies"] as boolean),
      codes: (acc?.["company_codes"] as number[] | undefined) ?? [],
      fullDept: roles.some((r) => VISAO_TOTAL.includes(r)),
      dept: (u["departamento"] as string | null) ?? null,
      dadosSensiveis: isAdmin || roles.includes("rh"),
    },
  };
}

const MAX_TENTATIVAS = 5;
const JANELA_MIN = 15;

/** Lança erro se alguma chave (e-mail ou IP) estiver bloqueada por excesso de tentativas. */
export async function checarBloqueioLogin(chaves: string[]) {
  const sql = getSql();
  const [b] = await sql`select max(bloqueado_ate) as ate from painel.login_tentativas
    where chave in ${sql(chaves)} and bloqueado_ate > now()`;
  if (b?.["ate"]) throw new Error("Muitas tentativas de login. Tente novamente em alguns minutos.");
}

export async function registrarFalhaLogin(chaves: string[]) {
  const sql = getSql();
  for (const chave of chaves) {
    await sql`insert into painel.login_tentativas (chave, tentativas, atualizado_em) values (${chave}, 1, now())
      on conflict (chave) do update set
        bloqueado_ate = case
          when painel.login_tentativas.atualizado_em >= now() - make_interval(mins => ${JANELA_MIN})
               and painel.login_tentativas.tentativas + 1 >= ${MAX_TENTATIVAS}
          then now() + make_interval(mins => ${JANELA_MIN}) else null end,
        tentativas = case when painel.login_tentativas.atualizado_em < now() - make_interval(mins => ${JANELA_MIN})
                          then 1 else painel.login_tentativas.tentativas + 1 end,
        atualizado_em = now()`;
  }
}

export async function limparFalhasLogin(chaves: string[]) {
  const sql = getSql();
  await sql`delete from painel.login_tentativas where chave in ${sql(chaves)}`;
}
