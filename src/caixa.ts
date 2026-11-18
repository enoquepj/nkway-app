import { chamar } from "./api";

export type EstadoCaixa = { aberto: boolean; rotulo: string };

/**
 * GET /api/mobile/caixa/estado. O app só MOSTRA o estado; esperados, troco e
 * fechamento cego ficam no servidor. Abrir/fechar seguem pelo fluxo web nesta fase.
 */
export async function lerEstadoCaixa(token: string): Promise<EstadoCaixa> {
  const dados = await chamar<Record<string, unknown>>("/api/mobile/caixa/estado", { token });
  const caixa = (dados.caixa ?? dados) as Record<string, unknown>;
  const aberto = caixa.aberto === true || String(caixa.status ?? caixa.situacao ?? "").toLowerCase() === "aberto";
  return { aberto, rotulo: aberto ? "Caixa aberto" : "Caixa fechado" };
}
