import { db } from "@/db";
import { nkProdutos } from "@/db/schema";
import { asc } from "drizzle-orm";
import { num } from "@/lib/core";
import { fmtBRL } from "@/lib/format";
import { criarProduto } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function ProdutosPage() {
  const produtos = await db.select().from(nkProdutos).orderBy(asc(nkProdutos.nome));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Produtos</h1>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-400">
              <th className="py-1 pr-2">Código</th>
              <th className="py-1 pr-2">Nome</th>
              <th className="py-1 pr-2">Preço</th>
              <th className="py-1 pr-2">Estoque</th>
              <th className="py-1">Status</th>
            </tr>
          </thead>
          <tbody>
            {produtos.map((p) => (
              <tr key={p.id} className="border-t border-slate-100">
                <td className="py-1 pr-2 font-mono text-xs">{p.codigoBarras ?? "—"}</td>
                <td className="py-1 pr-2">{p.nome}</td>
                <td className="py-1 pr-2">{fmtBRL(num(p.preco))}</td>
                <td className="py-1 pr-2">{p.estoque}</td>
                <td className="py-1">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${p.ativo ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}
                  >
                    {p.ativo ? "ativo" : "inativo"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Novo produto</h2>
        <form action={criarProduto} className="mt-3 space-y-2 text-sm">
          <input name="nome" required placeholder="Nome" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input name="codigoBarras" placeholder="Código de barras (opcional)" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <div className="grid grid-cols-2 gap-2">
            <input name="preco" required inputMode="decimal" placeholder="Preço" className="rounded-lg border border-slate-300 px-3 py-2" />
            <input name="estoque" inputMode="numeric" placeholder="Estoque" className="rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <button className="w-full rounded-lg bg-slate-900 px-3 py-2 font-medium text-white hover:bg-slate-800">
            Salvar produto
          </button>
        </form>
      </section>
    </div>
  );
}
