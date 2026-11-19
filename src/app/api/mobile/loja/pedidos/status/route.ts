import { erroJson, exigirPermissao, getUsuarioDaRequisicao } from "@/lib/auth";
import { mudarStatusPedido } from "@/lib/etapa6";
import { CoreError } from "@/lib/core";

export const dynamic = "force-dynamic";

// POST /api/mobile/loja/pedidos/status  { id, status }
// pendente|confirmado|entregue|cancelado — cancelar devolve o estoque (regra no servidor).
export async function POST(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const semPerm = exigirPermissao(sessao.usuario, "loja");
  if (semPerm) return erroJson(403, semPerm);

  let corpo: { id?: unknown; status?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return erroJson(400, "json_invalido");
  }
  if (!corpo.id || !corpo.status) {
    return erroJson(400, "campos_obrigatorios", { campos: ["id", "status"] });
  }

  try {
    const pedido = await mudarStatusPedido(String(corpo.id), String(corpo.status));
    return Response.json({ ok: true, pedido });
  } catch (e) {
    if (e instanceof CoreError) return erroJson(e.status, e.codigo, e.extra);
    console.error("erro em /api/mobile/loja/pedidos/status", e);
    return erroJson(500, "erro_interno");
  }
}
