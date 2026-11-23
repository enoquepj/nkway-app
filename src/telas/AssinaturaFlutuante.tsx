/**
 * NKway · Botão flutuante que abre a tela de assinatura
 *
 * Para que serve: você só precisa colocar UMA linha no App.tsx:
 *
 *     <AssinaturaFlutuante />
 *
 * dentro do container raiz (junto dos outros componentes), depois do import:
 *
 *     import AssinaturaFlutuante from "./src/telas/AssinaturaFlutuante";
 *
 * Por que assim: se o App.tsx tem menu por estado ou por navegação, este
 * componente não interfere em nada. Ele é um botão flutuante no canto
 * inferior direito e a tela abre em um Modal, por cima do que já existe.
 *
 * Não usa nenhum módulo além de react-native. Se quiser tirar o botão
 * depois, basta remover a linha do App.tsx.
 */

import React, { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import AssinaturaScreen from "./AssinaturaScreen";

export default function AssinaturaFlutuante() {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setAberto(true)}
        style={s.botao}
        accessibilityRole="button"
        accessibilityLabel="Abrir cadastro e assinatura"
      >
        <Text style={s.botaoTexto}>Assinatura</Text>
      </Pressable>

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
    position: "absolute",
    right: 16,
    bottom: 24,
    backgroundColor: "#c8f751",
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    zIndex: 999,
  },
  botaoTexto: { color: "#05080c", fontWeight: "800", fontSize: 13 },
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
