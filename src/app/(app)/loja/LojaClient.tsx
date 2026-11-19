"use client";

import { useMemo, useState, useTransition } from "react";
import { criarPedidoLojaWeb } from "@/app/actions";
import { fmtBRL } from "@/lib/format";

type Produto = { id: string; codigoBarras: string | null; nome: string; preco: number; estoque: number };
type Item = { produtoId: string; nome: string; preco: number; quantidade: number };

export default function LojaClient({ produtos }: { produtos: Produto[] }) {
  const [carrinho, setCarrinho] = useState<Item[]>([]);
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [mensagem, setMensagem] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [pendente, startTransition] = useTransition();

  const total = useMemo(() => carrinho.reduce((s, i) => s + i.preco * i.quantidade, 0), [carrinho]);

  function adicionar(p: Produto) {
    setMensagem(null);
    setCarrinho((atual) => {
      const ex = atual.find((i) => i.produtoId === p.id);
      if (ex) {
        if (ex.quantidade >= p.estoque) {
          setMensagem({ tipo: "erro", texto: `Disponível: ${p.estoque} un. de ${p.nome}.` });
          return atual;
        }
        return atual.map((i) => (i.produtoId === p.id ? { ...i, quantidade: i.quantidade + 1 } : i));
      }
      return [...atual, { produtoId: p.id, nome: p.nome, preco: p.preco, quantidade: 1 }];
    });
  }

  function enviar() {
    if (carrinho.length === 0 || !nome.trim() || !telefone.trim()) return;
    setMensagem(null);
    startTransition(async () => {
      const r = await criarPedidoLojaWeb({
        idFila: crypto.randomUUID(),
        nome: nome.trim(),
        telefone: telefone.trim(),
        email: email.trim() || undefined,
        itens: carrinho.map((i) => ({ produtoId: i.produtoId, quantidade: i.quantidade })),
      });
      if (r.ok) {
        setMensagem({
          tipo: "ok",
          texto: `Pedido #${r.pedido.numero} recebido! Total ${fmtBRL(r.pedido.total)}. Entraremos em contato pelo telefone informado.`,
        });
        setCarrinho([]);
        setNome("");
        setTelefone("");
        setEmail("");
      } else {
        setMensagem({ tipo: "erro", texto: `Não foi possível enviar: ${r.erro}` });
      }
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {produtos.map((p) => (
            <button
              key={p.id}
              onClick={() => adicionar(p)}
              disabled={p.estoque <= 0}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-emerald-500 hover:bg-emerald-50 active:scale-[0.98] disabled:opacity-40"
            >
              <p className="truncate text-sm font-medium text-slate-900">{p.nome}</p>
              <p className="mt-1 text-sm font-semibold text-emerald-700">{fmtBRL(p.preco)}</p>
              <p className="text-xs text-slate-400">{p.estoque > 0 ? `${p.estoque} disponível(is)` : "esgotado"}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Seu pedido</h2>
        <ul className="mt-2 max-h-48 space-y-1 overflow-auto text-sm">
          {carrinho.length === 0 ? (
            <li className="text-slate-400">Carrinho vazio.</li>
          ) : (
            carrinho.map((i) => (
              <li
                key={i.produtoId}
                className="flex cursor-pointer justify-between rounded-lg bg-slate-50 px-2 py-1.5 hover:bg-red-50"
                onClick={() => setCarrinho((a) => a.filter((x) => x.produtoId !== i.produtoId))}
                title="Toque para remover"
              >
                <span>{i.quantidade}× {i.nome}</span>
                <span className="font-medium">{fmtBRL(i.preco * i.quantidade)}</span>
              </li>
            ))
          )}
        </ul>
        <div className="mt-2 flex justify-between text-lg font-semibold">
          <span>Total</span>
          <span>{fmtBRL(total)}</span>
        </div>
        <div className="mt-3 space-y-2 text-sm">
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="Telefone / WhatsApp" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="E-mail (opcional)" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        </div>
        {mensagem ? (
          <p className={`mt-2 rounded-lg px-3 py-2 text-sm ${mensagem.tipo === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
            {mensagem.texto}
          </p>
        ) : null}
        <button
          onClick={enviar}
          disabled={pendente || carrinho.length === 0 || !nome.trim() || !telefone.trim()}
          className="mt-3 w-full rounded-xl bg-emerald-600 px-4 py-3 text-base font-semibold text-white shadow hover:bg-emerald-700 disabled:opacity-50"
        >
          {pendente ? "Enviando…" : `Fazer pedido ${fmtBRL(total)}`}
        </button>
      </section>
    </div>
  );
}
