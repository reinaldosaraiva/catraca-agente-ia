# F06 - Check-in e painel: plano

> Spec: `features/F06-checkin-painel/spec.md`. Contrato: `features/F06-checkin-painel/contract.md`.
> Branch própria em worktree (W3 paralela). Cada etapa termina com o teste indicado verde.

1. **Conferir interfaces na `main`.** Localizar e anotar as assinaturas reais de `event_stats`/`EventStats`/
   `getEventStats`, `withTx`, `lockEvent`, `page(opts: PageOptions)`/`esc`, `registerManageSection`/
   `registerManageAction` e o despachante `POST /org/events/:id/:action` da F02, `src/events/sections/index.ts`,
   `TicketView` e `findTicketByCode(eventId, code)` da F03 e `processDueTickets`.
   Entrega: nota curta no rascunho do PR com as diferenças em relação à seção 4 da spec.
   Verificação: `npm run gates` verde na branch recém-criada, antes de qualquer mudança.

2. **Formatação de receita.** Criar `formatCentsBRL` e `toPanel(stats: EventStats)` em `src/panel/panel.ts`.
   Teste: `tests/f06/format.test.ts` (casos da spec, sem U+00A0).

3. **Painel a partir de `EventStats`.** Nenhuma consulta própria: o painel usa o `EventStats` lido de `event_stats`
   (`getEventStats` da F01, entregue pela F02 em `ctx.stats`).
   Teste: `tests/f06/panel.test.ts`, cenário de compra pendente, confirmação e recusa comparando com a linha de
   `event_stats` (X05).

4. **Seção de painel.** Criar `src/panel/section.ts` com `renderPanelSection` e
   `registerManageSection({ id: 'panel', order: 20, render: ctx => renderPanelSection(ctx.stats) })` no nível do
   módulo; acrescentar `import '../../panel/section.js';` em `src/events/sections/index.ts`. Teste: em `tests/f06/routes.test.ts`, dono vê os seis `data-stat` com valores corretos.

5. **Serviço de check-in.** Criar `normalizeCode`, `CHECKIN_MESSAGES` e `checkIn({ eventId, code })` com
   `withTx` + `lockEvent` + consulta SQL própria `FOR UPDATE` por `(event_id, code)` + `UPDATE` condicional
   (RN01 a RN04; `findTicketByCode` não serve aqui porque não aceita transação nem trava a linha).
   Teste: `tests/f06/checkin.test.ts` (5 mensagens, ordem, normalização, código de outro evento, `ZZZZZZZZ`,
   evento cancelado via SQL, status inalterado).

6. **Concorrência do check-in.** Teste: `tests/f06/checkin-concurrency.test.ts` (20 simultâneos, 1 liberado,
   10 rodadas). Ajustar o serviço se falhar.

7. **Ação e seção de check-in.** Criar `src/checkin/section.ts` com, no nível do módulo,
   `registerManageAction({ name: 'checkin', handle })` (`handle` chama `checkIn` e devolve
   `{ kind: 'render', status: 200, flash: { checkin: { message } } }`) e
   `registerManageSection({ id: 'checkin', order: 10, render })` (formulário `code` e
   `<p data-checkin-result>` a partir de `ctx.flash.checkin`); acrescentar `import '../../checkin/section.js';`
   em `src/events/sections/index.ts`. Proteção, dono e 404 vêm do despachante da F02; nenhuma rota é registrada
   pela F06 e `src/app.ts` não é editado. Teste: `tests/f06/routes.test.ts` (POST do dono, 404 de B sem dados e sem marcar o ingresso,
   403 do participante, redirecionamento do visitante; X09, F06-C04).

8. **Receita com troca de preço.** Teste em `tests/f06/panel.test.ts`: duas compras a R$ 100,00, preço muda para
   R$ 150,00, terceira compra, todas confirmadas: `R$ 350,00` (X19). Estornado via SQL não entra na receita.

9. **Checagem estática do painel.** Confirmar que `src/panel/` não contém `count(`, `sum(` nem `FROM tickets`
   (RN05). Verificação: `grep -rniE 'count\(|sum\(|from +tickets' src/panel/` sem saída.

10. **Ensaio do contrato.** No kalevala, `npm run up` com o commit da branch (rebaseado na `main` que já contém a
    F05, pré-requisito do contrato) e rodar os itens de `contract.md` de ponta a ponta, incluindo F06-I20
    (rajada do passo 15 e painel de E4 e E5). Entrega: todos os
    resultados esperados observados. Isto não substitui a avaliação independente.

11. **Rodar `npm run gates`.** Entrega: código de saída 0, com os arquivos `tests/f06/*` listados na saída.

12. **Abrir PR** para a `main` com resumo, divergências de interface da etapa 1 e link para o contrato.
