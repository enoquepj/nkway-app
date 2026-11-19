"use client";

import { useMemo, useState, useTransition } from "react";
import { registrarVendaPdv } from "@/app/actions";
import { fmtBRL } from "@/lib/format";

type Produto = {
  id: string;
  nome: string;
  preco: number;
  estoque: number;
  codigoBarras: string | null;
};

type Usuario = { id: string; nome: string; permissoes: string[] };
type Cliente = { id: string; nome: string };

type Item = { produtoId: string; nome: string; preco: number; quantidade: number };

const METODOS = [
  { valor: "dinheiro", label: "Dinheiro" },
  { valor: "cartao", label: "Cartão" },
  { valor: "pix", label: "Pix" },
] as const;

export default function PdvClient({
  produtos,
  usuarios,
  clientes,
  caixaAberto,
}: {
  produtos: Produto[];
  usuarios: Usuario[];
  clientes: Cliente[];
  caixaAberto: boolean;
}) {
  const [busca, setBusca] = useState("");
  const [carrinho, setCarrinho] = useState<Item[]>([]);
  const [vendedorId, setVendedorId] = useState(usuarios[0]?.id ?? "");
  const [clienteId, setClienteId] = useState("");
  const [metodo, setMetodo] = useState<(typeof METODOS)[number]["valor"]>("dinheiro");
  const [recebido, setRecebido] = useState("");
  const [mensagem, setMensagem] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [pendente, startTransition] = useTransition();

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return produtos;
    return produtos.filter(
      (p) =>
        p.nome.toLowerCase().includes(q) ||
        (p.codigoBarras ?? "").toLowerCase().includes(q)
    );
  }, [busca, produtos]);

  const total = useMemo(
    () => carrinho.reduce((s, i) => s + i.preco * i.quantidade, 0),
    [carrinho]
  );
  const troco = useMemo(() => {
    if (metodo !== "dinheiro") return 0;
    const r = Number(recebido.replace(",", "."));
    return Number.isFinite(r) ? Math.max(0, Math.round((r - total) * 100) / 100) : 0;
  }, [metodo, recebido, total]);

  function adicionar(p: Produto) {
    setMensagem(null);
    setCarrinho((atual) => {
      const existente = atual.find((i) => i.produtoId === p.id);
      if (existente) {
        if (existente.quantidade >= p.estoque) {
          setMensagem({ tipo: "erro", texto: `Estoque de ${p.nome} é ${p.estoque}.` });
          return atual;
        }
        return atual.map((i) =>
          i.produtoId === p.id ? { ...i, quantidade: i.quantidade + 1 } : i
        );
      }
      return [...atual, { produtoId: p.id, nome: p.nome, preco: p.preco, quantidade: 1 }];
    });
  }

  function remover(produtoId: string) {
    setCarrinho((atual) => atual.filter((i) => i.produtoId !== produtoId));
  }

  // Leitor de código de barras (wedge): digita o código e dá Enter.
  function aoTeclaBusca(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const q = busca.trim();
    const achado = produtos.find(
      (p) => (p.codigoBarras ?? "").toLowerCase() === q.toLowerCase()
    );
    if (achado) {
      adicionar(achado);
      setBusca("");
    }
  }

  function cobrar() {
    if (carrinho.length === 0 || !vendedorId) return;
    setMensagem(null);
    startTransition(async () => {
      const r = await registrarVendaPdv({
        idFila: crypto.randomUUID(),
        vendedorId,
        clienteId: clienteId || null,
        itens: carrinho.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
        metodo,
        recebido: metodo === "dinheiro" && recebido ? Number(recebido.replace(",", ".")) : undefined,
      });
      if (r.ok) {
        setMensagem({
          tipo: "ok",
          texto: `Venda #${r.venda.numero} registrada — ${fmtBRL(r.venda.total)}${r.duplicada ? " (já existia na fila)" : ""}.`,
        });
        setCarrinho([]);
        setRecebido("");
      } else {
        setMensagem({ tipo: "erro", texto: `Não foi possível vender: ${r.erro}` });
      }
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={aoTeclaBusca}
            placeholder="Buscar produto ou código de barras (Enter adiciona)"
            className="min-w-56 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            autoFocus
          />
          {!caixaAberto ? (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
              caixa fechado
            </span>
          ) : (
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
              caixa aberto
            </span>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {filtrados.map((p) => (
            <button
              key={p.id}
              onClick={() => adicionar(p)}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-emerald-500 hover:bg-emerald-50 active:scale-[0.98]"
            >
              <p className="truncate text-sm font-medium text-slate-900">{p.nome}</p>
              <p className="mt-1 text-sm font-semibold text-emerald-700">{fmtBRL(p.preco)}</p>
              <p className="text-xs text-slate-400">est. {p.estoque}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="flex h-fit flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Pedido</h2>
        <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
          <select
            value={vendedorId}
            onChange={(e) => setVendedorId(e.target.value)}
            className="rounded-lg border border-slate-300 px-2 py-2"
          >
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome}
              </option>
            ))}
          </select>
          <select
            value={clienteId}
            onChange={(e) => setClienteId(e.target.value)}
            className="rounded-lg border border-slate-300 px-2 py-2"
          >
            <option value="">Cliente (opcional)</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>

        <ul className="mt-3 max-h-64 space-y-1 overflow-auto text-sm">
          {carrinho.length === 0 ? (
            <li className="text-slate-400">Toque nos produtos para adicionar.</li>
          ) : (
            carrinho.map((i) => (
              <li
                key={i.produtoId}
                className="flex cursor-pointer items-center justify-between rounded-lg bg-slate-50 px-2 py-1.5 hover:bg-red-50"
                onClick={() => remover(i.produtoId)}
                title="Toque para remover"
              >
                <span>
                  {i.quantidade}× {i.nome}
                </span>
                <span className="font-medium">{fmtBRL(i.preco * i.quantidade)}</span>
              </li>
            ))
          )}
        </ul>

        <div className="mt-3 border-t border-slate-100 pt-3">
          <div className="flex justify-between text-lg font-semibold">
            <span>Total</span>
            <span>{fmtBRL(total)}</span>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1">
            {METODOS.map((m) => (
              <button
                key={m.valor}
                onClick={() => setMetodo(m.valor)}
                className={`rounded-lg px-2 py-2 text-sm font-medium ${
                  metodo === m.valor
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {metodo === "dinheiro" ? (
            <div className="mt-2">
              <input
                value={recebido}
                onChange={(e) => setRecebido(e.target.value)}
                inputMode="decimal"
                placeholder="Valor recebido"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {recebido && Number.isFinite(Number(recebido.replace(",", "."))) ? (
                <p className="mt-1 text-sm text-slate-600">Troco: {fmtBRL(troco)}</p>
              ) : null}
            </div>
          ) : null}

          {mensagem ? (
            <p
              className={`mt-2 rounded-lg px-3 py-2 text-sm ${
                mensagem.tipo === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"
              }`}
            >
              {mensagem.texto}
            </p>
          ) : null}

          <button
            onClick={cobrar}
            disabled={pendente || carrinho.length === 0}
            className="mt-3 w-full rounded-xl bg-emerald-600 px-4 py-3 text-base font-semibold text-white shadow hover:bg-emerald-700 disabled:opacity-50"
          >
            {pendente ? "Enviando…" : `Cobrar ${fmtBRL(total)}`}
          </button>
        </div>
      </section>
    </div>
  );
}
