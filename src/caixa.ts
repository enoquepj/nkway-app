import { chamar } from "./api";

export type EstadoCaixa = { aberto: boolean; rotulo: string };

const ABERTOS = ["aberto", "aberta", "open", "ativo", "em_aberto"];

/** GET /api/mobile/caixa/estado. O app só MOSTRA o estado; esperados e diferenças ficam no servidor. */
export async function lerEstadoCaixa(token: string): Promise<EstadoCaixa> {
  const dados = await chamar<Record<string, unknown>>("/api/mobile/caixa/estado", { token });
  const caixa = (dados.caixa ?? dados.sessao ?? dados.turno ?? null) as Record<string, unknown> | null;
  const status = String(caixa?.status ?? caixa?.situacao ?? dados.status ?? dados.situacao ?? "").toLowerCase();
  const aberto =
    dados.aberto === true || dados.caixaAberto === true || caixa?.aberto === true ||
    ABERTOS.includes(status) ||
    (!!caixa && typeof caixa === "object" && caixa.id !== undefined && !caixa.fechadoEm && !caixa.fechado_em && status === "");
  return { aberto, rotulo: aberto ? "Caixa aberto" : "Caixa fechado" };
}

/** POST /api/mobile/caixa/abrir com o fundo de troco. O servidor valida permissão e duplicidade. */
export async function abrirCaixa(token: string, fundo: number) {
  const dados = await chamar<Record<string, unknown>>("/api/mobile/caixa/abrir", {
    metodo: "POST", token, corpo: { valorAbertura: fundo, valorInicial: fundo, fundoTroco: fundo },
  });
  return typeof dados.mensagem === "string" ? dados.mensagem : "Caixa aberto.";
}

/**
 * POST /api/mobile/caixa/fechar — fechamento CEGO: o app envia só o que foi contado
 * e nunca recebe/mostra o valor esperado antes. A conferência é do servidor.
 */
export async function fecharCaixa(token: string, contado: number) {
  const dados = await chamar<Record<string, unknown>>("/api/mobile/caixa/fechar", {
    metodo: "POST", token, corpo: { valorContado: contado, valorInformado: contado, contagem: contado },
  });
  return typeof dados.mensagem === "string" ? dados.mensagem : "Caixa fechado.";
}

export function lerValor(texto: string): number | null {
  const n = Number(texto.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && texto.trim() !== "" ? Math.round(n * 100) / 100 : null;
}
