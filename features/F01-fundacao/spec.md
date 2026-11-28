# F01 - Fundação, contas e harness: spec

> Fontes: `docs/brief.md` (verdade de produto), `plans/P001-design-contract.md` §17 D1..D14 e §5.1,
> `docs/prd.md` §3.1 e §6 (F01-C01..C08). Wave 1, sequencial. Implementador e avaliador separados (D11).

## 1. Escopo

### Dentro

- Harness completo: `docker-compose.yml`, `docker-compose.gates.yml`, `Dockerfile` multi-stage Node 22,
  `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh`, `package.json` com scripts `up`/`down`/`gates` (D2).
- Migração única `migrations/001_schema.sql` com TODAS as tabelas do produto e a view `event_stats` (D5, D6, §9).
- Executor de migrações (tabela `schema_migrations`) e seed idempotente rodando a cada start do `app` (D4).
- Módulos compartilhados: `src/db.ts` (pool, `withTx`, `lockEvent`, `getEventStats`), `src/auth.ts` (scrypt,
  sessões em tabela, cookie `sid`, `requireRole`), `src/html.ts` (`page`, `esc`), `src/format.ts` (dinheiro e
  data, D12), `src/ids.ts`, `src/domain.ts` (tipos de linha e enums), `src/config.ts`.
- Rotas de conta: `GET|POST /signup`, `GET|POST /login`, `POST /logout` (D10, D13); `GET /healthz`.
- Esqueletos de rotas que outras features substituem (ver §6): `/org/events` protegido por `requireRole`,
  vitrine `/` provisória, plugin vazio da API de parceiros, registro vazio de jobs em segundo plano.
- `AGENTS.md`, `CLAUDE.md` (aponta para `AGENTS.md`), `README.md` mínimo, `project-state.json` inicial.
- Testes automatizados da F01 rodando em `npm run gates` contra Postgres real.

### Fora

- Qualquer regra de evento (R01..R04), compra, gateway, check-in, painel, cancelamento: F02..F07.
- Conteúdo real da vitrine, de `/events/:id`, `/me/tickets` (F04) e da API de parceiros (F05).
- README final (S006), CSRF além de `SameSite=Lax`, recuperação de senha, rate limiting (§15).

## 2. Arquivos e módulos criados

| Caminho | Conteúdo |
|---------|----------|
| `Dockerfile` | estágios `deps`, `build`, `test`, `runtime` (último, padrão) |
| `.dockerignore` | `node_modules`, `dist`, `.git`, `features/*/reports` |
| `.gitignore` | `node_modules/`, `dist/`, `.env` |
| `docker-compose.yml` | serviços `app` e `db` (projeto `catraca` via `-p`) |
| `docker-compose.gates.yml` | serviços `db` (tmpfs) e `test` (projeto `catraca-gates`) |
| `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh` | comandos do harness (D2) |
| `package.json`, `package-lock.json` | dependências e os 3 scripts |
| `tsconfig.json` | checagem de `src/` e `tests/` (`noEmit`) |
| `tsconfig.build.json` | build de `src/` para `dist/` |
| `vitest.config.ts` | `globalSetup`, `fileParallelism: false`, `testTimeout: 60000` |
| `migrations/001_schema.sql` | schema completo + view `event_stats` |
| `src/config.ts` | `loadConfig()` |
| `src/domain.ts` | tipos e rótulos compartilhados |
| `src/ids.ts` | `newId(prefix)` |
| `src/db.ts` | pool, `withTx`, `lockEvent`, `getEventStats`, mapeadores |
| `src/migrate.ts` | `runMigrations(pool)` |
| `src/seed.ts` | `runSeed(pool)` |
| `src/auth.ts` | senhas, sessões, `requireRole`, hook de usuário |
| `src/html.ts` | `page`, `esc`, `errorMessage`, `sendPage` |
| `src/format.ts` | `formatBRL`, `parseReaisToCents`, `parseLocalDateTime`, `toIsoSaoPaulo`, `toLocalInputValue`, `formatDateTimeBR`, `normalizeEmail`, `isValidEmail` |
| `src/account/routes.ts` | `registerAccountRoutes(app)`: signup, login, logout |
| `src/events/routes.ts` | ESQUELETO `registerOrgRoutes(app)` (dono futuro: F02) |
| `src/vitrine/routes.ts` | ESQUELETO `registerVitrineRoutes(app)` com `GET /` provisório (dono futuro: F04) |
| `src/partner/routes.ts` | ESQUELETO `registerPartnerRoutes(app)` vazio (dono futuro: F05) |
| `src/jobs.ts` | `backgroundJobs: BackgroundJob[]` vazio (F03 acrescenta o worker) |
| `src/tools/run-tool.ts` | `runTool(main)` auxiliar das ferramentas D14 |
| `src/app.ts` | `buildApp()` |
| `src/server.ts` | entrada do processo: migra, semeia, sobe HTTP, inicia jobs |
| `tests/global-setup.ts` | aplica migrações e seed uma vez antes da suíte |
| `tests/helpers/app.ts` | `buildTestApp()`, `loginAs()`, `cookieFrom()` |
| `tests/helpers/factories.ts` | `createUser()`, `createEvent()`, `insertTicket()` |
| `tests/f01/*.test.ts` | testes da F01 (§9) |
| `AGENTS.md`, `CLAUDE.md`, `README.md`, `project-state.json` | harness documental |

