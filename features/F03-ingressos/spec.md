# F03 - Motor de ingressos e gateway simulado: spec

> Fontes: `docs/brief.md` (R05..R09, R11 na parte do gateway, "Gateway de pagamento simulado", ordem de
> erros da API), `plans/P001-design-contract.md` §17 (D5, D6, D7, D8, D12, D14) e §5.1, `docs/prd.md` §3.1,
> §6 (F03-C01..C09) e §7 (X02). Wave 2, em paralelo com F02. Depende só da F01 já mergeada.

## 1. Escopo

### Dentro

- `purchaseTicket`: validação, lock do evento, checagem de vaga, preço congelado, código único, decisão do
  gateway simulado gravada no ingresso, resposta imediata (R05, R06, R07, R09, D7, D8, D12).
- Gateway simulado pela tabela do brief, com `GATEWAY_DELAY_SCALE` (D8).
- Worker de 250 ms no processo `app` com `UPDATE` condicional `WHERE id = $1 AND status = 'pending'` (R08, R11).
- Consultas: `getTicket`, `listTicketsByUser`, `findTicketByCode`.
- Ferramentas D14 em `src/tools/` para o avaliador criar eventos de teste, comprar, inspecionar e disparar
  rajadas concorrentes sem HTTP.

### Fora

- Rotas HTTP de compra: vitrine (F04) e API de parceiros (F05). A F03 não registra rota nenhuma.
- Marcação de check-in (F06) e cascata de cancelamento (F07); a F03 só garante que o worker não sobrescreve
  `cancelled`/`refunded`.
- Criação de evento pela interface (F02); a ferramenta `make-event` grava direto no banco para teste.

## 2. Arquivos e módulos

| Caminho | Ação | Conteúdo |
|---------|------|----------|
| `src/tickets/types.ts` | novo | `TicketView`, `UserTicketView`, `PurchaseInput`, `PurchaseResult` |
| `src/tickets/card.ts` | novo | `isValidCardNumber`, `cardLast4` |
| `src/tickets/code.ts` | novo | `TICKET_CODE_ALPHABET`, `generateTicketCode` |
| `src/tickets/gateway.ts` | novo | `GATEWAY_RULES`, `decideGateway` |
| `src/tickets/service.ts` | novo | `purchaseTicket`, `getTicket`, `listTicketsByUser`, `findTicketByCode`, `toTicketView` |
| `src/tickets/worker.ts` | novo | `processDueTickets`, `startGatewayWorker` |
| `src/jobs.ts` | EDITA (só acrescenta) | entrada `{ name: 'gateway-worker', start: () => startGatewayWorker() }` |
| `src/tools/make-event.ts` | novo | fixture de evento (§8) |
| `src/tools/purchase.ts` | novo | compra única (§8) |
| `src/tools/ticket.ts` | novo | `getTicket` (§8) |
| `src/tools/user-tickets.ts` | novo | `listTicketsByUser` (§8) |
| `src/tools/find-ticket.ts` | novo | `findTicketByCode` (§8) |
| `src/tools/burst.ts` | novo | rajada concorrente (§8) |
| `tests/f03/*.test.ts`, `tests/f03/helpers.ts` | novos | §10 |

A F03 não edita `src/app.ts`, `src/server.ts`, `src/db.ts`, `src/domain.ts`, `migrations/`, `tests/helpers/`,
`src/events/*`, `AGENTS.md` nem `project-state.json`. A única edição em arquivo existente é o acréscimo em
`src/jobs.ts`.

## 3. Interfaces consumidas (F01)

`withTx`, `lockEvent`, `getEventStats`, `getPool`, `createPool`, `mapTicketRow`, `mapEventRow`, `Queryable`
(`src/db.ts`); `newId` (`src/ids.ts`); `normalizeEmail`, `isValidEmail`, `toIsoSaoPaulo` (`src/format.ts`);
`TicketRow`, `TicketStatus`, `TicketChannel`, `GatewayOutcome`, `EventStats` (`src/domain.ts`);
`loadConfig().gatewayDelayScale` (`src/config.ts`); `backgroundJobs`, `RunningJob` (`src/jobs.ts`);
`runTool` (`src/tools/run-tool.ts`); `createUser`, `createEvent`, `insertTicket` (`tests/helpers/factories.ts`).
Tabela `tickets` e view `event_stats` de `migrations/001_schema.sql`.

