import { conferirPublicacao } from "@/lib/aceite-piloto";

export const dynamic = "force-dynamic";

export async function GET() {
  const publicacao = await conferirPublicacao();
  return Response.json(publicacao, { headers: { "Cache-Control": "no-store" } });
}
