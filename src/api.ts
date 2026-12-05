import Constants from "expo-constants";
import { lerAcesso, type Acesso } from "./contrato";

// Só a URL pública do servidor. Nenhum segredo, certificado ou senha fica no app.
const API_URL = String(Constants.expoConfig?.extra?.apiUrl ?? "https://nkway.vercel.app").replace(/\/$/, "");

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

type Opcoes = { metodo?: "GET" | "POST"; token?: string | null; corpo?: unknown };

export async function chamar<T = Record<string, unknown>>(caminho: string, { metodo = "GET", token, corpo }: Opcoes = {}): Promise<T> {
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), 20000);
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}${caminho}`, {
      method: metodo,
      headers: {
        Accept: "application/json",
        ...(corpo !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      signal: controle.signal,
    });
  } catch {
    throw new ErroApi(0, "Sem conexão com o servidor.");
  } finally {
    clearTimeout(limite);
  }

  let dados: Record<string, unknown> = {};
  try {
    dados = await resposta.json();
  } catch {
    // resposta sem JSON
  }
  if (!resposta.ok || dados.ok === false) {
    const erro = typeof dados.erro === "string" ? dados.erro : `Erro ${resposta.status}`;
    throw new ErroApi(resposta.status, erro);
  }
  return dados as T;
}

/** Contrato confirmado em produção: POST /api/mobile/entrar com { email, senha }. */
export async function entrar(email: string, senha: string): Promise<string> {
  const dados = await chamar<Record<string, unknown>>("/api/mobile/entrar", { metodo: "POST", corpo: { email, senha } });
  const token = dados.token ?? dados.accessToken ?? (dados.sessao as Record<string, unknown> | undefined)?.token;
  if (typeof token !== "string" || !token) throw new ErroApi(500, "O servidor não devolveu o token.");
  return token;
}

/** GET /api/mobile/resumo — totais de vendas da loja (hoje, mês, ticket médio) e situação do caixa. */
export async function lerResumo(token: string): Promise<Record<string, unknown>> {
  return chamar<Record<string, unknown>>("/api/mobile/resumo", { token });
}

/** POST /api/mobile/cadastro (público) — criar conta pelo app. 201 devolve o mesmo formato do entrar + acesso. */
export async function cadastrarConta(corpo: Record<string, string>): Promise<Record<string, unknown>> {
  return chamar<Record<string, unknown>>("/api/mobile/cadastro", { metodo: "POST", corpo });
}

/** GET /api/mobile/assinatura — plano vigente, situação de acesso, assinatura, fatura e propostas. */
export async function lerAssinatura(token: string): Promise<Record<string, unknown>> {
  return chamar<Record<string, unknown>>("/api/mobile/assinatura", { token });
}

/** POST /api/mobile/assinatura — contratar (só administrador; o servidor decide preço e cobrança). */
export async function contratarAssinatura(token: string, corpo: Record<string, string>): Promise<Record<string, unknown>> {
  return chamar<Record<string, unknown>>("/api/mobile/assinatura", { metodo: "POST", token, corpo });
}

export type Sessao = {
  usuario: string;
  email: string;
  empresa: string;
  empresaId: string;
  permissoes: string[] | null;
  bruto: Record<string, unknown>;
  /** Situação do teste/assinatura decidida pelo servidor (régua 14 → 3 → 30 dias); null se o site não mandar. */
  acesso: Acesso | null;
  bloqueada: boolean;
  somenteLeitura: boolean;
};

function listaPermissoes(...fontes: unknown[]): string[] | null {
  for (const f of fontes) {
    if (Array.isArray(f)) return f.map((x) => String(typeof x === "object" && x ? (x as Record<string, unknown>).chave ?? (x as Record<string, unknown>).nome ?? "" : x).toLowerCase()).filter(Boolean);
    if (f && typeof f === "object") return Object.entries(f as Record<string, unknown>).filter(([, v]) => v === true).map(([k]) => k.toLowerCase());
  }
  return null;
}

/** GET /api/mobile/sessao — 401 significa token vencido (12h) ou inválido. */
export async function lerSessao(token: string, emailDigitado = ""): Promise<Sessao> {
  const dados = await chamar<Record<string, unknown>>("/api/mobile/sessao", { token });
  const usuario = (dados.usuario ?? {}) as Record<string, unknown>;
  const empresa = (dados.empresa ?? {}) as Record<string, unknown>;
  const perfil = String(usuario.perfil ?? usuario.papel ?? usuario.funcao ?? dados.perfil ?? "").toLowerCase();
  let permissoes = listaPermissoes(dados.permissoes, usuario.permissoes, dados.acessos, usuario.acessos);
  if (permissoes && ["admin", "administrador", "dono", "proprietario", "gerente"].includes(perfil)) permissoes = null; // acesso total
  return {
    usuario: String(usuario.nome ?? usuario.email ?? dados.nome ?? "Usuário"),
    email: String(usuario.email ?? dados.email ?? emailDigitado).toLowerCase(),
    empresa: String(empresa.nome ?? empresa.fantasia ?? dados.empresaNome ?? ""),
    empresaId: String(empresa.id ?? dados.empresaId ?? dados.empresa_id ?? usuario.empresaId ?? empresa.nome ?? ""),
    permissoes,
    bruto: dados,
    acesso: lerAcesso(dados.acesso),
    bloqueada: dados.bloqueada === true,
    somenteLeitura: dados.somenteLeitura === true,
  };
}
