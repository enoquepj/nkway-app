// Cliente HTTP único do app. Sempre envia Authorization: Bearer <token>.
// O app nunca fala com o banco; só com https://nkway.vercel.app/api/mobile/*.
import Constants from "expo-constants";
import { lerToken, limparToken, salvarToken } from "@/auth/sessao";
import type {
  RespostaEntrar,
  RespostaErro,
  RespostaSessao,
  RespostaSync,
} from "./tipos";

const API_BASE: string =
  (Constants.expoConfig?.extra?.apiBase as string | undefined) ??
  "https://nkway.vercel.app";

export class ErroApi extends Error {
  status: number;
  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.status = status;
  }
}

async function chamar<T>(
  caminho: string,
  init: RequestInit & { semToken?: boolean } = {},
): Promise<T> {
  const cabecalhos: Record<string, string> = {
    Accept: "application/json",
    ...(init.body ? { "Content-Type": "application/json" } : {}),
  };
  if (!init.semToken) {
    const token = await lerToken();
    if (!token) throw new ErroApi(401, "Sessão expirada. Entre novamente.");
    cabecalhos.Authorization = `Bearer ${token}`;
  }

  let resposta: Response;
  try {
    resposta = await fetch(`${API_BASE}${caminho}`, { ...init, headers: cabecalhos });
  } catch {
    throw new ErroApi(0, "Sem internet. Tente novamente quando a conexão voltar.");
  }

  const texto = await resposta.text();
  let dados: unknown = null;
  try {
    dados = texto ? JSON.parse(texto) : null;
  } catch {
    dados = null;
  }

  if (resposta.status === 401) {
    await limparToken();
  }
  if (!resposta.ok || !dados || (dados as RespostaErro).ok === false) {
    const erro = (dados as RespostaErro | null)?.erro ?? `Falha ${resposta.status}`;
    throw new ErroApi(resposta.status, erro);
  }
  return dados as T;
}

// POST /api/mobile/entrar
export async function entrar(email: string, senha: string): Promise<RespostaEntrar> {
  const r = await chamar<RespostaEntrar>("/api/mobile/entrar", {
    method: "POST",
    body: JSON.stringify({ email, senha }),
    semToken: true,
  });
  await salvarToken(r.token, r.expiresIn);
  return r;
}

// GET /api/mobile/sessao
export function sessao(): Promise<RespostaSessao> {
  return chamar<RespostaSessao>("/api/mobile/sessao");
}

// GET /api/mobile/sync?cursor=ISO  |  ?full=1
export function sync(opcoes: { cursor?: string | null; full?: boolean }): Promise<RespostaSync> {
  const q = new URLSearchParams();
  if (opcoes.full) q.set("full", "1");
  else if (opcoes.cursor) q.set("cursor", opcoes.cursor);
  const sufixo = q.toString() ? `?${q}` : "";
  return chamar<RespostaSync>(`/api/mobile/sync${sufixo}`);
}

export async function sair() {
  await limparToken();
}

export { API_BASE };
