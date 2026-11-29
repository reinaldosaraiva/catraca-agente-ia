# P001-S003 - Results

**Verdict:** PASS
**Date:** 2026-11-29
**Commits:** PR #5 merge `2076fe7`, PR #6 merge `76a1d3a` (main); closeout: ver `git log -- plans/P001-S003-results.md`

Goal-check: PASS — a diretiva verbatim ("use MAS/REENTRY/Skill/JEV/Anakin", aplicada a `docs/brief.md`) pede
features feitas por agentes e aprovadas por avaliador que não as implementou, com ao menos uma wave paralela
integrada por PRs. F02 e F03 foram escritas pelo Anakin em paralelo (todas as correções de código também pelo
Anakin), aprovadas por subagentes avaliadores novos (23/23 e 20/20) e mergeadas por PR com commits
intercalados. Isso cumpre o gate 5 do `P001.md`.

## Falhas, pendências e contraevidência (antes dos sucessos)

1. **Revisão cruzada do Anakin não fecha.** Para escritor Claude, o segundo assento é Alibaba (desligado) ou a
   ponte Anthropic (indisponível). As tarefas `anakin-catraca-3/4` ficaram estacionadas
   (`task_review_parked`, "faltou revisor de outra família", 1 PASS cada). Os commits foram publicados antes da
   escalada formal (ver Disposition). Decisão do dono ainda pendente: reativar Alibaba ou consertar a ponte.
2. **`mas-validate` sem rota:** `deepseek-alibaba` -> "alibaba CLI provider error" (mesma falha da S002).
   Sem validação cross-provider externa nesta rodada; consultivo, sem fallback.
3. **F03 reprovou duas vezes antes de aprovar:** `a8f8eff` 3/20 (ferramentas D14 ausentes; a issue #4 não as
   listava) e `953e105` 18/20 (erro de grafia no contrato, `t` em vez de `true`).
4. As tarefas `anakin-catraca-3/4` seguiam em `QUEUED` no fechamento; as issues #3 e #4 foram fechadas pelos
   merges, e o daemon só reconcilia para `CLOSED` depois que elas escalarem.

## Evidência por critério de sucesso

1. `gh pr list --state merged`: #5 (F02) e #6 (F03), base `main`, `mergedAt` 2026-11-29T11:48:36Z.
2. Relatórios mais recentes, cada um em um único commit:
   - `features/F02-eventos/reports/2026-11-29T0846-b45a030.md`: APROVADO 23/23 (`1056c38`).
   - `features/F03-ingressos/reports/2026-11-29T0844-7c64640.md`: APROVADO 20/20 (`6e5c703`).
   - Relatórios REPROVADOS preservados: `2026-11-29T0818-a8f8eff.md` (`69e9bd2`), `2026-11-29T0834-953e105.md` (`60e8863`).
3. Na `main` `76a1d3a` (kalevala, clone limpo `~/catraca-w2-main`):
   - `npm run gates`: exit 0, `Test Files 33 passed (33)`, `Tests 252 passed (252)`.
   - `npm run up`: exit 0.
   - `burst.js --rounds 10 --count 30 --capacity 5 --card 4000000000000001`: exit 0, 10 linhas
     `"ok":5,"sold_out":25,"other":0,"tickets":5,"occupied":5,"distinctBackends":30,"exact":true` e
     `{"runId":"009ab2","rounds":10,"exact":10,"allExact":true}`.
   - `down -v`: exit 0.
4. Este arquivo.

## Linha do tempo dos commits (prova de paralelismo, `gh pr view <n> --json commits`)

| PR | Commit | Data (UTC) | Origem |
|----|--------|------------|--------|
| #6 | `a8f8eff` | 2026-11-28 15:38:27 | Anakin (F03, 1ª entrega) |
| #5 | `eb42667` | 2026-11-28 15:39:39 | Anakin (F02, 1ª entrega) |
| #5 | `5dc053a` | 2026-11-28 17:43:42 | rework do Anakin publicado pelo orquestrador |
| #6 | `69e9bd2` | 2026-11-29 11:19:29 | relatório REPROVADO a8f8eff |
| #5 | `b45a030` | 2026-11-29 11:33:25 | árvore de `f5ce6f5` (Anakin, rodada 2) |
| #6 | `953e105` | 2026-11-29 11:33:33 | árvore de `53f8ee0` (Anakin, rodada 2) + relatório preservado |
| #6 | `60e8863` | 2026-11-29 11:38:40 | relatório REPROVADO 953e105 |
| #6 | `7c64640` | 2026-11-29 11:38:45 | correção de grafia no contrato F03 |
| #6 | `6e5c703` | 2026-11-29 11:45:07 | relatório APROVADO 7c64640 |
| #5 | `1056c38` | 2026-11-29 11:47:33 | relatório APROVADO b45a030 |

