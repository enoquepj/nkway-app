/**
 * NKway · Criar conta e assinatura pelo contrato OFICIAL do site (E7 do app)
 *
 * - Criar conta: POST /api/mobile/cadastro { empresa, cnpj (CPF de 11 ou CNPJ de 14 dígitos), nome, email, senha, telefone, uf,
 *   municipio?, porte, regime } → 201 devolve o mesmo formato do login (token) + acesso.
 *   Com `aoEntrar`, o app entra direto depois de criar a conta.
 * - Assinatura: GET /api/mobile/assinatura (plano vigente, acesso, assinatura, fatura, propostas)
 *   e POST /api/mobile/assinatura { planoId, precoId, ciclo, formaPagamento } (só administrador).
 *   A fatura (Pix copia-e-cola, linha digitável, página de pagamento) vem PRONTA do servidor:
 *   o app nunca monta código de Pix nem calcula preço.
 * - Erros do servidor (400/401/403/409) aparecem como mensagem em português; 401 volta ao login.
 *
 * Só usa react-native + src/api.ts + src/contrato.ts. Sem segredo, sem banco, sem chave.
 */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { cadastrarConta, contratarAssinatura, ErroApi, lerAssinatura } from "../api";
import {
  corpoCadastro,
  corpoContratar,
  estimarCiclo,
  lerAssinatura as lerSituacao,
  lerCadastro,
  lerContratacao,
  OPCOES_PORTE_REGIME,
  soDigitos,
  urlSegura,
  validarCadastro,
  type FormCadastro,
  type SituacaoAssinatura,
} from "../contrato";

type Props = {
  /** null = ainda não entrou: só "Criar conta" funciona. */
  token: string | null;
  email?: string;
  /** Depois de criar a conta, entra no app com o token devolvido. */
  aoEntrar?: (token: string, email: string) => Promise<void>;
  /** 401 em qualquer chamada: sessão expirou. */
  aoExpirar?: () => void;
  /** Fecha a janela (o Modal fica em AssinaturaFlutuante). */
  aoFechar?: () => void;
};

