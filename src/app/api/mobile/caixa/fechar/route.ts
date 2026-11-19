import { CoreError, fecharCaixa } from "@/lib/core";
import { erroJson, exigirPermissao, getUsuarioDaRequisicao } from "@/lib/auth";

export const dynamic = "force-dynamic";

// POST /api/mobile/caixa/fechar  { valorContado }  — fechamento CEGO:
// o app manda só o valor contado; o esperado é calculado no servidor.
export async function POST(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const semPerm = exigirPermissao(sessao.usuario, "caixa");
  if (semPerm) return erroJson(403, semPerm);

  let corpo: { valorContado?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return erroJson(400, "json_invalido");
  }
  if (corpo.valorContado === undefined || corpo.valorContado === null) {
    return erroJson(400, "campos_obrigatorios", { campos: ["valorContado"] });
  }

  try {
    const resultado = await fecharCaixa(sessao.usuario.id, Number(corpo.valorContado));
    return Response.json({ ...resultado, ok: true });
  } catch (e) {
    if (e instanceof CoreError) return erroJson(e.status, e.codigo, e.extra);
    console.error("erro em caixa/fechar", e);
    return erroJson(500, "erro_interno");
  }
}
