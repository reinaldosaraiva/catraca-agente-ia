# F02 - Eventos do organizador: plano

> Segue `features/F02-eventos/spec.md`. Branch `feat/F02-eventos` em worktree própria criada a partir da
> `main` com a F01 mergeada; roda em paralelo com a F03 (W2). Containers só no kalevala.

Regras de convivência com a F03 na mesma wave: não editar `src/app.ts`, `src/server.ts`, `src/jobs.ts`,
`src/db.ts`, `src/domain.ts`, `migrations/`, `tests/helpers/`, `AGENTS.md`, `project-state.json`. Se algo
compartilhado faltar, registrar no PR em vez de editar.

1. **Validação pura.** `src/events/validation.ts` (`validateEventInput`).
   - Teste: `tests/f02/validation.test.ts` vermelho primeiro, depois verde (tabela de mensagens, formatos de
     preço aceitos, data igual a agora rejeitada).

2. **Serviço de leitura.** `src/events/service.ts` com `getOwnedEvent`, `listOwnedEvents`,
   `listPublicEvents`, `getPublicEvent` (join com `event_stats`).
   - Teste: `tests/f02/public-events.test.ts` (rascunho e cancelado fora, publicado dentro, `availableSeats`
     igual a `event_stats.available` com tickets inseridos por `insertTicket`).

3. **Serviço de escrita sob lock.** `createEvent`, `updateEvent`, `publishEvent` com `withTx` + `lockEvent` +
   `getEventStats` (D7).
   - Teste: `tests/f02/capacity.test.ts` (abaixo da ocupação 409, igual aceito, acima aceito, cancelado
     bloqueado, preço não altera ingressos existentes) e `tests/f02/lock.test.ts` (bloqueio comprovado).

4. **Registro de extensão.** `src/events/manage-sections.ts` e `src/events/sections/index.ts` (só comentário).
   - Teste: parte unitária de `tests/f02/manage-sections.test.ts` (ordem, duplicados, reservados).

5. **Views.** `src/events/views.ts`: lista com `<li data-event-id>`, formulário de evento, página de gestão
   com `data-event-name`, `data-event-status`, `data-form="edit|publish"`, `data-error`.
   - Teste: snapshot textual mínimo dentro de `tests/f02/routes.test.ts` (marcadores presentes, valores
     escapados).

6. **Rotas.** Substituir `src/events/routes.ts` (esqueleto da F01) mantendo `registerOrgRoutes`; incluir o
   despachante `POST /org/events/:id/:action` e o `import './sections/index.js'`.
   - Teste: `tests/f02/routes.test.ts` (X01, criação, 422, edição com data passada, publicar, publicar de
     novo 409) e `tests/f02/isolation.test.ts` (organizador B recebe 404 sem dados em todas as rotas `/:id`).
   - Garantir que `tests/f01/access.test.ts` continua verde (a rota `/org/events` mudou de dono).

7. **Ação plugável de ponta a ponta.** Completar `tests/f02/manage-sections.test.ts` com uma ação `test-ping`
   registrada em teste: dono recebe 200 com o `flash` renderizado; outro organizador recebe 404 e o `handle`
   não é chamado.

8. **Ferramenta D14.** `src/tools/public-events.ts` (`--id` opcional, `startsAt` com `-03:00`).
   - Entrega no kalevala, com o produto no ar: `docker compose -p catraca exec -T app node dist/tools/public-events.js`
     imprime um array JSON.

9. **Ensaio do contrato.** Em clone limpo do branch no kalevala, `npm run up` e executar todos os itens de
   `features/F02-eventos/contract.md`; corrigir o que falhar.

10. **Rodar `npm run gates`** no kalevala: sai com 0, com `tests/f01` e `tests/f02` verdes.

11. **Abrir PR** `feat/F02-eventos` -> `main`, título `feat(F02): eventos do organizador`, corpo com F02-C01..C07,
    X01 e o commit avaliável. Conflitos com a F03 são resolvidos no merge, preservando o código das duas.
    A avaliação é feita por subagente novo (D11).
