import { db } from "@/db";
import { nkClientes, nkConfig, nkContadores, nkProdutos, nkUsuarios } from "@/db/schema";
import { hashSenha } from "@/lib/auth";
import { sql } from "drizzle-orm";

// Seed idempotente: só cria o que ainda não existe.
// Credenciais iniciais (trocar depois): admin@nkway.app / nkway123 (acesso total)
// vendedor@nkway.app / 123456 (só vendas) — usado para testar filtro por permissão.

export async function seed() {
  const resumo: Record<string, unknown> = {};

  const usuariosExistentes = await db.select({ n: sql<number>`count(*)::int` }).from(nkUsuarios);
  if (Number(usuariosExistentes[0]?.n ?? 0) === 0) {
    await db.insert(nkUsuarios).values([
      {
        nome: "Administrador",
        email: "admin@nkway.app",
        senhaHash: hashSenha("nkway123"),
        permissoes: [], // lista vazia = todas as permissões
        ativo: true,
        bloqueado: false,
      },
      {
        nome: "Vendedor",
        email: "vendedor@nkway.app",
        senhaHash: hashSenha("123456"),
        permissoes: ["vendas"],
        ativo: true,
        bloqueado: false,
      },
    ]);
    resumo.usuarios = "criados (admin@nkway.app, vendedor@nkway.app)";
  } else {
    resumo.usuarios = "já existiam";
  }

  const produtosExistentes = await db.select({ n: sql<number>`count(*)::int` }).from(nkProdutos);
  if (Number(produtosExistentes[0]?.n ?? 0) === 0) {
    await db.insert(nkProdutos).values([
      { codigoBarras: "7891001001017", nome: "Arroz 5kg", preco: "32.90", estoque: 40 },
      { codigoBarras: "7891002002028", nome: "Feijão 1kg", preco: "8.50", estoque: 60 },
      { codigoBarras: "7891003003039", nome: "Açúcar 1kg", preco: "4.99", estoque: 80 },
      { codigoBarras: "7891004004040", nome: "Café 500g", preco: "18.90", estoque: 35 },
      { codigoBarras: "7891005005051", nome: "Leite 1L", preco: "5.49", estoque: 120 },
      { codigoBarras: "7891006006062", nome: "Óleo de soja 900ml", preco: "9.90", estoque: 50 },
      { codigoBarras: "7891007007073", nome: "Macarrão 500g", preco: "4.29", estoque: 90 },
      { codigoBarras: "7891008008084", nome: "Refrigerante 2L", preco: "9.99", estoque: 3 },
    ]);
    resumo.produtos = "8 exemplos criados";
  } else {
    resumo.produtos = "já existiam";
  }

  const clientesExistentes = await db.select({ n: sql<number>`count(*)::int` }).from(nkClientes);
  if (Number(clientesExistentes[0]?.n ?? 0) === 0) {
    await db.insert(nkClientes).values([
      { nome: "Maria Silva", telefone: "(11) 99999-0001" },
      { nome: "José Souza", telefone: "(11) 99999-0002" },
      { nome: "Mercado Bom Preço", telefone: "(11) 3333-4444", email: "contato@bompreco.com" },
    ]);
    resumo.clientes = "3 exemplos criados";
  } else {
    resumo.clientes = "já existiam";
  }

  await db
    .insert(nkContadores)
    .values([
      { chave: "venda_numero", valor: 1000 },
      { chave: "pedido_numero", valor: 5000 },
      { chave: "compra_numero", valor: 100 },
    ])
    .onConflictDoNothing();

  await db
    .insert(nkConfig)
    .values({ chave: "empresa", valor: { nome: process.env.NKWAY_EMPRESA_NOME ?? "NKway" } })
    .onConflictDoUpdate({
      target: nkConfig.chave,
      set: { valor: { nome: process.env.NKWAY_EMPRESA_NOME ?? "NKway" } },
    });
  resumo.empresa = process.env.NKWAY_EMPRESA_NOME ?? "NKway";

  return { ok: true, ...resumo };
}