## 3. Harness (D2, D3)

### 3.1 `docker-compose.yml`

- `db`: imagem `docker.io/library/postgres:17` (nome totalmente qualificado; o podman do kalevala não resolve
  nomes curtos sem prompt), `POSTGRES_USER=catraca`, `POSTGRES_PASSWORD=catraca`, `POSTGRES_DB=catraca`, volume
  nomeado `pgdata`, healthcheck `pg_isready -U catraca -d catraca` (intervalo 2 s, 30 tentativas). Sem `ports`.
- `app`: `build: { context: ., target: runtime }`, `ports: ["3000:3000"]`, `depends_on: db: condition:
  service_healthy`, ambiente:
  - `DATABASE_URL=postgres://catraca:catraca@db:5432/catraca`
  - `PARTNER_API_KEY=${PARTNER_API_KEY:-catraca-partner-key-2026}` (D4; trocável para X04)
  - `GATEWAY_DELAY_SCALE="1"` fixo (D8: o modo padrão nunca é alterado pelo ambiente do host)
  - `PORT=3000`
- healthcheck do `app`: `node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"`,
  intervalo 2 s, 30 tentativas, `start_period` 5 s.

### 3.2 `docker-compose.gates.yml`

- `db`: mesma imagem, `tmpfs: /var/lib/postgresql/data`, mesmo healthcheck, sem `ports`.
- `test`: `build: { context: ., target: test }`, `depends_on: db: service_healthy`, ambiente
  `DATABASE_URL` igual ao acima, `PARTNER_API_KEY=catraca-partner-key-2026`, `GATEWAY_DELAY_SCALE=0.02`,
  comando:
  `sh -c "echo '== tsc --noEmit ==' && npx tsc --noEmit -p tsconfig.json && echo '== vitest ==' && npx vitest run"`.
- Nenhuma porta publicada (os gates rodam com o produto no ar sem conflito na 3000).

### 3.3 Scripts

Todos com `#!/bin/sh`, `set -eu` e `cd "$(dirname "$0")/.."`.

| Script | Comando |
|--------|---------|
| `scripts/up.sh` | `docker compose -p catraca up -d --build --wait` |
| `scripts/down.sh` | `docker compose -p catraca down --remove-orphans` (preserva o volume `pgdata`) |
| `scripts/gates.sh` | `trap 'docker compose -p catraca-gates -f docker-compose.gates.yml down -v --remove-orphans' EXIT` e depois `docker compose -p catraca-gates -f docker-compose.gates.yml up --build --abort-on-container-exit --exit-code-from test` |

`package.json`:

```json
"scripts": { "up": "sh scripts/up.sh", "down": "sh scripts/down.sh", "gates": "sh scripts/gates.sh" }
```

