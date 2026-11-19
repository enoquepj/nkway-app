import { db } from "@/db";
import {
  nkAgendamentos,
  nkClientes,
  nkCompras,
  nkFornecedores,
  nkPedidos,
  nkProdutos,
  type AgendamentoStatus,
  type CompraItem,
  type PedidoItem,
  type PedidoStatus,
} from "@/db/schema";
import { desc, eq, gt, inArray } from "drizzle-orm";
import { CoreError, dinheiro, num, proximoNumero } from "@/lib/core";

// ---------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------

const AGENDA_STATUS = new Set<AgendamentoStatus>([
  "agendado",
  "confirmado",
  "concluido",
  "cancelado",
]);

export async function listarAgendamentos() {
  return db.select().from(nkAgendamentos).orderBy(nkAgendamentos.dataHora);
}

export async function agendaDelta(cursorParam: string | null) {
  const serverAgora = new Date();
  let cursor: Date | null = null;
  if (cursorParam) {
    const d = new Date(cursorParam);
    if (!Number.isNaN(d.getTime())) cursor = d;
  }
  const completo = !cursor || serverAgora.getTime() - cursor.getTime() > 24 * 60 * 60 * 1000;
  const limite = completo ? null : cursor;

  const rows = await db
    .select()
    .from(nkAgendamentos)
    .where(limite ? gt(nkAgendamentos.atualizadoEm, limite) : undefined)
    .orderBy(nkAgendamentos.dataHora);

  return {
    serverAgora: serverAgora.toISOString(),
    cursorNovo: serverAgora.toISOString(),
    completo,
    agendamentos: rows.map((a) => ({
      id: a.id,
      titulo: a.titulo,
      clienteId: a.clienteId,
      dataHora: a.dataHora.toISOString(),
      status: a.status,
      observacao: a.observacao,
      usuarioId: a.usuarioId,
      atualizadoEm: a.atualizadoEm.toISOString(),
    })),
  };
}

export async function criarAgendamento(input: {
  usuarioId: string;
  titulo: string;
  clienteId?: string | null;
  dataHora: string;
  observacao?: string | null;
}) {
  if (!input.titulo?.trim()) throw new CoreError(400, "titulo_obrigatorio");
  const data = new Date(input.dataHora);
  if (Number.isNaN(data.getTime())) throw new CoreError(400, "data_hora_invalida");
  if (input.clienteId) {
    const cli = await db.select().from(nkClientes).where(eq(nkClientes.id, input.clienteId)).limit(1);
    if (!cli[0]) throw new CoreError(400, "cliente_inexistente");
  }
  const [row] = await db
    .insert(nkAgendamentos)
    .values({
      titulo: input.titulo.trim(),
      clienteId: input.clienteId ?? null,
      dataHora: data,
      observacao: input.observacao ?? null,
      usuarioId: input.usuarioId,
      status: "agendado",
    })
    .returning();
  return {
    id: row.id,
    titulo: row.titulo,
    clienteId: row.clienteId,
    dataHora: row.dataHora.toISOString(),
    status: row.status,
    observacao: row.observacao,
    atualizadoEm: row.atualizadoEm.toISOString(),
  };
}

