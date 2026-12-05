import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode, type Ref } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { WebView as WebViewBase } from "react-native-webview";

// Adaptação de tipos: a classe WebView ainda não tipa bem com React 19 (funciona igual em execução).
type ControleWeb = { goBack: () => void };
type PropsWeb = {
  ref?: Ref<ControleWeb>;
  source: { uri: string } | { html: string; baseUrl?: string };
  incognito?: boolean;
  domStorageEnabled?: boolean;
  startInLoadingState?: boolean;
  onNavigationStateChange?: (n: { canGoBack: boolean; url: string }) => void;
  onShouldStartLoadWithRequest?: (r: { url: string }) => boolean;
};
const WebView = WebViewBase as unknown as ComponentType<PropsWeb>;
import Constants from "expo-constants";
import type { Sessao } from "./api";
import { ErroApi, lerResumo } from "./api";
import { lerResumo as lerResumoLoja, type ResumoLoja } from "./contrato";
import { lerEstadoCaixa, type EstadoCaixa } from "./caixa";
import { contarProdutos } from "./catalogo";
import { resumoFila, vendasHoje } from "./fila";

const API_URL = String(Constants.expoConfig?.extra?.apiUrl ?? "https://nkway.vercel.app").replace(/\/$/, "");

const reais = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number.isFinite(v) ? v : 0);
const cor = { fundo: "#F3F4F1", papel: "#FFFFFF", tinta: "#1D322A", suave: "#5F7066", linha: "#E3E8E0", marca: "#20392E", menu: "#2F7A5F", menuLinha: "#4C9077", destaque: "#8BC34A", azul: "#2C6E9B", erro: "#9A3B2E" };

/**
 * Menu lateral. "nativo" = tela própria do app. Os demais abrem a página correspondente
 * do NKway web (mesmas regras do servidor). Só rotas confirmadas em produção.
 */
type Destino = { tipo: "home" } | { tipo: "pdv" } | { tipo: "web"; caminho: string; titulo: string };
type ItemMenu = { titulo: string; icone: string; destino?: Destino; filhos?: { titulo: string; destino: Destino }[] };

// Chaves de permissão aceitas para cada destino (comparação por trecho, sem maiúsculas).
const PERMISSOES: Record<string, string[]> = {
  pdv: ["pdv", "venda", "vender"], "/pdv": ["pdv", "venda"], "/produtos": ["produto", "catalogo"], "/clientes": ["cliente"],
  "/estoque": ["estoque"], "/caixa": ["caixa"], "/financeiro": ["financeiro"], "/relatorios": ["relatorio"],
  "/config": ["config"], "/usuarios": ["usuario"],
};

function chaveDestino(d: Destino) { return d.tipo === "web" ? d.caminho : d.tipo; }

/** Sem lista de permissões na sessão (ou perfil admin) = mostra tudo; o servidor bloqueia de qualquer forma. */
export function permite(permissoes: string[] | null, d: Destino) {
  if (!permissoes || d.tipo === "home") return true;
  const chaves = PERMISSOES[chaveDestino(d)] ?? [];
  return chaves.some((c) => permissoes.some((p) => p.includes(c)));
}

function filtrarMenu(permissoes: string[] | null): ItemMenu[] {
  return MENU.flatMap((item) => {
    if (item.destino) return permite(permissoes, item.destino) ? [item] : [];
    const filhos = item.filhos?.filter((f) => permite(permissoes, f.destino)) ?? [];
    return filhos.length ? [{ ...item, filhos }] : [];
  });
}

const web = (caminho: string, titulo: string): Destino => ({ tipo: "web", caminho, titulo });

const MENU: ItemMenu[] = [
  { titulo: "Home", icone: "⌂", destino: { tipo: "home" } },
  { titulo: "Catálogo", icone: "▥", filhos: [{ titulo: "Produtos", destino: web("/produtos", "Produtos") }] },
  {
    titulo: "Vendas", icone: "🏷", filhos: [
      { titulo: "Nova venda (PDV celular)", destino: { tipo: "pdv" } },
      { titulo: "PDV completo (web)", destino: web("/pdv", "PDV completo") },
      { titulo: "Clientes", destino: web("/clientes", "Clientes") },
    ],
  },
  { titulo: "Estoque", icone: "▤", filhos: [{ titulo: "Estoque", destino: web("/estoque", "Estoque") }] },
  {
    titulo: "Financeiro", icone: "▦", filhos: [
      { titulo: "Caixa", destino: web("/caixa", "Caixa") },
      { titulo: "Financeiro", destino: web("/financeiro", "Financeiro") },
    ],
  },
  { titulo: "Relatórios", icone: "▧", destino: web("/relatorios", "Relatórios") },
  {
    titulo: "Configurações", icone: "⚙", filhos: [
      { titulo: "Configurações", destino: web("/config", "Configurações") },
      { titulo: "Usuários", destino: web("/usuarios", "Usuários") },
    ],
  },
];

