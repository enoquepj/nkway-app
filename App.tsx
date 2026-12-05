import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { entrar, ErroApi, lerSessao, type Sessao } from "./src/api";
import { CameraView, useCameraPermissions } from "expo-camera";
import { ScrollView } from "react-native";
import { abrirCaixa, fecharCaixa, lerEstadoCaixa, lerValor, type EstadoCaixa } from "./src/caixa";
import { buscar, garantirEmpresa, gravarPreferencia, lerPixEstatico, lerPreferencia, porCodigo, sincronizar, ultimaSync, type Produto } from "./src/catalogo";
import { FUNDO_TROCO_PADRAO } from "./src/contrato";
import { diagnosticar } from "./src/diagnostico";
import { Shell } from "./src/Shell";
import { enfileirar, enviarPendentes, resumoFila, vendasNaoEnviadas, type FormaPagamento, type ItemVenda } from "./src/fila";
import { apagarToken, lerUltimoEmail, salvarUltimoEmail } from "./src/token";
// ▼ ADIÇÃO 1 de 3 — tela de cadastro/assinatura (novo arquivo em src/telas/)
import AssinaturaFlutuante from "./src/telas/AssinaturaFlutuante";
const cor = { fundo: "#F5F6F1", papel: "#FFFEFA", tinta: "#1D322A", suave: "#52675B", linha: "#DCE4D8", verde: "#294B38", claro: "#E6F2D3", erro: "#9A3B2E", alerta: "#8A5A12" };
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const BLOQUEIO_MS = 10 * 60 * 1000; // 10 min em segundo plano → pede login de novo
export default function App() {
  const [estado, setEstado] = useState<"carregando" | "login" | "pronto">("carregando");
  const [token, setToken] = useState<string | null>(null);
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [aviso, setAviso] = useState("");
  const saiuEm = useRef<number | null>(null);
  // Encerrar NÃO apaga catálogo nem vendas pendentes; só o acesso.
  const encerrar = useCallback(async (motivo = "") => {
    await apagarToken();
    setToken(null);
    setSessao(null);
    setAviso(motivo);
    setEstado("login");
  }, []);
  // Login obrigatório a cada abertura: descarta qualquer acesso salvo antes.
  useEffect(() => { void apagarToken().finally(() => setEstado("login")); }, []);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => {
      if (st !== "active") { saiuEm.current = Date.now(); return; }
      if (saiuEm.current && Date.now() - saiuEm.current > BLOQUEIO_MS && estado === "pronto") {
        void encerrar("Acesso bloqueado por inatividade. Entre novamente.");
      }
      saiuEm.current = null;
    });
    return () => sub.remove();
  }, [estado, encerrar]);
  const aoEntrar = useCallback(async (t: string, email: string) => {
    const sessaoLida = await lerSessao(t, email); // sem conexão/erro: o Login mostra a mensagem
    await garantirEmpresa(sessaoLida.empresaId);
    await salvarUltimoEmail(email);
    // Entrou = caixa aberto para este operador (se ainda não estiver). Usa o fundo de troco salvo no
    // aparelho (padrão R$ 100,00); para outro valor, ⋯ → Abrir caixa. Quem valida é o servidor.
    let avisoCaixa = "";
    try {
      if (!(await lerEstadoCaixa(t)).aberto) {
        const fundo = Number(await lerPreferencia("fundoTroco")) || FUNDO_TROCO_PADRAO;
        const msg = await abrirCaixa(t, fundo);
        avisoCaixa = `${msg} (abertura automática ao entrar)`;
      }
    } catch (e) {
      avisoCaixa = e instanceof ErroApi && e.status === 401
        ? ""
        : "Caixa fechado e não foi possível abrir automaticamente. Peça ao gerente ou use ⋯ → Abrir caixa.";
    }
    setSessao(sessaoLida);
    setToken(t);
    setAviso(avisoCaixa);
    setEstado("pronto");
  }, []);
  async function sair() {
    if (!sessao) return encerrar();
    const n = await vendasNaoEnviadas(sessao.email);
    if (n > 0) return Alert.alert("Vendas não enviadas", `Há ${n} venda(s) aguardando internet. Conecte e aguarde o envio antes de sair.`);
    Alert.alert("Sair", "Deseja sair da conta?", [{ text: "Cancelar", style: "cancel" }, { text: "Sair", style: "destructive", onPress: () => void encerrar() }]);
  }
  return (
    <View style={s.tela}>
      <StatusBar style="dark" />
      {estado === "carregando" && <ActivityIndicator style={{ flex: 1 }} color={cor.verde} />}
      {estado === "login" && <Login aviso={aviso} aoEntrar={aoEntrar} />}
      {estado === "pronto" && token && sessao && (
        <Shell
          token={token}
          sessao={sessao}
          aoExpirar={() => void encerrar("Sua sessão expirou. Entre novamente.")}
          aoSair={sair}
          renderPdv={(voltar) => <Pdv token={token} sessao={sessao} aoExpirar={() => void encerrar("Sua sessão expirou. Entre novamente.")} aoSair={sair} aoVoltar={voltar} />}
        />
      )}
      {/* ▼ ADIÇÃO 2 de 3 — botão "Assinatura" na borda direita, só com sessão ativa.
          Abre a tela em modal, por cima do que já existe. Não altera o Shell. */}
      {estado === "pronto" && token && (
        <AssinaturaFlutuante token={token} email={sessao?.email ?? ""} aoExpirar={() => void encerrar("Sua sessão expirou. Entre novamente.")} />
      )}
    </View>
  );
}
function Login({ aviso, aoEntrar }: { aviso: string; aoEntrar: (token: string, email: string) => Promise<void> }) {
  const [email, setEmail] = useState("");
  useEffect(() => { void lerUltimoEmail().then((e) => e && setEmail(e)); }, []);
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  async function enviar() {
    setErro("");
    setEnviando(true);
    try {
      const e = email.trim().toLowerCase();
      await aoEntrar(await entrar(e, senha), e);
    } catch (e) {
      setErro(e instanceof ErroApi && e.status === 0 ? "Sem internet. O login precisa de conexão; as vendas já salvas no aparelho não se perdem." : e instanceof Error ? e.message : "Não foi possível entrar.");
    } finally {
      setEnviando(false);
      setSenha("");
    }
  }
  const bloqueado = enviando || !email || !senha;
  return (
    <KeyboardAvoidingView style={s.centro} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Text style={s.marca}>NKway</Text>
      <Text style={s.sub}>Entre com seu usuário</Text>
      {!!aviso && <Text style={s.faixa}>{aviso}</Text>}
      <TextInput style={s.campo} placeholder="E-mail" autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={s.campo} placeholder="Senha" secureTextEntry autoComplete="password" value={senha} onChangeText={setSenha} onSubmitEditing={enviar} />
      {!!erro && <Text style={s.erro}>{erro}</Text>}
      <Pressable style={[s.botao, bloqueado && { opacity: 0.5 }]} disabled={bloqueado} onPress={enviar}>
        {enviando ? <ActivityIndicator color="#fff" /> : <Text style={s.botaoTexto}>Entrar</Text>}
      </Pressable>
      {/* ▼ ADIÇÃO 3 de 3 — PRIMEIRO ACESSO: cria a conta sem precisar estar logado.
          Abre a mesma tela (cadastro + planos) em modal. Sem isso, quem não tem
          conta não consegue chegar no cadastro. */}
      <AssinaturaFlutuante modo="link" rotulo="Ainda não tem conta? Criar conta" aoEntrar={aoEntrar} />
    </KeyboardAvoidingView>
  );
}
type Linha = ItemVenda;
function Pdv({ token, sessao, aoExpirar, aoSair, aoVoltar }: { token: string; sessao: Sessao; aoExpirar: () => void; aoSair: () => void; aoVoltar: () => void }) {
  const usuario = sessao.email;
  const [texto, setTexto] = useState("");
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [carrinho, setCarrinho] = useState<Linha[]>([]);
  const [cobrando, setCobrando] = useState(false);
  const [caixa, setCaixa] = useState<EstadoCaixa | null>(null);
  const [fila, setFila] = useState({ pendentes: 0, recusadas: 0 });
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [painel, setPainel] = useState<null | "menu" | "abrir" | "fechar" | "diag" | "scanner">(null);
  const [valor, setValor] = useState("");
  // Fechamento cego pelo contrato do site: uma contagem por forma de pagamento (texto) + justificativa opcional.
  const [contagem, setContagem] = useState<Record<string, string>>({});
  const [justificativa, setJustificativa] = useState("");
  // Cobrar: forma escolhida e, no dinheiro, o valor recebido (o troco é calculado pelo servidor).
  const [formaSel, setFormaSel] = useState<FormaPagamento | null>(null);
  // "Pix copia e cola" da empresa, vindo do sync (config.pixEstatico). O app nunca monta código de Pix.
  const [pixEstatico, setPixEstatico] = useState("");
  // Cartão: o app pergunta crédito ou débito e envia a forma escolhida (o site grava as duas separadamente).
  const [cartaoTipo, setCartaoTipo] = useState<"cartao" | "debito">("cartao");
  const [recebido, setRecebido] = useState("");
  const [assinaturaAberta, setAssinaturaAberta] = useState(false);
  const [diag, setDiag] = useState("");
  const [permissao, pedirPermissao] = useCameraPermissions();
  const lido = useRef(0);
  const textoAtual = useRef(texto);
  textoAtual.current = texto;
  const atualizarFila = useCallback(async () => {
    const r = await resumoFila(usuario);
    setFila({ pendentes: r.pendentes, recusadas: r.recusadas.length });
    if (r.deOutros.length) setAviso(`${r.deOutros.reduce((n, o) => n + o.n, 0)} venda(s) de outro usuário aguardam ele entrar para enviar.`);
    if (r.recusadas[0]) setAviso(`Venda recusada pelo servidor: ${r.recusadas[0].erro ?? "verifique no NKway web"}`);
  }, [usuario]);
  // Uma rodada: envia fila → lê caixa → sincroniza catálogo. Tudo tolera falta de internet.
  const rodada = useCallback(async () => {
    setOcupado(true);
    try {
      const envio = await enviarPendentes(token, usuario);
      if (envio.sessaoExpirada) return aoExpirar();
      try { setCaixa(await lerEstadoCaixa(token)); } catch (e) { if (e instanceof ErroApi && e.status === 401) return aoExpirar(); }
      const r = await sincronizar(token);
      setPixEstatico(await lerPixEstatico());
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
    const t = setInterval(() => void enviarPendentes(token, usuario).then(atualizarFila), 60000);
    return () => { a.remove(); clearInterval(t); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void buscar(texto).then(setProdutos); }, [texto]);
  const qtd = carrinho.reduce((n, l) => n + l.quantidade, 0);
  const total = useMemo(() => carrinho.reduce((t, l) => t + (l.precoEstimado ?? 0) * l.quantidade, 0), [carrinho]);
  const recebidoN = formaSel === "dinheiro" ? lerValor(recebido) : null;
  const trocoEstimado = recebidoN === null ? null : recebidoN < total ? null : Math.round((recebidoN - total) * 100) / 100;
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
  async function finalizar(forma: FormaPagamento, valorRecebido?: number | null) {
    try {
      await enfileirar(carrinho, forma, usuario, valorRecebido);
    } catch (e) {
      setCobrando(false);
      return Alert.alert("Venda não registrada", e instanceof Error ? e.message : "Confira o carrinho e tente de novo.");
    }
    setCarrinho([]);
    setCobrando(false);
    setFormaSel(null);
    setRecebido("");
    setAviso("Venda salva. Enviando…");
    await atualizarFila();
    const r = await enviarPendentes(token, usuario);
    if (r.sessaoExpirada) return aoExpirar();
    setAviso(r.enviadas ? "Venda enviada ✓" : "Sem conexão. A venda será enviada automaticamente.");
    await atualizarFila();
  }
  async function operarCaixa(tipo: "abrir" | "fechar") {
    let contagemEnviar: Record<string, string> = {};
    if (tipo === "abrir") {
      const n = lerValor(valor);
      if (n === null) return Alert.alert("Valor inválido", "Digite o valor em reais, por exemplo 100,00.");
    } else {
      contagemEnviar = Object.fromEntries(Object.entries(contagem).filter(([, v]) => v.trim() !== ""));
      if (contagemEnviar.dinheiro === undefined) return Alert.alert("Contagem do dinheiro", "Informe quanto dinheiro há na gaveta. Se não houver, digite 0,00.");
    }
    setOcupado(true);
    try {
      if (tipo === "abrir") {
        const fundo = lerValor(valor) as number;
        const msg = await abrirCaixa(token, fundo);
        await gravarPreferencia("fundoTroco", String(fundo)).catch(() => undefined); // lembra para a próxima abertura automática
        setPainel(null);
        setValor("");
        Alert.alert("Abertura", msg);
      } else {
        const r = await fecharCaixa(token, contagemEnviar, justificativa.trim());
        setPainel(null);
        setContagem({});
        setJustificativa("");
        Alert.alert("Fechamento", r.mensagem);
      }
      setCaixa(await lerEstadoCaixa(token));
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar();
      Alert.alert("Não foi possível", e instanceof Error ? e.message : "Tente novamente.");
    } finally {
      setOcupado(false);
    }
  }
  async function abrirScanner() {
    setPainel(null);
    const p = permissao?.granted ? permissao : await pedirPermissao();
    if (!p.granted) return Alert.alert("Câmera", "Permita o uso da câmera para ler códigos de barras.");
    setPainel("scanner");
  }
  async function aoLer(codigo: string) {
    if (Date.now() - lido.current < 1500) return; // evita ler o mesmo código várias vezes
    lido.current = Date.now();
    const p = await porCodigo(codigo);
    if (p) {
      adicionar(p);
      setAviso(`+1 ${p.nome}`);
    } else {
      setAviso(`Código ${codigo} não encontrado no catálogo salvo.`);
    }
  }
  async function abrirDiagnostico() {
    setPainel("diag");
    setDiag("Consultando…");
    setDiag(await diagnosticar(token));
  }
  function sair() {
    setPainel(null);
    aoSair();
  }
  return (
    <View style={{ flex: 1 }}>
      {/* Assinatura aberta pelo menu ⋯ (o botão flutuante fica em App.tsx e some quando há plano ativo). */}
      <AssinaturaFlutuante mostrar={false} token={token} email={sessao.email} aberto={assinaturaAberta} aoFechar={() => setAssinaturaAberta(false)} aoExpirar={aoExpirar} />
      {sessao.bloqueada && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(29,50,42,0.96)", justifyContent: "center", alignItems: "center", padding: 28 }]}>
          <Text style={{ color: "#fff", fontSize: 22, fontWeight: "800", textAlign: "center" }}>Acesso bloqueado</Text>
          <Text style={{ color: "#dbe5dd", fontSize: 14, textAlign: "center", marginTop: 10 }}>{sessao.acesso?.mensagem || "O teste terminou. Regularize a assinatura para voltar a vender."}</Text>
          <Pressable style={[s.botao, s.cobrar, { minWidth: 220 }]} onPress={() => setAssinaturaAberta(true)}><Text style={s.botaoTexto}>Assinatura</Text></Pressable>
          <Pressable style={{ marginTop: 16 }} onPress={sair}><Text style={[s.link, { color: "#fff" }]}>Sair</Text></Pressable>
        </View>
      )}
      {sessao.somenteLeitura && !sessao.bloqueada && (
        <Text style={[s.faixa, { backgroundColor: cor.alerta }]}>Somente leitura: o servidor suspendeu as vendas. Regularize em ⋯ → Assinatura.</Text>
      )}
      <View style={s.topo}>
        <Pressable onPress={aoVoltar} hitSlop={12} style={{ marginRight: 12 }}><Text style={s.link}>‹ Início</Text></Pressable>
        <View style={{ flex: 1 }}>
          <Text style={s.titulo} numberOfLines={1}>{sessao.empresa || "NKway"}</Text>
          <Text style={s.sub} numberOfLines={1}>
            {caixa ? caixa.rotulo : "Caixa: sem leitura"}{fila.pendentes ? ` · ${fila.pendentes} a enviar` : ""}{fila.recusadas ? ` · ${fila.recusadas} recusada(s)` : ""}
          </Text>
        </View>
        <Pressable onPress={() => setPainel("menu")} hitSlop={12}><Text style={[s.link, { fontSize: 26 }]}>⋯</Text></Pressable>
      </View>
      {caixa && !caixa.aberto && (
        <Pressable onPress={() => { void lerPreferencia("fundoTroco").then((v) => setValor(v ?? String(FUNDO_TROCO_PADRAO))); setPainel("abrir"); }}>
          <Text style={s.faixa}>Caixa fechado. Toque aqui para abrir o caixa.</Text>
        </Pressable>
      )}
      <View style={{ flexDirection: "row", gap: 8, marginHorizontal: 16, marginTop: 8, alignItems: "center" }}>
        <TextInput style={[s.campo, { flex: 1, marginTop: 0 }]} placeholder="Buscar produto ou código" value={texto} onChangeText={setTexto} />
        <Pressable style={s.camera} onPress={abrirScanner} accessibilityLabel="Ler código de barras"><Text style={{ fontSize: 24 }}>📷</Text></Pressable>
      </View>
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
          <Pressable style={[s.botao, s.cobrar, sessao.somenteLeitura && { opacity: 0.4 }]} disabled={sessao.somenteLeitura} onPress={() => { setCobrando(true); void lerPixEstatico().then(setPixEstatico); }}>
            <Text style={s.botaoTexto}>Cobrar {qtd} {qtd === 1 ? "item" : "itens"} · {moeda.format(total)}</Text>
          </Pressable>
        </View>
      )}
      {cobrando && (
        <View style={s.painel}>
          <Text style={s.titulo}>{moeda.format(total)}</Text>
          <Text style={s.sub}>Valor estimado. O total final e o troco são calculados pelo servidor.</Text>
          {(["dinheiro", "cartao", "pix"] as const).map((f) => {
            const bloqueada = f === "dinheiro" && caixa?.bloquearVendaDinheiro === true;
            return (
              <Pressable
                key={f}
                style={[s.botao, formaSel === f && { borderWidth: 2, borderColor: cor.verde }, bloqueada && { opacity: 0.4 }]}
                disabled={bloqueada}
                onPress={() => { setFormaSel(f); setRecebido(total.toFixed(2).replace(".", ",")); }}
              >
                <Text style={s.botaoTexto}>{f === "dinheiro" ? (bloqueada ? "Dinheiro (limite da gaveta atingido)" : "Dinheiro") : f === "cartao" ? "Cartão" : "Pix"}</Text>
              </Pressable>
            );
          })}
          {formaSel === "dinheiro" && (
            <>
              <Text style={s.sub}>Valor recebido do cliente</Text>
              <TextInput style={[s.campo, { fontSize: 22 }]} placeholder="0,00" keyboardType="decimal-pad" value={recebido} onChangeText={setRecebido} autoFocus />
              <Text style={[s.sub, { fontSize: 16, color: cor.verde }]}>
                {trocoEstimado === null ? "O valor recebido não pode ser menor que o total." : `Troco estimado: ${moeda.format(trocoEstimado)}`}
              </Text>
              <Pressable style={[s.botao, s.cobrar, (ocupado || trocoEstimado === null) && { opacity: 0.5 }]} disabled={ocupado || trocoEstimado === null} onPress={() => finalizar("dinheiro", lerValor(recebido))}>
                <Text style={s.botaoTexto}>Confirmar venda em dinheiro</Text>
              </Pressable>
            </>
          )}
          {formaSel === "pix" && (
            <>
              {pixEstatico ? (
                <>
                  <Text style={s.sub}>Pix copia e cola da empresa — mostre ao cliente ou compartilhe</Text>
                  <Text selectable style={[s.campo, { fontSize: 15, lineHeight: 20, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" }]}>{pixEstatico}</Text>
                  <Pressable style={[s.botao, { backgroundColor: cor.papel, borderWidth: 1, borderColor: cor.linha }]} onPress={() => { void Share.share({ message: pixEstatico }).catch(() => undefined); }}>
                    <Text style={[s.botaoTexto, { color: cor.tinta }]}>Compartilhar código do Pix</Text>
                  </Pressable>
                  <Text style={s.sub}>Confira o destinatário antes de confirmar. O código vem do site (Configurações → PDV e impressão).</Text>
                </>
              ) : (
                <Text style={s.sub}>A empresa ainda não cadastrou o Pix copia e cola no site (Configurações → PDV e impressão).</Text>
              )}
            </>
          )}
          {formaSel === "cartao" && (
            <>
              <Text style={s.sub}>Cartão de crédito ou de débito?</Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                {(["cartao", "debito"] as const).map((t) => (
                  <Pressable key={t} style={[s.botao, { flex: 1 }, cartaoTipo === t && { borderWidth: 2, borderColor: cor.verde }]} onPress={() => setCartaoTipo(t)}>
                    <Text style={s.botaoTexto}>{t === "cartao" ? "Crédito" : "Débito"}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
          {formaSel && formaSel !== "dinheiro" && (
            <Pressable style={[s.botao, s.cobrar, ocupado && { opacity: 0.5 }]} disabled={ocupado} onPress={() => finalizar(formaSel === "cartao" ? cartaoTipo : formaSel)}>
              <Text style={s.botaoTexto}>{formaSel === "cartao" ? `Confirmar venda no ${cartaoTipo === "cartao" ? "crédito" : "débito"}` : "Confirmar venda em Pix"}</Text>
            </Pressable>
          )}
          <Pressable onPress={() => { setCobrando(false); setFormaSel(null); }} style={{ alignItems: "center", padding: 14 }}><Text style={s.link}>Voltar</Text></Pressable>
        </View>
      )}
      {painel === "menu" && (
        <View style={s.painel}>
          {caixa?.aberto
            ? <Opcao texto="Fechar caixa" onPress={() => { setValor(""); setPainel("fechar"); }} />
            : <Opcao texto="Abrir caixa" onPress={() => { void lerPreferencia("fundoTroco").then((v) => setValor(v ?? String(FUNDO_TROCO_PADRAO))); setPainel("abrir"); }} />}
          <Opcao texto="Assinatura" onPress={() => { setPainel(null); setAssinaturaAberta(true); }} />
          <Opcao texto="Sincronizar agora" onPress={() => { setPainel(null); void rodada(); }} />
          <Opcao texto="Diagnóstico" onPress={abrirDiagnostico} />
          <Opcao texto="Sair da conta" perigo onPress={sair} />
          <Pressable onPress={() => setPainel(null)} style={{ alignItems: "center", padding: 14 }}><Text style={s.link}>Voltar</Text></Pressable>
        </View>
      )}
      {(painel === "abrir" || painel === "fechar") && (
        <View style={s.painel}>
          <Text style={s.titulo}>{painel === "abrir" ? "Abrir caixa" : "Fechar caixa"}</Text>
          <Text style={s.sub}>
            {painel === "abrir" ? "Informe o fundo de troco que está na gaveta." : "Conte o dinheiro da gaveta. Para Pix e cartão, some os comprovantes do dia. O valor esperado não é mostrado (fechamento cego)."}
          </Text>
          {painel === "abrir" ? (
            <TextInput style={[s.campo, { fontSize: 24 }]} placeholder="0,00" keyboardType="decimal-pad" value={valor} onChangeText={setValor} autoFocus />
          ) : (
            <>
              <ScrollView style={{ maxHeight: 280 }} keyboardShouldPersistTaps="handled">
                {(caixa?.formas?.length ? caixa.formas : [{ id: "dinheiro", rotulo: "Dinheiro" }]).map((f) => (
                  <View key={f.id} style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
                    <Text style={[s.sub, { width: 110 }]}>{f.rotulo || f.id}</Text>
                    <TextInput
                      style={[s.campo, { flex: 1, marginTop: 0 }]}
                      placeholder="0,00"
                      keyboardType="decimal-pad"
                      value={contagem[f.id] ?? ""}
                      onChangeText={(v) => setContagem((c) => ({ ...c, [f.id]: v }))}
                      autoFocus={f.id === "dinheiro"}
                    />
                  </View>
                ))}
              </ScrollView>
              <TextInput
                style={[s.campo, { marginTop: 4 }]}
                placeholder="Justificativa, só se houver diferença (mínimo 10 letras)"
                value={justificativa}
                onChangeText={setJustificativa}
              />
            </>
          )}
          <Pressable style={[s.botao, ocupado && { opacity: 0.5 }]} disabled={ocupado} onPress={() => operarCaixa(painel)}>
            {ocupado ? <ActivityIndicator color="#fff" /> : <Text style={s.botaoTexto}>{painel === "abrir" ? "Abrir caixa" : "Fechar caixa"}</Text>}
          </Pressable>
          <Pressable onPress={() => setPainel(null)} style={{ alignItems: "center", padding: 14 }}><Text style={s.link}>Voltar</Text></Pressable>
        </View>
      )}
      {painel === "diag" && (
        <View style={[s.painel, { maxHeight: "80%" }]}>
          <Text style={s.titulo}>Diagnóstico</Text>
          <Text style={s.sub}>Mostra só os nomes dos campos, sem valores. Pode tirar print e enviar.</Text>
          <ScrollView style={{ marginTop: 12 }}><Text selectable style={s.codigo}>{diag}</Text></ScrollView>
          <Pressable onPress={() => setPainel(null)} style={{ alignItems: "center", padding: 14 }}><Text style={s.link}>Fechar</Text></Pressable>
        </View>
      )}
      {painel === "scanner" && (
        <View style={StyleSheet.absoluteFill}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "code128", "code39", "qr"] }}
            onBarcodeScanned={({ data }) => void aoLer(data)}
          />
          <View style={s.scannerRodape}>
            <Text style={[s.sub, { color: "#fff", textAlign: "center" }]} numberOfLines={2}>{aviso || "Aponte para o código de barras"}</Text>
            <Pressable style={s.botao} onPress={() => setPainel(null)}>
              <Text style={s.botaoTexto}>{qtd ? `Concluir · ${qtd} ${qtd === 1 ? "item" : "itens"}` : "Fechar câmera"}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}
function Opcao({ texto, onPress, perigo }: { texto: string; onPress: () => void; perigo?: boolean }) {
  return (
    <Pressable style={s.opcao} onPress={onPress}>
      <Text style={[s.opcaoTexto, perigo && { color: cor.erro }]}>{texto}</Text>
    </Pressable>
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
  camera: { width: 54, height: 54, borderRadius: 12, borderWidth: 1, borderColor: cor.linha, backgroundColor: cor.papel, alignItems: "center", justifyContent: "center" },
  opcao: { paddingVertical: 18, borderBottomWidth: 1, borderColor: cor.linha },
  opcaoTexto: { fontSize: 17, fontWeight: "600", color: cor.tinta },
  codigo: { fontFamily: Platform.OS === "android" ? "monospace" : "Menlo", fontSize: 12, color: cor.tinta },
  scannerRodape: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: 32, backgroundColor: "rgba(0,0,0,0.6)" },
  painel: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: 28, backgroundColor: cor.papel, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 1, borderColor: cor.linha },
});
