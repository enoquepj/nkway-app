# NKway

PDV e gestão de loja — Next.js (App Router) + PostgreSQL (Drizzle) no servidor
oficial (Vercel: `nkway.vercel.app`) + app Android (React Native/Expo, repo
privado separado `nkway-app`).

## Arquitetura

```
Celular (app) → HTTPS → /api/mobile/* (este repo, Vercel) → PostgreSQL (Drizzle)
```

O app só conhece a URL pública. Banco, `DATABASE_URL`, segredos e tokens ficam
somente no servidor. Regras de negócio (total, troco, estoque, numeração
fiscal, permissões, bloqueio, duplicidade por `idFila`) rodam no servidor.

## Rodando local

```bash
npm install
npx drizzle-kit push        # cria as tabelas nk_*
npm run dev
curl -X POST http://localhost:3000/api/seed   # dados de exemplo (idempotente)
```

Usuários iniciais: `admin@nkway.app / nkway123` (acesso total) e
`vendedor@nkway.app / 123456` (só `vendas`).

## Endpoints

- `GET /api/health` → `{"ok":true}`
- `GET /api/versao` → SHA do deploy
- `POST /api/seed` → seed idempotente
- Mobile (Bearer HMAC 12h): `POST /api/mobile/entrar`, `GET /api/mobile/sessao`,
  `GET /api/mobile/sync?cursor=`, `POST /api/mobile/vendas`,
  `GET /api/mobile/caixa/estado`, `POST /api/mobile/caixa/abrir`,
  `POST /api/mobile/caixa/fechar` (cego), `GET /api/mobile/resumo` (Etapa 5)
- **Etapa 6 (agenda, loja, compras):**
  `GET/POST /api/mobile/agenda`, `POST /api/mobile/agenda/status`,
  `GET /api/mobile/loja/produtos` (público), `GET/POST /api/mobile/loja/pedidos`,
  `POST /api/mobile/loja/pedidos/status`, `GET/POST /api/mobile/compras`,
  `POST /api/mobile/compras/receber`
- `sync` agora inclui `fornecedores` no delta.

Contrato completo com os nomes exatos dos campos: [`docs/CONTRATO_API_MOBILE.md`](docs/CONTRATO_API_MOBILE.md).

## Páginas web

`/` painel · `/pdv` · `/caixa` · `/agenda` · `/loja` (vitrine pública) ·
`/loja/pedidos` · `/compras` · `/fornecedores` · `/estoque` · `/financeiro` ·
`/relatorios` · `/produtos` · `/clientes` · `/usuarios` · `/config`

## Variáveis de ambiente

- `DATABASE_URL` — conexão Postgres (só servidor)
- `MOBILE_TOKEN_SECRET` — segredo HMAC dos tokens mobile (só servidor; obrigatório em produção)
- `SEED_KEY` — chave do header `x-seed-key` para `POST /api/seed` em produção
- `NKWAY_EMPRESA_NOME` — nome exibido no app (opcional)

## Etapa 5 (finalização do app Android)

O app nativo vive no repo privado `nkway-app` (NÃO ligado à Vercel). Etapas no
celular: conta Expo → `npx eas-cli build -p android --profile preview` (APK de
teste) → Play Console (US$ 25) → `npx eas-cli build -p android --profile
production` (.aab) → trilha interna → produção. Pacote definitivo:
`br.com.nkway.app`. Novas versões = novo build + envio à Play Store.
Nunca versionar keystore/senhas; a assinatura fica gerenciada pela Expo/Google.
