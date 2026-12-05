# Contrato da API Mobile — NKway (contrato OFICIAL do site)

Base URL do app: `https://nkway.vercel.app` (em `app.json → extra.apiUrl`; o app só conhece a URL pública).
O app NUNCA fala direto com o banco — só com estas rotas. Todas as regras (total, troco, estoque,
numeração fiscal, esperados de caixa, permissões, bloqueio, duplicidade por `idFila`, preço e
cobrança da assinatura) ficam no servidor. Este documento descreve o que o site **publicado**
espera e devolve; os montadores/leitores do app estão em `src/contrato.ts`.

> O servidor Next que existe dentro deste repositório (`src/app/**`, `src/db`, `src/lib`) é um
> **protótipo local** com outro contrato. Ele **não** é o site oficial e não deve ser usado como
> referência para o app. Onde os dois divergirem, vale este documento.

Autenticação: `Authorization: Bearer <token>` (HMAC, validade 12 h, guardado no Keystore via
expo-secure-store). O tenant vem sempre do token, nunca da URL. Respostas com `Cache-Control: no-store`.

## Erros padrão
`{ "ok": false, "erro": "<mensagem em português>", "campo"?: "<campo>" }` com status
400 (regra de negócio/entrada), 401 (token ausente, inválido ou vencido → login), 403 (permissão
ou empresa bloqueada), 409 (preço mudou / caixa já aberto), 500 (genérico).
Camadores booleanos como `duplicada`, `diverge` e `pendenteHomologacao` **só vêm quando são `true`**;
ausente = `false`.

## Rotas públicas

### `GET /api/health` → `{ "ok": true }`
### `GET /api/versao` → `{ ok, commit, ambiente, precificacao: { vigente: { planoId, precoId, valor, descontoAnualPct } } }`

### `POST /api/mobile/entrar`
- req `{ email, senha }`
- 200 `{ ok, token, tokenType: "Bearer", expiresIn: 43200, usuario: { id, nome, email, papel, perfil, perfilRotulo, permissoes[] }, empresa: { id, nome, nomeFantasia, cnpj, uf, municipio, plano, regime, porte } }`
- 401 `{ ok:false, erro }` (e-mail/senha não conferem; usuário desativado)

### `POST /api/mobile/cadastro` — criar conta pelo app (E7)
- req `{ empresa (≥3), cnpj (CPF de 11 ou CNPJ de 14 dígitos, com DV), nome (≥2), email, senha (6–128), telefone (10 ou 11 dígitos, com DDD), uf (sigla), municipio?, porte?, regime? }`
  — `porte`/`regime`: `MEI`/`mei` (padrão), `ME`/`simples`, `ME`/`presumido`, `EPP`/`presumido`.
- **201** `{ ok, token, tokenType, expiresIn, usuario, empresa, acesso: { nivel, diasRestantes, mensagem, bloqueada, somenteLeitura, trialTerminaEm } }` — mesmo formato do entrar: o app entra direto.
- 400 `{ ok:false, erro, campo }` (entrada inválida; e-mail ou CPF/CNPJ já cadastrados).
- O documento vai no campo `cnpj` (o app manda nele os dígitos do CPF) e `empresa.cnpj` devolve o documento mascarado. A empresa guarda `fiscal.tipoPessoa` ("F" ou "J"), que o app não vê. Conta de pessoa física não emite NF-e/NFC-e: o emissor do site exige CNPJ válido.
- A conta nasce no plano `app`, em teste de 14 dias, **sem produtos**: cadastre-os no site com o mesmo login.

### `POST /api/mobile/entrar-web` — ponte de sessão para as páginas do site abertas no app
- O app abre as páginas do ERP (Produtos, Clientes, Caixa…) numa WebView em **modo anônimo** e, antes, envia um formulário com o token no **corpo** (nunca na URL): `{ token, para: "/produtos" }`.
- **303** para a página pedida, já com o cookie httpOnly do login do site (mesmo cookie do navegador) — sem digitar login de novo. **401** token ausente/inválido · **400** página fora da lista (`/`, `/produtos`, `/clientes`, `/pdv`, `/caixa`, `/estoque`, `/financeiro`, `/relatorios`, `/config`, `/usuarios`) · **405** em GET.
- Ao sair do app, nada fica: a WebView é anônima e o token é apagado do aparelho.

## Rotas autenticadas (Bearer)

### `GET /api/mobile/sessao`
- 200 `{ ok, usuario, empresa, permissoes[], bloqueada, somenteLeitura, acesso }` — `acesso.nivel`: `trial` · `carencia` (3 dias) · `leitura` (30 dias) · `bloqueado` · `ativo`.

### `GET /api/mobile/sync?cursor=<ISO>&full=1`
- Sem `cursor` ou com `full=1`: catálogo completo (produtos ativos). Com `cursor`: só os produtos ativos alterados depois dele.
- 200 `{ ok, produtos: [{ id, nome, sku, gtin, categoria, marca, unidade, preco, estoque, estoqueMin, pesavel, ativo, validade, localizacao, atualizadoEm }], clientes: [...], config, servidorEm, cursor, full }`
- `config` traz a configuração do PDV já sanitizada pelo site; `config.pixEstatico` é o "Pix copia e cola" da empresa (vazio = sem código). O app só mostra esse código na tela Cobrar → Pix e pode compartilhar; nunca monta código de Pix.
- `gtin` é o código de barras (leitor) e `sku` o código interno. Produto excluído/desativado no site só some do aparelho no sync completo (o app faz um a cada 24 h ou no "Sincronizar agora").

