# P001 Design Contract

Congela os invariantes de `P001 - Catraca: do brief ao produto em modo agente`. Sessões seguintes
implementam exatamente o que está aqui; desvio exige emenda documentada (§16).

**Frozen by:** `P001-S001` on 2026-11-28
**Authority:** este arquivo prevalece sobre decisões ad hoc em session plans, specs de feature e PRs.
Em conflito com `docs/brief.md`, o brief vence e este contrato recebe emenda.

---

## 1. File Naming

| Artifact | Pattern | Example |
|----------|---------|---------|
| Master plan | `plans/P\d{3}\.md` | `plans/P001.md` |
| Session plan | `plans/P\d{3}-S\d{3}\.md` | `plans/P001-S001.md` |
| Session results | `plans/P\d{3}-S\d{3}-results\.md` | `plans/P001-S001-results.md` |
| Design contract | `plans/P\d{3}-design-contract\.md` | `plans/P001-design-contract.md` |
| PRD | `docs/prd.md` | — |
| Feature folder | `features/F\d{2}-<slug>/{spec,plan,contract}.md` | `features/F03-ingressos/spec.md` |
| Relatório de avaliação | `features/F\d{2}-<slug>/reports/YYYY-MM-DDTHHMM-<commit7>.md` | `.../reports/2026-11-29T1015-a1b2c3d.md` |
| Estado do projeto | `project-state.json` (raiz) | — |

Relatórios nunca são editados depois do commit que os cria; correção gera arquivo novo.

## 2. Story Status Enum (extension)

Sem extensão; plans usam {ACTIVE, BLOCKED, FAILED, COMPLETE}; sessões materializadas usam {READY,
IN_PROGRESS, BLOCKED, FAILED, COMPLETE}; PLANNED é só previsão. Status de feature em
`project-state.json`: `pending | in_progress | in_review | done`.

## 3. Verdict Enum

GO / PASS / BLOCKED / FAIL, conforme o template Reentry. Veredito nas 10 primeiras linhas de cada
`*-results.md` como `**Verdict:** <VALUE>`. Relatórios de avaliação de feature usam `APROVADO | REPROVADO`
por item e no total.

## 4. MasterPlan Schema

Consome o schema existente (Reentry 2.x, sem journal).

## 5. Cascading Authorship Rule

`P001-S00(N+1).md` só é criado depois que `P001-S00N` fecha com GO/PASS.

### 5.1 Interface Ledger (Consumes/Provides)

Interfaces entre features (mais detalhe em `docs/prd.md`). Todos os artefatos são planejados; S001 só
congela os literais abaixo.

| Session | Consumes | Provides |
|---------|----------|----------|
| S001 | `docs/brief.md` | este contrato, `docs/prd.md`, `features/F0X-*/{spec,plan,contract}.md` |
| S002 | S001: §17 D1..D12 | F01: `migrations/001_schema.sql` (tabelas + view `event_stats`), `src/db.ts` `withTx`/`lockEvent`, `src/auth.ts` `requireRole`, `src/html.ts` `page`/`esc`, harness (planned S002) |
| S003 | S002: schema, `withTx`, `lockEvent`, `requireRole`, `page` | F02: `src/events/*` (rotas `/org/events*`, `listPublicEvents`, `getOwnedEvent`); F03: `src/tickets/*` (`purchaseTicket`, `getTicket`, `listTicketsByUser`, `startGatewayWorker`) (planned S003) |
| S004 | S003: `listPublicEvents`, `getOwnedEvent`, `purchaseTicket`, `getTicket`, `listTicketsByUser` | F04 vitrine e Meus ingressos; F05 `/api/partner/*`; F06 check-in e painel na página de gestão (planned S004) |
| S005 | S004: página de gestão com check-in/painel; S003: `lockEvent` | F07 cancelamento (planned S005) |
| S006 | S005: produto completo na `main` | `scripts/evaluator-flow.sh`, README final, `project-state.json` final (planned S006) |

## 6. Kickoff Prompt

```text
Continue in stateless mode from plans/CURRENT.md
```

## 7. Authority Order

1. `plans/INDEX.md` (status) e `plans/CURRENT.md` (ponteiro), modo 2.x.
2. `docs/brief.md` para comportamento do produto.
3. `plans/P001.md`, depois este contrato, depois `docs/prd.md` e `features/*`.
4. Resultados e relatórios como evidência. Chat nunca é autoritativo.

## 8. Council Verdict Output Contract

Veredito de sessão é humano/orquestrador. Veredito de feature vem exclusivamente do relatório do avaliador
independente (§17 D11). `code-reviewer`, `mas-validate` e Jev são consultivos.

## 9. Schema Migrations

| Migração | Sessão | Conteúdo |
|----------|--------|----------|
| `migrations/001_schema.sql` | S002 (F01) | `users`, `sessions`, `events`, `tickets`, view `event_stats` |

Features posteriores não criam tabelas; se precisarem de coluna nova, criam `migrations/00N_*.sql` e
registram emenda aqui.

## 10-12. Skill Layouts / Outputs / Inputs

Nenhuma skill global é instalada ou alterada por este workstream.

