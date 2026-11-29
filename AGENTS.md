# AGENTS.md — Catraca

Venda de ingressos com check-in (Node.js 22 + TypeScript, Fastify 5, PostgreSQL 17, HTML no servidor).
Este arquivo vale para qualquer agente ou pessoa que trabalhe no repositório.

## Comandos

Só Docker (ou podman com a CLI do Docker) é exigido no host. O `package.json` só chama os scripts de `scripts/`.

| Comando | O que faz |
|---------|-----------|
| `npm run up` | `docker compose -p catraca up -d --build --wait`: constrói a imagem, sobe `db` e `app`, espera os healthchecks. O `app` aplica as migrações e a seed a cada start. |
| `npm run down` | `docker compose -p catraca down --remove-orphans`: derruba tudo e preserva o volume `pgdata`. |
| `npm run gates` | sobe `gates/docker-compose.gates.yml` (projeto `catraca-gates`, Postgres em tmpfs), roda `tsc --noEmit` e Vitest no container `test` e derruba tudo com `-v`. Sai com o código do container `test`. |
| `bash scripts/evaluator-flow.sh` | passos 1 a 17 do Fluxo do avaliador de `docs/brief.md`, por `curl` (sobe o produto; `SKIP_UP=1` usa o que já está no ar, `SKIP_17=1` pula gates, down e nova subida). Sai com 1 se algum passo falhar. |

Não rode `npm install`, Postgres ou containers fora desses comandos. O `package-lock.json` é a fonte das versões
(`npm ci` no `Dockerfile`).

## Endereços e credenciais

- Web e API: `http://localhost:3000` (`$WEB` = `$API`). Healthcheck: `GET /healthz`.
- O Postgres não publica porta no host (D3); use `docker compose -p catraca exec -T db psql -U catraca`.
- Contas da seed (D4), só para uso local: organizador A `org.a@catraca.dev` / `catraca123`, organizador B
  `org.b@catraca.dev` / `catraca123`, participante `participante@catraca.dev` / `catraca123`.
- Chave de parceiro: `PARTNER_API_KEY`, padrão `catraca-partner-key-2026` (trocável pelo ambiente do host).
- Não há chave de pagamento: o gateway é simulado. Nunca versione `.env`, IPs, hostnames privados, tokens ou segredos.

## Regras do projeto

Decisões congeladas em `plans/P001-design-contract.md` §17 (D1..D15). Em conflito, o design contract vence a
spec e `docs/brief.md` vence os dois. Resumo:

- **D1** Node 22 + TypeScript, Fastify 5, `pg`, Postgres 17, HTML no servidor, Vitest; senhas com `scrypt` do `node:crypto`.
- **D2** Harness só por `npm run up|down|gates`; proibido `npm install` no host.
- **D3** Tudo em `http://localhost:3000`; banco sem porta publicada.
- **D4** Migrações (`schema_migrations`) e seed idempotente a cada start do `app`.
- **D5** Schema único em `migrations/001_schema.sql`; número completo do cartão nunca é persistido. Coluna nova
  exige `migrations/00N_*.sql` e emenda no design contract.
- **D6** A view `event_stats` é a ÚNICA fonte de ocupadas, disponíveis, confirmados, pendentes, check-ins,
  receita e estornados (R05/R12). Proibido recalcular esses números fora de `event_stats` (use `getEventStats`).
- **D7** Toda mudança de ocupação ou de status do evento roda em `withTx` e chama `lockEvent` antes de decidir.
- **D8** Gateway assíncrono com worker de 250 ms; `GATEWAY_DELAY_SCALE` (padrão `1`) só muda nos gates.
- **D9** Cancelamento numa transação sob `lockEvent`.
- **D10** Rotas web fixas; visitante em `/org/*` vai para `/login`, participante recebe 403; recurso alheio 404.
- **D11** Implementador não avalia a própria feature; relatórios em `features/*/reports/` são imutáveis e
  ninguém edita relatório de outro.
- **D12** Fuso fixo `America/Sao_Paulo` (-03:00); dinheiro em centavos (`src/format.ts`).
- **D13** Formulários urlencoded e marcadores HTML estáveis (`data-error`, `data-session-user`, ...).
- **D14** Ferramentas de inspeção em `src/tools/` (saída JSON, sem HTTP), via `runTool`.
- Toda regex aplicada a entrada externa roda depois de um corte de tamanho e sem quantificadores sobrepostos.
- Valores dinâmicos em HTML sempre passam por `esc`.

## Pontos de extensão

Para que as waves paralelas não editem `src/app.ts` nem `src/server.ts`, a F01 deixa módulos já registrados.
Cada feature dona substitui o conteúdo do arquivo mantendo o nome do export:

| Arquivo | Export | Dono |
|---------|--------|------|
| `src/events/routes.ts` | `registerOrgRoutes(app)` | F02 (inclui `registerManageSection` / `registerManageAction` em `src/events/manage-sections.ts`) |
| `src/vitrine/routes.ts` | `registerVitrineRoutes(app)` | F04 |
| `src/partner/routes.ts` | `registerPartnerRoutes(app)` | F05 |
| `src/jobs.ts` | `backgroundJobs` | F03 acrescenta o worker do gateway |

Helpers compartilhados: `src/db.ts` (`withTx`, `lockEvent`, `getEventStats`), `src/auth.ts` (`requireRole`,
`request.user`), `src/html.ts` (`page`, `esc`, `errorMessage`, `sendPage`), `src/format.ts`, `src/ids.ts`,
`src/domain.ts`, `tests/helpers/factories.ts`, `tests/helpers/app.ts`.

Features de W2 em diante não editam `src/app.ts`, `AGENTS.md` nem `project-state.json`; o orquestrador os
atualiza na `main` depois de cada avaliação.

## Mapa dos artefatos

| Caminho | Conteúdo |
|---------|----------|
| `docs/brief.md` | verdade de produto |
| `docs/prd.md` | PRD e critérios Fxx-Cnn |
| `plans/` | planos de sessão e `plans/P001-design-contract.md` |
| `features/F0X-*/{spec,plan,contract}.md` | spec, plano e contrato de cada feature |
| `features/F0X-*/reports/` | relatórios do avaliador independente (imutáveis) |
| `project-state.json` | estado das features |
| `migrations/` | SQL versionado |
| `src/` | código do produto (`src/tsconfig.build.json` compila para `dist/`) |
| `tests/` | Vitest (`tests/vitest.config.ts`, `tests/global-setup.ts`, `tests/f0X/`) |
| `scripts/` | `up.sh`, `down.sh`, `gates.sh` |
| `gates/` | `docker-compose.gates.yml` |
