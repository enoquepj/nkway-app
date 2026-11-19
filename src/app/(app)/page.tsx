import Link from "next/link";
import { db } from "@/db";
import { nkVendas, nkUsuarios } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { estadoCaixa, listarVendas, num, resumoLoja } from "@/lib/core";
import { fmtBRL, fmtData } from "@/lib/format";

export const dynamic = "force-dynamic";

function Card({ titulo, valor, sub }: { titulo: string; valor: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{titulo}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{valor}</p>
      {sub ? <p className="mt-1 text-xs text-slate-500">{sub}</p> : null}
    </div>
  );
}

export default async function HomePage() {
  const resumo = await resumoLoja();
  const caixa = await estadoCaixa();
  const vendas = await listarVendas(10);
  const usuarios = await db.select().from(nkUsuarios);
  const ativo = usuarios.find((u) => u.ativo && !u.bloqueado);
  void eq;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Painel</h1>
          <p className="text-sm text-slate-500">
            {caixa.aberto
              ? `Caixa aberto desde ${fmtData(caixa.caixa!.abertoEm)}`
              : "Caixa fechado no momento"}
          </p>
        </div>
        <Link
          href="/pdv"
          className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow hover:bg-emerald-700"
        >
          + Nova venda (PDV)
        </Link>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card titulo="Vendas hoje" valor={String(resumo.hoje.quantidade)} sub={fmtBRL(resumo.hoje.total)} />
        <Card titulo="Ticket médio hoje" valor={fmtBRL(resumo.hoje.ticketMedio)} />
        <Card titulo="Vendas no mês" valor={String(resumo.mes.quantidade)} sub={fmtBRL(resumo.mes.total)} />
        <Card titulo="Ticket médio mês" valor={fmtBRL(resumo.mes.ticketMedio)} />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Últimas vendas</h2>
          <Link href="/relatorios" className="text-sm text-emerald-700 hover:underline">
            ver relatórios
          </Link>
        </div>
        {vendas.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Nenhuma venda ainda.{" "}
            {ativo ? (
              <Link href="/pdv" className="text-emerald-700 hover:underline">
                Faça a primeira no PDV
              </Link>
            ) : (
              "Rode POST /api/seed para criar usuários."
            )}
          </p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-slate-400">
                <th className="py-1 pr-2">Nº</th>
                <th className="py-1 pr-2">Vendedor</th>
                <th className="py-1 pr-2">Itens</th>
                <th className="py-1 pr-2">Pagamento</th>
                <th className="py-1 pr-2">Total</th>
                <th className="py-1">Quando</th>
              </tr>
            </thead>
            <tbody>
              {vendas.map((v) => (
                <tr key={v.id} className="border-t border-slate-100">
                  <td className="py-1 pr-2 font-mono text-xs">#{v.numero}</td>
                  <td className="py-1 pr-2">{v.vendedorNome}</td>
                  <td className="py-1 pr-2">{v.itens.reduce((s, i) => s + i.quantidade, 0)}</td>
                  <td className="py-1 pr-2 capitalize">{v.pagamento.metodo}</td>
                  <td className="py-1 pr-2 font-medium">{fmtBRL(num(v.total))}</td>
                  <td className="py-1 text-xs text-slate-500">{fmtData(v.criadoEm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
