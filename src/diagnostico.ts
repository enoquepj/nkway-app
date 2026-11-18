import Constants from "expo-constants";

const API_URL = String(Constants.expoConfig?.extra?.apiUrl ?? "https://nkway.vercel.app").replace(/\/$/, "");

/**
 * Mostra SÓ o status HTTP e a ESTRUTURA (nomes dos campos e tipos) das respostas.
 * Nunca mostra valores, token, e-mail ou dinheiro — seguro para enviar por print.
 */
function estrutura(valor: unknown, nivel = 0): string {
  if (Array.isArray(valor)) return valor.length ? `[${valor.length}× ${estrutura(valor[0], nivel)}]` : "[]";
  if (valor && typeof valor === "object") {
    if (nivel >= 2) return "{…}";
    const campos = Object.entries(valor as Record<string, unknown>).map(([k, v]) => `${k}: ${estrutura(v, nivel + 1)}`);
    return `{ ${campos.join(", ")} }`;
  }
  return valor === null ? "null" : typeof valor;
}

export async function diagnosticar(token: string) {
  const rotas = ["/api/mobile/sessao", "/api/mobile/caixa/estado", "/api/mobile/sync"];
  const linhas: string[] = [];
  for (const rota of rotas) {
    try {
      const r = await fetch(`${API_URL}${rota}`, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } });
      let corpo: unknown = null;
      try { corpo = await r.json(); } catch { /* sem JSON */ }
      linhas.push(`${rota.replace("/api/mobile/", "")} → HTTP ${r.status}\n${estrutura(corpo)}`);
    } catch {
      linhas.push(`${rota.replace("/api/mobile/", "")} → sem conexão`);
    }
  }
  return linhas.join("\n\n");
}
