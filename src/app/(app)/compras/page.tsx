import { db } from "@/db";
import { nkProdutos } from "@/db/schema";
import { asc } from "drizzle-orm";
import { listarCompras, listarFornecedores } from "@/lib/etapa6";
import { num } from "@/lib/core";
import { fmtBRL, fmtData } from "@/lib/format";
import { receberCompraWeb } from "@/app/actions";
import CompraClient from "./CompraClient";

export const dynamic = "force-dynamic";

export default async function ComprasPage() {
  const compras = await listarCompras(100);
  const fornecedores = await listarFornecedores();
  const produtos = await db.select().from(nkProdutos).orderBy(asc(nkProdutos.nome));
  const fornNome = new Map(fornecedores.map((f) => [f.id, f.nome]));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Compras (ordens ao fornecedor)</h1>
        {compras.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Nenhuma ordem de compra.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {compras.map((c) => (
              <li key={c.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-900">
                      Compra #{c.numero} · {fornNome.get(c.fornecedorId) ?? "—"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {c.itens.map((i) => `${i.quantidade}× ${i.nome}`).join(", ")} · {fmtData(c.criadoEm)}
                      {c.recebidoEm ? ` · recebida ${fmtData(c.recebidoEm)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{fmtBRL(c.total)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs ${
                      c.status === "recebido" ? "bg-emerald-100 text-emerald-800"
                      : c.status === "cancelado" ? "bg-red-100 text-red-700"
                      : "bg-amber-100 text-amber-800"}`}>
                      {c.status}
                    </span>
                    {c.status === "pendente" ? (
                      <form action={receberCompraWeb}>
                        <input type="hidden" name="id" value={c.id} />
                        <button className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
                          Receber (entra no estoque)
                        </button>
                      </form>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Nova ordem de compra</h2>
        {fornecedores.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            Cadastre um fornecedor primeiro em{" "}
            <a href="/fornecedores" className="text-emerald-700 hover:underline">/fornecedores</a>.
          </p>
        ) : (
          <CompraClient
            fornecedores={fornecedores.map((f) => ({ id: f.id, nome: f.nome }))}
            produtos={produtos.map((p) => ({ id: p.id, nome: p.nome, preco: num(p.preco) }))}
          />
        )}
      </section>
    </div>
  );
}
