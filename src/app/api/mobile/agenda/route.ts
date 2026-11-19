import { erroJson, exigirPermissao, getUsuarioDaRequisicao } from "@/lib/auth";
import { agendaDelta, criarAgendamento } from "@/lib/etapa6";
import { CoreError } from "@/lib/core";

export const dynamic = "force-dynamic";

// GET /api/mobile/agenda?cursor=<ISO>  (delta por atualizadoEm; full se sem cursor ou > 24h)
export async function GET(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const semPerm = exigirPermissao(sessao.usuario, "agenda");
  if (semPerm) return erroJson(403, semPerm);

  const url = new URL(req.url);
  const dados = await agendaDelta(url.searchParams.get("cursor"));
  return Response.json({ ok: true, ...dados });
}

// POST /api/mobile/agenda  { titulo, clienteId?, dataHora, observacao? }
export async function POST(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const semPerm = exigirPermissao(sessao.usuario, "agenda");
  if (semPerm) return erroJson(403, semPerm);

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return erroJson(400, "json_invalido");
  }

  try {
    const agendamento = await criarAgendamento({
      usuarioId: sessao.usuario.id,
      titulo: String(corpo.titulo ?? ""),
      clienteId: corpo.clienteId ? String(corpo.clienteId) : null,
      dataHora: String(corpo.dataHora ?? ""),
      observacao: corpo.observacao ? String(corpo.observacao) : null,
    });
    return Response.json({ ok: true, agendamento });
  } catch (e) {
    if (e instanceof CoreError) return erroJson(e.status, e.codigo, e.extra);
    console.error("erro em /api/mobile/agenda POST", e);
    return erroJson(500, "erro_interno");
  }
}
