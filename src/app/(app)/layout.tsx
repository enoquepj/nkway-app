import Link from "next/link";
import type { ReactNode } from "react";

const LINKS: { href: string; label: string }[] = [
  { href: "/", label: "Início" },
  { href: "/pdv", label: "PDV" },
  { href: "/caixa", label: "Caixa" },
  { href: "/agenda", label: "Agenda" },
  { href: "/loja", label: "Loja" },
  { href: "/loja/pedidos", label: "Pedidos" },
  { href: "/compras", label: "Compras" },
  { href: "/fornecedores", label: "Fornecedores" },
  { href: "/estoque", label: "Estoque" },
  { href: "/financeiro", label: "Financeiro" },
  { href: "/relatorios", label: "Relatórios" },
  { href: "/produtos", label: "Produtos" },
  { href: "/clientes", label: "Clientes" },
  { href: "/usuarios", label: "Usuários" },
  { href: "/config", label: "Config" },
];

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-slate-950 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <Link href="/" className="text-lg font-bold tracking-tight text-emerald-400">
            NKway
          </Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-md px-2 py-1 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
