# F05 - API de parceiros: plano

> Executor: implementador da wave 3 em worktree própria, branch `feat/F05-api-parceiros`, a partir da `main`
> com F01, F02 e F03 mergeadas. Containers, `npm run up` e `npm run gates` rodam no kalevala (`ssh kalevala`),
> nunca no MacBook. Cada etapa segue Red, Green, Refactor: o teste da etapa falha antes do código e passa depois.

| # | Etapa | Entrega verificável | Teste |
|---|-------|---------------------|-------|
| 1 | Conferir interfaces reais na `main`: `loadConfig().partnerApiKey` (`PARTNER_API_KEY`), `buildApp()` sem parâmetros, esqueleto `src/partner/routes.ts` e como `buildApp` o chama, helpers de teste da F01, interpolação da chave no `docker-compose.yml`; `listPublicEvents` da F02; `purchaseTicket`, `getTicket` e `TicketView` da F03 | Divergências em relação a `spec.md` §4 registradas em "Decisões locais" da spec | Leitura do código; `tsc --noEmit` na `main` limpo |
| 2 | Criar worktree e branch `feat/F05-api-parceiros` | Branch criada a partir da `main` atual | `git log -1` igual ao topo da `main` |
| 3 | `src/partner/validation.ts` | `parsePurchaseBody` puro | `tests/partner/validation.test.ts` (tabela de §6.3.1) |
| 4 | `src/partner/serialize.ts` | `formatStartsAt`, `toPartnerEvent`, `toPartnerTicket` | `tests/partner/serialize.test.ts` (offset `-03:00`, chaves exatas) |
| 5 | `src/partner/auth.ts` e registro do hook `onRequest` dentro de `registerPartnerRoutes` (conteúdo de `src/partner/routes.ts`), na instância raiz recebida; `src/app.ts` não é editado | 401 em todo caminho sob `/api/partner` | `tests/partner/auth.test.ts` (três rotas, rota inexistente, 401 antes de JSON malformado, chave da config) |
| 6 | `GET /api/partner/events` no plugin `src/partner/routes.ts` | Listagem exata | `tests/partner/events.test.ts` |
| 7 | `POST /api/partner/events/{eventId}/purchases` com error handler 422 e mapeamento de erros da F03 | 202, 422, 404, 409 na ordem do brief | `tests/partner/purchases.test.ts` (matriz de ordem, nenhum ingresso em erro) |
| 8 | `GET /api/partner/tickets/{ticketId}` e not-found handler JSON | Consulta exata, 404 `ticket_not_found`, 404 `not_found` | `tests/partner/tickets.test.ts` |
| 9 | Teste do ciclo do gateway pela API (X12) | Pendente ocupa vaga, recusa devolve | `tests/partner/gateway.test.ts` |
| 10 | Teste de rajada HTTP real | 5x202 e 25x409 em 10 rodadas | `tests/partner/concurrency.test.ts` |
| 11 | Se necessário, ajustar `docker-compose.yml` para interpolar `${PARTNER_API_KEY:-catraca-partner-key-2026}` | `PARTNER_API_KEY=outra docker compose -p catraca up -d --wait app` troca a chave | Item F05-I24 de `contract.md` |
| 12 | Autoverificação no ambiente real: `npm run up` no kalevala e execução dos itens F05-I01 a F05-I24 de `contract.md` (o F05-I14 precisa da F04 integrada) | Saídas iguais às esperadas; nada é commitado como relatório (quem avalia é outro agente, D11) | Os próprios comandos do contrato |
| 13 | Rodar `npm run gates` | Código de saída 0; arquivos `tests/partner/*` listados como aprovados | Saída do comando |
| 14 | Abrir PR `feat(F05): API de parceiros com contrato fixo` para a `main` | PR com link para `features/F05-api-parceiros/contract.md` e lista das decisões locais | PR visível no GitHub |
