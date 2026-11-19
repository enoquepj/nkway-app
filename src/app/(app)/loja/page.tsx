import { produtosVitrine } from "@/lib/etapa6";
import LojaClient from "./LojaClient";

export const dynamic = "force-dynamic";

// Vitrine pública da loja (abre no app em WebView anônima e no navegador).
export default async function LojaPage() {
  const produtos = await produtosVitrine();
  return (
    <div>
      <div className="mb-4">
        <h1 className="text-2xl font-semibold text-slate-900">Loja NKway</h1>
        <p className="text-sm text-slate-500">Escolha os produtos e faça seu pedido.</p>
      </div>
      <LojaClient produtos={produtos} />
    </div>
  );
}
