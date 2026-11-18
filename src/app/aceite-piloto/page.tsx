import type { Metadata } from "next";
import { PainelPiloto } from "./painel-piloto";

export const metadata: Metadata = {
  title: "Aceite do piloto Android | NKway",
  description: "Painel local para registrar os testes da Fase 1 do piloto Android do NKway.",
  robots: { index: false, follow: false },
};

export default function PaginaAceitePiloto() {
  return <PainelPiloto />;
}