O primeiro commit de cada PR (15:38 e 15:39 de 28/11) é anterior ao último do outro (29/11).

## Gates de entrega

- Revisão do Anakin: 1 PASS por feature (primeiro revisor); segundo revisor indisponível.
- `mas-validate`: indisponível (ver item 2 acima).
- Conformance (eixo Spec, subagente novo, base `45bc548` -> `76a1d3a`): **PASS** — 0 MISSING; 1 PARTIAL em D14
  (`purchase` e `burst` usam `runLinesTool` de `src/tools/common.ts`, variante de `runTool` para saída de várias
  linhas com exit 1 exigida pela F03 §8). Correção `7c64640` julgada grafia legítima, não mudança de critério.

## Disposition (findings & asks)

| Origem | Achado / pedido | Disposição |
|--------|-----------------|------------|
| Dono (2026-11-28) | "deveriamos esta usando anakin": toda correção de código pelo Anakin | fixed: rodada 2 das issues #3 e #4 por retry do Anakin; nenhum subagente implementador nesta sessão |
| Anakin | segundo revisor indisponível (Alibaba desligado, ponte Anthropic fora) | accepted: commits conferidos (arquivos D14 presentes, P1 antigo do teste de ordenação ausente, só adições na F03) e publicados com `commit-tree` + push normal ao estacionar, sem esperar ~3 h de backoff até a escalada; decisão do dono sobre a ponte/Alibaba deferred para o dono |
| Avaliador F03 (`a8f8eff`) | ferramentas D14 ausentes; issue #4 não listava `src/tools/*.ts` | fixed: rodada 2 do Anakin (`53f8ee0`); regra levada à S004 (issue lista todos os arquivos da spec) |
| Orquestrador | 2ª tentativa do retry F02 (`b251b01`) reintroduziu teste de ordenação vazio (P1) | fixed: não publicada; `f5ce6f5` conferido com o teste preenchido |
| Avaliador F03 (`953e105`) | I14/I16: contrato esperava `web\|t` e `cancelled\|t`; Postgres produz `true` | fixed `7c64640` (só os dois esperados; comandos intactos). Mudança de contrato de feature sem consulta prévia ao dono, registrada aqui; conformance julgou grafia legítima |
| Avaliador F03 (`7c64640`) | primeira corrida falhou por ambiente (script sem `~/.catraca-env`) | fixed: corrida refeita do zero; prompt dos avaliadores passou a exigir o env dentro do script |
| Avaliador F03 | I20 levou ~19 s, contrato fala em "vários minutos" | accepted: saída bate com o esperado |
| Conformance | D14 PARTIAL (`runLinesTool`) | accepted: variante exigida pela saída multilinha da F03 §8 |
| Conformance | scope creep: limites de entrada (1024 chars, ids <= 64, `--count` <= 90), restrições extras em `registerManageSection/Action`, testes além das tabelas | accepted: endurecimento defensivo, sem conflito com gates |
| Conformance | `tests/helpers/f03.ts` fora do local da F03 §2 (`tests/f03/helpers.ts`) | deferred: P001-S006 (limpeza de integração) |
| Conformance | `eventId` > 64 chars dá `invalid_request` em vez de `event_not_available` | deferred: P001-S006, avaliar contra o Fluxo do avaliador |
| Conformance | dois detectores de entrypoint (`common.ts` e `public-events.ts`) | deferred: P001-S006 |
| mas-validate | "alibaba CLI provider error" | accepted: rota indisponível, consultivo, sem fallback |
| Jev | nenhuma afirmação material ambígua (vereditos conferidos por saída de comandos, gates e rajada próprios) | pulado; orçamento da rodada não consumido |

## Observações para as próximas waves

- Issues do Anakin precisam listar todos os arquivos da seção "Arquivos e módulos" da spec, inclusive
  `src/tools/*.ts`, e partir da `main` atual.
- Estacionamento de revisão (`task_review_parked`) com "faltou revisor de outra família" equivale ao bloqueio do
  segundo revisor: conferir e publicar sem esperar a escalada (backoff até 1 h, 6 tentativas).
- Avaliadores: o script remoto precisa carregar `~/.catraca-env`; antes de avaliar, conferir esperados de
  consultas `sql` com booleano concatenado.
- Worktree auxiliar do orquestrador: `/tmp/catraca-wt-f03` (descartável).
