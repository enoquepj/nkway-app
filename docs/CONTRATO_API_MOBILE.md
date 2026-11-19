# Contrato da API Mobile — NKway (Etapa 5)

Base URL do app: `https://nkway.vercel.app` (definida em `app.json → extra.apiUrl` do app).
O app NUNCA fala direto com o banco — só com estas rotas. Todas as regras
(total, troco, estoque, numeração fiscal, permissões, bloqueio, duplicidade por
`idFila`) ficam no servidor.

Autenticação: `Authorization: Bearer <token>` (HMAC-SHA256, validade 12h,
guardado no Keystore via expo-secure-store). O bloqueio do usuário é sempre
revalidado no servidor em cada chamada.

## Rotas

### `GET /api/health`
→ `{"ok": true}`

### `GET /api/versao`
→ `{"ok": true, "sha": "<commit de produção>", "ambiente": "production"}`

### `POST /api/seed` (idempotente; em produção exige header `x-seed-key`)
Cria admin@nkway.app / nkway123, vendedor@nkway.app / 123456, produtos e
clientes de exemplo.

### `POST /api/mobile/entrar`
- req: `{ "email": string, "senha": string }`
- 200: `{ ok, token, expiraEm, usuario: { id, nome, email, permissoes[] }, empresa: { nome } }`
- 401 `credenciais_invalidas` · 423 `usuario_bloqueado`

### `GET /api/mobile/sessao`
- 200: `{ ok, serverAgora, usuario: { id, nome, email, permissoes[] }, empresa: { nome } }`

### `GET /api/mobile/sync?cursor=<ISO>`
- Sem cursor (ou cursor com mais de 24h): carga completa.
- 200: `{ ok, serverAgora, cursorNovo, completo: bool,
  produtos: [{ id, codigoBarras, nome, preco, estoque, ativo, atualizadoEm }],
  clientes: [{ id, nome, telefone, email, ativo, atualizadoEm }] }`

### `POST /api/mobile/vendas` (permissão `vendas`)
- req: `{ idFila, clienteId?, itens: [{ produtoId, quantidade }],
  pagamento: { metodo: "dinheiro"|"cartao"|"pix"|"misto", recebido? }, observacao? }`
- O **total é recalculado no servidor** pelo preço do banco; o estoque é
  baixado e conferido aqui.
- 200: `{ ok, duplicada: bool, venda: { id, idFila, numero, total, pagamento, criadoEm } }`
  (`duplicada=true` = mesmo `idFila` já processado antes → devolve a venda existente)
- 409 `estoque_insuficiente` / `produto_inativo` · 400 `itens_vazios` etc.

### `GET /api/mobile/caixa/estado`
- 200: `{ ok, aberto: bool, caixa?: { id, abertoEm, fundoTroco, esperado,
  vendasQuantidade, vendasTotal, suprimentos, sangrias } }`

### `POST /api/mobile/caixa/abrir` (permissão `caixa`)
- req: `{ fundoTroco }` → 200 `{ ok, aberto: true, caixa: {...} }` · 409 `caixa_ja_aberto`

### `POST /api/mobile/caixa/fechar` (permissão `caixa`) — **cego**
- req: `{ valorContado }` (só isso; o esperado é calculado no servidor)
- 200: `{ ok, caixa: { id, usuarioId, abertoEm, fechadoEm, fundoTroco,
  esperado, contado, diferenca } }` · 409 `caixa_nao_aberto`

### `GET /api/mobile/resumo` (NOVA — pendência 5b da Etapa 5; totais da Home)
- 200: `{ ok, serverAgora,
  hoje: { quantidade, total, ticketMedio },
  mes:  { quantidade, total, ticketMedio },
  caixaAberto: bool }`

## Erros padrão
`{ ok: false, erro: "<codigo>" }` com status 400/401/403/409/423/500.

## Permissões
`vendas`, `caixa`, `estoque`, `financeiro`, `relatorios`, `produtos`,
`clientes`, `usuarios`, `config`, `agenda`, `loja`, `compras`, `fornecedores`.
Lista vazia = administrador (tudo).
O menu do app filtra por `usuario.permissoes`; o servidor bloqueia igual.

## Páginas web (abertas no app em WebView anônima)
`/produtos /clientes /pdv /caixa /estoque /financeiro /relatorios /config /usuarios
/agenda /loja /loja/pedidos /compras /fornecedores`
