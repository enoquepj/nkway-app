/**
 * NKway · Tela de cadastro de assinante + assinatura
 *
 * IMPORTANTE
 * - Este arquivo precisa ser salvo no app como AssinaturaScreen.tsx
 *   (extensão .tsx, NÃO .txt). O Expo só compila .tsx/.ts/.js.
 * - Não depende de expo-constants nem de nenhum módulo extra:
 *   usa apenas react-native (View, Text, TextInput, Pressable, ScrollView,
 *   ActivityIndicator, Alert, StyleSheet) e fetch.
 *
 * COMO USAR NO nkway-app
 * 1. Salve como nkway-app\src\telas\AssinaturaScreen.tsx
 * 2. Abra o App.tsx do app e:
 *      import AssinaturaScreen from "./src/telas/AssinaturaScreen";
 *    e adicione um botão/aba "Assinatura" que renderize <AssinaturaScreen />.
 * 3. Confira a constante API abaixo (padrão https://nkway.vercel.app).
 * 4. No repositório OFICIAL do site, as rotas /api/mobile/cadastro e
 *    /api/mobile/assinatura precisam existir (mesmo contrato desta central).
 * 5. Git: Commit to main -> Push origin. Depois: npx eas-cli build -p android -e preview
 */

import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type PlanKey = "essencial" | "profissional" | "multi_loja";

type Assinatura = {
  plano: string;
  ciclo: string;
  status: string;
  valorCentavos: number;
  metodo: string;
  referencia: string;
  venceEm: string | null;
  liberado: boolean;
};

/**
 * Troque só se mudar de servidor. É o mesmo extra.apiUrl do app.json,
 * escrito aqui para a tela não depender de expo-constants.
 */
const API = "https://nkway.vercel.app";

const PLANOS: Array<{ chave: PlanKey; nome: string; centavos: number; itens: string }> = [
  { chave: "essencial", nome: "Essencial", centavos: 8990, itens: "1 loja · PDV · caixa cego" },
  { chave: "profissional", nome: "Profissional", centavos: 14990, itens: "2 lojas · estoque · 8 usuários" },
  { chave: "multi_loja", nome: "Multi-loja", centavos: 24990, itens: "lojas ilimitadas · suporte" },
];

function reais(centavos: number) {
  return "R$ " + (centavos / 100).toFixed(2).replace(".", ",");
}

