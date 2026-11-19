import { seed } from "@/lib/seed";

export const dynamic = "force-dynamic";

// Seed idempotente. Em produção exige a chave SEED_KEY (header x-seed-key).
export async function POST(req: Request) {
  const chaveEnv = process.env.SEED_KEY;
  if (process.env.NODE_ENV === "production" && chaveEnv) {
    const chave = req.headers.get("x-seed-key");
    if (chave !== chaveEnv) {
      return Response.json({ ok: false, erro: "chave_invalida" }, { status: 403 });
    }
  }
  try {
    const resultado = await seed();
    return Response.json(resultado);
  } catch (e) {
    return Response.json({ ok: false, erro: String(e) }, { status: 500 });
  }
}

export async function GET() {
  return Response.json({ ok: true, dica: "use POST para popular o banco (idempotente)" });
}
