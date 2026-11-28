# F07 - Cancelamento de evento: plano

> Spec: `features/F07-cancelamento/spec.md`. Contrato: `features/F07-cancelamento/contract.md`.
> Branch própria a partir da `main` com F01..F06 mergeadas (W4). Cada etapa termina com o teste indicado verde.

1. **Conferir interfaces na `main`.** Anotar as assinaturas reais de `withTx`, `lockEvent`, `requireRole`,
   `registerManageSection`/`registerManageAction` e o despachante `POST /org/events/:id/:action` da F02,
   `src/events/sections/index.ts`, o 409 de `edit`/`publish` em cancelado e a omissão dos formulários na página
   da F02 (§5.1), coluna `events.cancelled_at` (F01 §4), `purchaseTicket` e `TicketView`, worker e
   `processDueTickets` (F03), seções `checkin` e `panel` (F06), e confirmar que o `UPDATE` do worker tem
   `AND status = 'pending'`. Entrega: nota no rascunho do PR com divergências.
   Verificação: `npm run gates` verde na branch recém-criada.

2. **Serviço de cancelamento.** Criar `cancelEvent` com `withTx` + `lockEvent` + verificação de dono e de status +
   os dois `UPDATE` de D9, com `cancelled_at = now()` no evento (F07-RN01 a RN03).
   Teste: `tests/f07/cancel.test.ts`.

3. **Gateway tardio.** Teste: `tests/f07/cancel-late-gateway.test.ts` (0003 e 0004 cancelados antes da resposta,
   worker roda depois, status intacto). Se falhar, corrigir o `UPDATE` condicional do worker e registrar no PR.

4. **Concorrência.** Teste: `tests/f07/cancel-concurrency.test.ts` (20 rodadas, 30 compras simultâneas com
   cancelamento no meio, zero `pending`/`confirmed`).

5. **Ação e seção de cancelar.** Criar `src/cancel/section.ts` com, no nível do módulo,
   `registerManageAction({ name: 'cancel', handle })` (`redirect` no sucesso; `render` 409 com
   `flash.cancel.error` em `not_published`) e `registerManageSection({ id: 'cancel', order: 200, render })`
   (formulário só para `published`, `data-event-cancelled` para `cancelled`); acrescentar
   `import '../../cancel/section.js';` em `src/events/sections/index.ts`. O 404 de dono, o 403 e o redirecionamento
   vêm do despachante da F02; nenhuma rota é registrada pela F07 e `src/app.ts` não é editado.
   Teste: parte de rota de `tests/f07/cancel-routes.test.ts`.

6. **Irreversibilidade (só verificação).** Sem alterar a F02: confirmar por teste que `edit` e `publish` em
   cancelado respondem 409 sem escrita e que a página do cancelado não tem formulários de edição, publicação e
   cancelamento e tem `data-event-cancelled`. Divergência da F02 vira pendência em "Decisões locais" (DL10),
   tratada dentro de `src/cancel/`. Teste: restante de `tests/f07/cancel-routes.test.ts` (X10, F07-C04).

7. **Efeitos nas outras features.** Teste: `tests/f07/cancel-cross.test.ts` (vitrine, API de parceiros, compra
   web, `/me/tickets` com `estornado`, check-in `Evento cancelado`, painel zerado com Estornados correto).
   Corrigir qualquer divergência em F03 a F06 com teste e registrar no PR; divergência da F02 segue DL10.

8. **Ensaio do contrato.** No kalevala, `npm run up` com o commit da branch e rodar os itens de `contract.md` de
   ponta a ponta, incluindo os passos 12 a 14 do Fluxo do avaliador com os tempos reais do gateway e o passo 10
   pelo canal web (F07-I15). Isto não
   substitui a avaliação independente.

9. **Rodar `npm run gates`.** Entrega: código de saída 0, com os arquivos `tests/f07/*` listados na saída.

10. **Abrir PR** para a `main` com resumo, divergências de interface, achados de integração corrigidos e link para
    o contrato.
