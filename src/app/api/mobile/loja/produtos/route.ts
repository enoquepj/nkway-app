import { produtosVitrine } from "@/lib/etapa6";

export const dynamic = "force-dynamic";

// GET /api/mobile/loja/produtos — vitrine pública (sem login): só produtos ativos.
export async function GET() {
  try {
    const produtos = await produtosVitrine();
    return Response.json({
      ok: true,
      serverAgora: new Date().toISOString(),
      produtos,
    });
  } catch (e) {
    console.error("erro em /api/mobile/loja/produtos", e);
    return Response.json({ ok: false, erro: "erro_interno" }, { status: 500 });
  }
}
