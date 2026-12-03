import { chamar } from "./api";
import {
  corpoAbrirCaixa,
  corpoFecharCaixa,
  lerEstadoCaixa as lerEstadoOficial,
  lerFechamento,
  lerMensagem,
  type EstadoCaixaOficial,
} from "./contrato";

/**
 * Caixa pelo contrato OFICIAL do site (docs/CONTRATO_API_MOBILE.md):
 *  - estado: `sessao` null = fechado; aberto nunca traz os valores esperados;
 *  - abrir: fundo de troco em `saldoInicial`, como texto;
 *  - fechar: CEGO — só o que a pessoa contou, por forma de pagamento, em texto.
 * Quem confere, calcula esperados e decide divergência é sempre o servidor.
 */
export type EstadoCaixa = EstadoCaixaOficial & { rotulo: string };

export async function lerEstadoCaixa(token: string): Promise<EstadoCaixa> {
  const dados = await chamar<Record<string, unknown>>("/api/mobile/caixa/estado", { token });
  const e = lerEstadoOficial(dados);
  const rotulo = e.aberto
    ? `Caixa${e.numero ? ` #${e.numero}` : ""} aberto${e.bloquearVendaDinheiro ? " · venda em dinheiro bloqueada (limite da gaveta)" : ""}`
    : "Caixa fechado";
  return { ...e, rotulo };
}

/** POST /api/mobile/caixa/abrir com o fundo de troco. O servidor valida permissão e duplicidade. */
export async function abrirCaixa(token: string, fundoDeTroco: number): Promise<string> {
  const dados = await chamar<Record<string, unknown>>("/api/mobile/caixa/abrir", { metodo: "POST", token, corpo: corpoAbrirCaixa(fundoDeTroco) });
  return lerMensagem(dados, "Caixa aberto.");
}

/**
 * POST /api/mobile/caixa/fechar — fechamento CEGO: o app envia só o que foi contado, por forma,
 * e nunca recebe/mostra o valor esperado antes. Se o servidor achar divergência, devolve 400 com a
 * mensagem; a pessoa preenche a justificativa e manda de novo (o turno fica aguardando o gerente).
 */
export async function fecharCaixa(
  token: string,
  contagem: Record<string, string>,
  justificativa: string,
): Promise<{ mensagem: string; diverge: boolean; pendenteHomologacao: boolean }> {
  const c = corpoFecharCaixa(contagem, justificativa);
  if (!c.ok) throw new Error(c.erro);
  const dados = await chamar<Record<string, unknown>>("/api/mobile/caixa/fechar", { metodo: "POST", token, corpo: c.corpo });
  const f = lerFechamento(dados);
  const padrao = f.pendenteHomologacao
    ? "Caixa fechado com divergência. Aguarda a homologação do gerente no site (Auditoria de Caixa)."
    : "Caixa fechado.";
  return { mensagem: lerMensagem(dados, padrao), ...f };
}

export function lerValor(texto: string): number | null {
  const n = Number(texto.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && texto.trim() !== "" ? Math.round(n * 100) / 100 : null;
}