type Props = {
  token: string;
  sessao: Sessao;
  aoSair: () => void;
  aoExpirar: () => void;
  renderPdv: (voltar: () => void) => ReactNode;
};

export function Shell({ token, sessao, aoSair, aoExpirar, renderPdv }: Props) {
  const [destino, setDestino] = useState<Destino>({ tipo: "home" });
  const [menuAberto, setMenuAberto] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const webRef = useRef<ControleWeb>(null);
  const menu = filtrarMenu(sessao.permissoes);
  const pode = (d: Destino) => permite(sessao.permissoes, d);
  const podeVoltarWeb = useRef(false);

  const irPara = useCallback((d: Destino) => { setDestino(d); setMenuAberto(false); }, []);

  // Botão "voltar" do Android: fecha menu → volta na página web → volta para Home.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (menuAberto) { setMenuAberto(false); return true; }
      if (destino.tipo === "web" && podeVoltarWeb.current) { webRef.current?.goBack(); return true; }
      if (destino.tipo !== "home") { setDestino({ tipo: "home" }); return true; }
      return false;
    });
    return () => sub.remove();
  }, [menuAberto, destino]);

  if (destino.tipo === "pdv") return <>{renderPdv(() => setDestino({ tipo: "home" }))}</>;

  return (
    <View style={{ flex: 1, backgroundColor: cor.fundo }}>
      <View style={s.topo}>
        <View style={s.logo}><Text style={s.logoTexto}>NK<Text style={{ color: cor.destaque }}>way</Text></Text></View>
        <Pressable style={s.hamburguer} onPress={() => setMenuAberto((v) => !v)} accessibilityLabel="Menu">
          <Text style={{ color: "#fff", fontSize: 28 }}>{menuAberto ? "✕" : "☰"}</Text>
        </Pressable>
        <Pressable style={s.empresa} onPress={aoSair} accessibilityLabel="Sair">
          <View style={{ flex: 1 }}>
            <Text style={s.empresaNome} numberOfLines={1}>{(sessao.empresa || "NKway").toUpperCase()}</Text>
            <Text style={s.empresaSub} numberOfLines={1}>{sessao.usuario}</Text>
          </View>
          <Text style={{ color: "#fff", fontSize: 22, marginLeft: 6 }}>⇥</Text>
        </Pressable>
      </View>

      {destino.tipo === "home" && <Inicio token={token} usuario={sessao.email} sessao={sessao} pode={pode} aoExpirar={aoExpirar} irPara={irPara} />}

      {destino.tipo === "web" && (
        <View style={{ flex: 1 }}>
          <View style={s.webBarra}>
            <Pressable onPress={() => setDestino({ tipo: "home" })} hitSlop={10}><Text style={s.webVoltar}>‹ Início</Text></Pressable>
            <Text style={s.webTitulo} numberOfLines={1}>{destino.titulo}</Text>
          </View>
          <WebView
            ref={webRef}
            source={{
              // Entra no site com a sessão do app: o formulário manda o token no CORPO (nunca na URL),
              // o site valida, cria o cookie de sessão e redireciona para a página. Sem digitar login de novo.
              html: `<!doctype html><html><body onload="document.forms[0].submit()"><form method="POST" action="${API_URL}/api/mobile/entrar-web"><input type="hidden" name="token" value="${token}"><input type="hidden" name="para" value="${destino.caminho}"></form></body></html>`,
              baseUrl: API_URL,
            }}
            // Modo anônimo continua ligado: ao sair do app, nenhum login web fica salvo no aparelho.
            incognito
            key={token}
            domStorageEnabled
            startInLoadingState
            onNavigationStateChange={(n) => { podeVoltarWeb.current = n.canGoBack; }}
            // Só navega dentro do NKway; links externos não abrem aqui.
            onShouldStartLoadWithRequest={(r) => r.url.startsWith(API_URL) || r.url === "about:blank"}
          />
        </View>
      )}

      {menuAberto && (
        <ScrollView style={s.menu}>
          {menu.map((item) => (
            <View key={item.titulo}>
              <Pressable
                style={s.menuItem}
                onPress={() => (item.destino ? irPara(item.destino) : setAberto((a) => (a === item.titulo ? null : item.titulo)))}
              >
                <Text style={s.menuIcone}>{item.icone}</Text>
                <Text style={s.menuTexto}>{item.titulo}</Text>
                {item.filhos && <Text style={s.menuMais}>{aberto === item.titulo ? "−" : "+"}</Text>}
              </Pressable>
              {aberto === item.titulo && item.filhos?.map((f) => (
                <Pressable key={f.titulo} style={s.subItem} onPress={() => irPara(f.destino)}>
                  <Text style={s.subTexto}>{f.titulo}</Text>
                </Pressable>
              ))}
            </View>
          ))}
          <Text style={s.menuNota}>As páginas do NKway abrem já com a sua sessão do app (sem digitar login de novo). Ao sair do app, nada fica salvo no aparelho.</Text>
        </ScrollView>
      )}
    </View>
  );
}

