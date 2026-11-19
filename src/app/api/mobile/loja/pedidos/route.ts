import { erroJson, exigirPermissao, getUsuarioDaRequisicao } from "@/lib/auth";
import { criarPedidoLoja, listarPedidos } from "@/lib/etapa6";
import { CoreError } from "@/lib/core";

export const dynamic = "force-dynamic";

// GET /api/mobile/loja/pedidos — exige login (permissão "loja")
export async function GET(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const semPerm = exigirPermissao(sessao.usuario, "loja");
  if (semPerm) return erroJson(403, semPerm);
  const pedidos = await listarPedidos(100);
  return Response.json({ ok: true, pedidos });
}

// POST /api/mobile/loja/pedidos — público (cliente da loja faz pedido).
// req: { idFila, nome, telefone, email?, itens: [{ produtoId, quantidade }] }
// Total recalculado no servidor; estoque baixado aqui; idempotente por idFila.
export async function POST(req: Request) {
  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return erroJson(400, "json_invalido");
  }

  try {
    const resultado = await criarPedidoLoja({
      idFila: String(corpo.idFila ?? ""),
      nome: String(corpo.nome ?? ""),
      telefone: String(corpo.telefone ?? ""),
      email: corpo.email ? String(corpo.email) : null,
      itens: Array.isArray(corpo.itens)
        ? corpo.itens.map((i) => {
            const item = i as { produtoId?: unknown; quantidade?: unknown };
            return { produtoId: String(item.produtoId ?? ""), quantidade: Number(item.quantidade) };
          })
        : [],
    });
    return Response.json({ ok: true, ...resultado });
  } catch (e) {
    if (e instanceof CoreError) return erroJson(e.status, e.codigo, e.extra);
    console.error("erro em /api/mobile/loja/pedidos POST", e);
    return erroJson(500, "erro_interno");
  }
}
