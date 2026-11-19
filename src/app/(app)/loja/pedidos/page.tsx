import { listarPedidos } from "@/lib/etapa6";
import { fmtBRL, fmtData } from "@/lib/format";
import { mudarStatusPedidoWeb } from "@/app/actions";

export const dynamic = "force-dynamic";

const STATUS = [
  { valor: "pendente", label: "Pendente" },
  { valor: "confirmado", label: "Confirmar" },
  { valor: "entregue", label: "Entregue" },
  { valor: "cancelado", label: "Cancelar" },
] as const;

export default async function PedidosPage() {
  const pedidos = await listarPedidos(100);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h1 className="text-xl font-semibold text-slate-900">Pedidos da loja</h1>
      {pedidos.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">Nenhum pedido ainda.</p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-400">
              <th className="py-1 pr-2">Nº</th>
              <th className="py-1 pr-2">Cliente</th>
              <th className="py-1 pr-2">Itens</th>
              <th className="py-1 pr-2">Total</th>
              <th className="py-1 pr-2">Quando</th>
              <th className="py-1 pr-2">Status</th>
              <th className="py-1">Ações</th>
            </tr>
          </thead>
          <tbody>
            {pedidos.map((p) => (
              <tr key={p.id} className="border-t border-slate-100 align-top">
                <td className="py-1 pr-2 font-mono text-xs">#{p.numero}</td>
                <td className="py-1 pr-2">
                  {p.nome}
                  <br />
                  <span className="text-xs text-slate-500">{p.telefone}</span>
                </td>
                <td className="py-1 pr-2 text-xs">
                  {p.itens.map((i) => `${i.quantidade}× ${i.nome}`).join(", ")}
                </td>
                <td className="py-1 pr-2 font-medium">{fmtBRL(p.total)}</td>
                <td className="py-1 pr-2 text-xs text-slate-500">{fmtData(p.criadoEm)}</td>
                <td className="py-1 pr-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs ${
                    p.status === "cancelado" ? "bg-red-100 text-red-700"
                    : p.status === "entregue" ? "bg-emerald-100 text-emerald-800"
                    : p.status === "confirmado" ? "bg-blue-100 text-blue-800"
                    : "bg-amber-100 text-amber-800"}`}>
                    {p.status}
                  </span>
                </td>
                <td className="py-1">
                  <div className="flex flex-wrap gap-1">
                    {STATUS.filter((s) => s.valor !== p.status).map((s) => (
                      <form key={s.valor} action={mudarStatusPedidoWeb}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="status" value={s.valor} />
                        <button className="rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-700 hover:bg-slate-200">
                          {s.label}
                        </button>
                      </form>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
