import { erroJson, getUsuarioDaRequisicao } from "@/lib/auth";
import { getEmpresa } from "@/lib/core";

export const dynamic = "force-dynamic";

// GET /api/mobile/sessao  (Authorization: Bearer <token>)
// Revalida o token E o usuário no banco (bloqueio é sempre conferido aqui).
export async function GET(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const empresa = await getEmpresa();
  return Response.json({
    ok: true,
    serverAgora: new Date().toISOString(),
    usuario: sessao.usuario,
    empresa,
  });
}