Nenhum outro script. `npm install` nunca roda no host; `package-lock.json` é gerado dentro de container
(`docker run --rm -v "$PWD":/w -w /w docker.io/library/node:22-bookworm-slim npm install --package-lock-only`).

### 3.4 `Dockerfile`

```
deps    : FROM docker.io/library/node:22-bookworm-slim; WORKDIR /app; COPY package.json package-lock.json; RUN npm ci
build   : FROM deps; COPY tsconfig*.json src; RUN npx tsc -p tsconfig.build.json
test    : FROM build; COPY tests vitest.config.ts migrations
runtime : FROM docker.io/library/node:22-bookworm-slim; ENV NODE_ENV=production; WORKDIR /app;
          COPY package.json package-lock.json; RUN npm ci --omit=dev && npm cache clean --force;
          COPY --from=build /app/dist ./dist; COPY migrations ./migrations; USER node; EXPOSE 3000;
          CMD ["node", "dist/server.js"]
```

### 3.5 Dependências

Produção: `fastify@5`, `@fastify/formbody`, `@fastify/cookie`, `pg`. Desenvolvimento: `typescript`, `vitest`,
`@types/node`, `@types/pg`. Versões exatas fixadas no `package-lock.json`. Nenhuma dependência nativa.

## 4. Schema (`migrations/001_schema.sql`)

Única migração do workstream (§9). Features posteriores não criam tabela; coluna nova exige
`migrations/00N_*.sql` e emenda no design contract.

```sql
CREATE TABLE users (
  id            text PRIMARY KEY CHECK (id ~ '^usr_[a-z0-9]{8}$'),
  name          text NOT NULL CHECK (length(btrim(name)) > 0),
  email         text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('participant','organizer')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower_uq ON users (lower(email));

CREATE TABLE sessions (
  id         text PRIMARY KEY,                       -- 32 bytes aleatórios em base64url
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE events (
  id           text PRIMARY KEY CHECK (id ~ '^evt_[a-z0-9]{8}$'),
  organizer_id text NOT NULL REFERENCES users(id),
  name         text NOT NULL CHECK (length(btrim(name)) > 0),
  venue        text NOT NULL CHECK (length(btrim(venue)) > 0),
  starts_at    timestamptz NOT NULL,
  capacity     integer NOT NULL CHECK (capacity >= 1),
  price_cents  integer NOT NULL CHECK (price_cents > 0),
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','cancelled')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz NULL,
  cancelled_at timestamptz NULL
);
CREATE INDEX events_organizer_idx ON events (organizer_id);
CREATE INDEX events_status_idx ON events (status);

CREATE TABLE tickets (
  id                 text PRIMARY KEY CHECK (id ~ '^tkt_[a-z0-9]{8}$'),
  code               char(8) NOT NULL UNIQUE CHECK (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  event_id           text NOT NULL REFERENCES events(id),
  user_id            text NULL REFERENCES users(id),
  buyer_email        text NOT NULL,
  channel            text NOT NULL CHECK (channel IN ('web','partner')),
  price_cents        integer NOT NULL CHECK (price_cents > 0),
  status             text NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending','confirmed','declined','cancelled','refunded')),
  checked_in_at      timestamptz NULL,
  card_last4         char(4) NOT NULL CHECK (card_last4 ~ '^[0-9]{4}$'),
  gateway_outcome    text NOT NULL CHECK (gateway_outcome IN ('approved','declined')),
  gateway_respond_at timestamptz NOT NULL,
  resolved_at        timestamptz NULL,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tickets_event_status_idx ON tickets (event_id, status);
CREATE INDEX tickets_user_idx ON tickets (user_id);
CREATE INDEX tickets_pending_due_idx ON tickets (gateway_respond_at) WHERE status = 'pending';

CREATE VIEW event_stats AS
SELECT e.id                                                                  AS event_id,
       e.capacity                                                            AS capacity,
       e.status                                                              AS event_status,
       count(t.id) FILTER (WHERE t.status = 'pending')::int                  AS pending,
       count(t.id) FILTER (WHERE t.status = 'confirmed')::int                AS confirmed,
       count(t.id) FILTER (WHERE t.status = 'declined')::int                 AS declined,
       count(t.id) FILTER (WHERE t.status = 'cancelled')::int                AS cancelled,
       count(t.id) FILTER (WHERE t.status = 'refunded')::int                 AS refunded,
       count(t.id) FILTER (WHERE t.status = 'confirmed'
                             AND t.checked_in_at IS NOT NULL)::int           AS checkins,
       count(t.id) FILTER (WHERE t.status IN ('pending','confirmed'))::int   AS occupied,
       CASE WHEN e.status = 'cancelled' THEN 0
            ELSE e.capacity - count(t.id) FILTER (WHERE t.status IN ('pending','confirmed'))::int
       END                                                                   AS available,
       coalesce(sum(t.price_cents) FILTER (WHERE t.status = 'confirmed'), 0)::int AS revenue_cents
FROM events e
LEFT JOIN tickets t ON t.event_id = e.id
GROUP BY e.id;
```

