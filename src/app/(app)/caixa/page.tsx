import { db } from "@/db";
import { nkCaixas, nkMovimentos, nkUsuarios, nkVendas } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { num, estadoCaixa } from "@/lib/core";
import { fmtBRL, fmtData } from "@/lib/format";
import { abrirCaixaWeb, fecharCaixaWeb, registrarMovimentoWeb } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function CaixaPage() {
  const estado = await estadoCaixa();
  const usuarios = await db.select().from(nkUsuarios);
  const nomes = new Map(usuarios.map((u) => [u.id, u.nome]));

  let movimentos: (typeof nkMovimentos.$inferSelect)[] = [];
  let vendasCaixa: (typeof nkVendas.$inferSelect)[] = [];
  let historico: (typeof nkCaixas.$inferSelect)[] = [];
  if (estado.aberto && estado.caixa) {
    movimentos = await db
      .select()
      .from(nkMovimentos)
      .where(eq(nkMovimentos.caixaId, estado.caixa.id))
      .orderBy(desc(nkMovimentos.criadoEm));
    vendasCaixa = await db
      .select()
      .from(nkVendas)
      .where(eq(nkVendas.caixaId, estado.caixa.id))
      .orderBy(desc(nkVendas.criadoEm));
  }
  historico = await db
    .select()
    .from(nkCaixas)
    .where(eq(nkCaixas.status, "fechado"))
    .orderBy(desc(nkCaixas.fechadoEm))
    .limit(10);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Caixa</h1>
        {estado.aberto && estado.caixa ? (
          <div className="mt-3 space-y-2 text-sm">
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">
              Caixa <strong>aberto</strong> desde {fmtData(estado.caixa.abertoEm)}
            </p>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-lg bg-slate-50 p-2">Fundo de troco: <strong>{fmtBRL(estado.caixa.fundoTroco)}</strong></div>
              <div className="rounded-lg bg-slate-50 p-2">Vendas: <strong>{estado.caixa.vendasQuantidade}</strong> ({fmtBRL(estado.caixa.vendasTotal)})</div>
              <div className="rounded-lg bg-slate-50 p-2">Suprimentos: <strong>{fmtBRL(estado.caixa.suprimentos)}</strong></div>
              <div className="rounded-lg bg-slate-50 p-2">Sangrias: <strong>{fmtBRL(estado.caixa.sangrias)}</strong></div>
              <div className="col-span-2 rounded-lg bg-slate-900 p-2 font-semibold text-white">
                Esperado em caixa: {fmtBRL(estado.caixa.esperado)}
              </div>
            </div>

            <form action={registrarMovimentoWeb} className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
              <select name="tipo" className="rounded-lg border border-slate-300 px-2 py-2 text-sm">
                <option value="suprimento">Suprimento (+)</option>
                <option value="sangria">Sangria (−)</option>
              </select>
              <input name="valor" required inputMode="decimal" placeholder="Valor" className="w-28 rounded-lg border border-slate-300 px-2 py-2 text-sm" />
              <input name="descricao" placeholder="Descrição" className="flex-1 rounded-lg border border-slate-300 px-2 py-2 text-sm" />
              <button className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white">Registrar</button>
            </form>

            <form action={fecharCaixaWeb} className="flex items-end gap-2 border-t border-slate-100 pt-3">
              <input name="valorContado" required inputMode="decimal" placeholder="Valor contado (fechamento cego)" className="flex-1 rounded-lg border border-slate-300 px-2 py-2 text-sm" />
              <button className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">
                Fechar caixa
              </button>
            </form>
          </div>
        ) : (
          <form action={abrirCaixaWeb} className="mt-3 flex items-end gap-2">
            <input name="fundoTroco" required inputMode="decimal" placeholder="Fundo de troco" className="w-40 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <button className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
              Abrir caixa
            </button>
          </form>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Vendas do caixa atual</h2>
        {vendasCaixa.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Nenhuma venda neste caixa.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {vendasCaixa.map((v) => (
              <li key={v.id} className="flex justify-between border-b border-slate-100 py-1">
                <span>#{v.numero} · {nomes.get(v.vendedorId) ?? "—"} · {fmtData(v.criadoEm)}</span>
                <span className="font-medium">{fmtBRL(num(v.total))}</span>
              </li>
            ))}
          </ul>
        )}

        <h2 className="mt-5 text-base font-semibold text-slate-900">Movimentos</h2>
        {movimentos.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Nenhum suprimento/sangria.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {movimentos.map((m) => (
              <li key={m.id} className="flex justify-between border-b border-slate-100 py-1">
                <span className={m.tipo === "sangria" ? "text-red-600" : "text-emerald-700"}>
                  {m.tipo === "sangria" ? "− Sangria" : "+ Suprimento"} {m.descricao ? `· ${m.descricao}` : ""}
                </span>
                <span className="font-medium">{fmtBRL(num(m.valor))}</span>
              </li>
            ))}
          </ul>
        )}

        <h2 className="mt-5 text-base font-semibold text-slate-900">Histórico de fechamentos</h2>
        {historico.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Nenhum caixa fechado ainda.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {historico.map((c) => (
              <li key={c.id} className="flex justify-between border-b border-slate-100 py-1">
                <span>{c.fechadoEm ? fmtData(c.fechadoEm) : "—"} · esperado {fmtBRL(num(c.esperado))} · contado {fmtBRL(num(c.valorContado))}</span>
                <span className={num(c.diferenca) < 0 ? "font-medium text-red-600" : "font-medium text-emerald-700"}>
                  {num(c.diferenca) >= 0 ? "+" : ""}{fmtBRL(num(c.diferenca))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
