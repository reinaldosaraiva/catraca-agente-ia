# F02 - Eventos do organizador: spec

> Fontes: `docs/brief.md` (R01..R04, R13), `plans/P001-design-contract.md` §17 (D5, D6, D7, D10, D12, D13,
> D14) e §5.1, `docs/prd.md` §3.1 e §6 (F02-C01..C07), §7 (X01). Wave 2, em paralelo com F03.
> Depende só da F01 já mergeada na `main`.

## 1. Escopo

### Dentro

- Área do organizador conforme D10: `GET /org/events`, `GET|POST /org/events/new`, `GET /org/events/:id`
  (página de gestão), `POST /org/events/:id/edit`, `POST /org/events/:id/publish`, e o despachante
  `POST /org/events/:id/:action` para ações registradas por outras features.
- Validação R01 (campos, lotação, preço, data futura ao criar e ao editar).
- R02: nascimento como rascunho, publicação.
- R03: lotação nunca abaixo das vagas ocupadas, lida de `event_stats` sob `lockEvent` (D6, D7); preço novo
  vale só para compras futuras (o preço é congelado no ingresso pela F03).
- R13: isolamento entre organizadores (`getOwnedEvent`), 404 sem dados para evento alheio.
- `listPublicEvents()` e `getPublicEvent()` com `availableSeats` de `event_stats`.
- Ponto de extensão da página de gestão: registro de seções e de ações (usado por F06 e F07).
- Ferramenta D14 `public-events` para o avaliador inspecionar `listPublicEvents` sem HTTP.
- Bloqueio de editar e publicar evento `cancelled` (o status já existe no schema; F07 cria a transição).

### Fora

- Cancelamento (rota `cancel`, cascata de ingressos): F07.
- Check-in e painel: F06 (como seções registradas).
- Vitrine e API de parceiros: F04 e F05 consomem `listPublicEvents`/`getPublicEvent`.
- Compra de ingressos: F03. Nesta feature os ingressos usados em testes e no contrato são inseridos por SQL.
- Despublicar (§15 do design contract).

## 2. Arquivos e módulos

| Caminho | Ação | Conteúdo |
|---------|------|----------|
| `src/events/routes.ts` | SUBSTITUI o esqueleto da F01 | `registerOrgRoutes(app)` com todas as rotas de §5 |
| `src/events/service.ts` | novo | regras e consultas (§4.1) |
| `src/events/validation.ts` | novo | `validateEventInput` (§4.2) |
| `src/events/views.ts` | novo | renderização HTML da lista, formulários e página de gestão |
| `src/events/manage-sections.ts` | novo | registro de seções e ações (§4.3) |
| `src/events/sections/index.ts` | novo | lista de imports de módulos de seção; nasce sem imports |
| `src/tools/public-events.ts` | novo | ferramenta D14 (§8) |
| `tests/f02/*.test.ts` | novos | §9 |

A F02 não edita `src/app.ts`, `src/server.ts`, `src/jobs.ts`, `src/db.ts`, `migrations/`, `tests/helpers/`,
`AGENTS.md` nem `project-state.json`. Helpers locais de teste ficam em `tests/f02/helpers.ts`.

## 3. Interfaces consumidas (F01)

`withTx`, `lockEvent`, `getEventStats`, `getPool`, `mapEventRow` (`src/db.ts`); `requireRole`
(`src/auth.ts`); `page`, `esc`, `errorMessage`, `sendPage` (`src/html.ts`); `parseReaisToCents`,
`parseLocalDateTime`, `toLocalInputValue`, `formatDateTimeBR`, `formatBRL` (`src/format.ts`); `newId`
(`src/ids.ts`); `EventRow`, `EventStats`, `SessionUser`, `EVENT_STATUS_LABEL` (`src/domain.ts`);
`runTool` (`src/tools/run-tool.ts`); `createUser`, `createEvent`, `insertTicket`, `buildTestApp`, `loginAs`
(`tests/helpers/*`).

## 4. Interfaces providas (assinaturas exatas)

### 4.1 `src/events/service.ts`

