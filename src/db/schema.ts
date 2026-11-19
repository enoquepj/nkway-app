import {
  pgTable,
  uuid,
  text,
  numeric,
  integer,
  boolean,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// NKway — schema oficial (todas as tabelas com prefixo nk_)
// ---------------------------------------------------------------------------

export type Permissoes = string[];

export const PERMISSOES_DISPONIVEIS = [
  "vendas",
  "caixa",
  "estoque",
  "financeiro",
  "relatorios",
  "produtos",
  "clientes",
  "usuarios",
  "config",
] as const;

export const nkUsuarios = pgTable("nk_usuarios", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  email: text("email").notNull().unique(),
  senhaHash: text("senha_hash").notNull(),
  permissoes: jsonb("permissoes").$type<Permissoes>().notNull().default([]),
  ativo: boolean("ativo").notNull().default(true),
  bloqueado: boolean("bloqueado").notNull().default(false),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const nkProdutos = pgTable("nk_produtos", {
  id: uuid("id").primaryKey().defaultRandom(),
  codigoBarras: text("codigo_barras"),
  nome: text("nome").notNull(),
  preco: numeric("preco", { precision: 12, scale: 2 }).notNull(),
  estoque: integer("estoque").notNull().default(0),
  ativo: boolean("ativo").notNull().default(true),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const nkClientes = pgTable("nk_clientes", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  telefone: text("telefone"),
  email: text("email"),
  ativo: boolean("ativo").notNull().default(true),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type VendaItem = {
  produtoId: string;
  codigoBarras: string | null;
  nome: string;
  quantidade: number;
  precoUnitario: number;
  subtotal: number;
};

export type PagamentoMetodo = "dinheiro" | "cartao" | "pix" | "misto";

export type Pagamento = {
  metodo: PagamentoMetodo;
  recebido?: number;
  troco?: number;
};

export const nkVendas = pgTable("nk_vendas", {
  id: uuid("id").primaryKey().defaultRandom(),
  idFila: text("id_fila").notNull().unique(), // idempotência offline (UUID do app)
  numero: integer("numero").notNull(), // numeração fiscal sequencial
  vendedorId: uuid("vendedor_id")
    .notNull()
    .references(() => nkUsuarios.id),
  clienteId: uuid("cliente_id").references(() => nkClientes.id),
  itens: jsonb("itens").$type<VendaItem[]>().notNull(),
  pagamento: jsonb("pagamento").$type<Pagamento>().notNull(),
  total: numeric("total", { precision: 12, scale: 2 }).notNull(),
  caixaId: uuid("caixa_id").references(() => nkCaixas.id),
  observacao: text("observacao"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type CaixaStatus = "aberto" | "fechado";

export const nkCaixas = pgTable("nk_caixas", {
  id: uuid("id").primaryKey().defaultRandom(),
  usuarioId: uuid("usuario_id")
    .notNull()
    .references(() => nkUsuarios.id),
  fundoTroco: numeric("fundo_troco", { precision: 12, scale: 2 }).notNull(),
  status: text("status").$type<CaixaStatus>().notNull().default("aberto"),
  abertoEm: timestamp("aberto_em", { withTimezone: true }).notNull().defaultNow(),
  fechadoEm: timestamp("fechado_em", { withTimezone: true }),
  valorContado: numeric("valor_contado", { precision: 12, scale: 2 }),
  esperado: numeric("esperado", { precision: 12, scale: 2 }),
  diferenca: numeric("diferenca", { precision: 12, scale: 2 }),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type MovimentoTipo = "suprimento" | "sangria";

export const nkMovimentos = pgTable("nk_movimentos", {
  id: uuid("id").primaryKey().defaultRandom(),
  caixaId: uuid("caixa_id")
    .notNull()
    .references(() => nkCaixas.id),
  tipo: text("tipo").$type<MovimentoTipo>().notNull(),
  valor: numeric("valor", { precision: 12, scale: 2 }).notNull(),
  descricao: text("descricao"),
  usuarioId: uuid("usuario_id")
    .notNull()
    .references(() => nkUsuarios.id),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const nkContadores = pgTable("nk_contadores", {
  chave: text("chave").primaryKey(),
  valor: integer("valor").notNull().default(0),
});

export const nkConfig = pgTable("nk_config", {
  chave: text("chave").primaryKey(),
  valor: jsonb("valor").notNull(),
});

export type Usuario = typeof nkUsuarios.$inferSelect;
export type Produto = typeof nkProdutos.$inferSelect;
export type Cliente = typeof nkClientes.$inferSelect;
export type Venda = typeof nkVendas.$inferSelect;
export type Caixa = typeof nkCaixas.$inferSelect;
export type Movimento = typeof nkMovimentos.$inferSelect;

// ---------------------------------------------------------------------------
// Etapa 6 — Agenda, Loja (vitrine) e Compras
// ---------------------------------------------------------------------------

export const nkFornecedores = pgTable("nk_fornecedores", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  telefone: text("telefone"),
  email: text("email"),
  cnpj: text("cnpj"),
  ativo: boolean("ativo").notNull().default(true),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type AgendamentoStatus = "agendado" | "confirmado" | "concluido" | "cancelado";

export const nkAgendamentos = pgTable("nk_agendamentos", {
  id: uuid("id").primaryKey().defaultRandom(),
  titulo: text("titulo").notNull(),
  clienteId: uuid("cliente_id").references(() => nkClientes.id),
  dataHora: timestamp("data_hora", { withTimezone: true }).notNull(),
  status: text("status").$type<AgendamentoStatus>().notNull().default("agendado"),
  observacao: text("observacao"),
  usuarioId: uuid("usuario_id")
    .notNull()
    .references(() => nkUsuarios.id),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type CompraItem = {
  produtoId: string;
  nome: string;
  quantidade: number;
  custoUnitario: number;
  subtotal: number;
};

export type CompraStatus = "pendente" | "recebido" | "cancelado";

export const nkCompras = pgTable("nk_compras", {
  id: uuid("id").primaryKey().defaultRandom(),
  numero: integer("numero").notNull(),
  fornecedorId: uuid("fornecedor_id")
    .notNull()
    .references(() => nkFornecedores.id),
  itens: jsonb("itens").$type<CompraItem[]>().notNull(),
  total: numeric("total", { precision: 12, scale: 2 }).notNull(),
  status: text("status").$type<CompraStatus>().notNull().default("pendente"),
  recebidoEm: timestamp("recebido_em", { withTimezone: true }),
  usuarioId: uuid("usuario_id")
    .notNull()
    .references(() => nkUsuarios.id),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type PedidoItem = {
  produtoId: string;
  nome: string;
  quantidade: number;
  precoUnitario: number;
  subtotal: number;
};

export type PedidoStatus = "pendente" | "confirmado" | "entregue" | "cancelado";

export const nkPedidos = pgTable("nk_pedidos", {
  id: uuid("id").primaryKey().defaultRandom(),
  idFila: text("id_fila").notNull().unique(), // idempotência (app/loja)
  numero: integer("numero").notNull(),
  nome: text("nome").notNull(),
  telefone: text("telefone").notNull(),
  email: text("email"),
  itens: jsonb("itens").$type<PedidoItem[]>().notNull(),
  total: numeric("total", { precision: 12, scale: 2 }).notNull(),
  status: text("status").$type<PedidoStatus>().notNull().default("pendente"),
  origem: text("origem").notNull().default("loja"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Fornecedor = typeof nkFornecedores.$inferSelect;
export type Agendamento = typeof nkAgendamentos.$inferSelect;
export type Compra = typeof nkCompras.$inferSelect;
export type Pedido = typeof nkPedidos.$inferSelect;
