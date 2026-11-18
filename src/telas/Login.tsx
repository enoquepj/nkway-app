import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { entrar } from "@/api/cliente";

export function TelaLogin({ aoEntrar }: { aoEntrar: () => void }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function enviar() {
    setErro(null);
    setCarregando(true);
    try {
      await entrar(email.trim().toLowerCase(), senha);
      aoEntrar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível entrar.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <View style={s.tela}>
      <Text style={s.titulo}>NKWAY</Text>
      <Text style={s.sub}>Frente de caixa — Android</Text>
      <TextInput style={s.campo} placeholder="E-mail" placeholderTextColor="#94a3b8" autoCapitalize="none"
        keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={s.campo} placeholder="Senha" placeholderTextColor="#94a3b8" secureTextEntry
        value={senha} onChangeText={setSenha} onSubmitEditing={enviar} />
      {erro ? <Text style={s.erro}>{erro}</Text> : null}
      <Pressable style={[s.botao, carregando && { opacity: 0.6 }]} onPress={enviar} disabled={carregando}>
        {carregando ? <ActivityIndicator color="#fff" /> : <Text style={s.botaoTexto}>Entrar</Text>}
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: "#0f172a", justifyContent: "center", padding: 24, gap: 12 },
  titulo: { color: "#fff", fontSize: 32, fontWeight: "800", textAlign: "center" },
  sub: { color: "#94a3b8", textAlign: "center", marginBottom: 16 },
  campo: { backgroundColor: "#1e293b", color: "#fff", borderRadius: 10, padding: 14, fontSize: 16 },
  erro: { color: "#fca5a5", textAlign: "center" },
  botao: { backgroundColor: "#0284c7", borderRadius: 10, padding: 16, alignItems: "center", marginTop: 8 },
  botaoTexto: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
