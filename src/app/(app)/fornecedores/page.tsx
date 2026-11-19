import { listarFornecedores } from "@/lib/etapa6";
import { criarFornecedorWeb } from "@/app/actions";
import { fmtData } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function FornecedoresPage() {
  const fornecedores = await listarFornecedores();

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Fornecedores</h1>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-400">
              <th className="py-1 pr-2">Nome</th>
              <th className="py-1 pr-2">Telefone</th>
              <th className="py-1 pr-2">E-mail</th>
              <th className="py-1 pr-2">CNPJ</th>
              <th className="py-1">Cadastrado</th>
            </tr>
          </thead>
          <tbody>
            {fornecedores.map((f) => (
              <tr key={f.id} className="border-t border-slate-100">
                <td className="py-1 pr-2">{f.nome}</td>
                <td className="py-1 pr-2">{f.telefone ?? "—"}</td>
                <td className="py-1 pr-2">{f.email ?? "—"}</td>
                <td className="py-1 pr-2 font-mono text-xs">{f.cnpj ?? "—"}</td>
                <td className="py-1 text-xs text-slate-500">{fmtData(f.criadoEm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Novo fornecedor</h2>
        <form action={criarFornecedorWeb} className="mt-3 space-y-2 text-sm">
          <input name="nome" required placeholder="Nome" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input name="telefone" placeholder="Telefone" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input name="email" type="email" placeholder="E-mail" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input name="cnpj" placeholder="CNPJ" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <button className="w-full rounded-lg bg-slate-900 px-3 py-2 font-medium text-white hover:bg-slate-800">
            Salvar fornecedor
          </button>
        </form>
      </section>
    </div>
  );
}
