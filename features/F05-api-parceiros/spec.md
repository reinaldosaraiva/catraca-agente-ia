# F05 - API de parceiros: spec

> Wave 3 (paralela com F04 e F06). Fonte: `docs/brief.md` (seção "API de parceiros (contrato fixo)"),
> `plans/P001-design-contract.md` §17 (D1..D15), `docs/prd.md` §3, §6 (F05-C01..C06) e §7 (X04, X08, X12,
> atribuídos a este contrato pela §9). O contrato fixo do brief vence qualquer decisão desta spec.

## 1. Objetivo

Expor as três rotas de contrato fixo para sistemas parceiros, autenticadas por `X-Api-Key`, sobre os módulos
de F02 (`listPublicEvents`) e F03 (`purchaseTicket`, `getTicket`). A F05 valida o corpo, traduz resultados em
HTTP e serializa JSON. Lotação, preço, código e status continuam sendo decididos só pela F03 sob o lock do
evento (D7); vagas vêm de `event_stats` (D6).

## 2. Escopo

### 2.1 Dentro

- Autenticação por `X-Api-Key` em tudo que estiver sob `/api/partner`.
- `GET /api/partner/events`, `POST /api/partner/events/{eventId}/purchases`, `GET /api/partner/tickets/{ticketId}`.
- Validação do corpo da compra e ordem de erros 401 -> 422 -> 404 -> 409.
- Serialização exata dos campos do brief (`startsAt` ISO com offset `-03:00`, `priceCents` inteiro,
  `availableSeats` de `event_stats`, `checkedIn` booleano, IDs string).
- Testes automatizados da feature nos gates (Vitest contra Postgres real), incluindo rajada concorrente.

### 2.2 Fora

- Regras de compra, código, gateway e worker (F03); filtro de publicados (F02); cancelamento (F07); check-in
  (F06); vitrine (F04).
- Múltiplos parceiros, rotação de chave, rate limiting (design contract §15).
- Vínculo de compra de API com conta de participante (o brief proíbe: `userId = null`).
- Paginação, filtros e qualquer rota além das três.
- Edição de `src/app.ts` (D15), inclusive configuração do logger (`redact` de `x-api-key`).

## 3. Regras do brief atendidas

| Regra | Como a F05 atende |
|-------|-------------------|
| R02 | Listagem só com o que `listPublicEvents()` devolve; compra em rascunho ou cancelado vira 404 `event_not_available` (decidido pela F03). |
| R05 | `availableSeats` é o valor de `listPublicEvents()`, lido de `event_stats` (D6); 0 em cancelado. |
| R06 | Compra de um ingresso por chamada, `channel: 'partner'`; 202 com `status: "pending"` sem esperar o gateway. |
| R07 | `sold_out` de `purchaseTicket` vira 409; a garantia sob concorrência é o lock da F03, provado pela rajada. |
| R08 | `GET /api/partner/tickets/{id}` mostra o status atualizado pelo worker (`confirmed`, `declined`). |
| R09 | `code` devolvido na compra e na consulta; consulta vale para ingresso de qualquer canal. |
| R11 | Evento cancelado some da listagem e a compra responde 404 (os filtros são de F02/F03; a F05 não trata cancelado à parte). |

## 4. Interfaces consumidas (assumidas do PRD)

As assinaturas abaixo são as declaradas em `docs/prd.md` §3.1 e no design contract §5.1. F02 e F03 foram
implementadas em paralelo na wave 2, então **antes de começar, o implementador confere as assinaturas reais na
`main`** (`src/config.ts` ou equivalente, `src/app.ts`, `src/events/*`, `src/tickets/*`). Divergências são
adaptadas no código da F05 (nunca no provedor) e registradas em "Decisões locais" no mesmo PR.

### 4.1 F01 (fundação)