```ts
import type { EventRow, EventStats } from '../domain.js';
import type { ValidEventInput } from './validation.js';

export interface PublicEvent {
  id: string;
  name: string;
  venue: string;
  startsAt: Date;
  priceCents: number;
  capacity: number;
  availableSeats: number; // event_stats.available (D6)
}

export type EventMutationError =
  | { ok: false; reason: 'not_found' }                 // inexistente ou de outro organizador
  | { ok: false; reason: 'cancelled'; message: string } // 'Evento cancelado não pode ser alterado.'
  | { ok: false; reason: 'not_draft'; message: string } // 'Só rascunho pode ser publicado.'
  | { ok: false; reason: 'capacity_below_occupied'; message: string; occupied: number };

export async function createEvent(organizerId: string, input: ValidEventInput): Promise<EventRow>;
export async function updateEvent(organizerId: string, eventId: string, input: ValidEventInput):
  Promise<{ ok: true; event: EventRow } | EventMutationError>;
export async function publishEvent(organizerId: string, eventId: string):
  Promise<{ ok: true; event: EventRow } | EventMutationError>;
export async function getOwnedEvent(organizerId: string, eventId: string): Promise<EventRow | null>;
export async function listOwnedEvents(organizerId: string): Promise<EventRow[]>; // starts_at ASC
export async function listPublicEvents(): Promise<PublicEvent[]>;                 // starts_at ASC, id ASC
export async function getPublicEvent(eventId: string): Promise<PublicEvent | null>;
```

- `getOwnedEvent`: `SELECT * FROM events WHERE id = $1 AND organizer_id = $2`; `null` quando não existe ou é de
  outro organizador (os dois casos são indistinguíveis por fora, R13).
- `listPublicEvents` / `getPublicEvent`: `events JOIN event_stats` com `status = 'published'`;
  `availableSeats = event_stats.available`. Não filtram por data (decisão local 4). Nunca recalculam
  ocupação (D6).
- `updateEvent` e `publishEvent` rodam em `withTx` e chamam `lockEvent` antes de decidir (D7); a ocupação
  vem de `getEventStats(tx, id)` dentro da mesma transação.

### 4.2 `src/events/validation.ts`

```ts
export interface ValidEventInput {
  name: string;      // trim, 1..120 caracteres
  venue: string;     // trim, 1..120 caracteres
  startsAt: Date;    // parseLocalDateTime(campo startsAt), estritamente > now
  capacity: number;  // ^\d{1,6}$ e >= 1
  priceCents: number;// parseReaisToCents(campo price) e > 0
}
export type EventInputResult = { ok: true; value: ValidEventInput } | { ok: false; errors: string[] };
export function validateEventInput(raw: Record<string, unknown>, now?: Date): EventInputResult;
```

Mensagens (uma por campo inválido, na ordem name, startsAt, venue, capacity, price):

| Condição | Mensagem |
|----------|----------|
| nome vazio ou > 120 | `Informe o nome do evento.` |
| `startsAt` ausente ou fora de `YYYY-MM-DDTHH:MM` | `Data e hora inválidas.` |
| `startsAt` <= agora | `A data de início precisa estar no futuro.` |
| local vazio ou > 120 | `Informe o local.` |
| lotação não inteira ou < 1 | `A lotação precisa ser um número inteiro maior ou igual a 1.` |
| preço não numérico ou <= 0 | `O preço precisa ser maior que zero.` |

### 4.3 `src/events/manage-sections.ts` (ponto de extensão para F06 e F07)

```ts
import type { EventRow, EventStats, SessionUser } from '../domain.js';

export interface ManageSectionContext {
  event: EventRow;
  stats: EventStats;                 // getEventStats no momento da renderização (D6)
  organizer: SessionUser;
  flash: Readonly<Record<string, unknown>>; // resultado de ação, indexado pelo id da seção
}

export interface ManageSection {
  id: string;     // único; ex.: 'checkin', 'panel', 'cancel'
  order: number;  // menor aparece primeiro; o bloco de edição da F02 tem ordem 100
  render(ctx: ManageSectionContext): string | Promise<string>; // HTML já escapado
}

export interface ManageActionInput {
  event: EventRow;                     // já validado como do organizador logado
  organizer: SessionUser;
  body: Readonly<Record<string, string>>;
}

export type ManageActionResult =
  | { kind: 'redirect' }                                              // 303 para /org/events/:id
  | { kind: 'render'; status?: number; flash: Record<string, unknown> }; // re-renderiza a gestão (padrão 200)

export interface ManageAction {
  name: string; // segmento de POST /org/events/:id/<name>; 'edit' e 'publish' são reservados
  handle(input: ManageActionInput): Promise<ManageActionResult>;
}

export function registerManageSection(section: ManageSection): void; // id duplicado lança Error
export function registerManageAction(action: ManageAction): void;    // nome duplicado ou reservado lança Error
export function listManageSections(): readonly ManageSection[];       // ordenado por order, depois id
export function getManageAction(name: string): ManageAction | undefined;
```

