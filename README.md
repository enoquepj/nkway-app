# NKway — App Android (Etapa 4 · Fase 2)

Esqueleto mínimo do app React Native/Expo (SDK 58). Ele fala **só** com a API pública `https://nkway.vercel.app`. O app nunca conecta direto no banco e não guarda certificado A1, CSC, senha do banco ou qualquer segredo.

## O que já faz
- **Login:** `POST /api/mobile/entrar` com `{ email, senha }`. O token (12h) fica no Keystore do Android (`expo-secure-store`).
- **Sessão:** `GET /api/mobile/sessao` com `Authorization: Bearer`. Um 401 apaga o token e volta ao login.
- **Catálogo offline:** `GET /api/mobile/sync`. Faz delta por `?cursor=` e um full a cada 24h, ou quando não há cursor, com cache em SQLite (`expo-sqlite`). Puxar a lista para baixo sincroniza.
- **PDV simples:** tocar no produto adiciona ao carrinho; segurar remove 1. **Cobrar** abre três botões: Dinheiro, Cartão e Pix.
- **Venda com fila (`idFila`):** cada venda recebe um UUID criado uma única vez e fica salva no SQLite. É enviada para `POST /api/mobile/vendas` na hora ou quando a internet voltar: ao abrir o app, a cada 60s ou ao puxar a lista. O reenvio usa o mesmo `idFila`; uma resposta 409 conta como já registrada. Vendas recusadas pela regra do servidor aparecem como "recusada", e o app não tenta reenviá-las sozinho.
- **Caixa:** mostra aberto/fechado via `GET /api/mobile/caixa/estado`. Abrir, fechar (cego), suprimento e sangria continuam no NKway web.
- **Sair:** fica bloqueado enquanto houver venda não enviada. Ao sair, apaga o token e o catálogo.

Total, troco, estoque, numeração fiscal e permissões: **só o servidor calcula**. O valor no app é apenas uma estimativa.

Regras de caixa, numeração fiscal, estoque, troco, gaveta, permissões e bloqueio ficam **no servidor**, nunca no app.

## Pendente de conferência
Os nomes dos campos da resposta de `entrar` e `sync` foram lidos de forma tolerante (`token`, `produtos`/`itens`, `cursor`/`proximoCursor`, `removidos`). O corpo da venda é montado em uma única função, `montarCorpo`, em `src/fila.ts`: `{ idFila, criadaEm, itens: [{ produtoId, quantidade }], pagamentos: [{ forma }] }`. Confira tudo com `APP_ANDROID_ETAPA4.md` §3 do repositório oficial.

## Testar no celular (prompt de comando, na pasta do projeto)
1. `npm install`
2. `npx expo start`
3. No Android, instale o app **Expo Go** e leia o QR code.

## Próximos passos
Venda pela fila (`idFila`) usando as rotas mobile existentes → PDV simplificado para celular → build de teste (EAS) → TWA/Play com `assetlinks.json` usando a impressão digital SHA-256 real da assinatura.