export async function mudarStatusAgendamento(id: string, status: string) {
  if (!AGENDA_STATUS.has(status as AgendamentoStatus)) {
    throw new CoreError(400, "status_invalido");
  }
  const linhas = await db.select().from(nkAgendamentos).where(eq(nkAgendamentos.id, id)).limit(1);
  if (!linhas[0]) throw new CoreError(404, "agendamento_inexistente");
  const [row] = await db
    .update(nkAgendamentos)
    .set({ status: status as AgendamentoStatus, atualizadoEm: new Date() })
    .where(eq(nkAgendamentos.id, id))
    .returning();
  return {
    id: row.id,
    status: row.status,
    dataHora: row.dataHora.toISOString(),
    atualizadoEm: row.atualizadoEm.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Loja (vitrine pública + pedidos)
// ---------------------------------------------------------------------------

export async function produtosVitrine() {
  const rows = await db
    .select()
    .from(nkProdutos)
    .where(eq(nkProdutos.ativo, true))
    .orderBy(nkProdutos.nome);
  return rows.map((p) => ({
    id: p.id,
    codigoBarras: p.codigoBarras,
    nome: p.nome,
    preco: num(p.preco),
    estoque: p.estoque,
  }));
}

export async function criarPedidoLoja(input: {
  idFila: string;
  nome: string;
  telefone: string;
  email?: string | null;
  itens: { produtoId: string; quantidade: number }[];
}) {
  if (!input.idFila || input.idFila.length > 80) throw new CoreError(400, "id_fila_invalido");
  if (!input.nome?.trim() || !input.telefone?.trim()) {
    throw new CoreError(400, "campos_obrigatorios", { campos: ["nome", "telefone"] });
  }
  if (!Array.isArray(input.itens) || input.itens.length === 0) {
    throw new CoreError(400, "itens_vazios");
  }

  // Idempotente por idFila
  const existente = await db.select().from(nkPedidos).where(eq(nkPedidos.idFila, input.idFila)).limit(1);
  if (existente[0]) return { duplicado: true as const, pedido: pedidoResposta(existente[0]) };

  return db.transaction(async (tx) => {
    const numero = await proximoNumero(tx, "pedido_numero");
    const ids = [...new Set(input.itens.map((i) => i.produtoId))];
    const produtos = await tx.select().from(nkProdutos).where(inArray(nkProdutos.id, ids));
    if (produtos.length !== ids.length) throw new CoreError(400, "produto_inexistente");
    const porId = new Map(produtos.map((p) => [p.id, p]));

    const itens: PedidoItem[] = [];
    let total = 0;
    for (const item of input.itens) {
      if (!Number.isInteger(item.quantidade) || item.quantidade <= 0) {
        throw new CoreError(400, "item_invalido");
      }
      const p = porId.get(item.produtoId)!;
      if (!p.ativo) throw new CoreError(409, "produto_inativo", { produtoId: p.id });
      if (p.estoque < item.quantidade) {
        throw new CoreError(409, "estoque_insuficiente", { produtoId: p.id, nome: p.nome, estoque: p.estoque });
      }
      const precoUnitario = dinheiro(num(p.preco));
      const subtotal = dinheiro(precoUnitario * item.quantidade);
      total = dinheiro(total + subtotal);
      itens.push({
        produtoId: p.id,
        nome: p.nome,
        quantidade: item.quantidade,
        precoUnitario,
        subtotal,
      });
      await tx
        .update(nkProdutos)
        .set({ estoque: p.estoque - item.quantidade, atualizadoEm: new Date() })
        .where(eq(nkProdutos.id, p.id));
    }

    const [pedido] = await tx
      .insert(nkPedidos)
      .values({
        idFila: input.idFila,
        numero,
        nome: input.nome.trim(),
        telefone: input.telefone.trim(),
        email: input.email?.trim() || null,
        itens,
        total: total.toFixed(2),
        status: "pendente",
        origem: "loja",
      })
      .returning();
    return { duplicado: false as const, pedido: pedidoResposta(pedido) };
  });
}

export function pedidoResposta(p: {
  id: string;
  idFila: string;
  numero: number;
  nome: string;
  telefone: string;
  email: string | null;
  itens: PedidoItem[];
  total: string;
  status: string;
  origem: string;
  criadoEm: Date;
}) {
  return {
    id: p.id,
    idFila: p.idFila,
    numero: p.numero,
    nome: p.nome,
    telefone: p.telefone,
    email: p.email,
    itens: p.itens,
    total: num(p.total),
    status: p.status,
    origem: p.origem,
    criadoEm: p.criadoEm.toISOString(),
  };
}

export async function listarPedidos(limite = 100) {
  const rows = await db.select().from(nkPedidos).orderBy(desc(nkPedidos.criadoEm)).limit(limite);
  return rows.map(pedidoResposta);
}

const PEDIDO_STATUS = new Set<PedidoStatus>(["pendente", "confirmado", "entregue", "cancelado"]);

export async function mudarStatusPedido(id: string, status: string) {
  if (!PEDIDO_STATUS.has(status as PedidoStatus)) throw new CoreError(400, "status_invalido");
  const linhas = await db.select().from(nkPedidos).where(eq(nkPedidos.id, id)).limit(1);
  const pedido = linhas[0];
  if (!pedido) throw new CoreError(404, "pedido_inexistente");

  const novo = status as PedidoStatus;
  const antigo = pedido.status as PedidoStatus;

  // Cancelar devolve o estoque; voltar de cancelado baixa de novo.
  if (novo === "cancelado" && antigo !== "cancelado") {
    for (const item of pedido.itens) {
      await db
        .update(nkProdutos)
        .set({
          estoque: (await estoqueAtual(item.produtoId)) + item.quantidade,
          atualizadoEm: new Date(),
        })
        .where(eq(nkProdutos.id, item.produtoId));
    }
  }
  if (novo !== "cancelado" && antigo === "cancelado") {
    for (const item of pedido.itens) {
      const atual = await estoqueAtual(item.produtoId);
      if (atual < item.quantidade) {
        throw new CoreError(409, "estoque_insuficiente", { produtoId: item.produtoId });
      }
      await db
        .update(nkProdutos)
        .set({ estoque: atual - item.quantidade, atualizadoEm: new Date() })
        .where(eq(nkProdutos.id, item.produtoId));
    }
  }

  const [row] = await db
    .update(nkPedidos)
    .set({ status: novo, atualizadoEm: new Date() })
    .where(eq(nkPedidos.id, id))
    .returning();
  return pedidoResposta(row);
}

async function estoqueAtual(produtoId: string): Promise<number> {
  const linhas = await db.select({ estoque: nkProdutos.estoque }).from(nkProdutos).where(eq(nkProdutos.id, produtoId)).limit(1);
  return linhas[0]?.estoque ?? 0;
}

// ---------------------------------------------------------------------------
// Compras (fornecedores + ordens de compra)
// ---------------------------------------------------------------------------

export async function listarFornecedores() {
  return db.select().from(nkFornecedores).orderBy(nkFornecedores.nome);
}

export async function criarCompra(input: {
  usuarioId: string;
  fornecedorId: string;
  itens: { produtoId: string; quantidade: number; custoUnitario: number }[];
}) {
  if (!Array.isArray(input.itens) || input.itens.length === 0) {
    throw new CoreError(400, "itens_vazios");
  }
  const forn = await db.select().from(nkFornecedores).where(eq(nkFornecedores.id, input.fornecedorId)).limit(1);
  if (!forn[0]) throw new CoreError(400, "fornecedor_inexistente");

  return db.transaction(async (tx) => {
    const numero = await proximoNumero(tx, "compra_numero");
    const ids = [...new Set(input.itens.map((i) => i.produtoId))];
    const produtos = await tx.select().from(nkProdutos).where(inArray(nkProdutos.id, ids));
    if (produtos.length !== ids.length) throw new CoreError(400, "produto_inexistente");
    const porId = new Map(produtos.map((p) => [p.id, p]));

    const itens: CompraItem[] = [];
    let total = 0;
    for (const item of input.itens) {
      if (!Number.isInteger(item.quantidade) || item.quantidade <= 0) {
        throw new CoreError(400, "item_invalido");
      }
      if (!Number.isFinite(item.custoUnitario) || item.custoUnitario < 0) {
        throw new CoreError(400, "custo_invalido");
      }
      const p = porId.get(item.produtoId)!;
      const custoUnitario = dinheiro(item.custoUnitario);
      const subtotal = dinheiro(custoUnitario * item.quantidade);
      total = dinheiro(total + subtotal);
      itens.push({
        produtoId: p.id,
        nome: p.nome,
        quantidade: item.quantidade,
        custoUnitario,
        subtotal,
      });
    }

    const [compra] = await tx
      .insert(nkCompras)
      .values({
        numero,
        fornecedorId: input.fornecedorId,
        itens,
        total: total.toFixed(2),
        status: "pendente",
        usuarioId: input.usuarioId,
      })
      .returning();
    return compraResposta(compra);
  });
}

export function compraResposta(c: {
  id: string;
  numero: number;
  fornecedorId: string;
  itens: CompraItem[];
  total: string;
  status: string;
  recebidoEm: Date | null;
  criadoEm: Date;
}) {
  return {
    id: c.id,
    numero: c.numero,
    fornecedorId: c.fornecedorId,
    itens: c.itens,
    total: num(c.total),
    status: c.status,
    recebidoEm: c.recebidoEm ? c.recebidoEm.toISOString() : null,
    criadoEm: c.criadoEm.toISOString(),
  };
}

export async function listarCompras(limite = 100) {
  const rows = await db.select().from(nkCompras).orderBy(desc(nkCompras.criadoEm)).limit(limite);
  return rows.map(compraResposta);
}

// Receber compra: entra no estoque (regra no servidor).
export async function receberCompra(compraId: string) {
  return db.transaction(async (tx) => {
    const linhas = await tx.select().from(nkCompras).where(eq(nkCompras.id, compraId)).limit(1);
    const compra = linhas[0];
    if (!compra) throw new CoreError(404, "compra_inexistente");
    if (compra.status === "recebido") throw new CoreError(409, "compra_ja_recebida");
    if (compra.status === "cancelado") throw new CoreError(409, "compra_cancelada");

    for (const item of compra.itens) {
      const p = await tx.select().from(nkProdutos).where(eq(nkProdutos.id, item.produtoId)).limit(1);
      if (!p[0]) continue;
      await tx
        .update(nkProdutos)
        .set({ estoque: p[0].estoque + item.quantidade, atualizadoEm: new Date() })
        .where(eq(nkProdutos.id, item.produtoId));
    }

    const [row] = await tx
      .update(nkCompras)
      .set({ status: "recebido", recebidoEm: new Date(), atualizadoEm: new Date() })
      .where(eq(nkCompras.id, compraId))
      .returning();
    return compraResposta(row);
  });
}
