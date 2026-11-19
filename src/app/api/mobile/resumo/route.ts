import { resumoLoja } from "@/lib/core";
import { erroJson, getUsuarioDaRequisicao } from "@/lib/auth";

export const dynamic = "force-dynamic";

// GET /api/mobile/resumo  (nova rota da Etapa 5 — pendência 5b)
// Totais da loja para a Home do app: vendas de hoje, do mês, ticket médio
// e se o caixa está aberto. Regras no servidor; o app só exibe.
export async function GET(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);

  try {
    const resumo = await resumoLoja();
    return Response.json({ ok: true, ...resumo });
  } catch (e) {
    console.error("erro em /api/mobile/resumo", e);
    return erroJson(500, "erro_interno");
  }
}
