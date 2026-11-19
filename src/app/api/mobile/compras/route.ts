import { erroJson, exigirPermissao, getUsuarioDaRequisicao } from "@/lib/auth";
import { criarCompra, listarCompras } from "@/lib/etapa6";
import { CoreError } from "@/lib/core";

export const dynamic = "force-dynamic";

// GET /api/mobile/compras — exige login (permissão "compras")
export async function GET(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const semPerm = exigirPermissao(sessao.usuario, "compras");
  if (semPerm) return erroJson(403, semPerm);
  const compras = await listarCompras(100);
  return Response.json({ ok: true, compras });
}

// POST /api/mobile/compras  { fornecedorId, itens: [{ produtoId, quantidade, custoUnitario }] }
export async function POST(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const semPerm = exigirPermissao(sessao.usuario, "compras");
  if (semPerm) return erroJson(403, semPerm);

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return erroJson(400, "json_invalido");
  }

  try {
    const compra = await criarCompra({
      usuarioId: sessao.usuario.id,
      fornecedorId: String(corpo.fornecedorId ?? ""),
      itens: Array.isArray(corpo.itens)
        ? corpo.itens.map((i) => {
            const item = i as { produtoId?: unknown; quantidade?: unknown; custoUnitario?: unknown };
            return {
              produtoId: String(item.produtoId ?? ""),
              quantidade: Number(item.quantidade),
              custoUnitario: Number(item.custoUnitario),
            };
          })
        : [],
    });
    return Response.json({ ok: true, compra });
  } catch (e) {
    if (e instanceof CoreError) return erroJson(e.status, e.codigo, e.extra);
    console.error("erro em /api/mobile/compras POST", e);
    return erroJson(500, "erro_interno");
  }
}
