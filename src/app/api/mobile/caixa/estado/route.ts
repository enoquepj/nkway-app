import { estadoCaixa } from "@/lib/core";
import { erroJson, getUsuarioDaRequisicao } from "@/lib/auth";

export const dynamic = "force-dynamic";

// GET /api/mobile/caixa/estado
export async function GET(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const estado = await estadoCaixa();
  return Response.json({ ok: true, ...estado });
}