```ts
// src/config.ts (F01 §5.2)
loadConfig(env?: NodeJS.ProcessEnv): AppConfig; // AppConfig.partnerApiKey de PARTNER_API_KEY; padrão catraca-partner-key-2026 (D4, D15)

// src/app.ts (F01 §5.10) - a F05 NÃO edita este arquivo
buildApp(): Promise<FastifyInstance>; // sem parâmetros; já chama registerPartnerRoutes (F01 §6)

// src/partner/routes.ts (F01 §6) - esqueleto cujo CONTEÚDO a F05 substitui
registerPartnerRoutes(app: FastifyInstance): Promise<void>; // recebe a instância raiz criada por buildApp
```

A chave é lida com `loadConfig().partnerApiKey` dentro de `registerPartnerRoutes`, no momento do registro (não
no carregamento do módulo). Nos testes, `buildApp()` é chamado sem argumentos; para X04 o teste define
`process.env.PARTNER_API_KEY` antes de construir o app e restaura o valor original depois. Nenhuma
configuração de teste é passada por parâmetro.

### 4.2 F02 (eventos)

```ts
interface PublicEvent { id: string; name: string; venue: string; startsAt: Date; priceCents: number; availableSeats: number }
listPublicEvents(): Promise<PublicEvent[]>; // publicados e não cancelados, ordenados por startsAt
```

### 4.3 F03 (ingressos)

```ts
// src/tickets/types.ts (F03 §4.1)
type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';
interface TicketView {
  ticketId: string; code: string; eventId: string; status: TicketStatus;
  checkedIn: boolean; channel: 'web' | 'partner'; buyerEmail: string; userId: string | null;
  priceCents: number; createdAt: Date; resolvedAt: Date | null;
}
// src/tickets/service.ts (F03 §4.2)
purchaseTicket(input: PurchaseInput):
  Promise<{ ok: true; ticket: TicketView }
        | { ok: false; error: 'invalid_request' | 'event_not_available' | 'sold_out' }>;
getTicket(ticketId: string): Promise<TicketView | null>;
```

A serialização usa os campos de `TicketView` sem renomear nada além do necessário: `ticketId`, `code`,
`eventId`, `status` e `checkedIn` saem como estão. A F05 não lê `id`, `event_id` nem `checked_in_at`.

## 5. Interfaces providas

| Para | O quê |
|------|-------|
| F07 (X16) | Listagem e compra que refletem o cancelamento sem código novo na F05; consulta que mostra `refunded` e `cancelled`. |
| F04 (X18), F06 | Compras de canal `partner` contando na mesma lotação, painel e check-in (pela F03). |
| Avaliador | Contrato fixo do brief pela linha de comando. |

## 6. Rotas HTTP

Todas as respostas são `application/json; charset=utf-8`. Chaves serializadas na ordem do brief.

### 6.1 Autenticação (antes de tudo)

- Hook `onRequest` registrado por `registerPartnerRoutes` diretamente na instância raiz que ela recebe de
  `buildApp()` (F01 §6, `app.addHook('onRequest', ...)` fora de qualquer `app.register`), aplicado a toda URL cujo caminho casa com
  `^/api/partner(/|$)`, inclusive caminhos e métodos inexistentes. Roda antes do roteamento e do parse do corpo,
  então 401 vence 422 (JSON malformado) e 404.
- Válida só se o cabeçalho `X-Api-Key` (nome sem distinção de maiúsculas, regra do HTTP) existe, não é vazio e é
  igual a `config.partnerApiKey`, comparado com `crypto.timingSafeEqual` após checar o comprimento.
- Falha: `401 {"error":"unauthorized"}`.
- A chave nunca é registrada em log pela F05: nenhum código da F05 loga cabeçalhos nem o valor recebido. A
  configuração do logger (incluindo `redact`) é da F01 em `src/app.ts`, que a F05 não edita; o serializador de
  requisição padrão do Fastify não inclui cabeçalhos. Redação explícita de `x-api-key` no logger fica fora do
  escopo da F05 (ver §2.2).

