"use client";

import { useMemo, useState, useTransition } from "react";
import { criarCompraWeb } from "@/app/actions";
import { fmtBRL } from "@/lib/format";

type Fornecedor = { id: string; nome: string };
type Produto = { id: string; nome: string; preco: number };
type Item = { produtoId: string; nome: string; quantidade: number; custoUnitario: number };

export default function CompraClient({
  fornecedores,
  produtos,
}: {
  fornecedores: Fornecedor[];
  produtos: Produto[];
}) {
  const [fornecedorId, setFornecedorId] = useState(fornecedores[0]?.id ?? "");
  const [itens, setItens] = useState<Item[]>([]);
  const [produtoId, setProdutoId] = useState(produtos[0]?.id ?? "");
  const [quantidade, setQuantidade] = useState("1");
  const [custo, setCusto] = useState("");
  const [mensagem, setMensagem] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [pendente, startTransition] = useTransition();

  const total = useMemo(
    () => itens.reduce((s, i) => s + i.custoUnitario * i.quantidade, 0),
    [itens]
  );

  function adicionar() {
    const p = produtos.find((x) => x.id === produtoId);
    const q = Number(quantidade);
    const c = Number(custo.replace(",", "."));
    if (!p || !Number.isInteger(q) || q <= 0 || !Number.isFinite(c) || c < 0) return;
    setItens((atual) => [...atual, { produtoId: p.id, nome: p.nome, quantidade: q, custoUnitario: c }]);
    setQuantidade("1");
    setCusto("");
  }

  function enviar() {
    if (!fornecedorId || itens.length === 0) return;
    setMensagem(null);
    startTransition(async () => {
      const r = await criarCompraWeb({
        fornecedorId,
        itens: itens.map((i) => ({
          produtoId: i.produtoId,
          quantidade: i.quantidade,
          custoUnitario: i.custoUnitario,
        })),
      });
      if (r.ok) {
        setMensagem({ tipo: "ok", texto: `Compra #${r.compra.numero} registrada (${fmtBRL(r.compra.total)}).` });
        setItens([]);
      } else {
        setMensagem({ tipo: "erro", texto: `Erro: ${r.erro}` });
      }
    });
  }

  return (
    <div className="mt-3 text-sm">
      <select
        value={fornecedorId}
        onChange={(e) => setFornecedorId(e.target.value)}
        className="w-full rounded-lg border border-slate-300 px-3 py-2"
      >
        {fornecedores.map((f) => (
          <option key={f.id} value={f.id}>{f.nome}</option>
        ))}
      </select>

      <div className="mt-2 space-y-2">
        <select value={produtoId} onChange={(e) => setProdutoId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
          {produtos.map((p) => (
            <option key={p.id} value={p.id}>{p.nome} (venda {fmtBRL(p.preco)})</option>
          ))}
        </select>
        <div className="flex gap-2">
          <input value={quantidade} onChange={(e) => setQuantidade(e.target.value)} inputMode="numeric" placeholder="Qtd" className="w-20 rounded-lg border border-slate-300 px-3 py-2" />
          <input value={custo} onChange={(e) => setCusto(e.target.value)} inputMode="decimal" placeholder="Custo unit." className="flex-1 rounded-lg border border-slate-300 px-3 py-2" />
          <button onClick={adicionar} className="rounded-lg bg-slate-900 px-3 py-2 text-white">+</button>
        </div>
      </div>

      <ul className="mt-2 space-y-1">
        {itens.map((i, idx) => (
          <li
            key={idx}
            className="flex cursor-pointer justify-between rounded-lg bg-slate-50 px-2 py-1.5 hover:bg-red-50"
            onClick={() => setItens((a) => a.filter((_, j) => j !== idx))}
          >
            <span>{i.quantidade}× {i.nome} @ {fmtBRL(i.custoUnitario)}</span>
            <span className="font-medium">{fmtBRL(i.custoUnitario * i.quantidade)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-2 flex justify-between font-semibold">
        <span>Total da compra</span>
        <span>{fmtBRL(total)}</span>
      </div>

      {mensagem ? (
        <p className={`mt-2 rounded-lg px-3 py-2 text-sm ${mensagem.tipo === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
          {mensagem.texto}
        </p>
      ) : null}

      <button
        onClick={enviar}
        disabled={pendente || itens.length === 0}
        className="mt-3 w-full rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
      >
        {pendente ? "Registrando…" : "Registrar ordem de compra"}
      </button>
    </div>
  );
}
