# P001-S005 - Results

**Verdict:** PASS
**Date:** 2026-11-29
**Commits:** PR #10 merge `1507568` (main); closeout: ver `git log -- plans/P001-S005-results.md`

Goal-check: PASS — a diretiva verbatim ("use MAS/REENTRY/Skill/JEV/Anakin", aplicada a `docs/brief.md`) pede
features feitas por agentes e aprovadas por avaliador independente. A F07 foi escrita pela sessão do harness
(diretiva do dono de 2026-11-29) e aprovada por subagente avaliador novo (15/15), com o produto F01..F07 completo
na `main`.

## Falhas, pendências e contraevidência (antes dos sucessos)

1. **Colisão de gates no kalevala:** o orquestrador rodou `npm run gates` (projeto `catraca-gates`) em paralelo
   ao item F07-I14 do avaliador, que falhou por ambiente (`container state improper`). O avaliador foi avisado e
   refez a corrida inteira do zero; o relatório traz só a corrida válida e registra o episódio em "Adaptações".
   Regra para a S006: nada de gates do orquestrador enquanto um avaliador roda.
2. **Relatório anterior ao head:** o relatório avaliou `532301c`; depois entrou `c9f3035` (testes endurecidos pela
   revisão, checagem defensiva de `rowCount` e um comentário). Conformance julgou que não muda comportamento
   contratado; gates verdes na `main` `1507568` com esse commit.
3. **`mas-validate` sem rota** ("alibaba CLI provider error"); não executado de novo nesta rodada (mesma falha nas
   três anteriores). Revisão independente por `code-reviewer` e `conformance` em contexto novo.

## Evidência por critério de sucesso

1. PR #10 `MERGED` em 2026-11-29T21:36:23Z, base `main`.
2. `features/F07-cancelamento/reports/2026-11-29T1834-532301c.md`: APROVADO 15/15, único commit `fdbe7e4`.
3. Na `main` `1507568` (kalevala): `npm run gates` exit 0, `Test Files 58 passed (58)`, `Tests 361 passed (361)`;
   `npm run up` exit 0; `burst.js --rounds 10 --count 30 --capacity 5` ->
   `{"runId":"t11lgk","rounds":10,"exact":10,"allExact":true}`; `down -v` exit 0.
4. Este arquivo; `project-state.json` com F01..F07 `done`.

## Gates de entrega

- `code-reviewer` (subagente novo): PASS, B 4,45; sem P0/P1.
- Conformance (base `6236e99` -> `1507568`): **PASS** — 0 MISSING (os 2 PARTIAL eram este results e o
  `project-state.json`, entregues neste fechamento).

## Disposition (findings & asks)

| Origem | Achado / pedido | Disposição |
|--------|-----------------|------------|
| code-reviewer | P2: pendente da cascata comprado com 0001 podia ser confirmado pelo `processDueTickets` global | fixed `c9f3035` (cartão 0003) |
| code-reviewer | P3: X06 não exigia os dois ramos da corrida | fixed `c9f3035` (compras aceitas e recusadas somadas nas 20 rodadas) |
| code-reviewer | P3: vitrine e API só com checagem negativa | fixed `c9f3035` |
| code-reviewer | P3: 409 do rascunho sem conferir a mensagem | fixed `c9f3035` |
| code-reviewer | P3: `rowCount` do UPDATE do evento não conferido | fixed `c9f3035` |
| code-reviewer / conformance | P3: ramo `not_found` da ação renderiza 404 e depende da releitura da F02 | accepted: inalcançável (despachante confere o dono); comentário no código |
| code-reviewer | P3: janela do `AND status = 'pending'` do worker não exercitada | accepted: o UPDATE condicional é da F03 (D8), coberto em `tests/f03/worker.test.ts` |
| Avaliador F07 | 1ª corrida contaminada pela colisão de gates | fixed: corrida refeita do zero; regra registrada no item 1 |
| mas-validate | rota alibaba indisponível | accepted: consultivo, sem fallback |
| Jev | nenhuma afirmação material ambígua | pulado; orçamento da rodada não consumido |
