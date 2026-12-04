/**
 * NKway · Acesso à tela de criar conta / assinatura (contrato oficial do site — E7 do app)
 *
 * Dois modos, o mesmo componente e o mesmo Modal:
 *
 *  1) modo="flutuante"  (padrão) → botão na borda direita, para quem JÁ entrou.
 *     - ARRASTÁVEL para cima e para baixo (não atrapalha a digitação: a pessoa coloca onde quiser);
 *     - SOME sozinho quando a empresa tem assinatura ATIVA (consultada no servidor ao abrir o app e ao
 *       fechar a tela); continua acessível pelo menu ⋯ → Assinatura.
 *     No App.tsx:  {estado === "pronto" && token && <AssinaturaFlutuante token={token} aoExpirar={...} />}
 *
 *  2) modo="link"       → link de texto, para a tela de LOGIN (primeiro acesso).
 *     No App.tsx (dentro do Login):
 *       <AssinaturaFlutuante modo="link" rotulo="Ainda não tem conta? Criar conta" aoEntrar={aoEntrar} />
 *
 * `aberto`/`aoFechar` permitem abrir a mesma tela pelo menu (o botão pode estar escondido).
 * Não usa nenhum módulo além de react-native. A tela fica em AssinaturaScreen.tsx.
 */

import React, { useEffect, useRef, useState } from "react";
import { Modal, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { ErroApi, lerAssinatura } from "../api";
import { lerAssinatura as lerSituacao } from "../contrato";
import AssinaturaScreen from "./AssinaturaScreen";

export default function AssinaturaFlutuante({
  mostrar = true,
  modo = "flutuante",
  rotulo = "Assinatura",
  token = null,
  email = "",
  aoEntrar,
  aoExpirar,
  aberto: abertoControlado,
  aoFechar,
}: {
  mostrar?: boolean;
  modo?: "flutuante" | "link";
  rotulo?: string;
  /** Token de quem entrou (null na tela de login). */
  token?: string | null;
  email?: string;
  /** Depois de criar a conta: entra no app com o token devolvido. */
  aoEntrar?: (token: string, email: string) => Promise<void>;
  /** Sessão expirou (401): volta ao login. */
  aoExpirar?: () => void;
  /** Abertura controlada (ex.: menu ⋯ → Assinatura). Sem isto, o componente cuida do próprio estado. */
  aberto?: boolean;
  aoFechar?: () => void;
}) {
  const [abertoInterno, setAbertoInterno] = useState(false);
  const aberto = abertoControlado ?? abertoInterno;
  const [planoAtivo, setPlanoAtivo] = useState(false);
  const [consulta, setConsulta] = useState(0);
  // Ao fechar a tela (por exemplo depois de contratar), consulta de novo: com plano ativo o botão some.
  const fechar = () => {
    setAbertoInterno(false);
    setConsulta((n) => n + 1);
    aoFechar?.();
  };

  useEffect(() => {
    let vivo = true;
    if (!token) {
      setPlanoAtivo(false);
      return;
    }
    lerAssinatura(token)
      .then((dados) => {
        if (vivo) setPlanoAtivo(lerSituacao(dados).assinatura?.status === "ativa");
      })
      .catch((e) => {
        if (vivo && e instanceof ErroApi && e.status === 401) aoExpirar?.();
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, consulta]);

  // Arrastar: só na vertical, ao longo da borda direita. Toque simples continua abrindo a tela.
  const { height } = useWindowDimensions();
  const topoRef = useRef(42);
  const [topo, setTopo] = useState(42);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6,
      onPanResponderMove: (_, g) => {
        const novo = Math.min(84, Math.max(8, topoRef.current + (g.dy / Math.max(1, height)) * 100));
        topoRef.current = novo;
        setTopo(novo);
      },
    }),
  ).current;

  const visivel = mostrar && !planoAtivo && !aberto;

  return (
    <>
      {visivel ? (
        modo === "link" ? (
          <Pressable onPress={() => setAbertoInterno(true)} accessibilityRole="button" accessibilityLabel={rotulo} hitSlop={10} style={s.link}>
            <Text style={s.linkTexto}>{rotulo}</Text>
          </Pressable>
        ) : (
          <Pressable
            {...pan.panHandlers}
            onPress={() => setAbertoInterno(true)}
            style={[s.botao, { top: `${topo}%` }]}
            accessibilityRole="button"
            accessibilityLabel="Abrir assinatura (arraste para mover)"
          >
            <Text style={s.botaoTexto}>{rotulo}</Text>
          </Pressable>
        )
      ) : null}

      <Modal visible={aberto} animationType="slide" onRequestClose={fechar} transparent={false}>
        <View style={s.topo}>
          <Text style={s.topoTexto}>Conta e assinatura</Text>
          <Pressable onPress={fechar} style={s.fechar} accessibilityRole="button">
            <Text style={s.fecharTexto}>Fechar</Text>
          </Pressable>
        </View>
        <AssinaturaScreen token={token} email={email} aoEntrar={aoEntrar} aoExpirar={aoExpirar} aoFechar={fechar} />
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  botao: {
    // Borda direita, meio da tela (posição inicial): arrastável para não cobrir o que a pessoa está digitando.
    position: "absolute",
    right: 0,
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
