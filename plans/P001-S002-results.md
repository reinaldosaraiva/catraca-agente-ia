# P001-S002 - Results

**Verdict:** PASS
**Date:** 2026-11-28
**Commits:** PR #2 merge `7de35da` (Anakin `b7af8d8`; correções `bb8662e`, `3daf413`, `fea2a85`, `e99896f`; relatório `9952faf`)

Goal-check: a diretiva verbatim ("use MAS/REENTRY/Skill/JEV/Anakin", aplicada a `docs/brief.md`) exige
features implementadas por agentes e aprovadas por avaliador que não as implementou. A F01 foi escrita pelo
Anakin, corrigida por um subagente implementador e aprovada por um subagente avaliador de contexto vazio,
26/26 itens. Entregue a wave 1; harness (subir, derrubar, gates, seed, AGENTS.md) já atende a seção
"Ambiente e harness" do brief.

## Evidência por critério de sucesso

1. Clone limpo no kalevala (`~/catraca-probe`, `~/catraca-evaluator`): `npm run up` exit 0, `GET /` 200,
   login de `org.a@catraca.dev` 303 para `/org/events`.
2. `npm run down` exit 0; `docker ps -q --filter label=com.docker.compose.project=catraca | wc -l` = 0;
   `curl localhost:3000/` exit 7 (conexão recusada).
3. `npm run gates` no head `e99896f`: exit 0, `Test Files 11 passed (11)`, `Tests 97 passed (97)`.
4. Relatório `features/F01-fundacao/reports/2026-11-28T1225-e99896f.md`: APROVADO, 26/26;
   `git log -- <relatório>` mostra um único commit (`9952faf 2026-11-28 12:26:10 -0300`).
5. `project-state.json`: F01 `done`, PR #2, caminho do relatório.

## Linha do tempo da implementação

1. Anakin tentativa 1 (US$ 4,10): revisão cruzada interna reprovou P1 ReDoS em `EMAIL_PATTERN`.
2. Issue editada com restrição de regex linear; Anakin tentativa 2 (acumulado US$ 7,98): reprovou P1
   domínio de e-mail com rótulo vazio, mais 4 P2.
3. Commit do Anakin publicado em `feat/f01-fundacao` e PR #2 aberto pelo orquestrador; subagente
   implementador novo corrigiu P1 e P2 1..3 com TDD (4 commits).

## Disposition (findings & asks)

| Origem | Achado | Disposição |
|--------|--------|------------|
| Anakin review (tentativa 1) | P1 ReDoS em regex de e-mail | corrigido na tentativa 2 (validação sem backtracking, corte de 254) |
| Anakin review (tentativa 2) | P1 domínio com rótulo vazio aceito | corrigido `bb8662e` |
| Anakin review | P2 `/healthz` 500 com cookie e banco fora | corrigido `fea2a85` |
| Anakin review | P2 login sem corte de tamanho antes do scrypt | corrigido `e99896f` |
| Anakin review | P2 `ROLLBACK` sem proteção em `withTx` | corrigido `3daf413` |
| Anakin review | P2 chave e senha de demonstração fixas | rejeitado: exigência do brief (seed e chave documentadas no README, modo padrão sem segredo real; D4) |
| mas-validate | `deepseek-alibaba` e `qwen4-max`: "alibaba CLI provider error" | rota indisponível; registrado como consultivo, sem fallback (política MAS). Revisão cruzada de outro provider coberta pelo revisor do Anakin |
| Jev | nenhuma afirmação material ambígua (veredito do relatório conferido localmente contra gates e smoke próprios) | pulado nesta rodada; orçamento não consumido |

## Observações para as próximas waves

- O Anakin entrega um commit único por tarefa; a prova de paralelismo da W2 vem dos commits do Anakin em cada
  branch somados aos commits posteriores (correções e relatórios), que intercalam no tempo.
- `kalevala` agora tem Node 22.23.5 em `~/.local/node` (no `~/.catraca-env`), espelhando a máquina do avaliador.
- Alias `test` no shell do Mac aponta para pytest: usar `[ -f ... ]` em scripts.