## 13. Consistency Checker

Usa `~/.claude/skills/reentry/scripts/check_plans_consistency.sh .` sem extensões.

## 14. Legacy Migration

Nenhuma (repositório novo).

## 15. Out of Scope

1. Tudo de "Fora de escopo" do brief: deploy, gateway real, e-mail, notificações, app mobile, design visual,
   cadastro de organizador, mais de um ingresso por compra, assentos, cancelamento/transferência pelo
   participante, tempo real, fusos horários múltiplos.
2. Rotação de chave de parceiro e múltiplos parceiros (uma chave fixa via ambiente).
3. Proteção CSRF além de cookie `SameSite=Lax`; rate limiting; recuperação de senha.
4. Edição de evento publicado além de nome, data, local, lotação e preço (não há "despublicar").

## 16. Amendment Process

Emenda só com direção explícita do dono, registrada em results e anexada abaixo em `## Amendments`.

## 17. Resolved Decisions

- **D1 Stack.** Node.js 22 + TypeScript (compilado com `tsc` no build da imagem), Fastify 5, `pg`,
  Postgres 17, HTML renderizado no servidor (sem SPA, sem bundler), testes com Vitest. Senhas com `scrypt`
  do `node:crypto` (sem dependência nativa).
- **D2 Harness.** Só Docker é exigido no host. `npm run up` = `docker compose -p catraca up -d --build --wait`;
  `npm run down` = `docker compose -p catraca down --remove-orphans` (volume do banco preservado);
  `npm run gates` = sobe `docker-compose.gates.yml` (projeto `catraca-gates`, Postgres em tmpfs), roda
  `tsc --noEmit` + Vitest dentro do container e derruba tudo com `-v`. Scripts em `scripts/*.sh`,
  `package.json` só os chama (nenhum `npm install` no host).
- **D3 Endereços.** `$WEB` = `$API` = `http://localhost:3000`. Postgres não publica porta no host.
- **D4 Migração e seed.** O processo `app` aplica migrações (tabela `schema_migrations`) e a seed
  idempotente (`INSERT ... ON CONFLICT DO NOTHING`) a cada start. Seed: organizador A
  `org.a@catraca.dev` / `catraca123`, organizador B `org.b@catraca.dev` / `catraca123`, participante
  `participante@catraca.dev` / `catraca123`. Chave de parceiro `PARTNER_API_KEY`, padrão
  `catraca-partner-key-2026`.
- **D5 Modelo de dados (dono F01).** `events(id 'evt_'+8, organizer_id, name, venue, starts_at timestamptz,
  capacity int >= 1, price_cents int > 0, status draft|published|cancelled, ...)`;
  `tickets(id 'tkt_'+8, code char(8) unique, event_id, user_id null, buyer_email, channel web|partner,
  price_cents, status pending|confirmed|declined|cancelled|refunded, checked_in_at null, card_last4,
  gateway_outcome approved|declined, gateway_respond_at timestamptz, ...)`. Número completo do cartão nunca
  é persistido.
- **D6 Definição única de R05/R12.** A view `event_stats` (F01) é a única fonte de ocupadas, disponíveis,
  confirmados, pendentes, check-ins, receita e estornados. `available = 0` se cancelado, senão
  `capacity - (pending + confirmed)`. Receita = `sum(price_cents)` dos `confirmed`. Nenhuma feature recalcula
  esses números por conta própria.
- **D7 Concorrência (R03, R07, R11).** Toda operação que lê ou muda ocupação ou status do evento abre
  transação e executa `SELECT ... FROM events WHERE id = $1 FOR UPDATE` (`lockEvent`) antes de decidir:
  compra (F03), edição de lotação/preço e publicação (F02), cancelamento (F07). O lock de linha serializa
  compras do mesmo evento; o `CHECK` de lotação vem da contagem feita sob o lock.
- **D8 Gateway assíncrono.** A compra grava o ingresso `pending` com `gateway_outcome` e
  `gateway_respond_at = now() + atraso` sorteado pela tabela do brief, e responde na hora. Um worker no
  processo `app` varre a cada 250 ms os `pending` vencidos e aplica `UPDATE tickets SET status = ... WHERE
  id = $1 AND status = 'pending'`. Resposta tardia não altera ingresso já `cancelled`/`refunded` (R11).
  Fila durável: sobrevive a restart. `GATEWAY_DELAY_SCALE` (padrão `1`) só é alterado nos gates.
- **D9 Cancelamento.** Na mesma transação com `lockEvent`: `status = cancelled`, `confirmed -> refunded`,
  `pending -> cancelled`. Cumpre "até 10 s" imediatamente.
- **D10 Rotas web.** Vitrine `GET /`; detalhe e compra `GET /events/:id`, `POST /events/:id/purchase`;
  conta `GET|POST /signup`, `GET|POST /login`, `POST /logout`; `GET /me/tickets`; organizador
  `GET /org/events`, `GET|POST /org/events/new`, `GET /org/events/:id` (página de gestão),
  `POST /org/events/:id/{edit,publish,cancel,checkin}`. Evento de outro organizador responde 404 sem nenhum
  dado. Visitante em `/org/*` é redirecionado ao login; participante recebe 403.
