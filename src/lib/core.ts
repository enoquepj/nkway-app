import { db } from "@/db";
import {
  nkCaixas,
  nkClientes,
  nkContadores,
  nkFornecedores,
  nkMovimentos,
  nkProdutos,
  nkUsuarios,
  nkVendas,
  nkConfig,
  type Caixa,
  type Pagamento,
  type VendaItem,
} from "@/db/schema";
import { and, desc, eq, gt, gte, inArray, lte, sql } from "drizzle-orm";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export class CoreError extends Error {
  status: number;
  codigo: string;
  extra?: Record<string, unknown>;
  constructor(status: number, codigo: string, extra?: Record<string, unknown>) {
    super(codigo);
    this.status = status;
    this.codigo = codigo;
    this.extra = extra;
  }
}

export const num = (v: unknown): number => Number(v ?? 0);
export const dinheiro = (v: number): number => Math.round(v * 100) / 100;

// Próximo número de uma sequência (upsert atômico). Uso: numeração fiscal de
// vendas, pedidos da loja e ordens de compra.
export async function proximoNumero(
  tx: Pick<typeof db, "execute">,
  chave: string
): Promise<number> {
  const r = await tx.execute<{ valor: number }>(
    sql`INSERT INTO ${nkContadores} AS c (chave, valor) VALUES (${chave}, 1)
        ON CONFLICT (chave) DO UPDATE SET valor = c.valor + 1
        RETURNING valor`
  );
  return Number(r.rows[0]?.valor ?? 1);
}