type Aba = "vendas" | "financeiro" | "estoque";

function Inicio({ token, usuario, sessao, pode, aoExpirar, irPara }: { token: string; usuario: string; sessao: Sessao; pode: (d: Destino) => boolean; aoExpirar: () => void; irPara: (d: Destino) => void }) {
  const [aba, setAba] = useState<Aba>("vendas");
  const [caixa, setCaixa] = useState<EstadoCaixa | null>(null);
  const [hoje, setHoje] = useState(0);
  const [pendentes, setPendentes] = useState(0);
  const [produtos, setProdutos] = useState(0);
  const [resumo, setResumo] = useState<ResumoLoja | null>(null);

  useEffect(() => {
    void (async () => {
      setHoje(await vendasHoje(usuario));
      setPendentes((await resumoFila(usuario)).pendentes);
      setProdutos(await contarProdutos());
      try { setCaixa(await lerEstadoCaixa(token)); } catch (e) { if (e instanceof ErroApi && e.status === 401) aoExpirar(); }
      // Totais da loja: só aparecem quando o servidor responde; sem rede ou sem rota, a Home fica como estava.
      try { setResumo(lerResumoLoja(await lerResumo(token))); } catch (e) { if (e instanceof ErroApi && e.status === 401) aoExpirar(); }
    })();
  }, [token, usuario, aoExpirar]);

  return (
    <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
      {sessao.acesso && sessao.acesso.nivel !== "ativo" && (
        <View style={[s.cartao, { borderLeftWidth: 4, borderLeftColor: sessao.bloqueada || sessao.somenteLeitura ? "#B3261E" : "#D9A21B" }]}>
          <Text style={{ color: sessao.bloqueada || sessao.somenteLeitura ? "#B3261E" : "#8A5A12", fontWeight: "700", fontSize: 13 }}>
            {sessao.bloqueada ? "Acesso bloqueado" : sessao.somenteLeitura ? "Somente leitura" : "Situação do acesso"}
          </Text>
          <Text style={s.nota}>{sessao.acesso.mensagem}</Text>
          <Text style={s.nota}>Para regularizar, toque no botão “Assinatura”.</Text>
        </View>
      )}
      <View style={s.cartao}>
        <View style={s.abas}>
          {(["vendas", "financeiro", "estoque"] as const).map((a) => (
            <Pressable key={a} onPress={() => setAba(a)} style={[s.aba, aba === a && s.abaAtiva]}>
              <Text style={[s.abaTexto, aba === a && { color: cor.azul }]}>{a === "vendas" ? "Vendas" : a === "financeiro" ? "Financeiro" : "Estoque"}</Text>
            </Pressable>
          ))}
        </View>

        {aba === "vendas" && (
          <>
            <Linha rotulo="Vendas" titulo="Hoje neste aparelho" valor={String(hoje)} />
            <Linha rotulo="Vendas" titulo="Aguardando envio" valor={String(pendentes)} alerta={pendentes > 0} />
            <Linha rotulo="Caixa" titulo="Situação" valor={caixa ? (caixa.aberto ? "Aberto" : "Fechado") : "—"} alerta={!!caixa && !caixa.aberto} />
            {resumo && (
              <>
                <Linha rotulo="Loja" titulo="Vendas hoje (toda a loja)" valor={`${resumo.hoje.vendas} · ${reais(resumo.hoje.total)}`} />
                <Linha rotulo="Loja" titulo="Vendas no mês" valor={`${resumo.mes.vendas} · ${reais(resumo.mes.total)}`} />
                <Linha rotulo="Loja" titulo="Ticket médio do mês" valor={reais(resumo.ticketMedio)} />
              </>
            )}
            {pode({ tipo: "pdv" }) ? (
              <Pressable style={s.novaVenda} onPress={() => irPara({ tipo: "pdv" })}>
                <Text style={s.novaVendaTexto}>Nova Venda</Text>
              </Pressable>
            ) : <Text style={s.nota}>Seu usuário não tem acesso a vendas.</Text>}
          </>
        )}

        {aba === "financeiro" && (
          <>
            <Linha rotulo="Caixa" titulo="Situação" valor={caixa ? (caixa.aberto ? "Aberto" : "Fechado") : "—"} alerta={!!caixa && !caixa.aberto} />
            {pode({ tipo: "pdv" }) && (
              <Pressable style={s.novaVenda} onPress={() => irPara({ tipo: "pdv" })}>
                <Text style={s.novaVendaTexto}>{caixa?.aberto ? "Ir para o PDV" : "Abrir caixa"}</Text>
              </Pressable>
            )}
            {pode(web("/financeiro", "")) && (
              <Pressable style={s.secundario} onPress={() => irPara(web("/financeiro", "Financeiro"))}>
                <Text style={s.secundarioTexto}>Ver financeiro completo</Text>
              </Pressable>
            )}
          </>
        )}

        {aba === "estoque" && (
          <>
            <Linha rotulo="Catálogo" titulo="Produtos salvos no aparelho" valor={String(produtos)} />
            {pode(web("/estoque", "")) && (
              <Pressable style={s.novaVenda} onPress={() => irPara(web("/estoque", "Estoque"))}>
                <Text style={s.novaVendaTexto}>Ver estoque</Text>
              </Pressable>
            )}
            {pode(web("/produtos", "")) && (
              <Pressable style={s.secundario} onPress={() => irPara(web("/produtos", "Produtos"))}>
                <Text style={s.secundarioTexto}>Produtos</Text>
              </Pressable>
            )}
          </>
        )}
      </View>

      {!resumo && <Text style={s.nota}>Totais de vendas da loja (hoje, mês, ticket médio) aparecem aqui quando o servidor responder.</Text>}
    </ScrollView>
  );
}