## 4. Interfaces providas (assinaturas exatas)

### 4.1 `src/tickets/types.ts`

```ts
import type { TicketChannel, TicketStatus } from '../domain.js';

export interface TicketView {
  ticketId: string;
  code: string;
  eventId: string;
  status: TicketStatus;
  checkedIn: boolean;          // checked_in_at IS NOT NULL
  channel: TicketChannel;
  buyerEmail: string;
  userId: string | null;
  priceCents: number;          // preço congelado na compra (R03, R12)
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface UserTicketView extends TicketView {
  eventName: string;
  eventStartsAt: Date;
}

export interface PurchaseInput {
  eventId: string;
  channel: TicketChannel;      // 'web' (F04) | 'partner' (F05)
  buyerEmail: string;          // web: e-mail do participante logado
  userId: string | null;       // web: obrigatório; partner: null
  cardNumber: string;          // exatamente 16 dígitos
}

export type PurchaseError = 'invalid_request' | 'event_not_available' | 'sold_out';

export type PurchaseResult =
  | { ok: true; ticket: TicketView }
  | { ok: false; error: PurchaseError };
```

### 4.2 `src/tickets/service.ts`

```ts
import type pg from 'pg';
export async function purchaseTicket(
  input: PurchaseInput,
  opts?: { pool?: pg.Pool; random?: () => number },
): Promise<PurchaseResult>;
export async function getTicket(ticketId: string): Promise<TicketView | null>;
export async function listTicketsByUser(userId: string): Promise<UserTicketView[]>; // created_at DESC
export async function findTicketByCode(eventId: string, code: string): Promise<TicketView | null>;
export function toTicketView(row: TicketRow): TicketView;
```

- `getTicket`: qualquer canal; `null` se não existe (F05 responde `ticket_not_found`).
- `listTicketsByUser`: `tickets JOIN events` filtrado por `user_id`; nunca inclui ingresso de outro usuário
  nem compras de parceiro (que têm `user_id NULL`).
- `findTicketByCode(eventId, code)`: normaliza `code.trim().toUpperCase()`; `WHERE code = $1 AND event_id = $2`.
  Código inexistente ou de outro evento retornam `null` (primeira linha de R10, consumida pela F06).

### 4.3 `src/tickets/card.ts`, `code.ts`, `gateway.ts`

```ts
export function isValidCardNumber(value: unknown): value is string; // typeof string && /^\d{16}$/
export function cardLast4(cardNumber: string): string;

export const TICKET_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // D12
export function generateTicketCode(randomInt?: (max: number) => number): string; // 8 chars; padrão crypto.randomInt

export interface GatewayRule { suffix: string | null; outcome: GatewayOutcome; minMs: number; maxMs: number }
export const GATEWAY_RULES: readonly GatewayRule[];
export const GATEWAY_TICK_MARGIN_MS = 500;
export interface GatewayDecision { outcome: GatewayOutcome; delayMs: number }
export function decideGateway(cardNumber: string, opts?: { scale?: number; random?: () => number }): GatewayDecision;
```

`GATEWAY_RULES` (brief, literal):

| `suffix` | `outcome` | `minMs` | `maxMs` |
|----------|-----------|---------|---------|
| `0001` | approved | 2000 | 5000 |
| `0002` | declined | 2000 | 5000 |
| `0003` | approved | 30000 | 40000 |
| `0004` | declined | 30000 | 40000 |
| `null` (qualquer outro final) | declined | 2000 | 5000 |

`decideGateway`: escolhe a regra pelos 4 últimos dígitos; `delayMs = round((minMs + random() * (maxMs -
minMs - GATEWAY_TICK_MARGIN_MS)) * scale)`. `scale` padrão `loadConfig().gatewayDelayScale` (1 no produto).
A margem de 500 ms reserva espaço para o ciclo de 250 ms do worker, de modo que o status observado mude
dentro da janela do brief (decisão local 2).

### 4.4 `src/tickets/worker.ts`

```ts
import type pg from 'pg';
import type { RunningJob } from '../jobs.js';
export const GATEWAY_WORKER_INTERVAL_MS = 250;
export async function processDueTickets(opts?: { pool?: pg.Pool; limit?: number }): Promise<number>;
export function startGatewayWorker(opts?: {
  intervalMs?: number; pool?: pg.Pool; onError?: (err: unknown) => void;
}): RunningJob;
```

`processDueTickets` (D8, literal no `UPDATE`):