### 6.2 `GET /api/partner/events`

`200` com array (vazio se não houver eventos), um objeto por item de `listPublicEvents()`, na mesma ordem:

```json
[{"id":"evt_8f2kq1za","name":"Jazz no Porão","startsAt":"2026-12-05T21:00:00-03:00","priceCents":10000,"availableSeats":2}]
```

- `startsAt`: `YYYY-MM-DDTHH:MM:SS-03:00`, horário de `America/Sao_Paulo` (D12), sem milissegundos.
- Evento publicado com `availableSeats = 0` continua listado (passo 6 do Fluxo do avaliador).
- Nenhum outro campo (`venue` não sai).

### 6.3 `POST /api/partner/events/{eventId}/purchases`

Ordem de verificação (para na primeira que falhar):

| # | Condição | Status | Corpo |
|---|----------|--------|-------|
| 1 | Chave ausente, vazia ou errada (§6.1) | 401 | `{"error":"unauthorized"}` |
| 2 | Corpo inválido (§6.3.1) | 422 | `{"error":"invalid_request"}` |
| 3 | Evento inexistente, rascunho ou cancelado (`event_not_available` da F03) | 404 | `{"error":"event_not_available"}` |
| 4 | Sem vaga (`sold_out` da F03) | 409 | `{"error":"sold_out"}` |
| 5 | Sucesso | 202 | `{"ticketId":"tkt_51xqab12","code":"K7Q2M9XA","status":"pending"}` |

A validação 2 é feita inteira pela F05 **antes** de chamar `purchaseTicket`, para que corpo inválido em evento
inexistente dê 422. A chamada é
`purchaseTicket({ eventId, channel: 'partner', buyerEmail, userId: null, cardNumber })`. Se a F03 ainda assim
devolver `invalid_request`, a F05 responde 422.

#### 6.3.1 Corpo válido

- Corpo JSON que é um objeto (não array, não `null`), com `Content-Type: application/json`.
- `buyerEmail`: string, até 254 caracteres, casa com `^[^\s@]+@[^\s@]+\.[^\s@]+$`.
- `cardNumber`: string que casa com `^[0-9]{16}$` (número JSON é inválido).
- Campos extras são ignorados.
- São 422: JSON malformado, corpo vazio, corpo ausente, `Content-Type` diferente de JSON, campo faltando, tipo
  errado, e-mail mal formado, cartão com menos ou mais de 16 dígitos ou com caractere não numérico. Os erros de
  parse do Fastify (`FST_ERR_CTP_INVALID_JSON_BODY`, `FST_ERR_CTP_EMPTY_JSON_BODY`, `FST_ERR_CTP_INVALID_MEDIA_TYPE`,
  status 400 e 415) são convertidos em 422 pelo error handler do plugin.

### 6.4 `GET /api/partner/tickets/{ticketId}`

- `200 {"ticketId":"tkt_51xqab12","code":"K7Q2M9XA","eventId":"evt_8f2kq1za","status":"confirmed","checkedIn":false}`
  para ingresso de qualquer canal e qualquer status; `checkedIn` é o campo `TicketView.checkedIn` da F03.
- Inexistente: `404 {"error":"ticket_not_found"}`.

### 6.5 Demais caminhos sob `/api/partner`

- Sem chave válida: 401 (§6.1).
- Com chave válida, rota ou método inexistente: `404 {"error":"not_found"}`.
- Erro inesperado: `500 {"error":"internal_error"}`, sem detalhes no corpo.

## 7. Arquivos e módulos

