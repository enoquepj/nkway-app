import { db } from "@/db";
import { nkClientes } from "@/db/schema";
import { asc } from "drizzle-orm";
import { criarCliente } from "@/app/actions";
import { fmtData } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ClientesPage() {
  const clientes = await db.select().from(nkClientes).orderBy(asc(nkClientes.nome));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Clientes</h1>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-400">
              <th className="py-1 pr-2">Nome</th>
              <th className="py-1 pr-2">Telefone</th>
              <th className="py-1 pr-2">E-mail</th>
              <th className="py-1">Cadastrado</th>
            </tr>
          </thead>
          <tbody>
            {clientes.map((c) => (
              <tr key={c.id} className="border-t border-slate-100">
                <td className="py-1 pr-2">{c.nome}</td>
                <td className="py-1 pr-2">{c.telefone ?? "—"}</td>
                <td className="py-1 pr-2">{c.email ?? "—"}</td>
                <td className="py-1 text-xs text-slate-500">{fmtData(c.criadoEm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Novo cliente</h2>
        <form action={criarCliente} className="mt-3 space-y-2 text-sm">
          <input name="nome" required placeholder="Nome" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input name="telefone" placeholder="Telefone" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input name="email" type="email" placeholder="E-mail (opcional)" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <button className="w-full rounded-lg bg-slate-900 px-3 py-2 font-medium text-white hover:bg-slate-800">
            Salvar cliente
          </button>
        </form>
      </section>
    </div>
  );
}
