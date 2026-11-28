# F06 - Check-in e painel: plano

> Spec: `features/F06-checkin-painel/spec.md`. Contrato: `features/F06-checkin-painel/contract.md`.
> Branch própria em worktree (W3 paralela). Cada etapa termina com o teste indicado verde.

1. **Conferir interfaces na `main`.** Localizar e anotar as assinaturas reais de `event_stats` (nomes das
   colunas), `withTx`, `lockEvent`, `requireRole`, `page`/`esc`, `getOwnedEvent`, o ponto de extensão de seções
   da página de gestão e a consulta de ingresso por código da F03 (e o tick do worker, se exportado).
   Entrega: nota curta no rascunho do PR com as diferenças em relação à seção 4 da spec.
   Verificação: `npm run gates` verde na branch recém-criada, antes de qualquer mudança.

2. **Formatação de receita.** Criar `formatCentsBRL` em `src/panel/panel.ts`.
   Teste: `tests/f06/format.test.ts` (casos da spec, sem U+00A0).

3. **Leitura do painel.** Criar `getEventPanel(eventId)` com um único `SELECT` em `event_stats`.
   Teste: `tests/f06/panel.test.ts`, cenário de compra pendente, confirmação e recusa comparando com a linha de
   `event_stats` (X05).

4. **Seção de painel.** Criar `renderPanelSection` com a marcação da spec e plugar no ponto de extensão da
   página de gestão. Teste: em `tests/f06/routes.test.ts`, dono vê os seis `data-stat` com valores corretos.

5. **Serviço de check-in.** Criar `normalizeCode`, `CHECKIN_MESSAGES` e `checkIn({ eventId, code })` com
   `withTx` + `lockEvent` + leitura `FOR UPDATE` + `UPDATE` condicional (RN01 a RN04).
   Teste: `tests/f06/checkin.test.ts` (5 mensagens, ordem, normalização, código de outro evento, `ZZZZZZZZ`,
   evento cancelado via SQL, status inalterado).

6. **Concorrência do check-in.** Teste: `tests/f06/checkin-concurrency.test.ts` (20 simultâneos, 1 liberado,
   10 rodadas). Ajustar o serviço se falhar.

7. **Rota e seção de check-in.** Criar `POST /org/events/:id/checkin` com `requireRole('organizer')` e
   `getOwnedEvent`, resposta 200 com a página de gestão e `<p data-checkin-result>`; seção com formulário
   `code`. Teste: `tests/f06/routes.test.ts` (POST do dono, 404 de B sem dados e sem marcar o ingresso,
   403 do participante, redirecionamento do visitante; X09, F06-C04).

8. **Receita com troca de preço.** Teste em `tests/f06/panel.test.ts`: duas compras a R$ 100,00, preço muda para
   R$ 150,00, terceira compra, todas confirmadas: `R$ 350,00` (X19). Estornado via SQL não entra na receita.

9. **Checagem estática do painel.** Confirmar que `src/panel/` não contém `count(`, `sum(` nem `FROM tickets`
   (RN05). Verificação: `grep -rniE 'count\(|sum\(|from +tickets' src/panel/` sem saída.

10. **Ensaio do contrato.** No kalevala, `npm run up` com o commit da branch (rebaseado na `main` que já contém a
    F05, pré-requisito do contrato) e rodar os itens de `contract.md` de ponta a ponta. Entrega: todos os
    resultados esperados observados. Isto não substitui a avaliação independente.

11. **Rodar `npm run gates`.** Entrega: código de saída 0, com os arquivos `tests/f06/*` listados na saída.

12. **Abrir PR** para a `main` com resumo, divergências de interface da etapa 1 e link para o contrato.