`schema_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())` é criada pelo
executor, não pela migração.

## 5. Interfaces providas (assinaturas exatas)

Todos os módulos são ESM (`"type": "module"`, `module: NodeNext`); imports internos usam sufixo `.js`.

### 5.1 `src/domain.ts`

```ts
export type UserRole = 'participant' | 'organizer';
export type EventStatus = 'draft' | 'published' | 'cancelled';
export type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';
export type TicketChannel = 'web' | 'partner';
export type GatewayOutcome = 'approved' | 'declined';

export interface SessionUser { id: string; name: string; email: string; role: UserRole }

export interface EventRow {
  id: string; organizerId: string; name: string; venue: string; startsAt: Date;
  capacity: number; priceCents: number; status: EventStatus;
  createdAt: Date; updatedAt: Date; publishedAt: Date | null; cancelledAt: Date | null;
}

export interface TicketRow {
  id: string; code: string; eventId: string; userId: string | null; buyerEmail: string;
  channel: TicketChannel; priceCents: number; status: TicketStatus; checkedInAt: Date | null;
  cardLast4: string; gatewayOutcome: GatewayOutcome; gatewayRespondAt: Date;
  resolvedAt: Date | null; createdAt: Date;
}

export interface EventStats {
  eventId: string; capacity: number; eventStatus: EventStatus;
  pending: number; confirmed: number; declined: number; cancelled: number; refunded: number;
  checkins: number; occupied: number; available: number; revenueCents: number;
}

export const TICKET_STATUS_LABEL: Readonly<Record<TicketStatus, string>>;
// { pending: 'pendente', confirmed: 'confirmado', declined: 'recusado', cancelled: 'cancelado', refunded: 'estornado' }
export const EVENT_STATUS_LABEL: Readonly<Record<EventStatus, string>>;
// { draft: 'rascunho', published: 'publicado', cancelled: 'cancelado' }
```

### 5.2 `src/config.ts`

```ts
export interface AppConfig {
  port: number;              // PORT, padrão 3000
  databaseUrl: string;       // DATABASE_URL, obrigatório
  partnerApiKey: string;     // PARTNER_API_KEY, padrão 'catraca-partner-key-2026'
  gatewayDelayScale: number; // GATEWAY_DELAY_SCALE, padrão 1; > 0, senão erro na partida
}
export function loadConfig(env?: NodeJS.ProcessEnv): AppConfig;
```

### 5.3 `src/ids.ts`

```ts
export type IdPrefix = 'usr' | 'evt' | 'tkt';
export function newId(prefix: IdPrefix): string; // prefix + '_' + 8 chars de [a-z0-9] via crypto.randomInt
```

### 5.4 `src/db.ts`

