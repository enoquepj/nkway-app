import { erroJson, exigirPermissao, getUsuarioDaRequisicao } from "@/lib/auth";
import { mudarStatusAgendamento } from "@/lib/etapa6";
import { CoreError } from "@/lib/core";

export const dynamic = "force-dynamic";

// POST /api/mobile/agenda/status  { id, status: agendado|confirmado|concluido|cancelado }
export async function POST(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const semPerm = exigirPermissao(sessao.usuario, "agenda");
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
    const agendamento = await mudarStatusAgendamento(String(corpo.id), String(corpo.status));
    return Response.json({ ok: true, agendamento });
  } catch (e) {
    if (e instanceof CoreError) return erroJson(e.status, e.codigo, e.extra);
    console.error("erro em /api/mobile/agenda/status", e);
    return erroJson(500, "erro_interno");
  }
}
