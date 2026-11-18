export const ORIGEM_NKWAY = "https://nkway.vercel.app";
export const SHA_PILOTO = "37e37d0dd772e5ffac2da060231b8a834e20fe63";
const PREFIXO_VERSAO_ANTERIOR = "7e8c148";

export const ROTEIRO = [
  {
    id: "instalar",
    titulo: "Adicionar à tela de início",
    instrucao: "No Chrome do Android, abra /instalar-app e selecione Adicionar à tela de início.",
  },
  {
    id: "tela-cheia",
    titulo: "Abrir em tela cheia",
    instrucao: "Abra pelo novo ícone e confira que a barra de endereços do Chrome não aparece.",
  },
  {
    id: "venda-online",
    titulo: "Vender com internet",
    instrucao: "Com uma conta de teste autorizada, faça uma venda e confira o registro no fluxo web.",
  },
  {
    id: "venda-offline",
    titulo: "Vender sem internet",
    instrucao: "Com o app aberto e o catálogo disponível, desligue a conexão e confira que a venda de teste entrou na fila.",
  },
  {
    id: "sincronizar",
    titulo: "Sincronizar sem duplicar",
    instrucao: "Restabeleça a conexão. Confira que o mesmo idFila gerou só uma venda, inclusive após sincronizar de novo.",
  },
  {
    id: "movimentar-caixa",
    titulo: "Registrar suprimento e sangria",
    instrucao: "No mesmo fluxo web, registre as duas movimentações com uma conta autorizada e confira ambas antes de fechar o caixa.",
  },
  {
    id: "fechar-caixa",
    titulo: "Validar o fechamento cego",
    instrucao: "Feche o caixa pelo fluxo web e confira que o valor esperado não aparece antes de informar a contagem.",
  },
] as const;

export type PassoPiloto = (typeof ROTEIRO)[number]["id"];

export function lerMarcacoes(texto: string | null): PassoPiloto[] {
  if (!texto) return [];

  try {
    const salvo: unknown = JSON.parse(texto);
    if (!Array.isArray(salvo)) return [];
    return ROTEIRO.filter(({ id }) => salvo.includes(id)).map(({ id }) => id);
  } catch {
    return [];
  }
}

export type ConferenciaPublicacao =
  | { saude: "falha"; versao: "nao-consultada"; commit: null; consultadoEm: string }
  | { saude: "ok"; versao: "indisponivel"; commit: null; consultadoEm: string }
  | { saude: "ok"; versao: "confirmada" | "anterior" | "diferente"; commit: string; consultadoEm: string };

function opcoesConsulta(): RequestInit {
  return {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  };
}

async function consultarJson(fetcher: typeof fetch, caminho: "/api/health" | "/api/versao") {
  try {
    const resposta = await fetcher(`${ORIGEM_NKWAY}${caminho}`, opcoesConsulta());
    if (!resposta.ok) return null;

    const valor: unknown = await resposta.json();
    if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
    return valor as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function conferirPublicacao(fetcher: typeof fetch = fetch): Promise<ConferenciaPublicacao> {
  const saude = await consultarJson(fetcher, "/api/health");
  if (saude?.ok !== true) {
    return { saude: "falha", versao: "nao-consultada", commit: null, consultadoEm: new Date().toISOString() };
  }

  const versao = await consultarJson(fetcher, "/api/versao");
  const consultadoEm = new Date().toISOString();
  const commit = typeof versao?.commit === "string" ? versao.commit.toLowerCase() : null;

  if (versao?.identificado !== true || !commit || !(/^[a-f0-9]{40}$/.test(commit) || commit === PREFIXO_VERSAO_ANTERIOR)) {
    return { saude: "ok", versao: "indisponivel", commit: null, consultadoEm };
  }

  return {
    saude: "ok",
    versao: commit === SHA_PILOTO ? "confirmada" : commit.startsWith(PREFIXO_VERSAO_ANTERIOR) ? "anterior" : "diferente",
    commit,
    consultadoEm,
  };
}