```ts
import type pg from 'pg';
export type Queryable = pg.Pool | pg.PoolClient;
export function createPool(opts?: { connectionString?: string; max?: number }): pg.Pool; // max padrão 10
export function getPool(): pg.Pool;          // singleton preguiçoso a partir de loadConfig().databaseUrl
export async function closePool(): Promise<void>;
export async function withTx<T>(fn: (tx: pg.PoolClient) => Promise<T>, pool?: pg.Pool): Promise<T>;
// BEGIN; fn; COMMIT. Exceção: ROLLBACK e relança. Sempre release().
export async function lockEvent(tx: pg.PoolClient, eventId: string): Promise<EventRow | null>;
// SELECT * FROM events WHERE id = $1 FOR UPDATE (D7). null se não existe.
export async function getEventStats(q: Queryable, eventId: string): Promise<EventStats | null>;
// SELECT * FROM event_stats WHERE event_id = $1 (D6, única fonte de R05/R12)
export function mapEventRow(row: Record<string, unknown>): EventRow;
export function mapTicketRow(row: Record<string, unknown>): TicketRow;
```

### 5.5 `src/auth.ts`

```ts
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
export const SESSION_COOKIE = 'sid';
export const SESSION_TTL_SECONDS = 604800;
export async function hashPassword(password: string): Promise<string>;   // 'scrypt$<saltB64>$<hashB64>', N=16384, r=8, p=1, keylen 64
export async function verifyPassword(password: string, stored: string): Promise<boolean>; // timingSafeEqual
export async function createSession(userId: string, q?: Queryable): Promise<string>;
export async function destroySession(sessionId: string, q?: Queryable): Promise<void>;
export async function loadSessionUser(sessionId: string | undefined, q?: Queryable): Promise<SessionUser | null>;
export function registerSessionHook(app: FastifyInstance): void; // onRequest: request.user = loadSessionUser(cookie sid)
export function requireRole(role: UserRole | UserRole[]): preHandlerAsyncHookHandler;
declare module 'fastify' { interface FastifyRequest { user: SessionUser | null } }
```

Comportamento de `requireRole`: sem usuário, `303` com `Location: /login`; papel diferente, `403` com
`page()` contendo `<p class="error" data-error>Acesso restrito.</p>` e nenhum dado do recurso.

Cookie: `sid=<id>; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800` (sem `Secure`, ambiente HTTP local).
Sessão expirada ou inexistente equivale a visitante.

### 5.6 `src/html.ts`

```ts
import type { FastifyReply } from 'fastify';
export interface PageOptions { title: string; body: string; user?: SessionUser | null }
export function esc(value: unknown): string;          // escapa & < > " '; null/undefined -> ''
export function errorMessage(message: string): string; // '<p class="error" data-error>' + esc(message) + '</p>'
export function page(opts: PageOptions): string;       // documento HTML completo, lang="pt-BR", charset utf-8
export function sendPage(reply: FastifyReply, status: number, opts: PageOptions): FastifyReply;
```

Convenção: `body` já chega escapado; todo valor dinâmico passa por `esc`. O cabeçalho de `page` mostra:
logado, `<span data-session-user="<email>" data-session-role="<role>">` + formulário `POST /logout`;
visitante, links `/login` e `/signup` e nenhum atributo `data-session-user`. Organizador vê link
`/org/events`; participante vê link `/me/tickets`.

### 5.7 `src/format.ts` (D12)

```ts
export const TIME_ZONE = 'America/Sao_Paulo';
export function formatBRL(cents: number): string;                    // 35000 -> 'R$ 350,00'; 123400 -> 'R$ 1.234,00'
export function parseReaisToCents(raw: string): number | null;       // '150' | '150,00' | '150.00' -> 15000; regex ^\d{1,7}([.,]\d{1,2})?$
export function parseLocalDateTime(raw: string): Date | null;        // 'YYYY-MM-DDTHH:MM' como -03:00; inválido -> null
export function toIsoSaoPaulo(d: Date): string;                      // '2026-12-05T21:00:00-03:00'
export function toLocalInputValue(d: Date): string;                  // 'YYYY-MM-DDTHH:MM' em -03:00
export function formatDateTimeBR(d: Date): string;                   // '05/12/2026 21:00'
export function normalizeEmail(raw: string): string;                 // trim().toLowerCase()
export function isValidEmail(email: string): boolean;                // ^[^\s@]+@[^\s@]+\.[^\s@]+$ (usado por signup, F03 e F05)
```

### 5.8 `src/jobs.ts` (ponto de extensão para F03)

