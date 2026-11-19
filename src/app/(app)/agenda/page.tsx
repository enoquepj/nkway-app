import { db } from "@/db";
import { nkAgendamentos, nkClientes, nkUsuarios } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { criarAgendamentoWeb, mudarStatusAgendamentoWeb } from "@/app/actions";
import { fmtData } from "@/lib/format";

export const dynamic = "force-dynamic";

const STATUS = [
  { valor: "agendado", label: "Agendado" },
  { valor: "confirmado", label: "Confirmar" },
  { valor: "concluido", label: "Concluir" },
  { valor: "cancelado", label: "Cancelar" },
] as const;

export default async function AgendaPage() {
  const agendamentos = await db.select().from(nkAgendamentos).orderBy(asc(nkAgendamentos.dataHora));
  const clientes = await db
    .select({ id: nkClientes.id, nome: nkClientes.nome })
    .from(nkClientes)
    .where((await import("drizzle-orm")).eq(nkClientes.ativo, true))
    .orderBy(asc(nkClientes.nome));
  const usuarios = await db.select().from(nkUsuarios);
  const nomes = new Map(usuarios.map((u) => [u.id, u.nome]));
  const clienteNome = new Map(clientes.map((c) => [c.id, c.nome]));
  const hoje = new Date();

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Agenda</h1>
        {agendamentos.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Nenhum agendamento.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {agendamentos.map((a) => {
              const passado = a.dataHora < hoje && a.status === "agendado";
              return (
                <li key={a.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-slate-900">{a.titulo}</p>
                      <p className="text-xs text-slate-500">
                        {fmtData(a.dataHora)}
                        {a.clienteId ? ` · ${clienteNome.get(a.clienteId) ?? "cliente"}` : ""}
                        {a.observacao ? ` · ${a.observacao}` : ""} · por {nomes.get(a.usuarioId) ?? "—"}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        a.status === "cancelado"
                          ? "bg-red-100 text-red-700"
                          : a.status === "concluido"
                            ? "bg-emerald-100 text-emerald-800"
                            : a.status === "confirmado"
                              ? "bg-blue-100 text-blue-800"
                              : passado
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {a.status}
                    </span>
                  </div>
                  {a.status !== "concluido" && a.status !== "cancelado" ? (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {STATUS.filter((s) => s.valor !== a.status && s.valor !== "agendado").map((s) => (
                        <form key={s.valor} action={mudarStatusAgendamentoWeb}>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="status" value={s.valor} />
                          <button className="rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-700 hover:bg-slate-200">
                            {s.label}
                          </button>
                        </form>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Novo agendamento</h2>
        <form action={criarAgendamentoWeb} className="mt-3 space-y-2 text-sm">
          <input name="titulo" required placeholder="Título (ex.: entrega, reunião)" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input name="dataHora" required type="datetime-local" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <select name="clienteId" className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Cliente (opcional)</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>{c.nome}</option>
            ))}
          </select>
          <input name="observacao" placeholder="Observação" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <button className="w-full rounded-lg bg-slate-900 px-3 py-2 font-medium text-white hover:bg-slate-800">
            Agendar
          </button>
        </form>
      </section>
    </div>
  );
}