export function inicioDeHoje(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export function inicioDoMes(): Date {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

// ---------------------------------------------------------------------------
// Empresa (config)
// ---------------------------------------------------------------------------

export async function getEmpresa(): Promise<{ nome: string }> {
  const linhas = await db.select().from(nkConfig).where(eq(nkConfig.chave, "empresa")).limit(1);
  const valor = linhas[0]?.valor as { nome?: string } | undefined;
  return { nome: valor?.nome ?? process.env.NKWAY_EMPRESA_NOME ?? "NKway" };
}

export async function setEmpresaNome(nome: string): Promise<void> {
  await db
    .insert(nkConfig)
    .values({ chave: "empresa", valor: { nome } })
    .onConflictDoUpdate({ target: nkConfig.chave, set: { valor: { nome } } });
}

// ---------------------------------------------------------------------------
// Caixa
// ---------------------------------------------------------------------------

export async function getCaixaAberto(): Promise<Caixa | null> {
  const linhas = await db
    .select()
    .from(nkCaixas)
    .where(eq(nkCaixas.status, "aberto"))
    .orderBy(desc(nkCaixas.abertoEm))
    .limit(1);
  return linhas[0] ?? null;
}

export type EstadoCaixa = {
  aberto: boolean;
  caixa?: {
    id: string;
    abertoEm: string;
    fundoTroco: number;
    esperado: number;
    vendasQuantidade: number;
    vendasTotal: number;
    suprimentos: number;
    sangrias: number;
  };
};

export async function estadoCaixa(): Promise<EstadoCaixa> {
  const caixa = await getCaixaAberto();
  if (!caixa) return { aberto: false };

  const vendas = await db
    .select({
      quantidade: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${nkVendas.total}), 0)`,
    })
    .from(nkVendas)
    .where(eq(nkVendas.caixaId, caixa.id));

  const movs = await db
    .select({
      tipo: nkMovimentos.tipo,
      total: sql<string>`coalesce(sum(${nkMovimentos.valor}), 0)`,
    })
    .from(nkMovimentos)
    .where(eq(nkMovimentos.caixaId, caixa.id))
    .groupBy(nkMovimentos.tipo);

  const suprimentos = dinheiro(num(movs.find((m) => m.tipo === "suprimento")?.total));
  const sangrias = dinheiro(num(movs.find((m) => m.tipo === "sangria")?.total));
  const vendasQuantidade = Number(vendas[0]?.quantidade ?? 0);
  const vendasTotal = dinheiro(num(vendas[0]?.total));
  const esperado = dinheiro(num(caixa.fundoTroco) + vendasTotal + suprimentos - sangrias);

  return {
    aberto: true,
    caixa: {
      id: caixa.id,
      abertoEm: caixa.abertoEm.toISOString(),
      fundoTroco: num(caixa.fundoTroco),
      esperado,
      vendasQuantidade,
      vendasTotal,
      suprimentos,
      sangrias,
    },
  };
}

export async function abrirCaixa(usuarioId: string, fundoTroco: number): Promise<EstadoCaixa> {
  const aberto = await getCaixaAberto();
  if (aberto) throw new CoreError(409, "caixa_ja_aberto", { caixaId: aberto.id });
  if (!Number.isFinite(fundoTroco) || fundoTroco < 0) {
    throw new CoreError(400, "fundo_troco_invalido");
  }
  await db.insert(nkCaixas).values({
    usuarioId,
    fundoTroco: dinheiro(fundoTroco).toFixed(2),
    status: "aberto",
  });
  return estadoCaixa();
}

// Fechamento CEGO: o app manda só valorContado; o esperado é calculado aqui.
export async function fecharCaixa(usuarioId: string, valorContado: number) {
  if (!Number.isFinite(valorContado) || valorContado < 0) {
    throw new CoreError(400, "valor_contado_invalido");
  }
  const caixa = await getCaixaAberto();
  if (!caixa) throw new CoreError(409, "caixa_nao_aberto");

  const estado = await estadoCaixa();
  const esperado = estado.caixa?.esperado ?? dinheiro(num(caixa.fundoTroco));
  const diferenca = dinheiro(valorContado - esperado);
  const fechadoEm = new Date();

  await db
    .update(nkCaixas)
    .set({
      status: "fechado",
      fechadoEm,
      valorContado: dinheiro(valorContado).toFixed(2),
      esperado: esperado.toFixed(2),
      diferenca: diferenca.toFixed(2),
      atualizadoEm: fechadoEm,
    })
    .where(eq(nkCaixas.id, caixa.id));

  return {
    ok: true,
    caixa: {
      id: caixa.id,
      usuarioId,
      abertoEm: caixa.abertoEm.toISOString(),
      fechadoEm: fechadoEm.toISOString(),
      fundoTroco: num(caixa.fundoTroco),
      esperado,
      contado: dinheiro(valorContado),
      diferenca,
    },
  };
}

export async function registrarMovimento(
  usuarioId: string,
  tipo: "suprimento" | "sangria",
  valor: number,
  descricao?: string
) {
  const caixa = await getCaixaAberto();
  if (!caixa) throw new CoreError(409, "caixa_nao_aberto");
  if (!Number.isFinite(valor) || valor <= 0) throw new CoreError(400, "valor_invalido");
  await db.insert(nkMovimentos).values({
    caixaId: caixa.id,
    tipo,
    valor: dinheiro(valor).toFixed(2),
    descricao: descricao ?? null,
    usuarioId,
  });
  return estadoCaixa();
}

// ---------------------------------------------------------------------------
// Vendas (idempotente por idFila; total SEMPRE recalculado no servidor)
// ---------------------------------------------------------------------------

export type NovaVendaInput = {
  idFila: string;
  vendedorId: string;
  clienteId?: string | null;
  itens: { produtoId: string; quantidade: number }[];
  pagamento: Pagamento;
  observacao?: string | null;
};

const METODOS = new Set(["dinheiro", "cartao", "pix", "misto"]);

export async function criarVenda(input: NovaVendaInput) {
  if (!input.idFila || typeof input.idFila !== "string" || input.idFila.length > 80) {
    throw new CoreError(400, "id_fila_invalido");
  }
  if (!Array.isArray(input.itens) || input.itens.length === 0) {
    throw new CoreError(400, "itens_vazios");
  }
  for (const item of input.itens) {
    if (!item.produtoId || !Number.isInteger(item.quantidade) || item.quantidade <= 0) {
      throw new CoreError(400, "item_invalido");
    }
  }
  const metodo = input.pagamento?.metodo;
  if (!metodo || !METODOS.has(metodo)) throw new CoreError(400, "pagamento_invalido");

  // Duplicidade por idFila: devolve a venda já existente (idempotente).
  const existente = await db
    .select()
    .from(nkVendas)
    .where(eq(nkVendas.idFila, input.idFila))
    .limit(1);
  if (existente[0]) {
    return { duplicada: true as const, venda: vendaResposta(existente[0]) };
  }

  return db.transaction(async (tx) => {
    // Trava a fila de numeração e pega o próximo número fiscal.
    const numero = await proximoNumero(tx, "venda_numero");

    const ids = [...new Set(input.itens.map((i) => i.produtoId))];
    const produtos = await tx
      .select()
      .from(nkProdutos)
      .where(inArray(nkProdutos.id, ids));
    if (produtos.length !== ids.length) throw new CoreError(400, "produto_inexistente");

    const porId = new Map(produtos.map((p) => [p.id, p]));
    const itens: VendaItem[] = [];
    let total = 0;

    for (const item of input.itens) {
      const produto = porId.get(item.produtoId)!;
      if (!produto.ativo) throw new CoreError(409, "produto_inativo", { produtoId: produto.id });
      if (produto.estoque < item.quantidade) {
        throw new CoreError(409, "estoque_insuficiente", {
          produtoId: produto.id,
          nome: produto.nome,
          estoque: produto.estoque,
        });
      }
      const precoUnitario = dinheiro(num(produto.preco));
      const subtotal = dinheiro(precoUnitario * item.quantidade);
      total = dinheiro(total + subtotal);
      itens.push({
        produtoId: produto.id,
        codigoBarras: produto.codigoBarras,
        nome: produto.nome,
        quantidade: item.quantidade,
        precoUnitario,
        subtotal,
      });
      await tx
        .update(nkProdutos)
        .set({
          estoque: produto.estoque - item.quantidade,
          atualizadoEm: new Date(),
        })
        .where(eq(nkProdutos.id, produto.id));
    }

    let pagamento: Pagamento = { metodo };
    if (metodo === "dinheiro" && Number.isFinite(input.pagamento.recebido)) {
      const recebido = dinheiro(Number(input.pagamento.recebido));
      pagamento = { metodo, recebido, troco: dinheiro(Math.max(0, recebido - total)) };
    }

    const caixa = await tx
      .select()
      .from(nkCaixas)
      .where(eq(nkCaixas.status, "aberto"))
      .orderBy(desc(nkCaixas.abertoEm))
      .limit(1);

    if (input.clienteId) {
      const cli = await tx
        .select()
        .from(nkClientes)
        .where(eq(nkClientes.id, input.clienteId))
        .limit(1);
      if (!cli[0]) throw new CoreError(400, "cliente_inexistente");
    }

    const [venda] = await tx
      .insert(nkVendas)
      .values({
        idFila: input.idFila,
        numero,
        vendedorId: input.vendedorId,
        clienteId: input.clienteId ?? null,
        itens,
        pagamento,
        total: total.toFixed(2),
        caixaId: caixa[0]?.id ?? null,
        observacao: input.observacao ?? null,
      })
      .returning();

    return { duplicada: false as const, venda: vendaResposta(venda) };
  });
}

export function vendaResposta(v: {
  id: string;
  idFila: string;
  numero: number;
  total: string;
  criadoEm: Date;
  pagamento: unknown;
}) {
  return {
    id: v.id,
    idFila: v.idFila,
    numero: v.numero,
    total: num(v.total),
    pagamento: v.pagamento as Pagamento,
    criadoEm: v.criadoEm.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Resumo da Home (pendência 5b — rota nova GET /api/mobile/resumo)
// ---------------------------------------------------------------------------

export async function resumoLoja() {
  const hoje = inicioDeHoje();
  const mes = inicioDoMes();

  const hojeRow = await db
    .select({
      quantidade: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${nkVendas.total}), 0)`,
    })
    .from(nkVendas)
    .where(gte(nkVendas.criadoEm, hoje));

  const mesRow = await db
    .select({
      quantidade: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${nkVendas.total}), 0)`,
    })
    .from(nkVendas)
    .where(gte(nkVendas.criadoEm, mes));

  const hojeQtd = Number(hojeRow[0]?.quantidade ?? 0);
  const hojeTotal = dinheiro(num(hojeRow[0]?.total));
  const mesQtd = Number(mesRow[0]?.quantidade ?? 0);
  const mesTotal = dinheiro(num(mesRow[0]?.total));

  const caixa = await getCaixaAberto();

  return {
    serverAgora: new Date().toISOString(),
    hoje: {
      quantidade: hojeQtd,
      total: hojeTotal,
      ticketMedio: hojeQtd > 0 ? dinheiro(hojeTotal / hojeQtd) : 0,
    },
    mes: {
      quantidade: mesQtd,
      total: mesTotal,
      ticketMedio: mesQtd > 0 ? dinheiro(mesTotal / mesQtd) : 0,
    },
    caixaAberto: !!caixa,
  };
}

// ---------------------------------------------------------------------------
// Sync delta (produtos/clientes por atualizadoEm; full se sem cursor ou > 24h)
// ---------------------------------------------------------------------------

export async function syncDelta(cursorParam: string | null) {
  const serverAgora = new Date();
  let cursor: Date | null = null;
  if (cursorParam) {
    const d = new Date(cursorParam);
    if (!Number.isNaN(d.getTime())) cursor = d;
  }
  const completo = !cursor || serverAgora.getTime() - cursor.getTime() > 24 * 60 * 60 * 1000;
  const limite = completo ? null : cursor;

  const condProdutos = limite ? gt(nkProdutos.atualizadoEm, limite) : undefined;
  const condClientes = limite ? gt(nkClientes.atualizadoEm, limite) : undefined;

  const produtos = await db
    .select()
    .from(nkProdutos)
    .where(condProdutos)
    .orderBy(nkProdutos.nome);
  const clientes = await db
    .select()
    .from(nkClientes)
    .where(condClientes)
    .orderBy(nkClientes.nome);
  const fornecedores = await db
    .select()
    .from(nkFornecedores)
    .where(limite ? gt(nkFornecedores.atualizadoEm, limite) : undefined)
    .orderBy(nkFornecedores.nome);

  return {
    serverAgora: serverAgora.toISOString(),
    cursorNovo: serverAgora.toISOString(),
    completo,
    produtos: produtos.map((p) => ({
      id: p.id,
      codigoBarras: p.codigoBarras,
      nome: p.nome,
      preco: num(p.preco),
      estoque: p.estoque,
      ativo: p.ativo,
      atualizadoEm: p.atualizadoEm.toISOString(),
    })),
    clientes: clientes.map((c) => ({
      id: c.id,
      nome: c.nome,
      telefone: c.telefone,
      email: c.email,
      ativo: c.ativo,
      atualizadoEm: c.atualizadoEm.toISOString(),
    })),
    fornecedores: fornecedores.map((f) => ({
      id: f.id,
      nome: f.nome,
      telefone: f.telefone,
      email: f.email,
      cnpj: f.cnpj,
      ativo: f.ativo,
      atualizadoEm: f.atualizadoEm.toISOString(),
    })),
  };
}

// ---------------------------------------------------------------------------
// Utilidades para páginas web
// ---------------------------------------------------------------------------

export async function listarVendas(limite = 50) {
  const vendas = await db
    .select()
    .from(nkVendas)
    .orderBy(desc(nkVendas.criadoEm))
    .limit(limite);
  const usuarios = await db.select().from(nkUsuarios);
  const porUsuario = new Map(usuarios.map((u) => [u.id, u.nome]));
  return vendas.map((v) => ({
    ...v,
    totalNum: num(v.total),
    vendedorNome: porUsuario.get(v.vendedorId) ?? "—",
  }));
}

export async function listarMovimentos(limite = 100) {
  return db.select().from(nkMovimentos).orderBy(desc(nkMovimentos.criadoEm)).limit(limite);
}

export async function caixaVendas(caixaId: string) {
  return db
    .select()
    .from(nkVendas)
    .where(and(eq(nkVendas.caixaId, caixaId)))
    .orderBy(desc(nkVendas.criadoEm));
}

export { and, lte };
