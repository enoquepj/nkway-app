import { db } from "@/db";
import { nkMovimentos, nkUsuarios, nkVendas } from "@/db/schema";
import { desc, gte } from "drizzle-orm";
import { inicioDoMes, listarMovimentos, num, resumoLoja } from "@/lib/core";
import { fmtBRL, fmtData } from "@/lib/format";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function FinanceiroPage() {
  const resumo = await resumoLoja();
  const mes = inicioDoMes();

  const porMetodo = await db
    .select({
      metodo: nkVendas.pagamento,
      quantidade: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${nkVendas.total}), 0)`,
    })
    .from(nkVendas)
    .where(gte(nkVendas.criadoEm, mes))
    .groupBy(nkVendas.pagamento);

  const movimentos = await listarMovimentos(50);
  const usuarios = await db.select().from(nkUsuarios);
  const nomes = new Map(usuarios.map((u) => [u.id, u.nome]));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Financeiro</h1>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs uppercase text-slate-400">Faturamento hoje</p>
            <p className="text-xl font-semibold">{fmtBRL(resumo.hoje.total)}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs uppercase text-slate-400">Faturamento no mês</p>
            <p className="text-xl font-semibold">{fmtBRL(resumo.mes.total)}</p>
          </div>
        </div>
        <h2 className="mt-4 text-sm font-semibold text-slate-700">Mês por forma de pagamento</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {porMetodo.map((m, i) => {
            const pag = m.metodo as { metodo?: string };
            return (
              <li key={i} className="flex justify-between border-b border-slate-100 py-1">
                <span className="capitalize">{pag.metodo ?? "—"} ({m.quantidade} vendas)</span>
                <span className="font-medium">{fmtBRL(num(m.total))}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Suprimentos e sangrias (recentes)</h2>
        {movimentos.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Nenhum movimento registrado.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {movimentos.map((m) => (
              <li key={m.id} className="flex justify-between border-b border-slate-100 py-1">
                <span>
                  <span className={m.tipo === "sangria" ? "text-red-600" : "text-emerald-700"}>
                    {m.tipo === "sangria" ? "Sangria" : "Suprimento"}
                  </span>
                  {m.descricao ? ` · ${m.descricao}` : ""} · {nomes.get(m.usuarioId) ?? "—"} · {fmtData(m.criadoEm)}
                </span>
                <span className="font-medium">{fmtBRL(num(m.valor))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
