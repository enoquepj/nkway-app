import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { entrar, ErroApi, lerSessao, type Sessao } from "./src/api";
import { lerEstadoCaixa, type EstadoCaixa } from "./src/caixa";
import { buscar, limparCache, sincronizar, ultimaSync, type Produto } from "./src/catalogo";
import { enfileirar, enviarPendentes, resumoFila, vendasNaoEnviadas, type FormaPagamento, type ItemVenda } from "./src/fila";
import { apagarToken, lerToken, salvarToken } from "./src/token";

const cor = { fundo: "#F5F6F1", papel: "#FFFEFA", tinta: "#1D322A", suave: "#52675B", linha: "#DCE4D8", verde: "#294B38", claro: "#E6F2D3", erro: "#9A3B2E", alerta: "#8A5A12" };
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export default function App() {
  const [estado, setEstado] = useState<"carregando" | "login" | "pronto">("carregando");
  const [token, setToken] = useState<string | null>(null);
  const [sessao, setSessao] = useState<Sessao | null>(null);

  const encerrar = useCallback(async () => {
    await apagarToken();
    await limparCache();
    setToken(null);
    setSessao(null);
    setEstado("login");
  }, []);

  const abrirSessao = useCallback(async (t: string) => {
    try {
      setSessao(await lerSessao(t));
      setToken(t);
      setEstado("pronto");
    } catch (e) {
      if (e instanceof ErroApi && e.status === 0) {
        setToken(t); // sem internet: segue com catálogo e fila locais
        setEstado("pronto");
      } else {
        await encerrar();
      }
    }
  }, [encerrar]);

  useEffect(() => {
    lerToken().then((t) => (t ? abrirSessao(t) : setEstado("login")));
  }, [abrirSessao]);

  return (
    <View style={s.tela}>
      <StatusBar style="dark" />
      {estado === "carregando" && <ActivityIndicator style={{ flex: 1 }} color={cor.verde} />}
      {estado === "login" && <Login aoEntrar={async (t) => { await salvarToken(t); await abrirSessao(t); }} />}
      {estado === "pronto" && token && <Pdv token={token} sessao={sessao} aoExpirar={encerrar} />}
    </View>
  );
}

function Login({ aoEntrar }: { aoEntrar: (token: string) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setErro("");
    setEnviando(true);
    try {
      await aoEntrar(await entrar(email.trim(), senha));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível entrar.");
    } finally {
      setEnviando(false);
      setSenha("");
    }
  }

  const bloqueado = enviando || !email || !senha;
  return (
    <KeyboardAvoidingView style={s.centro} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Text style={s.marca}>NKway</Text>
      <Text style={s.sub}>Entre com sua conta</Text>
      <TextInput style={s.campo} placeholder="E-mail" autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={s.campo} placeholder="Senha" secureTextEntry autoComplete="password" value={senha} onChangeText={setSenha} onSubmitEditing={enviar} />
      {!!erro && <Text style={s.erro}>{erro}</Text>}
      <Pressable style={[s.botao, bloqueado && { opacity: 0.5 }]} disabled={bloqueado} onPress={enviar}>
        {enviando ? <ActivityIndicator color="#fff" /> : <Text style={s.botaoTexto}>Entrar</Text>}
      </Pressable>
    </KeyboardAvoidingView>
  );
}

type Linha = ItemVenda;