1. `SELECT id, gateway_outcome FROM tickets WHERE status = 'pending' AND gateway_respond_at <= clock_timestamp()
   ORDER BY gateway_respond_at LIMIT $1` (`limit` padrão 500; usa o índice parcial da F01).
2. Para cada linha: `UPDATE tickets SET status = $2, resolved_at = clock_timestamp() WHERE id = $1 AND status
   = 'pending'`, com `$2 = 'confirmed'` se `approved`, senão `'declined'`.
3. Retorna a soma de `rowCount` (linhas efetivamente resolvidas).

`startGatewayWorker`: laço com `setTimeout` encadeado (próximo ciclo só depois do anterior terminar, sem
sobreposição), intervalo 250 ms; erro em um ciclo é registrado via `onError` (padrão `console.error`) e o laço
continua; `stop()` cancela o próximo ciclo e aguarda o ciclo em andamento. Fila durável: o estado está só no
banco, então ingressos vencidos durante um restart são resolvidos no primeiro ciclo após a subida.

### 4.5 `src/jobs.ts` (acréscimo)

```ts
import { startGatewayWorker } from './tickets/worker.js';
export const backgroundJobs: BackgroundJob[] = [
  { name: 'gateway-worker', start: () => startGatewayWorker() },
];
```

## 5. Fluxo de `purchaseTicket` (ordem obrigatória)

1. **Validação, antes de qualquer acesso ao banco** -> `invalid_request` se: `eventId` não é string não vazia;
   `channel` fora de `web|partner`; `buyerEmail` não passa em `isValidEmail(normalizeEmail(...))`;
   `cardNumber` não passa em `isValidCardNumber`; `channel = 'web'` sem `userId`; `channel = 'partner'` com
   `userId`. Nenhuma linha é criada.
2. `decideGateway(cardNumber)` (puro, fora da transação).
3. `withTx(fn, opts.pool)`:
   1. `ev = await lockEvent(tx, eventId)` (D7). `ev === null` ou `ev.status !== 'published'` ->
      `event_not_available` (cobre inexistente, rascunho e cancelado, R02).
   2. `stats = await getEventStats(tx, eventId)` (D6). `stats.available <= 0` -> `sold_out` (R07).
   3. Inserção com preço congelado `ev.priceCents` (R03) e tempos do mesmo relógio:

      ```sql
      WITH clock AS (SELECT clock_timestamp() AS ts)
      INSERT INTO tickets (id, code, event_id, user_id, buyer_email, channel, price_cents, status,
                           card_last4, gateway_outcome, gateway_respond_at, created_at)
      SELECT $1, $2, $3, $4, $5, $6, $7, 'pending', $8, $9,
             clock.ts + make_interval(secs => $10::double precision / 1000), clock.ts
      FROM clock
      ON CONFLICT DO NOTHING
      RETURNING *
      ```

      Sem linha retornada (colisão de `code` ou `id`): gera novo código e id e repete, até 10 tentativas;
      depois disso lança erro. `ON CONFLICT DO NOTHING` evita abortar a transação.
4. Retorna `{ ok: true, ticket: toTicketView(row) }` com `status: 'pending'` sem esperar o gateway (R06).

O número completo do cartão nunca é persistido nem registrado em log (D5): só `card_last4`.

## 6. Regras de negócio

| Regra | Como |
|-------|------|
| R05 | ocupadas = pending + confirmed lidas de `event_stats` sob o lock; o ingresso nasce `pending` e ocupa vaga no mesmo commit |
| R06 | um ingresso por chamada; resposta imediata com `pending`; canal `web` ou `partner` |
| R07 | `available <= 0` sob `lockEvent` -> `sold_out`, nenhuma linha criada; lock de linha serializa compras simultâneas do mesmo evento |
| R08 | worker aplica `confirmed`/`declined`; `declined` deixa de contar em `occupied`, devolvendo a vaga |
| R09 | código de 8 chars do alfabeto D12, `UNIQUE` no banco, gerado com `crypto.randomInt` |
| R11 (parte) | `UPDATE ... WHERE id = $1 AND status = 'pending'`: resposta tardia não altera `cancelled`/`refunded` |
| R02 (parte) | rascunho, cancelado ou inexistente -> `event_not_available` |
| R03/R12 (parte) | `tickets.price_cents` = preço do evento no instante da compra, sob o mesmo lock que a edição de preço da F02 |

