import { createHmac, scryptSync, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { nkConfig, nkUsuarios, type Permissoes } from "@/db/schema";
import { eq } from "drizzle-orm";

// ---------------------------------------------------------------------------
// Senha: scrypt com salt por usuário. Formato: scrypt$salt$hash (hex)
// ---------------------------------------------------------------------------

export function hashSenha(senha: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(senha, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verificarSenha(senha: string, armazenado: string): boolean {
  try {
    const [algo, salt, hash] = armazenado.split("$");
    if (algo !== "scrypt" || !salt || !hash) return false;
    const calculado = scryptSync(senha, salt, 64);
    const esperado = Buffer.from(hash, "hex");
    return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Token bearer HMAC-SHA256, validade 12h, stateless.
// O segredo fica SOMENTE no servidor (env MOBILE_TOKEN_SECRET).
// ---------------------------------------------------------------------------

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas

const globalForAuth = globalThis as typeof globalThis & { __nkTokenSecret?: string };

// Segredo do HMAC: vem de MOBILE_TOKEN_SECRET (env) ou, se a env não tiver,
// é gerado uma única vez e guardado no banco (nk_config) — nunca no repositório.
async function getTokenSecret(): Promise<string> {
  const env = process.env.MOBILE_TOKEN_SECRET;
  if (env && env.length >= 16) return env;
  if (globalForAuth.__nkTokenSecret) return globalForAuth.__nkTokenSecret;
  const linhas = await db
    .select()
    .from(nkConfig)
    .where(eq(nkConfig.chave, "token_secret"))
    .limit(1);
  let secret = linhas[0]?.valor as string | undefined;
  if (!secret || secret.length < 16) {
    secret = randomBytes(32).toString("hex");
    await db
      .insert(nkConfig)
      .values({ chave: "token_secret", valor: secret })
      .onConflictDoUpdate({ target: nkConfig.chave, set: { valor: secret } });
  }
  globalForAuth.__nkTokenSecret = secret;
  return secret;
}

export type TokenPayload = {
  sub: string; // usuario id
  email: string;
  nome: string;
  permissoes: Permissoes;
  iat: number;
  exp: number;
};

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString("base64url");
}

export async function signToken(usuario: {
  id: string;
  email: string;
  nome: string;
  permissoes: Permissoes;
}): Promise<string> {
  const agora = Date.now();
  const payload: TokenPayload = {
    sub: usuario.id,
    email: usuario.email,
    nome: usuario.nome,
    permissoes: usuario.permissoes ?? [],
    iat: agora,
    exp: agora + TOKEN_TTL_MS,
  };
  const corpo = b64url(JSON.stringify(payload));
  const assinatura = createHmac("sha256", await getTokenSecret()).update(corpo).digest();
  return `${corpo}.${b64url(assinatura)}`;
}

export async function verificarToken(token: string): Promise<TokenPayload | null> {
  try {
    const [corpo, assinatura] = token.split(".");
    if (!corpo || !assinatura) return null;
    const esperada = createHmac("sha256", await getTokenSecret()).update(corpo).digest();
    const recebida = Buffer.from(assinatura, "base64url");
    if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8")) as TokenPayload;
    if (typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    if (!payload.sub || !payload.email) return null;
    return payload;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Extrai o bearer e devolve o usuário vivo no banco (ativo e não bloqueado).
// Toda rota mobile protegida chama isto — bloqueio é sempre revalidado no
// servidor, nunca confiado no token.
// ---------------------------------------------------------------------------

export type UsuarioSessao = {
  id: string;
  nome: string;
  email: string;
  permissoes: Permissoes;
};

export async function getUsuarioDaRequisicao(
  req: Request
): Promise<{ ok: true; usuario: UsuarioSessao } | { ok: false; status: number; erro: string }> {
  const cabecalho = req.headers.get("authorization") ?? "";
  const token = cabecalho.toLowerCase().startsWith("bearer ") ? cabecalho.slice(7).trim() : "";
  const payload = token ? await verificarToken(token) : null;
  if (!payload) return { ok: false, status: 401, erro: "token_invalido_ou_expirado" };

  const linhas = await db
    .select()
    .from(nkUsuarios)
    .where(eq(nkUsuarios.id, payload.sub))
    .limit(1);
  const usuario = linhas[0];
  if (!usuario || !usuario.ativo) return { ok: false, status: 401, erro: "usuario_inativo" };
  if (usuario.bloqueado) return { ok: false, status: 423, erro: "usuario_bloqueado" };

  return {
    ok: true,
    usuario: {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      permissoes: (usuario.permissoes as Permissoes) ?? [],
    },
  };
}

export function exigirPermissao(usuario: UsuarioSessao, permissao: string): string | null {
  const permissoes = usuario.permissoes ?? [];
  // Lista vazia = administrador (mostra tudo); o servidor continua validando.
  if (permissoes.length === 0) return null;
  return permissoes.includes(permissao) ? null : "sem_permissao";
}

export function erroJson(status: number, erro: string, extra?: Record<string, unknown>) {
  return Response.json({ ok: false, erro, ...extra }, { status });
}
