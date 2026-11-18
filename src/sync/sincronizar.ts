// Sincronização do catálogo: delta por cursor; full periódico (a cada 24h ou na 1ª vez).
import { sync } from "@/api/cliente";
import { aplicarSync, lerMeta } from "@/db/catalogo";

const INTERVALO_FULL_MS = 24 * 60 * 60 * 1000;

export async function sincronizarCatalogo(opcoes: { forcarFull?: boolean } = {}) {
  const cursor = await lerMeta("cursor");
  const ultimoFull = await lerMeta("ultimo_full_em");
  const precisaFull =
    opcoes.forcarFull ||
    !cursor ||
    !ultimoFull ||
    Date.now() - new Date(ultimoFull).getTime() > INTERVALO_FULL_MS;

  const r = await sync(precisaFull ? { full: true } : { cursor });
  await aplicarSync({
    produtos: r.produtos,
    clientes: r.clientes,
    config: r.config,
    cursor: r.cursor,
    full: r.full,
  });
  return { full: r.full, produtos: r.produtos.length, clientes: r.clientes.length, servidorEm: r.servidorEm };
}