## 7. Concorrência (D7)

- Compras simultâneas do mesmo evento: cada transação espera o `SELECT ... FOR UPDATE` da linha do evento;
  a contagem em `event_stats` é feita depois de obter o lock e enxerga os commits anteriores (READ COMMITTED
  inicia um snapshot novo por comando). Resultado: no máximo `capacity` ingressos `pending|confirmed`.
- Compra x edição de lotação/preço (F02) e compra x cancelamento (F07): mesmo lock, ordem serial.
- Worker: não trava o evento. O `UPDATE` condicional é atômico por linha; se o cancelamento (F07) já mudou o
  status, o `WHERE status = 'pending'` não casa (após esperar o lock de linha, o Postgres reavalia o `WHERE`).
  Se o worker vence, o ingresso já `confirmed` vira `refunded` no cancelamento. Os dois desfechos respeitam R11.
- Pool do `app`: padrão `max = 10`; a rajada da ferramenta `burst` usa pool próprio (§8).

## 8. Ferramentas D14

Invocação: `docker compose -p catraca exec -T app node dist/tools/<nome>.js [args]`. Argumentos via
`node:util` `parseArgs`. Saída JSON em stdout (uma linha por objeto). Nenhuma abre porta HTTP. Nenhuma imprime
o número completo do cartão.

| Ferramenta | Argumentos | Saída |
|------------|------------|-------|
| `make-event.js` | `--capacity <n>` (obrigatório), `--price-cents <n>` (padrão 1000), `--status draft\|published\|cancelled` (padrão `published`), `--organizer <email>` (padrão `org.a@catraca.dev`), `--name <texto>` (padrão `tool-<id>`) | `{"id":"evt_...","status":"published","capacity":5,"priceCents":1000}`; data de início = agora + 30 dias; fixture de teste, grava direto no banco sem as validações da F02 |
| `purchase.js` | `--event <id>`, `--card <número>` (repetível: cada `--card` é uma compra, em sequência, no mesmo processo), `--email <e-mail>` (padrão `tool@example.com`), `--channel web\|partner` (padrão `partner`), `--user-email <e-mail>` (resolve `userId` e usa esse e-mail como comprador; implica `web`) | uma linha por `--card`: `{"ok":true,"elapsedMs":12,"ticket":{...TicketView}}` ou `{"ok":false,"elapsedMs":3,"error":"sold_out"}`; `elapsedMs` mede só a chamada de `purchaseTicket` |
| `ticket.js` | `<ticketId>` | `TicketView` ou `{"error":"ticket_not_found"}` |
| `user-tickets.js` | `--email <e-mail>` | array de `UserTicketView` do usuário |
| `find-ticket.js` | `--event <id>`, `--code <código>` | `TicketView` ou `null` |
| `burst.js` | `--rounds <n>` (padrão 1), `--count <n>` (padrão 30), `--capacity <n>` (padrão 5), `--card <número>` (padrão `4000000000000001`), `--event <id>` (opcional; só com `--rounds 1`) | uma linha por rodada e uma linha de resumo (abaixo); exit 0 se todas exatas, 1 caso contrário |

`burst.js`, por rodada:

1. Sem `--event`, cria um evento novo publicado com lotação `--capacity`, nome `burst-<runId>-<n>`
   (`runId` = 6 chars aleatórios por execução da ferramenta).
2. Cria um `pg.Pool` próprio com `max = count`, separado do pool do `app`, e pré-aquece `count` conexões
   (adquire todas ao mesmo tempo, registra os `pg_backend_pid()` distintos, libera).
3. Dispara `count` chamadas `purchaseTicket({ eventId, channel: 'partner', buyerEmail: 'burst<i>@example.com',
   userId: null, cardNumber }, { pool })` liberadas juntas por uma barreira (`Promise` única resolvida depois
   que todas foram criadas) e aguarda `Promise.all`.
4. Conta resultados e consulta `event_stats` e `count(*)` de tickets do evento.
5. Linha: `{"round":1,"eventId":"evt_...","ok":5,"sold_out":25,"other":0,"tickets":5,"occupied":5,"distinctBackends":30,"exact":true}`
   com as chaves exatamente nesta ordem (o contrato usa `grep` sobre ela), onde `exact` = `ok == capacidade disponível antes` e `sold_out == count - ok` e `tickets == ok` e
   `occupied <= capacity`.