```ts
export interface RunningJob { stop(): Promise<void> }
export interface BackgroundJob { name: string; start(): RunningJob }
export const backgroundJobs: BackgroundJob[] = []; // F03 acrescenta { name: 'gateway-worker', start: ... }
```

### 5.9 `src/tools/run-tool.ts` (base das ferramentas D14)

```ts
export async function runTool(main: (args: string[]) => Promise<unknown>): Promise<void>;
// chama main(process.argv.slice(2)), imprime JSON.stringify(resultado) em stdout, fecha o pool,
// exit 0; erro: imprime {"error":"<mensagem>"} e exit 1. Nunca abre porta HTTP.
```

### 5.10 `src/app.ts` e `src/server.ts`

```ts
export async function buildApp(): Promise<FastifyInstance>;
// registra @fastify/formbody, @fastify/cookie, registerSessionHook, GET /healthz,
// registerAccountRoutes, registerOrgRoutes, registerVitrineRoutes, registerPartnerRoutes,
// setNotFoundHandler (404 page 'Página não encontrada.'), setErrorHandler (500 genérico, sem stack).
```

`server.ts`: `loadConfig()`, espera o banco (tentativas a cada 1 s por até 60 s), `runMigrations`,
`runSeed`, `buildApp`, `listen({ host: '0.0.0.0', port })`, inicia cada item de `backgroundJobs`; em
`SIGTERM`/`SIGINT` para jobs, fecha app e pool.

### 5.11 Migração e seed

```ts
export async function runMigrations(pool: pg.Pool, dir?: string): Promise<string[]>; // dir padrão 'migrations'; retorna versões aplicadas agora
export async function runSeed(pool: pg.Pool): Promise<void>;
```

`runMigrations` usa `pg_advisory_lock(727001)`, cria `schema_migrations` se faltar, aplica em ordem lexical
cada `NNN_*.sql` ainda não registrado, um por transação. `runSeed` insere com
`INSERT ... ON CONFLICT DO NOTHING` (D4):

| id | name | email | senha | role |
|----|------|-------|-------|------|
| `usr_seedorga` | Organizador A | `org.a@catraca.dev` | `catraca123` | organizer |
| `usr_seedorgb` | Organizador B | `org.b@catraca.dev` | `catraca123` | organizer |
| `usr_seedpart` | Participante Seed | `participante@catraca.dev` | `catraca123` | participant |

## 6. Esqueletos que outras features substituem

Para que nenhuma feature de W2/W3 precise editar `src/app.ts` (fonte de conflito em waves paralelas), a F01
cria os módulos abaixo já registrados em `buildApp`. Cada feature dona substitui o CONTEÚDO do arquivo,
mantendo o nome e a assinatura exportada.

| Arquivo | Export | Conteúdo na F01 | Dono que substitui |
|---------|--------|-----------------|--------------------|
| `src/events/routes.ts` | `registerOrgRoutes(app: FastifyInstance): Promise<void>` | só `GET /org/events` com `preHandler: requireRole('organizer')`, página "Área do organizador" sem lista | F02 (substitui o arquivo inteiro) |
| `src/vitrine/routes.ts` | `registerVitrineRoutes(app: FastifyInstance): Promise<void>` | `GET /` com `page()` título "Catraca" e texto "Vitrine em construção." | F04 |
| `src/partner/routes.ts` | `registerPartnerRoutes(app: FastifyInstance): Promise<void>` | nenhuma rota | F05 |
| `src/jobs.ts` | `backgroundJobs` | array vazio | F03 (acrescenta o worker) |

O esqueleto de `/org/events` existe só para provar F01-C06; não lista eventos nem cria rotas além dessa.

## 7. Rotas HTTP

