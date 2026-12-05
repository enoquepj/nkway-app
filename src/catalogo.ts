import * as SQLite from "expo-sqlite";
import { chamar } from "./api";

// Cache somente de leitura do catálogo. Preço, estoque e regras valem sempre no servidor.
const FULL_A_CADA_MS = 24 * 60 * 60 * 1000;

export type Produto = { id: string; nome: string; preco: number | null; codigo: string };

let banco: Promise<SQLite.SQLiteDatabase> | null = null;

export function abrir() {
  banco ??= SQLite.openDatabaseAsync("nkway-catalogo.db").then(async (db) => {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS produtos (id TEXT PRIMARY KEY NOT NULL, nome TEXT NOT NULL, preco REAL, codigo TEXT NOT NULL DEFAULT '', dados TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY NOT NULL, valor TEXT NOT NULL);
    `);
    return db;
  });
  return banco;
}

async function meta(db: SQLite.SQLiteDatabase, chave: string) {
  const linha = await db.getFirstAsync<{ valor: string }>("SELECT valor FROM meta WHERE chave = ?", chave);
  return linha?.valor ?? null;
}

function normalizar(item: Record<string, unknown>): Produto | null {
  const id = item.id ?? item.produtoId ?? item.codigo;
  if (id === undefined || id === null) return null;
  const preco = Number(item.preco ?? item.precoVenda ?? item.valor);
  return {
    id: String(id),
    nome: String(item.nome ?? item.descricao ?? "Sem nome"),
    preco: Number.isFinite(preco) ? preco : null,
    // Contrato oficial: `gtin` é o código de barras e `sku` o código interno (o leitor busca por aqui).
    codigo: String(item.gtin ?? item.codigoBarras ?? item.ean ?? item.sku ?? item.codigo ?? ""),
  };
}

/**
 * GET /api/mobile/sync — delta por cursor; full quando não há cursor ou após 24h.
 * Formato lido de forma tolerante: { produtos|itens, removidos?, cursor|proximoCursor, completo? }.
 * Conferir os nomes exatos em APP_ANDROID_ETAPA4.md §3 no repositório oficial.
 */
export async function sincronizar(token: string, forcarCompleto = false) {
  const db = await abrir();
  const cursor = await meta(db, "cursor");
  const ultimoFull = Number((await meta(db, "ultimoFull")) ?? 0);
  const completo = forcarCompleto || !cursor || Date.now() - ultimoFull > FULL_A_CADA_MS;

  const dados = await chamar<Record<string, unknown>>(
    completo ? "/api/mobile/sync" : `/api/mobile/sync?cursor=${encodeURIComponent(cursor!)}`,
    { token },
  );
  const lista = (dados.produtos ?? dados.itens ?? []) as Record<string, unknown>[];
  const removidos = (dados.removidos ?? []) as unknown[];
  const novoCursor = dados.cursor ?? dados.proximoCursor;

  await db.withTransactionAsync(async () => {
    if (completo) await db.runAsync("DELETE FROM produtos");
    for (const bruto of Array.isArray(lista) ? lista : []) {
      const p = normalizar(bruto);
      if (!p) continue;
      await db.runAsync(
        "INSERT OR REPLACE INTO produtos (id, nome, preco, codigo, dados) VALUES (?, ?, ?, ?, ?)",
        p.id, p.nome, p.preco, p.codigo, JSON.stringify(bruto),
      );
    }
    for (const id of Array.isArray(removidos) ? removidos : []) await db.runAsync("DELETE FROM produtos WHERE id = ?", String(id));
    if (novoCursor !== undefined && novoCursor !== null) await db.runAsync("INSERT OR REPLACE INTO meta VALUES ('cursor', ?)", String(novoCursor));
    if (dados.config !== undefined && dados.config !== null) await db.runAsync("INSERT OR REPLACE INTO meta VALUES ('config', ?)", JSON.stringify(dados.config));
    if (completo) await db.runAsync("INSERT OR REPLACE INTO meta VALUES ('ultimoFull', ?)", String(Date.now()));
    await db.runAsync("INSERT OR REPLACE INTO meta VALUES ('ultimaSync', ?)", String(Date.now()));
  });
  return { completo, recebidos: Array.isArray(lista) ? lista.length : 0 };
}

export async function buscar(texto: string): Promise<Produto[]> {
  const db = await abrir();
  const termo = `%${texto.trim()}%`;
  return db.getAllAsync<Produto>(
    "SELECT id, nome, preco, codigo FROM produtos WHERE nome LIKE ? OR codigo LIKE ? ORDER BY nome LIMIT 200",
    termo, termo,
  );
}

/** Leitor de código de barras: busca exata pelo código. */
export async function porCodigo(codigo: string): Promise<Produto | null> {
  const db = await abrir();
  return db.getFirstAsync<Produto>("SELECT id, nome, preco, codigo FROM produtos WHERE codigo = ? LIMIT 1", codigo.trim());
}

export async function contarProdutos(): Promise<number> {
  const r = await (await abrir()).getFirstAsync<{ n: number }>("SELECT COUNT(*) n FROM produtos");
  return r?.n ?? 0;
}

export async function ultimaSync(): Promise<number | null> {
  const valor = await meta(await abrir(), "ultimaSync");
  return valor ? Number(valor) : null;
}

/** Configuração do PDV que veio do sync (já sanitizada pelo site). */
export async function lerConfig(): Promise<Record<string, unknown> | null> {
  const valor = await meta(await abrir(), "config");
  if (!valor) return null;
  try {
    const objeto = JSON.parse(valor) as unknown;
    return objeto && typeof objeto === "object" && !Array.isArray(objeto) ? (objeto as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** "Pix copia e cola" estático da empresa (config.pixEstatico). Vazio = o site não tem código cadastrado. */
export async function lerPixEstatico(): Promise<string> {
  const config = await lerConfig();
  const valor = config?.pixEstatico;
  return typeof valor === "string" ? valor.trim() : "";
}

/** Ao sair: apaga catálogo e fila já resolvida. Vendas pendentes nunca são apagadas aqui. */
export async function limparCache() {
  const db = await abrir();
  await db.execAsync("DELETE FROM produtos; DELETE FROM meta;");
  await db.execAsync("DELETE FROM fila_vendas WHERE estado <> 'pendente';").catch(() => undefined);
}

/** Troca de usuário da mesma empresa mantém o catálogo; empresa diferente apaga. */
export async function garantirEmpresa(empresaId: string) {
  if (!empresaId) return;
  const db = await abrir();
  const atual = await meta(db, "empresa");
  if (atual && atual !== empresaId) await limparCache();
  await db.runAsync("INSERT OR REPLACE INTO meta VALUES ('empresa', ?)", empresaId);
}

/** Preferências deste aparelho (ex.: fundo de troco padrão). Somem quando a empresa muda (limparCache). */
export async function lerPreferencia(chave: string): Promise<string | null> {
  return meta(await abrir(), `pref.${chave}`);
}

export async function gravarPreferencia(chave: string, valor: string): Promise<void> {
  const db = await abrir();
  await db.runAsync("INSERT OR REPLACE INTO meta VALUES (?, ?)", `pref.${chave}`, valor);
}
