import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { lerToken } from "@/auth/sessao";
import { TelaLogin } from "@/telas/Login";
import { TelaInicio } from "@/telas/Inicio";

type Estado = "carregando" | "login" | "inicio";

export default function App() {
  const [estado, setEstado] = useState<Estado>("carregando");

  useEffect(() => {
    lerToken().then((t) => setEstado(t ? "inicio" : "login"));
  }, []);

  return (
    <>
      <StatusBar style="light" />
      {estado === "carregando" ? (
        <View style={{ flex: 1, backgroundColor: "#0f172a", justifyContent: "center" }}>
          <ActivityIndicator color="#38bdf8" size="large" />
        </View>
      ) : estado === "login" ? (
        <TelaLogin aoEntrar={() => setEstado("inicio")} />
      ) : (
        <TelaInicio aoSair={() => setEstado("login")} />
      )}
    </>
  );
}