| Arquivo | Conteúdo |
|---------|----------|
| `src/partner/auth.ts` | `isPartnerPath(url)`, `isValidPartnerKey(header, expected)` (tempo constante) e a fábrica do hook `onRequest` (puros; sem registro) |
| `src/partner/validation.ts` | `parsePurchaseBody(body: unknown): { buyerEmail: string; cardNumber: string } \| null` (puro) |
| `src/partner/serialize.ts` | `formatStartsAt(d: Date): string`, `toPartnerEvent(e)`, `toPartnerTicket(t: TicketView)` (puros) |
| `src/partner/routes.ts` (substituição do conteúdo) | `registerPartnerRoutes(app: FastifyInstance): Promise<void>`, export mantido do esqueleto da F01: registra o hook `onRequest` de autenticação na instância raiz recebida e, dentro de `app.register(..., { prefix: '/api/partner' })`, as três rotas, o error handler (422/500) e o not-found handler JSON |
| `tests/partner/validation.test.ts` | Tabela de corpos válidos e inválidos |
| `tests/partner/serialize.test.ts` | `startsAt` com `-03:00`, chaves exatas e ordem |
| `tests/partner/auth.test.ts` | 401 nas três rotas, em rota inexistente e antes do 422; chave vinda da config (X04) |
| `tests/partner/events.test.ts` | Rascunho fora, publicado dentro com forma exata, `availableSeats` após compra |
| `tests/partner/purchases.test.ts` | 202 com forma exata, matriz de ordem de erros, nenhum ingresso criado em erro |
| `tests/partner/tickets.test.ts` | Consulta de ingresso `partner` e `web`, `checkedIn`, 404 |
| `tests/partner/gateway.test.ts` | X12 com atraso escalado: 0004 pendente ocupa vaga, depois `declined` e vaga devolvida |
| `tests/partner/concurrency.test.ts` | Rajada HTTP real de 30 compras, lotação 5, 10 rodadas em eventos novos |

Nenhuma migração (design contract §9). Nenhuma dependência nova. A F05 não edita `src/app.ts` (D15).

## 8. Testes automatizados (entram em `npm run gates`)

Vitest contra o Postgres real do `docker-compose.gates.yml`, com `buildApp()` (sem parâmetros) e `app.inject`, exceto a rajada,
que usa `app.listen({ port: 0 })` e 30 `fetch` simultâneos (`Promise.all`) para passar pelo socket HTTP real.
`GATEWAY_DELAY_SCALE` reduzido pelos gates (D8). Casos mínimos:

1. `parsePurchaseBody`: aceita o exemplo do brief; rejeita cada caso de §6.3.1.
2. `formatStartsAt(new Date('2026-12-06T00:00:00Z'))` = `2026-12-05T21:00:00-03:00`.
3. Autenticação: sem cabeçalho, chave errada e chave vazia dão 401 nas três rotas; rota inexistente sem chave dá
   401; POST com JSON malformado sem chave dá 401; com `process.env.PARTNER_API_KEY` trocado antes de
   `buildApp()`, o app recusa `catraca-partner-key-2026` e aceita a nova (X04); o valor original é restaurado ao
   final do teste.
4. Listagem: rascunho ausente, publicado presente com exatamente `id`, `name`, `startsAt`, `priceCents`,
   `availableSeats`; `availableSeats` igual à lotação e reduzido após uma compra pendente (X08, F05-C02);
   cancelado (status gravado no banco) ausente.
5. Compra: 202 com exatamente `ticketId`, `code`, `status: "pending"` e ingresso `channel = 'partner'`,
   `user_id` nulo (F05-C03).
6. Ordem (F05-C04): corpo inválido em evento inexistente -> 422; corpo válido em inexistente, rascunho e
   cancelado -> 404; corpo inválido em evento esgotado -> 422; cancelado e esgotado -> 404; esgotado -> 409.
   Nenhum caso de erro cria ingresso.
7. Consulta (F05-C05): ingresso de API e ingresso web (`purchaseTicket({channel:'web'})`) retornam a forma
   exata; `checkedIn` vira `true` depois de `checked_in_at` gravado no banco; inexistente -> 404.
8. X12: lotação 2, uma compra 0001 e uma 0004; listagem com `availableSeats` 0 e nova compra 409; após o atraso
   escalado, o 0004 está `declined` e `availableSeats` volta a 1.