6. Resumo final: `{"runId":"ab12cd","rounds":10,"exact":10,"allExact":true}`. Fecha o pool próprio.

## 9. Configuração

- `GATEWAY_DELAY_SCALE`: lido por `loadConfig()` (F01). Produto: `1` fixo no `docker-compose.yml`. Gates:
  `0.02` (2-4,5 s vira 40-90 ms; 30-39,5 s vira 600-790 ms).
- O worker só roda dentro do processo `app` (via `backgroundJobs`); ferramentas e testes chamam
  `processDueTickets` diretamente quando precisam de determinismo.

## 10. Testes adicionados aos gates

| Arquivo | Cobre |
|---------|-------|
| `tests/f03/card.test.ts` | 16 dígitos aceito; 15, 17, letras, espaços, número (tipo), vazio rejeitados; `cardLast4` |
| `tests/f03/gateway.test.ts` | cada linha de `GATEWAY_RULES` (0001, 0002, 0003, 0004, e outros finais 0000, 0005, 9999); com `random = () => 0` o atraso é `minMs * scale`; com `random = () => 0.999999` fica `<= (maxMs - 500) * scale`; `scale` 1 e 0.02 |
| `tests/f03/code.test.ts` | 8 chars, só do alfabeto D12; 10.000 códigos com taxa de repetição compatível com o espaço (sem repetição esperada) |
| `tests/f03/purchase.test.ts` | X02: `event_stats` antes `occupied 0 / available 2`, depois da compra `1 / 1` com o ingresso `pending`; retorno sem esperar o gateway (`< 1000 ms` com cartão 0003); `invalid_request` para cartão inválido sem criar linha; `sold_out` sem criar linha; `event_not_available` para inexistente, rascunho e cancelado; ordem dos erros (cartão inválido + evento inexistente -> `invalid_request`; cancelado e lotado -> `event_not_available`); preço congelado após `UPDATE events SET price_cents`; canal `web` grava `user_id`; `card_last4` gravado e nenhuma coluna com o número completo |
| `tests/f03/worker.test.ts` | com `gateway_respond_at` vencido: `approved -> confirmed`, `declined -> declined`, `available` volta a subir; `cancelled` e `refunded` com resposta vencida ficam como estão e `resolved_at` continua `NULL`; segunda execução não altera nada; `startGatewayWorker` real com escala 0.02 resolve cartão 0001 e 0004 em até 3 s e `stop()` encerra |
| `tests/f03/concurrency.test.ts` | 10 rodadas, cada uma em evento novo com lotação 5: 30 `purchaseTicket` simultâneas com pool próprio `max = 30` geram exatamente 5 `ok`, 25 `sold_out`, 5 linhas e `occupied = 5`; variante com 2 pendentes pré-existentes gera exatamente 3 `ok` |
| `tests/f03/queries.test.ts` | `getTicket` (existente e `null`); `listTicketsByUser` só do usuário, com `eventName`, ordem decrescente; `findTicketByCode` com código de outro evento `null`, minúsculas encontradas, inexistente `null` |

## 11. Decisões locais

1. **Ferramentas D14 da F03**: `make-event`, `purchase`, `ticket`, `user-tickets`, `find-ticket`, `burst`
   (nomes e saídas em §8). `make-event` existe porque a F02 roda em paralelo e não está disponível no branch.
2. **Margem de 500 ms no sorteio do atraso** (`[min, max - 500]` ms): com o ciclo de 250 ms do worker, o
   status observado muda dentro de 2-5 s e 30-40 s, como o brief e o fluxo exigem ("em até 5 segundos").
3. **`created_at` e `gateway_respond_at` do mesmo `clock_timestamp()`**: o atraso medido por
   `resolved_at - created_at` nunca é menor que o sorteado, mesmo se a compra esperou o lock.
4. **Worker sem `lockEvent`**: D7 lista compra, edição, publicação e cancelamento; o worker só faz o `UPDATE`
   condicional de D8, que basta para R11 (§7).
5. **Validação de e-mail e consistência canal/usuário em `purchaseTicket`**, para F04 e F05 herdarem a mesma
   regra de `invalid_request`.
6. **`event_not_available` não considera data passada**: o brief só fala de rascunho, cancelado e inexistente.
7. **`TicketView`** como formato interno; F05 projeta `ticketId`, `code`, `eventId`, `status`, `checkedIn`.
8. **`processDueTickets` processa até 500 por ciclo**, em ordem de vencimento.