Como uma feature se pluga, sem editar o handler central: cria `src/<feature>/section.ts` que chama
`registerManageSection`/`registerManageAction` no nível do módulo e acrescenta uma linha
`import '../../<feature>/section.js';` em `src/events/sections/index.ts`. `src/events/routes.ts` importa
`./sections/index.js` uma única vez. A F02 nasce com `sections/index.ts` contendo só um comentário.

## 5. Rotas HTTP (D10, D13)

Todas com `preHandler: requireRole('organizer')` (visitante 303 `/login`, participante 403, F01).
Formulários `application/x-www-form-urlencoded` com os campos `name`, `startsAt` (`YYYY-MM-DDTHH:MM`, -03:00),
`venue`, `capacity`, `price` (D13).

| Rota | Sucesso | Erros |
|------|---------|-------|
| `GET /org/events` | 200; lista só os eventos do organizador logado: `<li data-event-id="<id>">` com link `/org/events/<id>`, nome, data, rótulo de status; link `/org/events/new` | - |
| `GET /org/events/new` | 200; formulário vazio, `action="/org/events/new"` | - |
| `POST /org/events/new` | cria rascunho; 303 `Location: /org/events/<id>` | 422; formulário re-renderizado com os valores digitados e um `<p class="error" data-error>` por mensagem |
| `GET /org/events/:id` | 200; página de gestão (§5.1) | evento inexistente ou alheio: 404 com `page()` "Evento não encontrado." e nenhum dado do evento |
| `POST /org/events/:id/edit` | 303 `Location: /org/events/<id>` | 404 (inexistente/alheio, nada muda); 422 validação R01 (página de gestão com `data-error`); 409 `capacity_below_occupied` com `data-error` `A lotação não pode ser menor que as vagas ocupadas (<n>).`; 409 `cancelled` com `data-error` |
| `POST /org/events/:id/publish` | rascunho vira `published`, `published_at = now()`; 303 `Location: /org/events/<id>` | 404; 409 `not_draft` ou `cancelled` com `data-error` |
| `POST /org/events/:id/:action` | ação registrada: executa `handle` e responde conforme `ManageActionResult` | ação não registrada: 404; evento inexistente/alheio: 404 antes de chamar a ação |

Rotas estáticas (`new`, `edit`, `publish`) têm precedência sobre a paramétrica no Fastify. Em todo erro 404
de evento alheio, a resposta não contém nome, local, números nem ingressos do evento.

### 5.1 Página de gestão `GET /org/events/:id`

Ordem: cabeçalho, seções registradas com `order < 100`, bloco de edição (ordem 100), seções com
`order > 100`. Marcadores (D13 e decisões locais):

- `<h1 data-event-name>` + nome escapado.
- `<span data-event-status="draft|published|cancelled">` + rótulo (`rascunho`, `publicado`, `cancelado`).
- Dados: local, data `formatDateTimeBR`, lotação, preço `formatBRL`.
- Se não cancelado: formulário `<form method="post" action="/org/events/<id>/edit" data-form="edit">` com os
  5 campos preenchidos (`startsAt` via `toLocalInputValue`, `price` em reais com vírgula).
- Se `draft`: `<form method="post" action="/org/events/<id>/publish" data-form="publish">`.
- Se `cancelled`: nenhum formulário de edição nem de publicação.
- Mensagens de erro de ação: `<p class="error" data-error>`.

## 6. Regras de negócio

| Regra | Onde | Como |
|-------|------|------|
| R01 | `validateEventInput` em criar e editar | campos obrigatórios, lotação inteira >= 1, preço > 0, data estritamente futura nas duas operações; CHECKs do schema como rede de segurança |
| R02 | `createEvent`, `publishEvent`, `listPublicEvents` | `status = 'draft'` na criação; `publish` só de `draft`; públicos = `published` (cancelado nunca é `published`) |
| R03 | `updateEvent` | sob `lockEvent`: `capacity >= event_stats.occupied`, senão 409 e nada muda; aumentar sempre aceito; preço atualizado só em `events.price_cents` (ingressos guardam o próprio `price_cents`, F03) |
| R04 | `GET /org/events/:id` | URL própria por evento com edição, publicação e seções plugáveis (check-in, painel, cancelamento) |
| R05 | `listPublicEvents`, `updateEvent` | `available`/`occupied` lidos de `event_stats` (D6) |
| R11 (parte) | `updateEvent`, `publishEvent`, página de gestão | `cancelled` não edita nem publica; sem formulários |
| R13 | `getOwnedEvent` em toda rota `/:id`; `listOwnedEvents` | filtro por `organizer_id`; 404 sem dados |

