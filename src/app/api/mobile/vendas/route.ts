import { CoreError, criarVenda } from "@/lib/core";
import { erroJson, exigirPermissao, getUsuarioDaRequisicao } from "@/lib/auth";

export const dynamic = "force-dynamic";

// POST /api/mobile/vendas
// req: { idFila, clienteId?, itens: [{ produtoId, quantidade }], pagamento: { metodo, recebido? }, observacao? }
// O total é SEMPRE recalculado no servidor a partir do preço do banco.
// Duplicidade por idFila devolve a venda existente (200, duplicada=true).
export async function POST(req: Request) {
  const sessao = await getUsuarioDaRequisicao(req);
  if (!sessao.ok) return erroJson(sessao.status, sessao.erro);
  const semPerm = exigirPermissao(sessao.usuario, "vendas");
  if (semPerm) return erroJson(403, semPerm);

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return erroJson(400, "json_invalido");
  }

  try {
    const resultado = await criarVenda({
      idFila: String(corpo.idFila ?? ""),
      vendedorId: sessao.usuario.id,
      clienteId: corpo.clienteId ? String(corpo.clienteId) : null,
      itens: Array.isArray(corpo.itens)
        ? corpo.itens.map((i) => {
            const item = i as { produtoId?: unknown; quantidade?: unknown };
            return {
              produtoId: String(item.produtoId ?? ""),
              quantidade: Number(item.quantidade),
            };
          })
        : [],
      pagamento: (corpo.pagamento ?? { metodo: "dinheiro" }) as {
        metodo: "dinheiro" | "cartao" | "pix" | "misto";
        recebido?: number;
      },
      observacao: corpo.observacao ? String(corpo.observacao) : null,
    });
    return Response.json({ ok: true, ...resultado });
  } catch (e) {
    if (e instanceof CoreError) {
      return erroJson(e.status, e.codigo, e.extra);
    }
    console.error("erro em /api/mobile/vendas", e);
    return erroJson(500, "erro_interno");
  }
}
