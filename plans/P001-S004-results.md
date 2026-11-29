# P001-S004 - Results

**Verdict:** PASS
**Date:** 2026-11-29
**Commits:** PR #7 merge `bfafb57`, PR #8 merge `dbcb651`, PR #9 merge `8d35cc7` (main); closeout: ver `git log -- plans/P001-S004-results.md`

Goal-check: PASS — a diretiva verbatim ("use MAS/REENTRY/Skill/JEV/Anakin", aplicada a `docs/brief.md`) pede
features feitas por agentes e aprovadas por avaliador que não as implementou. Por nova diretiva do dono nesta
data ("use esta sessao aqui pra finalizar remova do anakin"), F04, F05 e F06 foram escritas pela sessão do
harness (agente), em três branches paralelas, e aprovadas por subagentes avaliadores novos (19/19, 25/25,
20/20). O Anakin saiu do fluxo por decisão do dono, não por deriva.

## Falhas, pendências e contraevidência (antes dos sucessos)

1. **F05 reprovou na primeira avaliação** (`f4c31c3`, 24/25): o item F05-I14 compra pela vitrine, que é da F04.
   O contrato da F04 também exige a F05 (pré-requisito 3): dependência circular. Resolução: merge da F05 nas
   branches da F04 e da F06 e avaliação de F04 e F05 no commit de integração `bf47654` e de F06 em `d755225`.
2. **Desvio de processo (conformance PARTIAL em D11/D15):** o relatório APROVADO da F05 avaliou `bf47654`
   (branch da F04) e foi commitado na branch da F05 (`f11f783`). F04 e F06 receberam a branch da F05, não a
   `main` com a F05 mergeada; a árvore da F05 em `bfafb57` é a mesma. PRs #8 e #9 listam também commits da F05.
3. **`mas-validate` sem rota** ("alibaba CLI provider error"), terceira rodada seguida. Sem validação
   cross-provider externa; a revisão independente coube a `code-reviewer`, `security-auditor` e `conformance`
   em contexto novo (mesmo provedor do autor, limitação registrada).
4. **Anakin:** o catraca saiu de `watched_repos` (backup `~/.config/mas/anakin.json.bak-20261129-catraca`); o
   daemon só relê a configuração ao reiniciar e não foi reiniciado (há tarefas de outros repositórios).

## Evidência por critério de sucesso

1. `gh pr view 7|8|9`: `MERGED` em 2026-11-29T21:23:58Z, base `main`.
2. Relatórios mais recentes, cada um em um único commit:
   - `features/F04-vitrine/reports/2026-11-29T1814-bf47654.md`: APROVADO 19/19 (`9d02103`).
   - `features/F05-api-parceiros/reports/2026-11-29T1818-bf47654.md`: APROVADO 25/25 (`f11f783`); REPROVADO
     anterior preservado: `2026-11-29T1810-f4c31c3.md` (`1cd5714`).
   - `features/F06-checkin-painel/reports/2026-11-29T1822-d755225.md`: APROVADO 20/20 (`60f19f0`).
3. Na `main` `8d35cc7` (kalevala): `npm run gates` exit 0, `Test Files 53 passed (53)`, `Tests 350 passed (350)`;
   `npm run up` exit 0; `burst.js --rounds 10 --count 30 --capacity 5` -> `{"runId":"gjcs08","rounds":10,"exact":10,"allExact":true}`;
   `GET /api/partner/events` com chave 200; `GET /` 200; `down -v` exit 0.
4. Este arquivo.

## Linha do tempo (prova de paralelismo, `gh pr view <n> --json commits`, UTC)

| PR | Primeiro commit próprio | Último commit |
|----|-------------------------|---------------|
| #7 F05 | `f4c31c3` 21:02:47 | `f11f783` 21:19:04 |
| #9 F06 | `9340cef` 21:04:52 | `60f19f0` 21:22:55 |
| #8 F04 | `d5fc7ae` 21:07:11 | `9d02103` 21:15:35 |

O primeiro commit de cada PR é anterior ao último commit de cada um dos outros.

## Gates de entrega

- `code-reviewer` (subagente novo): PASS, sem P0/P1; notas F05 B 4.3, F04 B 4.45, F06 A 4.85.
- `security-auditor` (F05, autenticação): 0 CRITICAL/HIGH/MEDIUM, 4 LOW; sem bypass da chave.
- `mas-validate`: indisponível (item 3 acima).
- Conformance (base `cb4af7d` -> `8d35cc7`): **PASS** — 0 MISSING; 1 PARTIAL de processo (D11/D15, item 2 acima).

## Disposition (findings & asks)

| Origem | Achado / pedido | Disposição |
|--------|-----------------|------------|
| Dono (2026-11-29) | "use esta sessao aqui pra finalizar remova do anakin" | fixed: catraca fora de `watched_repos`; implementação pela sessão; S004 emendada (`cb4af7d`) |
| Avaliador F05 (`f4c31c3`) | F05-I14 exige a F04 (404 na compra web) | fixed: avaliação no commit de integração `bf47654`, 25/25 |
| Conformance | PARTIAL D11/D15: local da avaliação e do commit do relatório da F05; F04/F06 com a branch da F05 em vez da `main` | accepted: imposto pela dependência circular dos contratos; registrado aqui |
| code-reviewer | F05 P2: URL com `%XX` inválido recebe 400 do roteador antes do 401 | accepted: limite do framework; correção exige `frameworkErrors` em `src/app.ts` (D15); registrado em F05 L15. Reavaliar em P001-S006 |
| code-reviewer | F05 P3: falta caso cancelado+esgotado na matriz | fixed `115b81d` |
| code-reviewer | F05 P3: qualquer `FST_ERR_CTP_*` (inclusive 413) vira 422 | accepted: documentado em F05 L15 |
| code-reviewer | F04 P2: teste de vagas passava sem `event_stats` | fixed `9198642` |
| code-reviewer | F04 P3: `availableSeats` sem `esc` | fixed `9198642` |
| code-reviewer | F04 P3: cartão inválido em evento esgotado mostra erro e esgotado juntos | accepted: caso raro, resposta 422 coerente com a spec |
| code-reviewer | F04 P3: `src/storefront/format.ts` só repassa para `src/format.ts` | accepted: arquivo exigido pela spec F04 §7 |
| code-reviewer | F06 P3: RN08 sem teste HTTP; status como `string` | fixed `42f041a` |
| security-auditor / code-reviewer | LOW/P3: hook de sessão roda antes da chave de parceiro (500 em vez de 401 com banco fora) | deferred: P001-S006 (exige mudar `src/auth.ts` da F01) |
| security-auditor | LOW: chave padrão de demonstração sem `PARTNER_API_KEY` | accepted: exigência do brief (D4) |
| security-auditor | LOW: sem limite de taxa na API | accepted: fora de escopo (design contract §15) |
| security-auditor | LOW: comparação revela o comprimento da chave | accepted: previsto na spec F05 §6.1 |
| mas-validate | "alibaba CLI provider error" | accepted: rota indisponível, consultivo, sem fallback |
| Jev | nenhuma afirmação material ambígua (vereditos conferidos por saída de comandos e gates próprios) | pulado; orçamento da rodada não consumido |

## Observações para a W4

- Implementação pela sessão do harness em worktree (`~/workspace/catraca-wt/`), gates no kalevala com
  `~/workspace/catraca-wt/bin/kgates <worktree>` (copia os arquivos rastreados e roda `npm run gates`).
- O contrato da F07 é o primeiro com vitrine, API e check-in juntos: avaliar no commit da branch, que já parte da
  `main` com a W3.