## 7. Concorrência (D7)

- `updateEvent`: `withTx` -> `lockEvent(tx, id)` -> confere dono e status -> `getEventStats(tx, id)` ->
  valida `capacity >= occupied` -> `UPDATE events SET name, venue, starts_at, capacity, price_cents,
  updated_at = now()`. Como `purchaseTicket` (F03) também trava a linha do evento, uma redução de lotação e
  uma compra do mesmo evento são serializadas: nunca sobra `occupied > capacity`.
- `publishEvent`: `withTx` -> `lockEvent` -> confere dono e `status = 'draft'` -> `UPDATE ... status =
  'published'`. Serializa com o cancelamento da F07.
- `createEvent` não trava (linha nova).

## 8. Ferramenta D14

`src/tools/public-events.ts` -> `docker compose -p catraca exec -T app node dist/tools/public-events.js [--id <eventId>]`.

- Sem `--id`: imprime `listPublicEvents()` como array JSON com `startsAt` em `toIsoSaoPaulo`
  (`[{"id":"evt_x","name":"...","venue":"...","startsAt":"2026-12-05T21:00:00-03:00","priceCents":10000,"capacity":2,"availableSeats":2}]`).
- Com `--id`: imprime o objeto do evento se estiver na lista, ou `null`.
- Usa `runTool` da F01. Não abre porta.

## 9. Testes adicionados aos gates

| Arquivo | Cobre |
|---------|-------|
| `tests/f02/validation.test.ts` | cada linha da tabela de mensagens; aceitos `150`, `150,00`, `150.00`; data igual a agora rejeitada |
| `tests/f02/routes.test.ts` | X01 (sessão da F01 cria evento; sem sessão, `GET` e `POST /org/events/new` 303 `/login`; participante 403); criação 303 com id no `Location` e `status = draft`; 422 com `data-error` sem inserir linha; edição com data passada 422 sem mudar `starts_at`; publicar 303; publicar de novo 409 |
| `tests/f02/isolation.test.ts` | organizador B: lista sem o evento de A; `GET`, `POST edit`, `POST publish` e `POST /:id/<ação registrada>` no evento de A respondem 404, corpo sem o nome do evento, banco inalterado, `handle` da ação nunca chamado |
| `tests/f02/capacity.test.ts` | com 1 `pending` + 1 `confirmed` + 1 `declined` (via `insertTicket`): lotação 1 rejeitada (409), 2 aceita, 3 aceita; cancelado não edita; preço alterado não muda `price_cents` dos ingressos existentes |
| `tests/f02/lock.test.ts` | uma transação externa segura `lockEvent`; `updateEvent` fica bloqueado (não resolve em 300 ms); a transação externa insere um ingresso e faz commit; `updateEvent` resolve e enxerga a ocupação nova |
| `tests/f02/public-events.test.ts` | `listPublicEvents` exclui `draft` e `cancelled`, inclui `published`; `availableSeats` = `event_stats.available` com pending e confirmed; `getPublicEvent` de rascunho `null` |
| `tests/f02/manage-sections.test.ts` | seção registrada aparece na página na ordem; ação registrada recebe `event` do dono; `render` com `flash`; nomes reservados e duplicados lançam erro; ação não registrada 404 |

Seções e ações registradas em testes usam ids com prefixo `test-` e são registradas num módulo de teste,
não em `sections/index.ts`.

## 10. Decisões locais

1. **`data-event-status`** no cabeçalho da gestão e **`data-form="edit|publish"`** nos formulários: extensão
   de D13 para o avaliador saber o status e a presença de edição por `curl`.
2. **Códigos HTTP**: validação R01 422; conflito de estado (lotação abaixo da ocupação, cancelado, não
   rascunho) 409; sucesso 303 para a página de gestão.
3. **Edição envia os 5 campos** (substituição completa); a data é revalidada como futura em toda edição,
   mesmo sem mudança (R01 diz "ao editar").
4. **Públicos não filtram por data passada**: o brief só fala de publicado e não cancelado; o fluxo usa datas
   futuras.
5. **Publicar não revalida a data** (a data já foi validada como futura ao criar/editar).
6. **Ações plugáveis** por `POST /org/events/:id/:action` com verificação de dono feita pela F02 antes da
   ação; F06 registra `checkin`, F07 registra `cancel` (nomes de D10).
7. **`getPublicEvent`** além do PRD 3.1, para a página `/events/:id` da F04 e para a F05 não filtrarem a lista.
8. **Limite de 120 caracteres** para nome e local; lotação até 6 dígitos; preço até 7 dígitos inteiros.
