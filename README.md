# NKway — App Android (Etapa 4 · Fase 2)

Esqueleto mínimo do app React Native/Expo (SDK 58). Ele fala **só** com a API pública `https://nkway.vercel.app`. O app nunca conecta direto no banco e não guarda certificado A1, CSC, senha do banco ou qualquer segredo.

## O que já faz
- **Acesso por usuário (multiusuário no mesmo celular):** o login é pedido sempre que o app abre e depois de 10 min em segundo plano. O último e-mail fica preenchido. O login exige internet; as vendas já salvas não se perdem.
- **Menu por permissão:** se a sessão trouxer `permissoes`/`acessos` (lista ou objeto com `true`), o app esconde os menus e botões sem acesso. Perfil admin/gerente ou sessão sem lista = mostra tudo. O servidor bloqueia de qualquer forma.
- **Venda pertence a quem vendeu:** cada venda da fila guarda o e-mail do usuário e só é enviada com o token dele. Vendas de outro usuário esperam ele entrar. Trocar de usuário da mesma empresa mantém o catálogo; outra empresa apaga.
- **Páginas web em modo anônimo:** o login web não fica salvo no app, para o próximo funcionário não herdar o acesso.
- **Tela principal (estilo painel):** barra superior com logo, menu ☰ e empresa/usuário (tocar = sair). Cartão com abas **Vendas / Financeiro / Estoque** e botão verde **Nova Venda**, que abre o PDV do celular.
- **Menu lateral ☰:** Home · Catálogo (Produtos) · Vendas (Nova venda no PDV celular, PDV completo web, Clientes) · Estoque · Financeiro (Caixa, Financeiro) · Relatórios · Configurações (Configurações, Usuários). Os itens web abrem a página do NKway dentro do app (WebView), só no domínio do NKway. Na primeira vez, é preciso entrar com o mesmo e-mail e senha. Agenda, Loja e Compras ainda não existem no NKway web.
- **Botão voltar do Android:** fecha o menu, volta a página web e depois retorna à Home.
- **Login:** `POST /api/mobile/entrar` com `{ email, senha }`. O token (12h) fica no Keystore do Android (`expo-secure-store`).
- **Sessão:** `GET /api/mobile/sessao` com `Authorization: Bearer`. Um 401 apaga o token e volta ao login.
- **Catálogo offline:** `GET /api/mobile/sync`. Faz delta por `?cursor=` e um full a cada 24h, ou quando não há cursor, com cache em SQLite (`expo-sqlite`). Puxar a lista para baixo sincroniza.
- **PDV simples:** tocar no produto adiciona ao carrinho; segurar remove 1. **Cobrar** abre três botões: Dinheiro, Cartão e Pix.
- **Venda com fila (`idFila`):** cada venda recebe um UUID criado uma única vez e fica salva no SQLite. É enviada para `POST /api/mobile/vendas` na hora ou quando a internet voltar: ao abrir o app, a cada 60s ou ao puxar a lista. O reenvio usa o mesmo `idFila`; uma resposta 409 conta como já registrada. Vendas recusadas pela regra do servidor aparecem como "recusada", e o app não tenta reenviá-las sozinho.
- **Caixa:** mostra aberto/fechado via `GET /api/mobile/caixa/estado`. Pelo menu ☰, abre o caixa com o fundo de troco (`POST caixa/abrir`) e faz o fechamento cego, enviando só o valor contado (`POST caixa/fechar`); o esperado nunca aparece. Suprimento e sangria continuam no NKway web.
- **Leitor de código de barras:** botão 📷 ao lado da busca (expo-camera); cada leitura adiciona 1 unidade do produto do catálogo salvo.
- **Diagnóstico (menu ☰):** mostra o status HTTP e só os NOMES dos campos de `sessao`, `caixa/estado` e `sync`, sem valores, token ou dados pessoais. Serve para ajustar o formato das respostas.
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
