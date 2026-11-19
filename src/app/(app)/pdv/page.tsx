import { db } from "@/db";
import { nkClientes, nkProdutos, nkUsuarios } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { estadoCaixa, num } from "@/lib/core";
import PdvClient from "./PdvClient";

export const dynamic = "force-dynamic";

export default async function PdvPage() {
  const produtos = await db
    .select()
    .from(nkProdutos)
    .where(eq(nkProdutos.ativo, true))
    .orderBy(asc(nkProdutos.nome));
  const usuarios = await db
    .select({ id: nkUsuarios.id, nome: nkUsuarios.nome, permissoes: nkUsuarios.permissoes })
    .from(nkUsuarios)
    .where(eq(nkUsuarios.ativo, true));
  const clientes = await db
    .select({ id: nkClientes.id, nome: nkClientes.nome })
    .from(nkClientes)
    .where(eq(nkClientes.ativo, true))
    .orderBy(asc(nkClientes.nome));
  const caixa = await estadoCaixa();

  return (
    <PdvClient
      produtos={produtos.map((p) => ({
        id: p.id,
        nome: p.nome,
        preco: num(p.preco),
        estoque: p.estoque,
        codigoBarras: p.codigoBarras,
      }))}
      usuarios={usuarios.map((u) => ({
        id: u.id,
        nome: u.nome,
        permissoes: (u.permissoes as string[]) ?? [],
      }))}
      clientes={clientes}
      caixaAberto={caixa.aberto}
    />
  );
}
