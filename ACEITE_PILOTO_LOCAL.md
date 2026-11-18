# NKway — aceite do piloto Android (Etapa 4 · Fase 1)

**Status: publicação confirmada; aceite no Android físico pendente. Fase 2 não iniciada.**

Este workspace tem apenas um template Next.js e um painel auxiliar. Ele não contém o checkout oficial do NKway; não deve ser publicado no lugar dele. Nenhuma mudança foi feita na produção, nas conexões, nas tabelas ou nos contratos mobile.

## Publicação conferida em leitura

1. `/api/health`: HTTP 200, `{"ok":true}`.
2. Depois do health, `/api/versao`: HTTP 200, SHA `37e37d0dd772e5ffac2da060231b8a834e20fe63`, identificado como produção da Vercel. Não é a base `7e8c148`.
3. `/instalar-app`, `/manifest.webmanifest`, `/icons/icon.png` e `/icons/icon-maskable.png`: HTTP 200. Isso não comprova a instalação nem o funcionamento offline.

Se o health falhar, não prossiga: consulte os Runtime Logs da Vercel, sem mexer na conexão ou no banco. Se aparecer `7e8c148`, aguarde a publicação; se aparecer outro SHA, identifique o deploy antes de usar o roteiro.

## Único próximo passo: testar no Android

Abra `/instalar-app` no Chrome do Android. Adicione à tela de início e abra pelo ícone; confira que não aparece a barra de endereço. Com uma conta de teste autorizada, verifique uma venda com internet e outra sem internet. Depois de reconectar, verifique no fluxo web que a venda sem internet não duplicou para o mesmo `idFila`. Registre suprimento e sangria antes de verificar o fechamento cego, no fluxo web existente.

O painel opcional em `/aceite-piloto` mostra o estado da publicação e guarda somente as marcações do roteiro no navegador. Marque só resultados observados. O resumo para baixar não inclui credenciais, identificadores de vendas ou valores de caixa. Nenhuma marcação é enviada à produção.

O React Native/Expo fica para depois do aceite, em `nkway-app` separado. TWA/Play segue sem alteração: a impressão digital não está disponível neste workspace e deve vir da assinatura real do build.

## Limites deste workspace

Os originais `VERCEL_SUPABASE.md`, `CONTEXTO_ARENA.md`, `MEMORANDO.md`, `APP_ANDROID_VENDAS.md`, `APP_ANDROID_ETAPA4.md`, `CONTINUAR_NKWAY.txt` e `CONTINUAR_ETAPA4.txt` não estão presentes. Este registro não os substitui. `scripts/smoke.sh` e `scripts/acoes.sh` também estão ausentes; os testes locais do painel não equivalem à suíte oficial do NKway.

Validação do painel: lint, geração de tipos, TypeScript, build e health do preview passaram. Os 12 testes da conferência e do registro local passaram. No Chromium com largura de celular, foram verificados o salvamento das marcações, o download e o bloqueio do roteiro em caso de falha de health ou versão anterior. Esses testes não instalam o app nem registram vendas; não são o aceite no Android.

No checkout oficial, após o aceite e a validação, use o GitHub Desktop: **marcar** só os arquivos revisados → **Commit to main** → **Push origin**. Deixe `package.json`, o lockfile e `.env` desmarcados. No deploy, confira primeiro o health e só depois compare `/api/versao` com o SHA publicado.
