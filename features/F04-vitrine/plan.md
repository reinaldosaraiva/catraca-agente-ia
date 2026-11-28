# F04 - Vitrine e Meus ingressos: plano

> Executor: implementador da wave 3 em worktree própria, branch `feat/F04-vitrine`, a partir da `main` com F01,
> F02 e F03 mergeadas. Containers, `npm run up` e `npm run gates` rodam no kalevala (`ssh kalevala`), nunca no
> MacBook. Cada etapa segue Red, Green, Refactor: o teste da etapa falha antes do código e passa depois.

| # | Etapa | Entrega verificável | Teste |
|---|-------|---------------------|-------|
| 1 | Conferir interfaces reais na `main`: `requireRole`, `request.user`, `page(opts: PageOptions)`, `sendPage`, `esc`, `buildApp()` sem parâmetros, esqueleto `src/vitrine/routes.ts`, helpers de teste da F01; `listPublicEvents` da F02; `purchaseTicket`, `getTicket`, `listTicketsByUser` e `TicketView`/`UserTicketView` da F03 | Divergências em relação a `spec.md` §4 registradas em "Decisões locais" da spec | Leitura do código; `tsc --noEmit` na `main` limpo |
| 2 | Criar worktree e branch `feat/F04-vitrine` | Branch criada a partir da `main` atual | `git log -1` igual ao topo da `main` |
| 3 | `src/storefront/labels.ts` | `statusLabel` exaustivo | `tests/storefront/labels.test.ts` (cinco rótulos) |
| 4 | `src/storefront/format.ts` | `formatBRL`, `formatDateTime` em `America/Sao_Paulo` | Casos `10000 -> R$ 100,00`, `35000 -> R$ 350,00`, data com offset -03:00 |
| 5 | `src/storefront/views.ts` | Renders puros com os marcadores de spec §6 | `tests/storefront/views.test.ts` (marcadores, escape, bloco de compra por papel e esgotado) |
| 6 | Substituir o conteúdo de `src/vitrine/routes.ts` (export `registerVitrineRoutes` mantido) com a rota `GET /`; `src/app.ts` não é editado | Vitrine lista publicados | `tests/storefront/storefront.test.ts` (rascunho fora, publicado dentro, cancelado fora, com e sem sessão) |
| 7 | Rota `GET /events/:id` em `src/vitrine/routes.ts` | Página pública com bloco de compra correto e 404 sem dados | `tests/storefront/event-page.test.ts` |
| 8 | Rota `POST /events/:id/purchase` | 303, 422, 409, 404, redirecionamento do visitante, 403 do organizador | `tests/storefront/purchase.test.ts`, incluindo a corrida de lotação 1 |
| 9 | Rota `GET /me/tickets` | Tabela com `data-ticket`, `data-event`, `data-status`, `data-code` e rótulos | `tests/storefront/my-tickets.test.ts` (isolamento X03, rótulos, visitante) |
| 10 | Testes cross-feature | X11 e X18 cobertos | `tests/storefront/cross-channel.test.ts` |
| 11 | Autoverificação no ambiente real: `npm run up` no kalevala e execução dos itens F04-I01 a F04-I17 de `contract.md` (o F04-I18 precisa da F05 integrada) | Saídas iguais às esperadas; nada é commitado como relatório (quem avalia é outro agente, D11) | Os próprios comandos do contrato |
| 12 | Rodar `npm run gates` | Código de saída 0; arquivos `tests/storefront/*` listados como aprovados | Saída do comando |
| 13 | Abrir PR `feat(F04): vitrine, compra web e Meus ingressos` para a `main` | PR com link para `features/F04-vitrine/contract.md` e lista das decisões locais | PR visível no GitHub |