9. Rajada (F05-C06): 10 rodadas, cada uma em evento novo de lotação 5: exatamente 5 respostas 202 e 25 respostas
   409, e 5 ingressos no banco.

## 9. Decisões locais

- **L1.** 401 vale para **qualquer** caminho sob `/api/partner`, existente ou não, e para qualquer método; o hook
  roda no contexto raiz antes do roteamento. Com chave válida, caminho inexistente responde
  `404 {"error":"not_found"}`.
- **L2.** Cabeçalho presente mas vazio é tratado como ausente (401).
- **L3.** `Content-Type` diferente de `application/json` e corpo ausente contam como corpo inválido (422), não 415
  nem 400.
- **L4.** `cardNumber` precisa ser string; número JSON dá 422. `buyerEmail` não é normalizado (sem `trim`, sem
  minúsculas).
- **L5.** Campos extras no corpo são ignorados.
- **L6.** A F05 valida o corpo antes de chamar a F03 (garante 422 antes de 404 sem depender da ordem interna da
  F03).
- **L7.** Evento publicado esgotado continua na listagem com `availableSeats: 0`.
- **L8.** `startsAt` sempre com segundos e sem milissegundos; offset fixo `-03:00` (sem horário de verão desde
  2019).
- **L9.** Chaves JSON emitidas na ordem do brief, o que permite ao avaliador comparar a resposta como texto.
- **L10.** Erros inesperados: 500 `{"error":"internal_error"}`.
- **L11.** Sem edição de `src/app.ts` (D15): hook e rotas vivem em `src/partner/routes.ts`. Como
  `registerPartnerRoutes` recebe a instância raiz (F01 §6), o hook adicionado nela vale para todo caminho, antes
  do roteamento. Se na `main` a F01 chamar a função por `app.register(...)` (contexto encapsulado), a F05 marca
  a função com `Symbol.for('skip-override')` (mecanismo nativo do Fastify, sem dependência nova) para que o
  hook continue no contexto raiz, e registra a adaptação.
- **L12.** Sem `redact` no logger pela F05; a garantia é que a F05 não loga cabeçalhos (§6.1).
- **L13.** `eventId` com mais de 64 caracteres responde `404 event_not_available` antes de chamar a F03 (que
  devolveria `invalid_request` para id fora do limite). Parâmetros acima de 100 caracteres recebem `414` do
  roteador do Fastify (`maxParamLength`) antes de chegar à rota; o contrato não exercita esse caso.
- **L14.** O hook de chave confere o caminho bruto, o caminho decodificado e o padrão da rota casada
  (`request.routeOptions.url`), porque o roteador decodifica `%XX` antes de casar a rota.
- **L15.** URL com sequência `%XX` inválida (ex.: `/api/partner/events%E0`) recebe `400 FST_ERR_BAD_URL` do
  roteador antes de qualquer hook; nenhum dado é exposto. Trocar por 401 exige `frameworkErrors` em `src/app.ts`,
  que a F05 não edita (D15). Erros `FST_ERR_CTP_*` do corpo (inclusive corpo acima de 64 KiB) viram 422.

## 10. Riscos de integração

- Nenhuma feature da W3 edita `src/app.ts` (D15); a F05 só substitui o conteúdo de `src/partner/routes.ts`,
  já registrado por `buildApp()` na F01.
- O item X04 do contrato troca a chave reiniciando o container `app` com `PARTNER_API_KEY` no ambiente; exige que
  o `docker-compose.yml` da F01 interpole `${PARTNER_API_KEY:-catraca-partner-key-2026}`. Se a F01 fixou a chave
  de outro jeito, o implementador ajusta o compose nesta feature e registra.
- Confirmação "em até 5 s" do cartão 0001 depende do atraso sorteado pela F03 mais o intervalo de 250 ms do
  worker; o contrato mede o tempo real.
