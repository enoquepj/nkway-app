import { erroJson, exigirPermissao, getUsuarioDaRequisicao } from "@/lib/auth";
import { receberCompra } from "@/lib/etapa6";
import { CoreError } from "@/lib/core";

export const dynamic = "force-dynamic";

// POST /api/mobile/compras/receber  { compraId } — entrada no estoque (regra no servidor)
export async function POST(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const semPerm = exigirPermissao(sessao.usuario, "compras");
  if (semPerm) return erroJson(403, semPerm);

  let corpo: { compraId?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return erroJson(400, "json_invalido");
  }
  if (!corpo.compraId) return erroJson(400, "campos_obrigatorios", { campos: ["compraId"] });

  try {
    const compra = await receberCompra(String(corpo.compraId));
    return Response.json({ ok: true, compra });
  } catch (e) {
    if (e instanceof CoreError) return erroJson(e.status, e.codigo, e.extra);
    console.error("erro em /api/mobile/compras/receber", e);
    return erroJson(500, "erro_interno");
  }
}