| Método e rota | Entrada | Sucesso | Erro |
|---------------|---------|---------|------|
| `GET /healthz` | - | 200 `{"ok":true}` (faz `SELECT 1`) | 503 `{"ok":false}` |
| `GET /signup` | - | 200 formulário `name`, `email`, `password` | - |
| `POST /signup` | urlencoded `name`, `email`, `password` | cria `participant`, cria sessão, `Set-Cookie sid`, 303 `Location: /` | 422 com formulário e `data-error` (campo vazio, e-mail inválido, senha < 6, e-mail já usado - comparação sem caixa) |
| `GET /login` | - | 200 formulário `email`, `password` | - |
| `POST /login` | urlencoded `email`, `password` | nova sessão, `Set-Cookie sid`, 303 `Location: /org/events` (organizer) ou `/` (participant) | 401 com formulário e `<p class="error" data-error>E-mail ou senha inválidos.</p>` |
| `POST /logout` | cookie | apaga a linha em `sessions`, expira o cookie, 303 `Location: /` | sem sessão: 303 `/` |
| `GET /org/events` | cookie | organizer: 200 (esqueleto) | visitante 303 `/login`; participante 403 |
| `GET /` | - | 200 (esqueleto) | - |

E-mails são normalizados com `trim().toLowerCase()`. Regex de e-mail: `^[^\s@]+@[^\s@]+\.[^\s@]+$`.
Mensagens de erro de signup: "Informe o nome.", "E-mail inválido.", "A senha precisa ter pelo menos 6
caracteres.", "Este e-mail já está cadastrado.".

## 8. Regras de negócio atendidas

- **R13** (parte de acesso): participante e visitante não acessam `/org/*` (`requireRole('organizer')`,
  D10). O isolamento entre organizadores é da F02.
- Contas de organizador só pela seed: `POST /signup` sempre cria `participant`; não há campo de papel.
- R05/R12: a definição única de ocupadas, disponíveis e números do painel mora na view `event_stats` (D6).
  A F01 testa a view com linhas inseridas diretamente; as features consumidoras nunca recalculam.

## 9. Testes adicionados aos gates

| Arquivo | Cobre |
|---------|-------|
| `tests/f01/migrate.test.ts` | `runMigrations` duas vezes: segunda retorna `[]`; as 4 tabelas e a view existem |
| `tests/f01/seed.test.ts` | `runSeed` duas vezes sem erro; exatamente 3 usuários `@catraca.dev` com papéis corretos; hash `scrypt$` |
| `tests/f01/auth.test.ts` | `hashPassword`/`verifyPassword` (certo, errado, hash malformado); signup, e-mail duplicado (inclusive caixa diferente) 422, login 303 com cookie `HttpOnly` e `SameSite=Lax`, senha errada 401, logout apaga sessão e o `sid` antigo deixa de autenticar |
| `tests/f01/access.test.ts` | `/org/events`: visitante 303 `/login`, participante 403, organizer 200 |
| `tests/f01/event-stats.test.ts` | view com tickets inseridos: pending, confirmed, declined, cancelled, refunded, checkins (só confirmados com `checked_in_at`), occupied, available, revenue; `available = 0` para evento cancelado |
| `tests/f01/db.test.ts` | `withTx` faz rollback em exceção; `lockEvent` bloqueia segunda transação até o commit da primeira; retorna `null` para id inexistente |
| `tests/f01/format.test.ts` | `formatBRL`, `parseReaisToCents` (aceitos e rejeitados), `parseLocalDateTime`, `toIsoSaoPaulo` |
| `tests/f01/html.test.ts` | `esc` em `<script>`, aspas e `&`; `page` com e sem usuário |

Testes usam dados únicos (ids e e-mails aleatórios) e não truncam tabelas; `globalSetup` migra e semeia.
`tests/helpers/factories.ts` (usado por F02 e F03):

```ts
export async function createUser(opts?: { role?: UserRole; email?: string; password?: string }): Promise<SessionUser>;
export async function createEvent(opts: { organizerId: string; status?: EventStatus; capacity?: number;
  priceCents?: number; startsAt?: Date; name?: string; venue?: string }): Promise<EventRow>;
export async function insertTicket(opts: { eventId: string; status: TicketStatus; priceCents?: number;
  checkedIn?: boolean; userId?: string | null; channel?: TicketChannel }): Promise<TicketRow>;
```

## 10. Documentos do harness