- **D11 Avaliação isolada.** Implementador: Anakin (worker do MAS, writer `etipi/claude-opus-5-5`) em worktree
  própria, terminando em PR. Avaliador: subagente novo do Claude Code, contexto vazio, que recebe só o
  contrato da feature, o commit e o acesso ao kalevala; escreve o relatório e o commita no branch avaliado.
  Ninguém edita relatório de outro.
- **D12 Hora e dinheiro.** Fuso fixo `America/Sao_Paulo` (-03:00). `startsAt` na API com offset `-03:00`.
  Preço digitado em reais (`150`, `150,00` ou `150.00`) e guardado em centavos. Código de ingresso: 8 chars
  de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` via `crypto.randomInt`, único por constraint.

- **D13 Ganchos de UI compartilhados.** Formulários `application/x-www-form-urlencoded`. Campos:
  signup `name`, `email`, `password`; login `email`, `password`; evento `name`, `startsAt`
  (`YYYY-MM-DDTHH:MM`, horário -03:00), `venue`, `capacity`, `price`; compra web `cardNumber`; check-in
  `code`. Marcadores estáveis no HTML para verificação por `curl`: mensagens de erro em
  `<p class="error" data-error>...</p>`; resultado de check-in em `<p data-checkin-result>...</p>`;
  esgotado em `<p data-soldout>Ingressos esgotados</p>`; painel em `<dd data-stat="confirmed|pending|checkins|available|revenue|refunded">`
  (receita formatada `R$ 350,00`); cada ingresso de "Meus ingressos" em `<tr data-ticket="<code>">` com
  células `data-event`, `data-status` (rótulo em português) e `data-code`; cada evento de lista em
  `<li data-event-id="<id>">`; nome do evento na gestão em `<h1 data-event-name>`. Rótulos de status:
  pendente, confirmado, recusado, cancelado, estornado.
- **D14 Ferramenta de inspeção.** Features sem superfície HTTP própria (F03 na W2) expõem verificação por
  `docker compose -p catraca exec -T app node dist/tools/<nome>.js` com saída JSON, e por
  `docker compose -p catraca exec -T db psql -U catraca -c '<SQL>'`. Ferramentas ficam em `src/tools/` e
  não abrem rota HTTP.

- **D15 Reconciliação das specs (S001).** Quando uma spec de wave posterior diverge da spec da feature
  provedora, vale a provedora:
  - sessão: `request.user` preenchido por `registerSessionHook` (F01 §5.5); não existe `getSessionUser`.
  - chave de parceiro: `config.partnerApiKey` (F01), interpolada no compose como
    `${PARTNER_API_KEY:-catraca-partner-key-2026}`.
  - view `event_stats`: colunas `event_id, capacity, event_status, pending, confirmed, declined, cancelled,
    refunded, checkins, occupied, available, revenue_cents` (F01 §5.2); leitura via `getEventStats(q, id)`.
  - página de gestão: `registerManageSection` / `registerManageAction` de `src/events/manage-sections.ts`
    (F02 §4.3), plugados por uma linha em `src/events/sections/index.ts`. F06 registra `checkin` e `panel`;
    F07 registra `cancel`.
  - ingresso por código: `findTicketByCode(eventId, code)` (F03).
  - redirecionamentos 303; validação 422; conflito de estado 409; recurso alheio ou inexistente 404.
  - atrasos do gateway sorteados em `[mínimo, máximo - 500 ms]` (2 a 4,5 s e 30 a 39,5 s), para que a
    varredura de 250 ms mantenha a mudança de status dentro das faixas do brief.
  - nas waves paralelas nenhuma feature edita `src/app.ts`, `AGENTS.md` ou `project-state.json`; a F01 cria
    os módulos provisórios que cada dona substitui, e o orquestrador atualiza estado e AGENTS.md na `main`.
  - avaliação em W3: F05 é avaliada no próprio branch; F04 e F06 são avaliadas no branch delas depois de
    receberem a `main` com F05 mergeada (merge de `main` no branch), porque seus contratos usam a API.

## 18. Papel das ferramentas da diretiva (passo 0)

Verificado em 2026-11-28 (evidência em `plans/P001-S001-results.md`).

| Ferramenta | Verificação | Papel |
|------------|-------------|-------|
| MAS | `ask zai --dry-run` resolve `zai::glm-5.4`; `mas-validate` no PATH | verificador cego, validação cruzada de provider, gates de review |
| Reentry | `plans/` 2.x + checker | memória entre sessões, closeout com Goal-check |
| Skills | `master`, `reentry`, `decide`, `playwright-cli`, `commit` | bootstrap, retomada, evidência de UI, commits |
| Jev | referência e CLI na mesma release `jev-77bd4bed8402` | checagem consultiva, no máximo 1 por rodada |
| Anakin | daemon `lifespan_active` em `:4200` | implementador das features em worktree, PR por feature |
| kalevala | podman 5.4.2 + docker CLI 28.5.2 + compose v5.5.0 | execução de containers, gates e avaliação |
