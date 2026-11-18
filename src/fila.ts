import * as Crypto from "expo-crypto";
import { abrir } from "./catalogo";
import { chamar, ErroApi } from "./api";

/**
 * Fila de vendas offline. Cada venda recebe um idFila (UUID) criado UMA vez no aparelho.
 * O reenvio usa sempre o mesmo idFila; quem impede duplicidade é o servidor.
 * Total, troco, estoque, numeração fiscal e permissões são calculados no servidor.
 */
export type ItemVenda = { produtoId: string; nome: string; quantidade: number; precoEstimado: number | null };
export type FormaPagamento = "dinheiro" | "cartao" | "pix";
export type VendaFila = { idFila: string; estado: "pendente" | "enviada" | "erro"; erro: string | null; criadaEm: number };

// Único ponto que monta o corpo enviado. Conferir os nomes com APP_ANDROID_ETAPA4.md §3.
function montarCorpo(idFila: string, itens: ItemVenda[], forma: FormaPagamento, criadaEm: number) {
  return {
    idFila,
    criadaEm: new Date(criadaEm).toISOString(),
    itens: itens.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
    pagamentos: [{ forma }],
  };
}

async function tabela() {
  const db = await abrir();
  await db.execAsync(`CREATE TABLE IF NOT EXISTS fila_vendas (
    idFila TEXT PRIMARY KEY NOT NULL, corpo TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'pendente',
    erro TEXT, tentativas INTEGER NOT NULL DEFAULT 0, criadaEm INTEGER NOT NULL)`);
  return db;
}

export async function enfileirar(itens: ItemVenda[], forma: FormaPagamento) {
  const db = await tabela();
  const idFila = Crypto.randomUUID();
  const criadaEm = Date.now();
  await db.runAsync(
    "INSERT INTO fila_vendas (idFila, corpo, criadaEm) VALUES (?, ?, ?)",
    idFila, JSON.stringify(montarCorpo(idFila, itens, forma, criadaEm)), criadaEm,
  );
  return idFila;
}

let enviando = false;

/** Envia pendentes em ordem. Para no primeiro problema de rede/sessão para não embaralhar a ordem. */
export async function enviarPendentes(token: string): Promise<{ enviadas: number; sessaoExpirada: boolean }> {
  if (enviando) return { enviadas: 0, sessaoExpirada: false };
  enviando = true;
  let enviadas = 0;
  try {
    const db = await tabela();
    const pendentes = await db.getAllAsync<{ idFila: string; corpo: string }>(
      "SELECT idFila, corpo FROM fila_vendas WHERE estado = 'pendente' ORDER BY criadaEm",
    );
    for (const v of pendentes) {
      try {
        await chamar("/api/mobile/vendas", { metodo: "POST", token, corpo: JSON.parse(v.corpo) });
        await db.runAsync("UPDATE fila_vendas SET estado = 'enviada', erro = NULL WHERE idFila = ?", v.idFila);
        enviadas++;
      } catch (e) {
        const status = e instanceof ErroApi ? e.status : 0;
        if (status === 409) {
          // Servidor já tem esse idFila: venda registrada, não duplica.
          await db.runAsync("UPDATE fila_vendas SET estado = 'enviada', erro = NULL WHERE idFila = ?", v.idFila);
          enviadas++;
          continue;
        }
        if (status === 401) return { enviadas, sessaoExpirada: true };
        if (status === 0 || status >= 500) {
          await db.runAsync("UPDATE fila_vendas SET tentativas = tentativas + 1 WHERE idFila = ?", v.idFila);
          break; // sem rede ou servidor fora: tenta de novo depois
        }
        // Recusada pela regra do servidor (caixa fechado, sem permissão, estoque…): precisa de atenção.
        await db.runAsync("UPDATE fila_vendas SET estado = 'erro', erro = ? WHERE idFila = ?", (e as Error).message, v.idFila);
      }
    }
    return { enviadas, sessaoExpirada: false };
  } finally {
    enviando = false;
  }
}

export async function resumoFila() {
  const db = await tabela();
  const linhas = await db.getAllAsync<{ estado: string; n: number }>("SELECT estado, COUNT(*) n FROM fila_vendas GROUP BY estado");
  const conta = (e: string) => linhas.find((l) => l.estado === e)?.n ?? 0;
  const recusadas = await db.getAllAsync<VendaFila>(
    "SELECT idFila, estado, erro, criadaEm FROM fila_vendas WHERE estado = 'erro' ORDER BY criadaEm DESC LIMIT 20",
  );
  return { pendentes: conta("pendente"), enviadas: conta("enviada"), recusadas };
}

/** Vendas feitas HOJE neste aparelho (enviadas + pendentes). Não é o total da loja. */
export async function vendasHoje() {
  const db = await tabela();
  const inicio = new Date();
  inicio.setHours(0, 0, 0, 0);
  const r = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) n FROM fila_vendas WHERE criadaEm >= ? AND estado <> 'erro'", inicio.getTime(),
  );
  return r?.n ?? 0;
}

/** Só permite sair sem perder vendas: retorna quantas ainda não foram enviadas. */
export async function vendasNaoEnviadas() {
  const db = await tabela();
  const r = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) n FROM fila_vendas WHERE estado = 'pendente'");
  return r?.n ?? 0;
}
