import { abrirCaixa, CoreError } from "@/lib/core";
import { erroJson, exigirPermissao, getUsuarioDaRequisicao } from "@/lib/auth";

export const dynamic = "force-dynamic";

// POST /api/mobile/caixa/abrir  { fundoTroco }
export async function POST(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const semPerm = exigirPermissao(sessao.usuario, "caixa");
  if (semPerm) return erroJson(403, semPerm);

  let corpo: { fundoTroco?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return erroJson(400, "json_invalido");
  }

  try {
    const estado = await abrirCaixa(sessao.usuario.id, Number(corpo.fundoTroco ?? 0));
    return Response.json({ ok: true, ...estado });
  } catch (e) {
    if (e instanceof CoreError) return erroJson(e.status, e.codigo, e.extra);
    console.error("erro em caixa/abrir", e);
    return erroJson(500, "erro_interno");
  }
}