- `AGENTS.md`: seções "Comandos" (`npm run up`, `npm run down`, `npm run gates`, o que cada um faz),
  "Endereços e credenciais" (D3, D4), "Regras do projeto" (D1..D14 resumidas com link para
  `plans/P001-design-contract.md` §17; proibido `npm install` no host; proibido recalcular R05/R12 fora de
  `event_stats`; toda mudança de ocupação ou status do evento sob `lockEvent`; relatórios imutáveis;
  implementador não avalia), "Pontos de extensão" (§6 desta spec, `registerManageSection` da F02),
  "Mapa dos artefatos" (`docs/brief.md`, `docs/prd.md`, `plans/`, `features/F0X-*/{spec,plan,contract}.md`,
  `features/F0X-*/reports/`, `project-state.json`, `migrations/`, `src/`, `tests/`, `scripts/`).
- `CLAUDE.md`: uma linha, "Leia e siga `AGENTS.md`."
- `README.md` mínimo: como rodar (3 comandos), endereços, credenciais, chave de parceiro. S006 completa.
- `project-state.json`:

```json
{
  "project": "catraca",
  "schemaVersion": 1,
  "statusEnum": ["pending", "in_progress", "in_review", "done"],
  "features": [
    { "id": "F01", "folder": "features/F01-fundacao", "wave": 1, "status": "in_progress", "pr": null, "latestReport": null },
    { "id": "F02", "folder": "features/F02-eventos", "wave": 2, "status": "pending", "pr": null, "latestReport": null },
    { "id": "F03", "folder": "features/F03-ingressos", "wave": 2, "status": "pending", "pr": null, "latestReport": null },
    { "id": "F04", "folder": "features/F04-vitrine", "wave": 3, "status": "pending", "pr": null, "latestReport": null },
    { "id": "F05", "folder": "features/F05-api-parceiros", "wave": 3, "status": "pending", "pr": null, "latestReport": null },
    { "id": "F06", "folder": "features/F06-checkin-painel", "wave": 3, "status": "pending", "pr": null, "latestReport": null },
    { "id": "F07", "folder": "features/F07-cancelamento", "wave": 4, "status": "pending", "pr": null, "latestReport": null }
  ]
}
```

Features de W2 em diante não editam `project-state.json` nem `AGENTS.md` nos seus PRs; o orquestrador
atualiza ambos na `main` depois de cada avaliação (evita conflito entre branches paralelas).

## 11. Decisões locais

1. **Esqueletos pré-registrados** (§6) para F02, F04, F05 e o registro `backgroundJobs` para F03: elimina
   edição concorrente de `src/app.ts` e `src/server.ts` nas waves paralelas.
2. **Helpers compartilhados na F01**: `src/format.ts`, `src/ids.ts`, `src/domain.ts`,
   `tests/helpers/factories.ts`, `src/tools/run-tool.ts`, para F02 e F03 não duplicarem código em paralelo.
3. **Coluna `resolved_at`** em `tickets` (instante em que o worker aplicou a resposta do gateway), coberta
   pelo "..." de D5; permite ao avaliador medir a temporização do gateway por SQL.
4. **CHECKs de formato** em ids (`usr_|evt_|tkt_` + 8 de `[a-z0-9]`) e código (alfabeto D12).
5. **`event_stats` sem `greatest(...,0)`**: segue D6 literalmente; um valor negativo seria sinal de violação
   de R07 e deve aparecer, não ser mascarado.
6. **Marcador de sessão** `data-session-user`/`data-session-role` no cabeçalho de `page`: extensão de D13
   que permite ao avaliador verificar login e logout por `curl`.
7. **Redirecionamentos** usam 303. Login redireciona organizador para `/org/events` e participante para `/`.
8. **Senha mínima de 6 caracteres** no signup (a seed usa 9).
9. **Imagens totalmente qualificadas** (`docker.io/library/...`) por causa do podman no kalevala.
10. **`GATEWAY_DELAY_SCALE` fixo em `1`** no `docker-compose.yml` (não herda do host); `PARTNER_API_KEY`
    herda do host com padrão, exigido por X04. Nos gates, `GATEWAY_DELAY_SCALE=0.02`.
11. **`fileParallelism: false`** no Vitest: suíte determinística contra um único Postgres.
12. **README mínimo** já na F01, porque F01-C04 referencia as credenciais do README.
