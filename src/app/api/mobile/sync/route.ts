import { erroJson, getUsuarioDaRequisicao } from "@/lib/auth";
import { syncDelta } from "@/lib/core";

export const dynamic = "force-dynamic";

// GET /api/mobile/sync?cursor=<ISO>
// Sem cursor (ou cursor > 24h atrás) devolve carga completa (completo=true).
export async function GET(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);

  const url = new URL(req.url);
  const cursor = url.searchParams.get("cursor");
  const dados = await syncDelta(cursor);
  return Response.json({ ok: true, ...dados });
}
