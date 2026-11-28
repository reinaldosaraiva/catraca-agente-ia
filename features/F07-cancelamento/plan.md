# F07 - Cancelamento de evento: plano

> Spec: `features/F07-cancelamento/spec.md`. Contrato: `features/F07-cancelamento/contract.md`.
> Branch própria a partir da `main` com F01..F06 mergeadas (W4). Cada etapa termina com o teste indicado verde.

1. **Conferir interfaces na `main`.** Anotar as assinaturas reais de `withTx`, `lockEvent`, `requireRole`,
   `getOwnedEvent`, ponto de extensão da página de gestão, serviços de `edit`/`publish` da F02, `purchaseTicket`,
   worker e tick do gateway (F03), `checkIn` e painel (F06), e confirmar que o `UPDATE` do worker tem
   `AND status = 'pending'`. Entrega: nota no rascunho do PR com divergências.
   Verificação: `npm run gates` verde na branch recém-criada.

2. **Serviço de cancelamento.** Criar `cancelEvent` com `withTx` + `lockEvent` + verificação de dono e de status +
   os dois `UPDATE` de D9 (F07-RN01 a RN03).
   Teste: `tests/f07/cancel.test.ts`.

3. **Gateway tardio.** Teste: `tests/f07/cancel-late-gateway.test.ts` (0003 e 0004 cancelados antes da resposta,
   worker roda depois, status intacto). Se falhar, corrigir o `UPDATE` condicional do worker e registrar no PR.

4. **Concorrência.** Teste: `tests/f07/cancel-concurrency.test.ts` (20 rodadas, 30 compras simultâneas com
   cancelamento no meio, zero `pending`/`confirmed`).

5. **Rota e seção de cancelar.** Criar `POST /org/events/:id/cancel` (303, 409, 404, 403, redirecionamento) e a
   seção com o formulário só para `published`, plugada no ponto de extensão da página de gestão.
   Teste: parte de rota de `tests/f07/cancel-routes.test.ts`.

6. **Irreversibilidade.** Guarda de status `cancelled` nos serviços de `edit` e `publish` da F02 (409, sem escrita)
   e página de gestão do cancelado sem formulários de edição, publicação e cancelamento, com
   `data-event-cancelled`. Teste: restante de `tests/f07/cancel-routes.test.ts` (X10, F07-C04).

7. **Efeitos nas outras features.** Teste: `tests/f07/cancel-cross.test.ts` (vitrine, API de parceiros, compra
   web, `/me/tickets` com `estornado`, check-in `Evento cancelado`, painel zerado com Estornados correto).
   Corrigir na feature dona qualquer divergência encontrada, com teste, e registrar no PR.

8. **Ensaio do contrato.** No kalevala, `npm run up` com o commit da branch e rodar os itens de `contract.md` de
   ponta a ponta, incluindo os passos 12 a 14 do Fluxo do avaliador com os tempos reais do gateway. Isto não
   substitui a avaliação independente.

9. **Rodar `npm run gates`.** Entrega: código de saída 0, com os arquivos `tests/f07/*` listados na saída.

10. **Abrir PR** para a `main` com resumo, divergências de interface, achados de integração corrigidos e link para
    o contrato.