function Linha({ rotulo, titulo, valor, alerta }: { rotulo: string; titulo: string; valor: string; alerta?: boolean }) {
  return (
    <View style={s.linha}>
      <View style={{ flex: 1 }}>
        <Text style={s.rotulo}>{rotulo}</Text>
        <Text style={s.titulo}>{titulo}</Text>
      </View>
      <Text style={[s.valor, alerta && { color: cor.erro }]}>{valor}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  topo: { flexDirection: "row", height: 64, backgroundColor: cor.marca },
  logo: { justifyContent: "center", paddingHorizontal: 14, backgroundColor: "#111" },
  logoTexto: { color: "#fff", fontSize: 22, fontWeight: "900", letterSpacing: -0.5 },
  hamburguer: { width: 64, alignItems: "center", justifyContent: "center", backgroundColor: cor.menu },
  empresa: { flex: 1, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, backgroundColor: "#4A4F52" },
  empresaNome: { color: "#fff", fontWeight: "800", fontSize: 15, textAlign: "right" },
  empresaSub: { color: "#D5D9DB", fontSize: 11, textAlign: "right" },
  menu: { position: "absolute", top: 64, left: 0, right: 0, bottom: 0, backgroundColor: cor.menu },
  menuItem: { flexDirection: "row", alignItems: "center", paddingVertical: 20, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: cor.menuLinha },
  menuIcone: { color: "#fff", fontSize: 20, width: 34 },
  menuTexto: { color: "#fff", fontSize: 18, flex: 1 },
  menuMais: { color: "#fff", fontSize: 22 },
  subItem: { paddingVertical: 15, paddingLeft: 66, backgroundColor: "#28684F", borderBottomWidth: 1, borderColor: cor.menuLinha },
  subTexto: { color: "#EAF5EE", fontSize: 16 },
  menuNota: { color: "#CFE6DA", fontSize: 12, padding: 16 },
  cartao: { backgroundColor: cor.papel, borderRadius: 4, padding: 20 },
  abas: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  aba: { paddingVertical: 10, borderBottomWidth: 2, borderColor: "transparent" },
  abaAtiva: { borderColor: cor.azul },
  abaTexto: { fontSize: 16, fontWeight: "700", color: cor.tinta },
  linha: { flexDirection: "row", alignItems: "center", paddingVertical: 16, borderBottomWidth: 1, borderColor: cor.linha },
  rotulo: { color: cor.suave, fontSize: 14 },
  titulo: { color: cor.tinta, fontSize: 17, fontWeight: "700" },
  valor: { color: cor.azul, fontSize: 28, fontWeight: "800" },
  novaVenda: { backgroundColor: cor.destaque, paddingVertical: 18, alignItems: "center", marginTop: 20 },
  novaVendaTexto: { color: "#fff", fontSize: 19, fontWeight: "800" },
  secundario: { paddingVertical: 14, alignItems: "center", marginTop: 8, borderWidth: 1, borderColor: cor.linha },
  secundarioTexto: { color: cor.azul, fontSize: 16, fontWeight: "700" },
  nota: { color: cor.suave, fontSize: 12, marginTop: 14, textAlign: "center" },
  webBarra: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: cor.papel, borderBottomWidth: 1, borderColor: cor.linha },
  webVoltar: { color: cor.azul, fontWeight: "700", fontSize: 15 },
  webTitulo: { flex: 1, color: cor.tinta, fontWeight: "700", fontSize: 16 },
});
