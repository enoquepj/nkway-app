import { db } from "@/db";
import { sql } from "drizzle-orm";
import { getEmpresa } from "@/lib/core";
import { salvarEmpresa } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function ConfigPage() {
  const empresa = await getEmpresa();
  const versoes = { sha: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev-local" };
  const contagens = await db.execute(sql`
    select
      (select count(*) from nk_usuarios) as usuarios,
      (select count(*) from nk_produtos) as produtos,
      (select count(*) from nk_clientes) as clientes,
      (select count(*) from nk_vendas) as vendas,
      (select count(*) from nk_caixas where status = 'aberto') as caixas_abertos
  `);
  const c = (contagens.rows[0] ?? {}) as Record<string, string | number>;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Configurações</h1>
        <form action={salvarEmpresa} className="mt-3 flex items-end gap-2 text-sm">
          <div className="flex-1">
            <label className="text-xs uppercase text-slate-400">Nome da empresa</label>
            <input
              name="nome"
              defaultValue={empresa.nome}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <button className="rounded-lg bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-800">
            Salvar
          </button>
        </form>
        <p className="mt-4 text-xs text-slate-400">Versão do deploy: {versoes.sha}</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Diagnóstico</h2>
        <ul className="mt-3 space-y-1 text-sm">
          <li className="flex justify-between border-b border-slate-100 py-1"><span>Banco de dados</span><span className="font-medium text-emerald-700">conectado</span></li>
          <li className="flex justify-between border-b border-slate-100 py-1"><span>Usuários</span><span>{c.usuarios}</span></li>
          <li className="flex justify-between border-b border-slate-100 py-1"><span>Produtos</span><span>{c.produtos}</span></li>
          <li className="flex justify-between border-b border-slate-100 py-1"><span>Clientes</span><span>{c.clientes}</span></li>
          <li className="flex justify-between border-b border-slate-100 py-1"><span>Vendas</span><span>{c.vendas}</span></li>
          <li className="flex justify-between border-b border-slate-100 py-1"><span>Caixas abertos</span><span>{c.caixas_abertos}</span></li>
        </ul>
        <p className="mt-3 text-xs text-slate-400">
          Saúde da API: <a className="text-emerald-700 hover:underline" href="/api/health">/api/health</a> · versão:{" "}
          <a className="text-emerald-700 hover:underline" href="/api/versao">/api/versao</a>
        </p>
      </section>
    </div>
  );
}
