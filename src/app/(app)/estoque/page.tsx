import { db } from "@/db";
import { nkProdutos } from "@/db/schema";
import { asc } from "drizzle-orm";
import { num } from "@/lib/core";
import { fmtBRL } from "@/lib/format";
import { ajustarEstoque } from "@/app/actions";

export const dynamic = "force-dynamic";

const LIMITE_BAIXO = 5;

export default async function EstoquePage() {
  const produtos = await db.select().from(nkProdutos).orderBy(asc(nkProdutos.nome));
  const baixo = produtos.filter((p) => p.estoque <= LIMITE_BAIXO).length;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Estoque</h1>
        {baixo > 0 ? (
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
            {baixo} produto(s) com estoque baixo
          </span>
        ) : (
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
            tudo ok
          </span>
        )}
      </div>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase text-slate-400">
            <th className="py-1 pr-2">Produto</th>
            <th className="py-1 pr-2">Preço</th>
            <th className="py-1 pr-2">Estoque</th>
            <th className="py-1 pr-2">Ajustar</th>
          </tr>
        </thead>
        <tbody>
          {produtos.map((p) => (
            <tr key={p.id} className="border-t border-slate-100">
              <td className="py-1 pr-2">
                {p.nome}
                {p.estoque <= LIMITE_BAIXO ? (
                  <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">baixo</span>
                ) : null}
              </td>
              <td className="py-1 pr-2">{fmtBRL(num(p.preco))}</td>
              <td className={`py-1 pr-2 font-medium ${p.estoque <= LIMITE_BAIXO ? "text-amber-700" : ""}`}>
                {p.estoque}
              </td>
              <td className="py-1">
                <form action={ajustarEstoque} className="flex items-center gap-1">
                  <input type="hidden" name="id" value={p.id} />
                  <input
                    name="delta"
                    inputMode="numeric"
                    placeholder="+10 / -2"
                    className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                  />
                  <button className="rounded-lg bg-slate-900 px-2 py-1 text-xs text-white">OK</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
