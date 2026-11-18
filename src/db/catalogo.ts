// Cache local do catálogo (produtos/clientes/config) em SQLite via expo-sqlite.
// É só cache de leitura: preço, estoque e regras valem sempre o que o servidor disser.
import * as SQLite from "expo-sqlite";
import type { ClienteSync, ProdutoSync } from "@/api/tipos";

let bancoPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function banco() {
  if (!bancoPromise) {
    bancoPromise = SQLite.openDatabaseAsync("nkway_catalogo.db").then(async (db) => {
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS produtos (
          id TEXT PRIMARY KEY,
          nome TEXT NOT NULL,
          sku TEXT, gtin TEXT, categoria TEXT, marca TEXT,
          unidade TEXT NOT NULL DEFAULT 'UN',
          preco REAL NOT NULL DEFAULT 0,
          estoque REAL NOT NULL DEFAULT 0,
          pesavel INTEGER NOT NULL DEFAULT 0,
          ativo INTEGER NOT NULL DEFAULT 1,
          atualizado_em TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_produtos_gtin ON produtos(gtin);
        CREATE INDEX IF NOT EXISTS idx_produtos_nome ON produtos(nome);
        CREATE TABLE IF NOT EXISTS clientes (
          id TEXT PRIMARY KEY,
          nome TEXT NOT NULL,
          documento TEXT, telefone TEXT,
          ativo INTEGER NOT NULL DEFAULT 1,
          atualizado_em TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor TEXT);
      `);
      return db;
    });
  }
  return bancoPromise;
}

export async function lerMeta(chave: string): Promise<string | null> {
  const db = await banco();
  const r = await db.getFirstAsync<{ valor: string }>("SELECT valor FROM meta WHERE chave = ?", chave);
  return r?.valor ?? null;
}

export async function gravarMeta(chave: string, valor: string) {
  const db = await banco();
  await db.runAsync("INSERT OR REPLACE INTO meta (chave, valor) VALUES (?, ?)", chave, valor);
}

export async function aplicarSync(dados: {
  produtos: ProdutoSync[];
  clientes: ClienteSync[];
  config: Record<string, unknown>;
  cursor: string;
  full: boolean;
}) {
  const db = await banco();
  await db.withTransactionAsync(async () => {
    if (dados.full) {
      await db.runAsync("DELETE FROM produtos");
      await db.runAsync("DELETE FROM clientes");
    }
    for (const p of dados.produtos) {
      await db.runAsync(
        `INSERT OR REPLACE INTO produtos
         (id,nome,sku,gtin,categoria,marca,unidade,preco,estoque,pesavel,ativo,atualizado_em)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        p.id, p.nome, p.sku, p.gtin, p.categoria, p.marca, p.unidade,
        p.preco, p.estoque, p.pesavel ? 1 : 0, p.ativo ? 1 : 0, p.atualizadoEm,
      );
    }
    for (const c of dados.clientes) {
      await db.runAsync(
        `INSERT OR REPLACE INTO clientes (id,nome,documento,telefone,ativo,atualizado_em)
         VALUES (?,?,?,?,?,?)`,
        c.id, c.nome, c.documento ?? null, c.telefone ?? null, c.ativo === false ? 0 : 1, c.atualizadoEm,
      );
    }
    await db.runAsync("INSERT OR REPLACE INTO meta (chave, valor) VALUES ('cursor', ?)", dados.cursor);
    await db.runAsync("INSERT OR REPLACE INTO meta (chave, valor) VALUES ('config', ?)", JSON.stringify(dados.config));
    if (dados.full) {
      await db.runAsync("INSERT OR REPLACE INTO meta (chave, valor) VALUES ('ultimo_full_em', ?)", new Date().toISOString());
    }
  });
}

export async function contarCatalogo() {
  const db = await banco();
  const p = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM produtos WHERE ativo = 1");
  const c = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM clientes");
  return { produtos: p?.n ?? 0, clientes: c?.n ?? 0 };
}

export type ProdutoLocal = {
  id: string; nome: string; sku: string | null; gtin: string | null;
  unidade: string; preco: number; estoque: number; pesavel: number;
};

export async function buscarProdutos(termo: string, limite = 30): Promise<ProdutoLocal[]> {
  const db = await banco();
  const t = termo.trim();
  if (!t) {
    return db.getAllAsync<ProdutoLocal>(
      "SELECT id,nome,sku,gtin,unidade,preco,estoque,pesavel FROM produtos WHERE ativo=1 ORDER BY nome LIMIT ?", limite);
  }
  return db.getAllAsync<ProdutoLocal>(
    `SELECT id,nome,sku,gtin,unidade,preco,estoque,pesavel FROM produtos
     WHERE ativo=1 AND (gtin = ? OR sku = ? OR nome LIKE ?) ORDER BY nome LIMIT ?`,
    t, t, `%${t.toUpperCase()}%`, limite,
  );
}
