# nkway-app — Etapa 4 / Fase 2 (esqueleto mínimo)

App Android (React Native + Expo) do NKWAY. **Repositório SEPARADO** do site.
O app **não** acessa banco, não guarda A1/CSC/segredos e **não** decide regra de negócio
(esperados de caixa, numeração fiscal, estoque, troco, gaveta, permissões, bloqueio ficam no servidor).

## O que já está pronto
- Login `POST /api/mobile/entrar` → token Bearer HMAC 12h guardado no **Keystore** (`expo-secure-store`).
- Cliente HTTP único (`src/api/cliente.ts`) com `Authorization: Bearer`, tratamento de `401` (limpa token e volta ao login) e de "sem internet".
- `GET /api/mobile/sessao` na abertura (usuário, empresa, permissões, `bloqueada`, `somenteLeitura`).
- Cache **SQLite** do catálogo (`src/db/catalogo.ts`) alimentado por `GET /api/mobile/sync`:
  - delta: `?cursor=<ISO salvo>`; completo: `?full=1` (na 1ª vez e a cada 24 h).
- Tela inicial com contagem do cache, cursor, botões de sincronizar e busca local por nome/SKU/GTIN.

## Como rodar (prompt de comando)
1. Copie esta pasta para um repositório novo chamado `nkway-app` (fora do repo do site).
2. `npm install`
3. `npx expo start` → abra no Expo Go ou `npx expo run:android`.
4. Entre com um usuário do NKWAY (ex.: demo@nkway.com.br / nkway123 no ambiente de demonstração).

A URL do servidor fica em `app.json` → `expo.extra.apiBase` (padrão `https://nkway.vercel.app`).

## Próximos passos (um por vez)
1. Fila local de vendas (SQLite) com `idFila` gerado no aparelho e envio para `POST /api/mobile/vendas` (sem duplicar).
2. Caixa: abrir / suprimento / sangria / fechamento cego pelas rotas `/api/mobile/caixa/*`.
3. Leitor de código de barras (expo-camera) na busca.
4. Build assinado com EAS (`eas build -p android --profile producao`). A impressão digital SHA-256 do
   certificado sai do build (`eas credentials`) e só então vai para `/.well-known/assetlinks.json` no site. **Nunca inventar nem versionar a chave.**

## Proibido neste repo
- `@supabase/supabase-js`, `DATABASE_URL`, qualquer senha/segredo, A1, CSC, `.env` versionado, keystore versionado.
