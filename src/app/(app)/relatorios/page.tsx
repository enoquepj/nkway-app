import { db } from "@/db";
import { nkUsuarios, nkVendas } from "@/db/schema";
import { desc, gte, sql } from "drizzle-orm";
import { num } from "@/lib/core";
import { fmtBRL, fmtDataCurta } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function RelatoriosPage() {
  const ha30 = new Date();
  ha30.setDate(ha30.getDate() - 30);

  const vendas = await db
    .select()
    .from(nkVendas)
    .where(gte(nkVendas.criadoEm, ha30))
    .orderBy(desc(nkVendas.criadoEm));

  const usuarios = await db.select().from(nkUsuarios);
  const nomes = new Map(usuarios.map((u) => [u.id, u.nome]));

  // Agrupa em memória (jsonb de itens) — volume baixo de vendas por dia.
  const porDia = new Map<string, { qtd: number; total: number }>();
  const porVendedor = new Map<string, { qtd: number; total: number }>();
  const porProduto = new Map<string, { nome: string; qtd: number; total: number }>();
  const porMetodo = new Map<string, { qtd: number; total: number }>();

  for (const v of vendas) {
    const dia = v.criadoEm.toISOString().slice(0, 10);
    const d = porDia.get(dia) ?? { qtd: 0, total: 0 };
    d.qtd += 1;
    d.total += num(v.total);
    porDia.set(dia, d);

    const vend = nomes.get(v.vendedorId) ?? "—";
    const pv = porVendedor.get(vend) ?? { qtd: 0, total: 0 };
    pv.qtd += 1;
    pv.total += num(v.total);
    porVendedor.set(vend, pv);

    for (const item of v.itens) {
      const pp = porProduto.get(item.produtoId) ?? { nome: item.nome, qtd: 0, total: 0 };
      pp.qtd += item.quantidade;
      pp.total += item.subtotal;
      porProduto.set(item.produtoId, pp);
    }

    const pm = porMetodo.get(v.pagamento.metodo) ?? { qtd: 0, total: 0 };
    pm.qtd += 1;
    pm.total += num(v.total);
    porMetodo.set(v.pagamento.metodo, pm);
  }

  const dias = [...porDia.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 15);
  const topProdutos = [...porProduto.values()].sort((a, b) => b.total - a.total).slice(0, 10);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Relatórios (últimos 30 dias)</h1>
        <h2 className="mt-3 text-sm font-semibold text-slate-700">Vendas por dia</h2>
        <table className="mt-2 w-full text-sm">
          <tbody>
            {dias.map(([dia, d]) => (
              <tr key={dia} className="border-b border-slate-100">
                <td className="py-1">{fmtDataCurta(new Date(dia + "T12:00:00"))}</td>
                <td className="py-1 text-slate-500">{d.qtd} venda(s)</td>
                <td className="py-1 text-right font-medium">{fmtBRL(d.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-700">Por vendedor</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {[...porVendedor.entries()].map(([nome, v]) => (
              <li key={nome} className="flex justify-between border-b border-slate-100 py-1">
                <span>{nome} ({v.qtd})</span>
                <span className="font-medium">{fmtBRL(v.total)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-700">Por pagamento</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {[...porMetodo.entries()].map(([metodo, v]) => (
              <li key={metodo} className="flex justify-between border-b border-slate-100 py-1 capitalize">
                <span>{metodo} ({v.qtd})</span>
                <span className="font-medium">{fmtBRL(v.total)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-700">Top produtos</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {topProdutos.map((p) => (
              <li key={p.nome} className="flex justify-between border-b border-slate-100 py-1">
                <span>{p.nome} ({p.qtd} un.)</span>
                <span className="font-medium">{fmtBRL(p.total)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