### `GET /api/mobile/resumo` (Home do app)
- 200 `{ ok, hoje: { vendas, total }, mes: { vendas, total }, ticketMedio, caixa: { aberto, numero?, terminal?, operador? }, servidorEm }` — só vendas **faturadas** da loja; dia e mês no fuso America/Sao_Paulo. `caixa` é a sessão do operador, **sem** valor esperado (o fechamento continua cego).
- 401 sem token · 403 empresa bloqueada.

### `POST /api/mobile/vendas` (permissão `pdv.vender` ou `dav.criar`)
- req `{ idFila, tipo: "sem_nota" | "dav" | "fiscal", itens: [{ produtoId, qtd, preco }], pagamentos: [{ forma, valor }], clienteId?, desconto?, frete? }`
  — o app do PDV manda `tipo: "sem_nota"`; `forma`: `dinheiro` · `pix` · `credito` · `debito` (o app pergunta crédito ou débito na hora de cobrar) · `boleto` · `prazo`.
  — **Troco:** em dinheiro, `valor` é o que o cliente **entregou** (tem de ser ≥ total); o servidor calcula e devolve o `troco`. Com `valor` igual ao total, não há troco.
- 200 `{ ok, duplicada?: true, venda: { id, numero, total, ... }, aviso? }` — mesmo `idFila` de novo devolve a venda existente com `duplicada: true` (nada é duplicado).
- 400 `{ ok:false, erro }` — "A venda está sem itens válidos", "Caixa fechado: abra o seu caixa antes de finalizar vendas", estoque insuficiente etc.
- Exige caixa aberto para o operador.

### `GET /api/mobile/caixa/estado`
- 200 `{ ok, sessao: null | { sessaoId, numero, terminal, operadorNome, estadoGaveta, bloquearVendaDinheiro }, operadores[], formas: [{ id, rotulo }], limiteDinheiroGaveta, podeHomologar, quebrasPendentes[] }` — **nunca** traz os valores esperados.

### `POST /api/mobile/caixa/abrir` (`caixa.abrir`)
- req `{ saldoInicial: "100,00", terminal?, operadorNome?, observacao?, idFila? }` (valores em texto)
- 200 `{ ok, id, numero, aviso }` · 409 já aberto

### `POST /api/mobile/caixa/movimentar` (`caixa.movimentar`)
- req `{ tipo: "suprimento" | "sangria", valor: "50,00", forma?, motivo, sessaoId?, idFila? }`

### `POST /api/mobile/caixa/fechar` (`caixa.fechar`) — **cego**
- req `{ valoresInformados: { dinheiro: "1.500,50", pix?: "0,00", credito?: "...", ... }, justificativa?, gerenteEmail?, gerenteSenha?, sessaoId?, idFila? }` — só o que a pessoa contou, por forma (forma ausente = 0,00).
- 200 `{ ok, sessaoId, numero, diverge?, pendenteHomologacao?, aviso }`
- 400 `{ ok:false, erro, requerHomologacao?: true }` quando há divergência e a justificativa tem menos de 10 caracteres: o app mostra a mensagem, a pessoa justifica e manda de novo (o turno fica aguardando o gerente na Auditoria de Caixa do site).

### `POST /api/mobile/caixa/homologar` (`caixa.homologar`) — req `{ quebraId, senha }`

## Assinatura pelo app (E7)

### `GET /api/mobile/assinatura`
- 200 `{ ok, plano: { id: "app", precoId, valor, descontoAnualPct }, acesso, assinatura?: { id, status, planoId, ciclo, valorCiclo, proximoVencimento, ... }, fatura?: { id, status, valor, vencimento, checkoutUrl, pixPayload, linhaDigitavel }, propostas: [...] }`

### `POST /api/mobile/assinatura` (`config.gerenciar` — só administrador)
- req `{ planoId: "app", precoId (o vigente do GET), ciclo: "mensal" | "anual", formaPagamento: "pix" | "boleto" | "cartao", cnpj?, razaoSocial?, emailCobranca? }` — sem os três últimos, o site usa os dados da empresa.
- 200 `{ ok, assinaturaId, faturaId, checkoutUrl?, statusFatura?, aviso?, precoId, valor }` — depois, o GET devolve a fatura com o Pix copia-e-cola, a linha do boleto e a página de pagamento **gerados pelo servidor**. O app nunca monta código de Pix.
- 400 plano/forma inválidos · 403 sem permissão · 409 o preço mudou (atualize a tela).

## O que o app não pode reimplementar
Preço final e troco, estoque, esperados e divergência de caixa, limite da gaveta, numeração e chave
fiscal, permissões, bloqueio da empresa, preço e cobrança da assinatura, código de Pix. O app mostra o
estado que o servidor devolve.

## Páginas do site abertas pelo app (WebView anônima)
`/produtos /clientes /pdv /caixa /estoque /financeiro /relatorios /config /usuarios` (as mesmas do site;
login e permissões são os do site). Agenda, loja e compras existem só no protótipo local, não no site.