const VAZIO: FormCadastro = { empresa: "", cnpj: "", nome: "", email: "", telefone: "", uf: "", municipio: "", porte: "MEI", regime: "mei", senha: "" };
const STATUS: Record<string, string> = {
  pendente: "Aguardando pagamento",
  paga: "Paga",
  vencida: "Vencida",
  cancelada: "Cancelada",
  estornada: "Estornada",
  ativa: "Ativa",
  aguardando_pagamento: "Aguardando pagamento",
  inadimplente: "Inadimplente",
};
const rotuloStatus = (s: string) => STATUS[s] ?? s;
const reais = (v: number | null) => (v === null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const dataCurta = (d: string | null) => {
  if (!d) return "—";
  const x = new Date(d.length <= 10 ? `${d}T12:00:00` : d);
  return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString("pt-BR");
};

export default function AssinaturaScreen({ token, email: emailConta, aoEntrar, aoExpirar, aoFechar }: Props) {
  const [modo, setModo] = useState<"cadastro" | "assinar">(token ? "assinar" : "cadastro");
  const [form, setForm] = useState<FormCadastro>({ ...VAZIO, email: emailConta ?? "" });
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: "erro" | "ok"; texto: string } | null>(null);
  const [conta, setConta] = useState<{ nome: string; empresa: string; acesso: string } | null>(null);
  const [situacao, setSituacao] = useState<SituacaoAssinatura | null>(null);
  const [ciclo, setCiclo] = useState<"mensal" | "anual">("mensal");
  const [forma, setForma] = useState<"pix" | "boleto">("pix");

  const set = <K extends keyof FormCadastro>(chave: K, valor: FormCadastro[K]) => setForm((f) => ({ ...f, [chave]: valor }));

  async function carregar(t: string) {
    try {
      setSituacao(lerSituacao(await lerAssinatura(t)));
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar?.();
      setMensagem({ tipo: "erro", texto: e instanceof Error ? e.message : "Não foi possível ler a assinatura." });
    }
  }

  useEffect(() => {
    if (token) void carregar(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function enviarCadastro() {
    const e = validarCadastro(form);
    setErros(e);
    setMensagem(null);
    if (Object.keys(e).length) return;
    setOcupado(true);
    try {
      const r = lerCadastro(await cadastrarConta(corpoCadastro(form)), form.email);
      if ("erro" in r) throw new Error(r.erro);
      if (aoEntrar) {
        await aoEntrar(r.token, r.email);
        Alert.alert("Conta criada", `Bem-vindo(a), ${r.nome || r.empresa}! A conta já está no teste. Para vender, cadastre os produtos no site com este mesmo login.`);
        aoFechar?.();
        return;
      }
      setConta({ nome: r.nome, empresa: r.empresa, acesso: r.acesso?.mensagem ?? "" });
    } catch (err) {
      setMensagem({ tipo: "erro", texto: err instanceof Error ? err.message : "Não foi possível criar a conta." });
    } finally {
      setOcupado(false);
    }
  }

  async function enviarContratacao() {
    if (!token || !situacao?.plano) return;
    setOcupado(true);
    setMensagem(null);
    try {
      const r = lerContratacao(await contratarAssinatura(token, corpoContratar({ planoId: situacao.plano.id, precoId: situacao.plano.precoId, ciclo, forma })));
      setMensagem({ tipo: "ok", texto: r.aviso ?? (r.checkoutUrl ? "Cobrança criada. Abra a página de pagamento para pagar." : "Cobrança criada. Veja a fatura abaixo.") });
      await carregar(token);
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return aoExpirar?.();
      setMensagem({ tipo: "erro", texto: e instanceof Error ? e.message : "Não foi possível contratar." });
    } finally {
      setOcupado(false);
    }
  }

  async function abrirPagina(url: string | null) {
    const u = urlSegura(url);
    if (u) await Linking.openURL(u);
  }

  const fatura = situacao?.fatura ?? null;
  const plano = situacao?.plano ?? null;
  const estimado = plano ? estimarCiclo(plano.valor, ciclo, plano.descontoAnualPct) : null;

  return (
    <ScrollView style={s.fundo} contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
      <View style={s.abas}>
        <Aba ativa={modo === "cadastro"} rotulo="Criar conta" aoPressionar={() => { setModo("cadastro"); setMensagem(null); }} />
        <Aba ativa={modo === "assinar"} rotulo="Assinatura" aoPressionar={() => { setModo("assinar"); setMensagem(null); }} />
      </View>

      {modo === "cadastro" ? (
        conta ? (
          <View style={s.cartao}>
            <Text style={s.cartaoTitulo}>Conta criada</Text>
            <Text style={s.linha}>Empresa: {conta.empresa}</Text>
            <Text style={s.linha}>Responsável: {conta.nome}</Text>
            {!!conta.acesso && <Text style={s.linha}>{conta.acesso}</Text>}
            <Text style={s.sub}>Para vender, cadastre os produtos no site (nkway.vercel.app) com este mesmo login.</Text>
          </View>
        ) : (
          <>
            <Campo rotulo="Nome da empresa ou do negócio *" erro={erros.empresa} valor={form.empresa} aoMudar={(v) => set("empresa", v)} placeholder="Ex.: Comercial São Jorge LTDA" />
            <Campo rotulo="CPF ou CNPJ *" erro={erros.cnpj} valor={form.cnpj} aoMudar={(v) => set("cnpj", v)} placeholder="000.000.000-00 ou 00.000.000/0000-00" teclado="numeric" />
            <Campo rotulo="Nome do responsável *" erro={erros.nome} valor={form.nome} aoMudar={(v) => set("nome", v)} placeholder="Quem vai usar o app" />
            <Campo rotulo="E-mail *" erro={erros.email} valor={form.email} aoMudar={(v) => set("email", v)} placeholder="voce@empresa.com.br" teclado="email-address" maiusculas="none" />
            <Campo rotulo="Senha (6 ou mais caracteres) *" erro={erros.senha} valor={form.senha} aoMudar={(v) => set("senha", v)} placeholder="••••••" senha />
            <View style={s.linhaCampos}>
              <View style={{ flex: 1 }}>
                <Campo rotulo="Telefone com DDD *" erro={erros.telefone} valor={form.telefone} aoMudar={(v) => set("telefone", v)} placeholder="(69) 99999-0000" teclado="phone-pad" />
              </View>
              <View style={{ width: 90 }}>
                <Campo rotulo="UF *" erro={erros.uf} valor={form.uf} aoMudar={(v) => set("uf", v.toUpperCase())} placeholder="RO" maiusculas="characters" tamanho={2} />
              </View>
            </View>
            <Campo rotulo="Município" valor={form.municipio} aoMudar={(v) => set("municipio", v)} placeholder="Ji-Paraná" />
            {soDigitos(form.cnpj).length !== 11 && (
              <>
                <Text style={s.rotulo}>Porte / regime</Text>
                <View style={s.opcoes}>
                  {OPCOES_PORTE_REGIME.map((o) => (
                    <Pressable
                      key={`${o.porte}|${o.regime}`}
                      style={[s.opcao, form.porte === o.porte && form.regime === o.regime && s.opcaoAtiva]}
                      onPress={() => setForm((f) => ({ ...f, porte: o.porte, regime: o.regime }))}
                    >
                      <Text style={[s.opcaoTexto, form.porte === o.porte && form.regime === o.regime && s.opcaoTextoAtivo]}>{o.rotulo}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
            <Botao rotulo={ocupado ? "Enviando…" : "Criar conta"} ocupado={ocupado} aoPressionar={enviarCadastro} />
            <Text style={s.sub}>* obrigatório. A conta nasce no teste de 14 dias; o mesmo login vale no site.</Text>
            <Text style={s.sub}>Conta de pessoa física (CPF) não emite nota fiscal; para emitir, use um CNPJ.</Text>
          </>
        )
      ) : !token ? (
        <View style={s.cartao}>
          <Text style={s.cartaoTitulo}>Entre para ver a assinatura</Text>
          <Text style={s.sub}>A assinatura fica ligada à conta da empresa. Entre no app e toque em “Assinatura”. Se ainda não tem conta, use “Criar conta”.</Text>
        </View>
      ) : (
        <>
          {situacao?.acesso && (
            <View style={s.cartao}>
              <Text style={s.cartaoTitulo}>Situação do acesso</Text>
              <Text style={s.linha}>{situacao.acesso.mensagem || `Nível: ${situacao.acesso.nivel}`}</Text>
              {situacao.acesso.diasRestantes > 0 && <Text style={s.linha}>Dias restantes: {situacao.acesso.diasRestantes}</Text>}
            </View>
          )}
          {plano && (
            <View style={s.cartao}>
              <Text style={s.cartaoTitulo}>{plano.id === "app" ? "NKWAY Vendas" : plano.id}</Text>
              <Text style={s.linha}>{reais(plano.valor)} por mês{plano.descontoAnualPct > 0 ? ` · ${plano.descontoAnualPct}% de desconto no anual` : ""}</Text>
              <Text style={s.rotulo}>Ciclo</Text>
              <View style={s.opcoes}>
                <Pressable style={[s.opcao, ciclo === "mensal" && s.opcaoAtiva]} onPress={() => setCiclo("mensal")}><Text style={[s.opcaoTexto, ciclo === "mensal" && s.opcaoTextoAtivo]}>Mensal</Text></Pressable>
                <Pressable style={[s.opcao, ciclo === "anual" && s.opcaoAtiva]} onPress={() => setCiclo("anual")}><Text style={[s.opcaoTexto, ciclo === "anual" && s.opcaoTextoAtivo]}>Anual</Text></Pressable>
              </View>
              <Text style={s.rotulo}>Pagamento</Text>
              <View style={s.opcoes}>
                <Pressable style={[s.opcao, forma === "pix" && s.opcaoAtiva]} onPress={() => setForma("pix")}><Text style={[s.opcaoTexto, forma === "pix" && s.opcaoTextoAtivo]}>Pix</Text></Pressable>
                <Pressable style={[s.opcao, forma === "boleto" && s.opcaoAtiva]} onPress={() => setForma("boleto")}><Text style={[s.opcaoTexto, forma === "boleto" && s.opcaoTextoAtivo]}>Boleto</Text></Pressable>
              </View>
              <Text style={s.sub}>Valor estimado: {reais(estimado)}. O valor cobrado é o que o servidor gravar na fatura.</Text>
              <Botao rotulo={ocupado ? "Enviando…" : "Contratar"} ocupado={ocupado || !situacao} aoPressionar={enviarContratacao} />
            </View>
          )}
          {situacao?.assinatura && (
            <View style={s.cartao}>
              <Text style={s.cartaoTitulo}>Assinatura atual</Text>
              <Text style={s.linha}>Situação: {rotuloStatus(situacao.assinatura.status)}</Text>
              <Text style={s.linha}>Ciclo: {situacao.assinatura.ciclo === "anual" ? "anual" : "mensal"} · {reais(situacao.assinatura.valorCiclo)}</Text>
              <Text style={s.linha}>Próximo vencimento: {dataCurta(situacao.assinatura.proximoVencimento)}</Text>
            </View>
          )}
          {fatura && (
            <View style={s.cartao}>
              <Text style={s.cartaoTitulo}>Fatura</Text>
              <Text style={s.linha}>{rotuloStatus(fatura.status)} · {reais(fatura.valor)} · vence em {dataCurta(fatura.vencimento)}</Text>
              {urlSegura(fatura.checkoutUrl) && <Botao rotulo="Abrir página de pagamento" aoPressionar={() => abrirPagina(fatura.checkoutUrl)} claro />}
              {fatura.pixPayload && <Botao rotulo="Pix copia e cola (compartilhar)" aoPressionar={() => Share.share({ message: fatura.pixPayload ?? "", title: "Pix NKWAY" })} claro />}
              {fatura.linhaDigitavel && <Botao rotulo="Linha do boleto (compartilhar)" aoPressionar={() => Share.share({ message: fatura.linhaDigitavel ?? "", title: "Boleto NKWAY" })} claro />}
              {!urlSegura(fatura.checkoutUrl) && !fatura.pixPayload && !fatura.linhaDigitavel && <Text style={s.sub}>A fatura ainda não tem dados de pagamento. Puxe esta tela de novo em instantes.</Text>}
            </View>
          )}
          {!!situacao?.propostas && <Text style={s.sub}>Há {situacao.propostas} proposta(s) de reajuste. O aceite é feito no site.</Text>}
          {!situacao && !ocupado && <Botao rotulo="Tentar de novo" aoPressionar={() => token && carregar(token)} claro />}
        </>
      )}

      {mensagem && <Text style={[s.mensagem, mensagem.tipo === "erro" ? s.mensagemErro : s.mensagemOk]}>{mensagem.texto}</Text>}
      <Text style={s.rodape}>Preço, permissão, cobrança e bloqueio são sempre decididos pelo servidor (nkway.vercel.app).{"\n"}O app não guarda senha de banco nem chave nenhuma.</Text>
    </ScrollView>
  );
}

function Aba({ ativa, rotulo, aoPressionar }: { ativa: boolean; rotulo: string; aoPressionar: () => void }) {
  return (
    <Pressable style={[s.aba, ativa && s.abaAtiva]} onPress={aoPressionar} accessibilityRole="button">
      <Text style={[s.abaTexto, ativa && s.abaTextoAtivo]}>{rotulo}</Text>
    </Pressable>
  );
}

function Campo({
  rotulo,
  erro,
  valor,
  aoMudar,
  placeholder,
  teclado,
  maiusculas = "sentences",
  senha = false,
  tamanho,
}: {
  rotulo: string;
  erro?: string;
  valor: string;
  aoMudar: (v: string) => void;
  placeholder?: string;
  teclado?: "numeric" | "email-address" | "phone-pad";
  maiusculas?: "none" | "sentences" | "characters";
  senha?: boolean;
  tamanho?: number;
}) {
  return (
    <View style={s.campoBloco}>
      <Text style={s.rotulo}>{rotulo}</Text>
      <TextInput
        style={[s.campo, erro ? s.campoErro : null]}
        value={valor}
        onChangeText={aoMudar}
        placeholder={placeholder}
        placeholderTextColor="#5b6b7c"
        keyboardType={teclado}
        autoCapitalize={maiusculas}
        autoCorrect={false}
        secureTextEntry={senha}
        maxLength={tamanho}
      />
      {!!erro && <Text style={s.mensagemErro}>{erro}</Text>}
    </View>
  );
}

function Botao({ rotulo, aoPressionar, ocupado = false, claro = false }: { rotulo: string; aoPressionar: () => void; ocupado?: boolean; claro?: boolean }) {
  return (
    <Pressable style={[s.botao, claro && s.botaoClaro, ocupado && { opacity: 0.5 }]} onPress={aoPressionar} disabled={ocupado} accessibilityRole="button">
      {ocupado ? <ActivityIndicator color={claro ? "#c8f751" : "#05080c"} /> : <Text style={[s.botaoTexto, claro && s.botaoTextoClaro]}>{rotulo}</Text>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: "#05080c" },
  conteudo: { padding: 20, paddingBottom: 48 },
  abas: { flexDirection: "row", marginBottom: 16, gap: 8 },
  aba: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: "#1f3040" },
  abaAtiva: { backgroundColor: "#c8f751", borderColor: "#c8f751" },
  abaTexto: { color: "#93a4b7", fontSize: 12, fontWeight: "600" },
  abaTextoAtivo: { color: "#05080c", fontWeight: "700" },
  campoBloco: { marginBottom: 12 },
  linhaCampos: { flexDirection: "row", gap: 10 },
  rotulo: { color: "#7d90a4", fontSize: 10, letterSpacing: 1.2, marginTop: 8, marginBottom: 4 },
  campo: {
    backgroundColor: "#0b131b",
    borderWidth: 1,
    borderColor: "#1f3040",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#e2e8f0",
    fontSize: 14,
  },
  campoErro: { borderColor: "#ff6b6b" },
  opcoes: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  opcao: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: "#1f3040", backgroundColor: "#0b131b" },
  opcaoAtiva: { borderColor: "#c8f751", backgroundColor: "rgba(200,247,81,0.08)" },
  opcaoTexto: { color: "#93a4b7", fontSize: 12, fontWeight: "600" },
  opcaoTextoAtivo: { color: "#c8f751", fontWeight: "700" },
  cartao: { borderWidth: 1, borderColor: "#1f3040", borderRadius: 12, padding: 14, marginBottom: 12, backgroundColor: "#0b131b" },
  cartaoTitulo: { color: "#ffffff", fontSize: 14, fontWeight: "800", letterSpacing: 1, marginBottom: 6 },
  linha: { color: "#c7d2de", fontSize: 13, marginTop: 2 },
  sub: { color: "#93a4b7", fontSize: 11, marginTop: 6 },
  botao: { backgroundColor: "#c8f751", borderRadius: 10, paddingVertical: 14, alignItems: "center", marginTop: 14 },
  botaoClaro: { backgroundColor: "#131f2b", borderWidth: 1, borderColor: "#c8f751" },
  botaoTexto: { color: "#05080c", fontWeight: "800", fontSize: 14 },
  botaoTextoClaro: { color: "#c8f751" },
  mensagem: { fontSize: 12, marginTop: 12 },
  mensagemErro: { color: "#ff8f8f" },
  mensagemOk: { color: "#c8f751" },
  rodape: { color: "#5b6b7c", fontSize: 10, marginTop: 20, lineHeight: 15 },
});
