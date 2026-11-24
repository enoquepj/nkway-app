/**
 * NKway · Acesso à tela de cadastro/assinatura
 *
 * Dois modos, o mesmo componente e o mesmo Modal:
 *
 *  1) modo="flutuante"  (padrão) → botão na borda direita, para quem JÁ entrou.
 *     No App.tsx:  {estado === "pronto" && <AssinaturaFlutuante />}
 *
 *  2) modo="link"       → link de texto, para a tela de LOGIN.
 *     É o que permite o primeiro acesso: quem não tem conta cria ali mesmo.
 *     No App.tsx (dentro do Login):
 *       <AssinaturaFlutuante modo="link" rotulo="Ainda não tem conta? Criar conta" />
 *
 * Não usa nenhum módulo além de react-native. A tela fica em AssinaturaScreen.tsx.
 */

import React, { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import AssinaturaScreen from "./AssinaturaScreen";

export default function AssinaturaFlutuante({
  mostrar = true,
  modo = "flutuante",
  rotulo = "Assinatura",
}: {
  mostrar?: boolean;
  modo?: "flutuante" | "link";
  rotulo?: string;
}) {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      {mostrar ? (
        modo === "link" ? (
          <Pressable
            onPress={() => setAberto(true)}
            accessibilityRole="button"
            accessibilityLabel={rotulo}
            hitSlop={10}
            style={s.link}
          >
            <Text style={s.linkTexto}>{rotulo}</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => setAberto(true)}
            style={s.botao}
            accessibilityRole="button"
            accessibilityLabel="Abrir cadastro e assinatura"
          >
            <Text style={s.botaoTexto}>{rotulo}</Text>
          </Pressable>
        )
      ) : null}

      <Modal
        visible={aberto}
        animationType="slide"
        onRequestClose={() => setAberto(false)}
        transparent={false}
      >
        <View style={s.topo}>
          <Text style={s.topoTexto}>Cadastro e assinatura</Text>
          <Pressable onPress={() => setAberto(false)} style={s.fechar} accessibilityRole="button">
            <Text style={s.fecharTexto}>Fechar</Text>
          </Pressable>
        </View>
        <AssinaturaScreen />
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  botao: {
    // Borda direita, meio da tela: não cobre a barra "Cobrar" nem o menu "⋯".
    position: "absolute",
    right: 0,
    top: "42%",
    backgroundColor: "#c8f751",
    borderTopLeftRadius: 999,
    borderBottomLeftRadius: 999,
    paddingLeft: 14,
    paddingRight: 12,
    paddingVertical: 12,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    zIndex: 999,
  },
  botaoTexto: { color: "#05080c", fontWeight: "800", fontSize: 12 },
  link: {
    marginTop: 18,
    paddingVertical: 10,
    alignItems: "center",
  },
  linkTexto: {
    color: "#294B38",
    fontSize: 14,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  topo: {
    paddingTop: 44,
    paddingBottom: 12,
    paddingHorizontal: 16,
    backgroundColor: "#0b131b",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#1f3040",
  },
  topoTexto: { color: "#ffffff", fontSize: 15, fontWeight: "700" },
  fechar: {
    borderWidth: 1,
    borderColor: "#1f3040",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  fecharTexto: { color: "#c8f751", fontSize: 12, fontWeight: "700" },
});