export default function AssinaturaScreen() {
  const [modo, setModo] = useState<"cadastro" | "assinar">("cadastro");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [senha, setSenha] = useState("");
  const [plano, setPlano] = useState<PlanKey>("profissional");
  const [ciclo, setCiclo] = useState<"mensal" | "anual">("mensal");
  const [carregando, setCarregando] = useState(false);
  const [resultado, setResultado] = useState<Assinatura | null>(null);

  async function enviar() {
    if (!email.includes("@")) {
      Alert.alert("E-mail inválido", "Digite um e-mail válido.");
      return;
    }
    if (modo === "cadastro" && (senha.length < 8 || !/\d/.test(senha))) {
      Alert.alert("Senha fraca", "Mínimo de 8 caracteres, com letras e número.");
      return;
    }

    setCarregando(true);
    try {
      const rota = modo === "cadastro" ? "/api/mobile/cadastro" : "/api/mobile/assinatura";
      const corpo: Record<string, string> = { email, senha, plano, ciclo, metodo: "pix" };
      if (modo === "cadastro") {
        corpo.nome = nome;
        if (telefone) corpo.telefone = telefone;
      }

      const resposta = await fetch(API + rota, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(corpo),
      });
      const dados = await resposta.json();

      if (!resposta.ok || !dados.ok) {
        Alert.alert("Não foi possível", String(dados.erro || resposta.status));
        return;
      }

      setResultado(dados.assinatura as Assinatura);
      Alert.alert(
        modo === "cadastro" ? "Conta criada" : "Assinatura ativada",
        "Plano " + dados.assinatura.plano + " · " + dados.assinatura.status,
      );
    } catch (erro) {
      Alert.alert(
        "Sem conexão com o servidor",
        erro instanceof Error ? erro.message : "Tente novamente.",
      );
    } finally {
      setCarregando(false);
    }
  }

  return (
    <ScrollView style={s.fundo} contentContainerStyle={s.conteudo}>
      <Text style={s.titulo}>WAY SOLUÇÕES</Text>
      <Text style={s.sub}>Cadastro e assinatura · mesma conta do ERP NKway</Text>

      <View style={s.abas}>
        <Pressable
          onPress={() => setModo("cadastro")}
          style={[s.aba, modo === "cadastro" ? s.abaAtiva : null]}
        >
          <Text style={modo === "cadastro" ? s.abaTextoAtivo : s.abaTexto}>Criar conta</Text>
        </Pressable>
        <Pressable
          onPress={() => setModo("assinar")}
          style={[s.aba, modo === "assinar" ? s.abaAtiva : null]}
        >
          <Text style={modo === "assinar" ? s.abaTextoAtivo : s.abaTexto}>Já tenho conta</Text>
        </Pressable>
      </View>

      {modo === "cadastro" ? (
        <View style={s.campoBloco}>
          <Text style={s.rotulo}>Nome</Text>
          <TextInput value={nome} onChangeText={setNome} style={s.campo} placeholder="Seu nome" />
          <Text style={s.rotulo}>Telefone</Text>
          <TextInput
            value={telefone}
            onChangeText={setTelefone}
            style={s.campo}
            keyboardType="phone-pad"
            placeholder="(00) 00000-0000"
          />
        </View>
      ) : null}

      <View style={s.campoBloco}>
        <Text style={s.rotulo}>E-mail</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          style={s.campo}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="voce@loja.com.br"
        />
        <Text style={s.rotulo}>Senha</Text>
        <TextInput
          value={senha}
          onChangeText={setSenha}
          style={s.campo}
          secureTextEntry
          placeholder="8+ com número"
        />
      </View>

      <Text style={s.rotulo}>Plano</Text>
      {PLANOS.map((item) => (
        <Pressable
          key={item.chave}
          onPress={() => setPlano(item.chave)}
          style={[s.plano, plano === item.chave ? s.planoAtivo : null]}
        >
          <View style={{ flex: 1 }}>
            <Text style={s.planoNome}>{item.nome}</Text>
            <Text style={s.planoItens}>{item.itens}</Text>
          </View>
          <Text style={s.planoPreco}>{reais(item.centavos)}</Text>
        </Pressable>
      ))}

      <View style={s.cicloLinha}>
        <Pressable
          onPress={() => setCiclo("mensal")}
          style={[s.ciclo, ciclo === "mensal" ? s.cicloAtivo : null]}
        >
          <Text style={s.cicloTexto}>Mensal</Text>
        </Pressable>
        <Pressable
          onPress={() => setCiclo("anual")}
          style={[s.ciclo, ciclo === "anual" ? s.cicloAtivo : null]}
        >
          <Text style={s.cicloTexto}>Anual (-15%)</Text>
        </Pressable>
      </View>

      <Pressable onPress={enviar} disabled={carregando} style={s.botao}>
        {carregando ? (
          <ActivityIndicator color="#05080c" />
        ) : (
          <Text style={s.botaoTexto}>
            {modo === "cadastro" ? "Criar conta e testar 14 dias" : "Ativar assinatura"}
          </Text>
        )}
      </Pressable>

      {resultado ? (
        <View style={s.cartao}>
          <Text style={s.cartaoTitulo}>Assinatura</Text>
          <Text style={s.cartaoLinha}>Plano: {resultado.plano}</Text>
          <Text style={s.cartaoLinha}>Ciclo: {resultado.ciclo}</Text>
          <Text style={s.cartaoLinha}>Status: {resultado.status}</Text>
          <Text style={s.cartaoLinha}>Valor: {reais(resultado.valorCentavos)}</Text>
          <Text style={s.cartaoLinha}>Referência: {resultado.referencia}</Text>
          <Text style={s.cartaoLinha}>
            {resultado.liberado ? "Acesso liberado no app e no ERP" : "Aguardando pagamento"}
          </Text>
        </View>
      ) : null}

      <Text style={s.rodape}>
        Servidor: {API}
        {"\n"}A regra de preço, permissão e bloqueio é sempre do servidor.
      </Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: "#05080c" },
  conteudo: { padding: 20, paddingBottom: 48 },
  titulo: { color: "#ffffff", fontSize: 20, fontWeight: "800", letterSpacing: 1 },
  sub: { color: "#93a4b7", fontSize: 12, marginTop: 4, marginBottom: 16 },
  abas: { flexDirection: "row", marginBottom: 16, gap: 8 },
  aba: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#1f3040",
  },
  abaAtiva: { backgroundColor: "#c8f751", borderColor: "#c8f751" },
  abaTexto: { color: "#93a4b7", fontSize: 12, fontWeight: "600" },
  abaTextoAtivo: { color: "#05080c", fontSize: 12, fontWeight: "700" },
  campoBloco: { marginBottom: 12 },
  rotulo: { color: "#7d90a4", fontSize: 10, letterSpacing: 1.5, marginTop: 8, marginBottom: 4 },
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
  plano: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#1f3040",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    backgroundColor: "#0b131b",
  },
  planoAtivo: { borderColor: "#c8f751", backgroundColor: "rgba(200,247,81,0.08)" },
  planoNome: { color: "#ffffff", fontSize: 14, fontWeight: "700" },
  planoItens: { color: "#7d90a4", fontSize: 11, marginTop: 2 },
  planoPreco: { color: "#c8f751", fontSize: 13, fontWeight: "700" },
  cicloLinha: { flexDirection: "row", gap: 8, marginTop: 8, marginBottom: 16 },
  ciclo: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#1f3040",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  cicloAtivo: { borderColor: "#5eead4" },
  cicloTexto: { color: "#e2e8f0", fontSize: 12, fontWeight: "600" },
  botao: {
    backgroundColor: "#c8f751",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  botaoTexto: { color: "#05080c", fontSize: 14, fontWeight: "800" },
  cartao: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#1f3040",
    borderRadius: 12,
    padding: 12,
    backgroundColor: "#0b131b",
  },
  cartaoTitulo: { color: "#ffffff", fontSize: 14, fontWeight: "700", marginBottom: 6 },
  cartaoLinha: { color: "#93a4b7", fontSize: 12, marginTop: 2 },
  rodape: { color: "#64748b", fontSize: 10, marginTop: 20, lineHeight: 15 },
});
