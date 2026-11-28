# F03 - Motor de ingressos e gateway simulado: plano

> Segue `features/F03-ingressos/spec.md`. Branch `feat/F03-ingressos` em worktree própria criada a partir da
> `main` com a F01 mergeada; roda em paralelo com a F02 (W2). Containers só no kalevala.

Regras de convivência com a F02 na mesma wave: a única edição em arquivo existente é o acréscimo em
`src/jobs.ts`. Não editar `src/app.ts`, `src/server.ts`, `src/db.ts`, `src/domain.ts`, `src/events/*`,
`migrations/`, `tests/helpers/`, `AGENTS.md`, `project-state.json`. Faltou algo compartilhado: registrar no PR.

1. **Funções puras.** `src/tickets/card.ts`, `src/tickets/code.ts`, `src/tickets/gateway.ts`.
   - Teste: `tests/f03/card.test.ts`, `tests/f03/code.test.ts`, `tests/f03/gateway.test.ts` (vermelho, depois
     verde), incluindo a margem de 500 ms e a escala.

2. **Tipos e consultas.** `src/tickets/types.ts`; em `src/tickets/service.ts`: `toTicketView`, `getTicket`,
   `listTicketsByUser`, `findTicketByCode`.
   - Teste: `tests/f03/queries.test.ts` com ingressos criados por `insertTicket` (factory da F01).

3. **Compra sob lock.** `purchaseTicket` na ordem da spec §5 (validação, `decideGateway`, `withTx`,
   `lockEvent`, `getEventStats`, `INSERT ... ON CONFLICT DO NOTHING` com repetição).
   - Teste: `tests/f03/purchase.test.ts` (X02, retorno imediato, preço congelado, cada erro sem criar linha,
     ordem dos erros, `card_last4`).

4. **Prova de concorrência.** `tests/f03/concurrency.test.ts`: 10 rodadas x 30 compras simultâneas em eventos
   novos de lotação 5, pool próprio `max = 30`, mais a variante com pendentes pré-existentes.
   - Rodar o arquivo 3 vezes seguidas nos gates locais do kalevala antes de seguir; qualquer rodada
     diferente de 5/25 bloqueia a etapa.

5. **Worker.** `src/tickets/worker.ts` (`processDueTickets`, `startGatewayWorker`) com o `UPDATE` literal de D8.
   - Teste: `tests/f03/worker.test.ts` (resoluções, vaga devolvida na recusa, `cancelled`/`refunded`
     intocados, idempotência, worker real com escala 0.02, `stop()`).

6. **Registro do job.** Acrescentar o worker em `src/jobs.ts`.
   - Entrega no kalevala: `npm run up`, depois uma compra com `purchase.js` (etapa 7) e o ingresso fica
     `confirmed` em até 5 s (`ticket.js`).

7. **Ferramentas D14.** `src/tools/make-event.ts`, `purchase.ts`, `ticket.ts`, `user-tickets.ts`,
   `find-ticket.ts`, `burst.ts` (spec §8), todas sobre `runTool`.
   - Entrega no kalevala: `docker compose -p catraca exec -T app node dist/tools/burst.js --rounds 10`
     imprime 10 linhas com `"exact":true` e o resumo `"allExact":true`, exit 0. Repetir 3 vezes.

8. **Temporização real.** No kalevala com o produto no ar (escala 1), executar os itens F03-I03 e F03-I04
   do contrato e conferir as janelas 2-5 s e 30-40 s por `resolved_at - created_at`.

9. **Ensaio do contrato.** Em clone limpo do branch no kalevala, `npm run up` e executar todos os itens de
   `features/F03-ingressos/contract.md`; corrigir o que falhar.

10. **Rodar `npm run gates`** no kalevala: sai com 0, com `tests/f01` e `tests/f03` verdes.

11. **Abrir PR** `feat/F03-ingressos` -> `main`, título `feat(F03): motor de ingressos e gateway simulado`,
    corpo com F03-C01..C09, X02 e o commit avaliável. Conflitos com a F02 são resolvidos no merge,
    preservando o código das duas. A avaliação é feita por subagente novo (D11).
