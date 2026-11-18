import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { ErroApi, sair, sessao } from "@/api/cliente";
import type { RespostaSessao } from "@/api/tipos";
import { buscarProdutos, contarCatalogo, lerMeta, type ProdutoLocal } from "@/db/catalogo";
import { sincronizarCatalogo } from "@/sync/sincronizar";

export function TelaInicio({ aoSair }: { aoSair: () => void }) {
  const [sess, setSess] = useState<RespostaSessao | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [contagem, setContagem] = useState({ produtos: 0, clientes: 0 });
  const [cursor, setCursor] = useState<string | null>(null);
  const [termo, setTermo] = useState("");
  const [lista, setLista] = useState<ProdutoLocal[]>([]);
  const [sincronizando, setSincronizando] = useState(false);

  const atualizarLocal = useCallback(async () => {
    setContagem(await contarCatalogo());
    setCursor(await lerMeta("cursor"));
    setLista(await buscarProdutos(termo));
  }, [termo]);

  const sincronizar = useCallback(async (forcarFull = false) => {
    setSincronizando(true);
    setAviso(null);
    try {
      const r = await sincronizarCatalogo({ forcarFull });
      setAviso(`${r.full ? "Carga completa" : "Delta"}: ${r.produtos} produto(s), ${r.clientes} cliente(s).`);
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) { aoSair(); return; }
      setAviso(e instanceof Error ? e.message : "Falha ao sincronizar.");
    } finally {
      setSincronizando(false);
      await atualizarLocal();
    }
  }, [aoSair, atualizarLocal]);

  useEffect(() => {
    (async () => {
      try {
        setSess(await sessao());
      } catch (e) {
        if (e instanceof ErroApi && e.status === 401) { aoSair(); return; }
        setAviso("Offline: usando catálogo local.");
      }
      await atualizarLocal();
      void sincronizar();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void buscarProdutos(termo).then(setLista); }, [termo]);

  return (
    <View style={s.tela}>
      <View style={s.topo}>
        <View style={{ flex: 1 }}>
          <Text style={s.empresa}>{sess?.empresa.nomeFantasia ?? "NKWAY"}</Text>
          <Text style={s.usuario}>{sess ? `${sess.usuario.nome} · ${sess.usuario.perfilRotulo}` : "sem sessão online"}</Text>
          {sess?.bloqueada ? <Text style={s.bloq}>Empresa bloqueada — somente leitura</Text> : null}
        </View>
        <Pressable onPress={async () => { await sair(); aoSair(); }}><Text style={s.sair}>Sair</Text></Pressable>
      </View>

      <View style={s.cartao}>
        <Text style={s.cartaoTitulo}>Catálogo local</Text>
        <Text style={s.cartaoTexto}>{contagem.produtos} produtos · {contagem.clientes} clientes</Text>
        <Text style={s.cartaoTexto}>cursor: {cursor ?? "—"}</Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
          <Pressable style={s.botaoMini} onPress={() => sincronizar(false)} disabled={sincronizando}>
            <Text style={s.botaoMiniTexto}>{sincronizando ? "Sincronizando…" : "Sincronizar (delta)"}</Text>
          </Pressable>
          <Pressable style={[s.botaoMini, { backgroundColor: "#334155" }]} onPress={() => sincronizar(true)} disabled={sincronizando}>
            <Text style={s.botaoMiniTexto}>Carga completa</Text>
          </Pressable>
        </View>
        {aviso ? <Text style={s.aviso}>{aviso}</Text> : null}
      </View>

      <TextInput style={s.busca} placeholder="Buscar por nome, SKU ou código de barras" placeholderTextColor="#94a3b8"
        value={termo} onChangeText={setTermo} autoCapitalize="characters" />
      <FlatList
        data={lista}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => (
          <View style={s.item}>
            <View style={{ flex: 1 }}>
              <Text style={s.itemNome}>{item.nome}</Text>
              <Text style={s.itemSub}>{item.sku ?? ""} {item.gtin ? `· ${item.gtin}` : ""} · est. {item.estoque} {item.unidade}</Text>
            </View>
            <Text style={s.itemPreco}>R$ {item.preco.toFixed(2).replace(".", ",")}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={s.vazio}>Nenhum produto no cache. Sincronize.</Text>}
      />
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: "#0f172a", padding: 16, paddingTop: 48, gap: 12 },
  topo: { flexDirection: "row", alignItems: "center" },
  empresa: { color: "#fff", fontSize: 18, fontWeight: "700" },
  usuario: { color: "#94a3b8", fontSize: 12 },
  bloq: { color: "#fbbf24", fontSize: 12, fontWeight: "700" },
  sair: { color: "#38bdf8", fontWeight: "700", padding: 8 },
  cartao: { backgroundColor: "#1e293b", borderRadius: 12, padding: 14 },
  cartaoTitulo: { color: "#fff", fontWeight: "700", marginBottom: 4 },
  cartaoTexto: { color: "#cbd5e1", fontSize: 13 },
  botaoMini: { backgroundColor: "#0284c7", borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 },
  botaoMiniTexto: { color: "#fff", fontWeight: "700", fontSize: 13 },
  aviso: { color: "#a5f3fc", marginTop: 8, fontSize: 12 },
  busca: { backgroundColor: "#1e293b", color: "#fff", borderRadius: 10, padding: 12 },
  item: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomColor: "#1e293b", borderBottomWidth: 1 },
  itemNome: { color: "#fff", fontWeight: "600" },
  itemSub: { color: "#94a3b8", fontSize: 12 },
  itemPreco: { color: "#4ade80", fontWeight: "700" },
  vazio: { color: "#94a3b8", textAlign: "center", marginTop: 24 },
});