function Pdv({ token, sessao, aoExpirar }: { token: string; sessao: Sessao | null; aoExpirar: () => void }) {
  const [texto, setTexto] = useState("");
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [carrinho, setCarrinho] = useState<Linha[]>([]);
  const [cobrando, setCobrando] = useState(false);
  const [caixa, setCaixa] = useState<EstadoCaixa | null>(null);
  const [fila, setFila] = useState({ pendentes: 0, recusadas: 0 });
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const textoAtual = useRef(texto);
  textoAtual.current = texto;

  const atualizarFila = useCallback(async () => {
    const r = await resumoFila();
    setFila({ pendentes: r.pendentes, recusadas: r.recusadas.length });
    if (r.recusadas[0]) setAviso(`Venda recusada pelo servidor: ${r.recusadas[0].erro ?? "verifique no NKway web"}`);
  }, []);

  // Uma rodada: envia fila → lê caixa → sincroniza catálogo. Tudo tolera falta de internet.
  const rodada = useCallback(async () => {
    setOcupado(true);
    try {
      const envio = await enviarPendentes(token);
      if (envio.sessaoExpirada) return aoExpirar();
      try { setCaixa(await lerEstadoCaixa(token)); } catch (e) { if (e instanceof ErroApi && e.status === 401) return aoExpirar(); }
      const r = await sincronizar(token);
      setAviso(envio.enviadas ? `${envio.enviadas} venda(s) enviada(s)` : `Catálogo atualizado (${r.recebidos})`);
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar();
      const quando = await ultimaSync();
      setAviso(`Sem conexão. Vendas ficam salvas no aparelho${quando ? ` · catálogo de ${new Date(quando).toLocaleString("pt-BR")}` : ""}.`);
    } finally {
      setOcupado(false);
      setProdutos(await buscar(textoAtual.current));
      await atualizarFila();
    }
  }, [token, aoExpirar, atualizarFila]);

  useEffect(() => {
    void rodada();
    const a = AppState.addEventListener("change", (st) => st === "active" && void rodada());
    const t = setInterval(() => void enviarPendentes(token).then(atualizarFila), 60000);
    return () => { a.remove(); clearInterval(t); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { void buscar(texto).then(setProdutos); }, [texto]);

  const qtd = carrinho.reduce((n, l) => n + l.quantidade, 0);
  const total = useMemo(() => carrinho.reduce((t, l) => t + (l.precoEstimado ?? 0) * l.quantidade, 0), [carrinho]);

  function adicionar(p: Produto) {
    setCarrinho((c) => {
      const i = c.findIndex((l) => l.produtoId === p.id);
      if (i < 0) return [...c, { produtoId: p.id, nome: p.nome, quantidade: 1, precoEstimado: p.preco }];
      return c.map((l, j) => (j === i ? { ...l, quantidade: l.quantidade + 1 } : l));
    });
  }

  function remover(id: string) {
    setCarrinho((c) => c.flatMap((l) => (l.produtoId !== id ? [l] : l.quantidade > 1 ? [{ ...l, quantidade: l.quantidade - 1 }] : [])));
  }

  async function finalizar(forma: FormaPagamento) {
    await enfileirar(carrinho, forma);
    setCarrinho([]);
    setCobrando(false);
    setAviso("Venda salva. Enviando…");
    await atualizarFila();
    const r = await enviarPendentes(token);
    if (r.sessaoExpirada) return aoExpirar();
    setAviso(r.enviadas ? "Venda enviada ✓" : "Sem conexão. A venda será enviada automaticamente.");
    await atualizarFila();
  }

  async function sair() {
    const n = await vendasNaoEnviadas();
    if (n > 0) return Alert.alert("Vendas não enviadas", `Há ${n} venda(s) aguardando internet. Conecte e aguarde o envio antes de sair.`);
    Alert.alert("Sair", "Deseja sair da conta?", [{ text: "Cancelar", style: "cancel" }, { text: "Sair", style: "destructive", onPress: aoExpirar }]);
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={s.topo}>
        <View style={{ flex: 1 }}>
          <Text style={s.titulo} numberOfLines={1}>{sessao?.empresa || "NKway"}</Text>
          <Text style={s.sub} numberOfLines={1}>
            {caixa ? caixa.rotulo : "Caixa: sem leitura"}{fila.pendentes ? ` · ${fila.pendentes} a enviar` : ""}{fila.recusadas ? ` · ${fila.recusadas} recusada(s)` : ""}
          </Text>
        </View>
        <Pressable onPress={sair} hitSlop={12}><Text style={s.link}>Sair</Text></Pressable>
      </View>

      {caixa && !caixa.aberto && <Text style={s.faixa}>Caixa fechado. Abra o caixa no NKway web; o servidor recusa vendas sem caixa aberto.</Text>}

      <TextInput style={[s.campo, { marginHorizontal: 16, marginTop: 8 }]} placeholder="Buscar produto ou código" value={texto} onChangeText={setTexto} />
      <Text style={s.aviso} numberOfLines={2}>{ocupado ? "Sincronizando…" : aviso}</Text>

      <FlatList
        data={produtos}
        keyExtractor={(p) => p.id}
        onRefresh={rodada}
        refreshing={ocupado}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110 }}
        ListEmptyComponent={<Text style={[s.sub, { textAlign: "center", marginTop: 32 }]}>Nenhum produto no catálogo salvo. Puxe para baixo para sincronizar.</Text>}
        renderItem={({ item }) => {
          const noCarrinho = carrinho.find((l) => l.produtoId === item.id)?.quantidade ?? 0;
          return (
            <Pressable style={[s.item, noCarrinho > 0 && { borderColor: cor.verde, backgroundColor: cor.claro }]} onPress={() => adicionar(item)} onLongPress={() => remover(item.id)}>
              {noCarrinho > 0 && <Text style={s.badge}>{noCarrinho}</Text>}
              <View style={{ flex: 1 }}>
                <Text style={s.itemNome}>{item.nome}</Text>
                {!!item.codigo && <Text style={s.sub}>{item.codigo}</Text>}
              </View>
              <Text style={s.preco}>{item.preco === null ? "—" : moeda.format(item.preco)}</Text>
            </Pressable>
          );
        }}
      />

      {qtd > 0 && !cobrando && (
        <View style={s.barra}>
          <Pressable onPress={() => setCarrinho([])} hitSlop={8}><Text style={[s.link, { color: cor.erro }]}>Limpar</Text></Pressable>
          <Pressable style={[s.botao, s.cobrar]} onPress={() => setCobrando(true)}>
            <Text style={s.botaoTexto}>Cobrar {qtd} {qtd === 1 ? "item" : "itens"} · {moeda.format(total)}</Text>
          </Pressable>
        </View>
      )}

      {cobrando && (
        <View style={s.painel}>
          <Text style={s.titulo}>{moeda.format(total)}</Text>
          <Text style={s.sub}>Valor estimado. O total final é calculado pelo servidor.</Text>
          {(["dinheiro", "cartao", "pix"] as const).map((f) => (
            <Pressable key={f} style={s.botao} onPress={() => finalizar(f)}>
              <Text style={s.botaoTexto}>{f === "dinheiro" ? "Dinheiro" : f === "cartao" ? "Cartão" : "Pix"}</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setCobrando(false)} style={{ alignItems: "center", padding: 14 }}><Text style={s.link}>Voltar</Text></Pressable>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo, paddingTop: 44 },
  centro: { flex: 1, justifyContent: "center", padding: 24 },
  marca: { fontSize: 36, fontWeight: "800", color: cor.verde, letterSpacing: -1 },
  sub: { color: cor.suave, fontSize: 13, marginTop: 2 },
  campo: { backgroundColor: cor.papel, borderWidth: 1, borderColor: cor.linha, borderRadius: 12, padding: 14, fontSize: 16, marginTop: 12, color: cor.tinta },
  erro: { color: cor.erro, marginTop: 12 },
  botao: { backgroundColor: cor.verde, borderRadius: 14, padding: 18, alignItems: "center", marginTop: 12 },
  botaoTexto: { color: "#fff", fontSize: 17, fontWeight: "700" },
  topo: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16 },
  titulo: { fontSize: 22, fontWeight: "800", color: cor.tinta },
  link: { color: cor.verde, fontWeight: "700", fontSize: 15 },
  faixa: { backgroundColor: "#F6F0E1", color: cor.alerta, marginHorizontal: 16, marginTop: 8, padding: 10, borderRadius: 10, fontSize: 13 },
  aviso: { color: cor.suave, fontSize: 12, marginHorizontal: 16, marginVertical: 8, minHeight: 16 },
  item: { flexDirection: "row", alignItems: "center", backgroundColor: cor.papel, borderRadius: 12, borderWidth: 1, borderColor: cor.linha, padding: 16, marginBottom: 8 },
  badge: { backgroundColor: cor.verde, color: "#fff", fontWeight: "800", minWidth: 26, textAlign: "center", borderRadius: 13, paddingVertical: 3, marginRight: 10, overflow: "hidden" },
  itemNome: { fontSize: 16, fontWeight: "600", color: cor.tinta },
  preco: { fontSize: 16, fontWeight: "700", color: cor.verde, marginLeft: 12 },
  barra: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 16, padding: 16, paddingBottom: 28, backgroundColor: cor.papel, borderTopWidth: 1, borderColor: cor.linha },
  cobrar: { flex: 1, marginTop: 0 },
  painel: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: 28, backgroundColor: cor.papel, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 1, borderColor: cor.linha },
});
