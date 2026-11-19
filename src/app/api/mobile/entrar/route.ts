import { db } from "@/db";
import { nkUsuarios } from "@/db/schema";
import { eq } from "drizzle-orm";
import { erroJson, signToken, verificarSenha } from "@/lib/auth";
import { getEmpresa } from "@/lib/core";

export const dynamic = "force-dynamic";

// POST /api/mobile/entrar
// req: { email, senha }
// res: { ok, token, expiraEm, usuario: { id, nome, email, permissoes }, empresa: { nome } }
export async function POST(req: Request) {
  let corpo: { email?: unknown; senha?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return erroJson(400, "json_invalido");
  }
  const email = String(corpo.email ?? "").trim().toLowerCase();
  const senha = String(corpo.senha ?? "");
  if (!email || !senha) return erroJson(400, "campos_obrigatorios", { campos: ["email", "senha"] });

  const linhas = await db.select().from(nkUsuarios).where(eq(nkUsuarios.email, email)).limit(1);
  const usuario = linhas[0];
  // Mensagem genérica para não revelar se o e-mail existe.
  if (!usuario || !verificarSenha(senha, usuario.senhaHash)) {
    return erroJson(401, "credenciais_invalidas");
  }
  if (!usuario.ativo) return erroJson(401, "usuario_inativo");
  if (usuario.bloqueado) return erroJson(423, "usuario_bloqueado");

  const token = await signToken({
    id: usuario.id,
    email: usuario.email,
    nome: usuario.nome,
    permissoes: (usuario.permissoes as string[]) ?? [],
  });
  const empresa = await getEmpresa();

  return Response.json({
    ok: true,
    token,
    expiraEm: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
    usuario: {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      permissoes: (usuario.permissoes as string[]) ?? [],
    },
    empresa,
  });
}
