import { db } from "@/db";
import { nkUsuarios, PERMISSOES_DISPONIVEIS } from "@/db/schema";
import { asc } from "drizzle-orm";
import { alternarBloqueio, criarUsuario } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  const usuarios = await db.select().from(nkUsuarios).orderBy(asc(nkUsuarios.nome));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Usuários</h1>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-400">
              <th className="py-1 pr-2">Nome</th>
              <th className="py-1 pr-2">E-mail</th>
              <th className="py-1 pr-2">Permissões</th>
              <th className="py-1 pr-2">Status</th>
              <th className="py-1">Ação</th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => {
              const perms = (u.permissoes as string[]) ?? [];
              return (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="py-1 pr-2">{u.nome}</td>
                  <td className="py-1 pr-2">{u.email}</td>
                  <td className="py-1 pr-2 text-xs text-slate-500">
                    {perms.length === 0 ? "todas (admin)" : perms.join(", ")}
                  </td>
                  <td className="py-1 pr-2">
                    {u.bloqueado ? (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">bloqueado</span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">ativo</span>
                    )}
                  </td>
                  <td className="py-1">
                    <form action={alternarBloqueio} className="flex items-center gap-1">
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="bloquear" value={u.bloqueado ? "0" : "1"} />
                      <button className={`rounded-lg px-2 py-1 text-xs font-medium ${u.bloqueado ? "bg-emerald-600 text-white" : "bg-red-600 text-white"}`}>
                        {u.bloqueado ? "Desbloquear" : "Bloquear"}
                      </button>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Novo usuário</h2>
        <form action={criarUsuario} className="mt-3 space-y-2 text-sm">
          <input name="nome" required placeholder="Nome" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input name="email" required type="email" placeholder="E-mail" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input name="senha" required type="password" placeholder="Senha (mín. 6)" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <fieldset className="rounded-lg border border-slate-200 p-2">
            <legend className="px-1 text-xs uppercase text-slate-400">Permissões (vazio = admin)</legend>
            <div className="grid grid-cols-2 gap-1">
              {PERMISSOES_DISPONIVEIS.map((p) => (
                <label key={p} className="flex items-center gap-1 text-xs">
                  <input type="checkbox" name={`perm_${p}`} /> {p}
                </label>
              ))}
            </div>
          </fieldset>
          <button className="w-full rounded-lg bg-slate-900 px-3 py-2 font-medium text-white hover:bg-slate-800">
            Criar usuário
          </button>
        </form>
      </section>
    </div>
  );
}
