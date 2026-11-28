# F05 - API de parceiros: spec

> Wave 3 (paralela com F04 e F06). Fonte: `docs/brief.md` (seção "API de parceiros (contrato fixo)"),
> `plans/P001-design-contract.md` §17 (D1..D14), `docs/prd.md` §3, §6 (F05-C01..C06) e §7 (X04, X08, X12,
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
config.partnerApiKey: string;   // de PARTNER_API_KEY; padrão catraca-partner-key-2026 (D4); nome do campo assumido
buildApp(opts?): Promise<FastifyInstance>; // onde a F05 registra o plugin; aceita sobrescrever a config nos testes
```

### 4.2 F02 (eventos)

```ts
interface PublicEvent { id: string; name: string; venue: string; startsAt: Date; priceCents: number; availableSeats: number }
listPublicEvents(): Promise<PublicEvent[]>; // publicados e não cancelados, ordenados por startsAt
```

### 4.3 F03 (ingressos)

```ts
type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';
interface Ticket { id: string; code: string; eventId: string; status: TicketStatus;
                   channel: 'web' | 'partner'; priceCents: number; checkedInAt: Date | null; createdAt: Date }
purchaseTicket(input: { eventId: string; channel: 'web' | 'partner'; buyerEmail: string;
                        userId: string | null; cardNumber: string }):
  Promise<{ ok: true; ticket: Ticket }
        | { ok: false; error: 'invalid_request' | 'event_not_available' | 'sold_out' }>;
getTicket(ticketId: string): Promise<Ticket | null>;
```

Se `purchaseTicket` sinalizar erro por exceção, a F05 converte no ponto de chamada. Se `Ticket` expuser
`checkedIn: boolean` em vez de `checkedInAt`, a F05 usa o campo existente.

## 5. Interfaces providas

| Para | O quê |
|------|-------|
| F07 (X16) | Listagem e compra que refletem o cancelamento sem código novo na F05; consulta que mostra `refunded` e `cancelled`. |
| F04 (X18), F06 | Compras de canal `partner` contando na mesma lotação, painel e check-in (pela F03). |
| Avaliador | Contrato fixo do brief pela linha de comando. |

## 6. Rotas HTTP

Todas as respostas são `application/json; charset=utf-8`. Chaves serializadas na ordem do brief.

### 6.1 Autenticação (antes de tudo)

- Hook `onRequest` registrado no contexto raiz do Fastify, aplicado a toda URL cujo caminho casa com
  `^/api/partner(/|$)`, inclusive caminhos e métodos inexistentes. Roda antes do roteamento e do parse do corpo,
  então 401 vence 422 (JSON malformado) e 404.
- Válida só se o cabeçalho `X-Api-Key` (nome sem distinção de maiúsculas, regra do HTTP) existe, não é vazio e é
  igual a `config.partnerApiKey`, comparado com `crypto.timingSafeEqual` após checar o comprimento.
- Falha: `401 {"error":"unauthorized"}`.
- A chave nunca é registrada em log: o logger redige `req.headers["x-api-key"]`.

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
  para ingresso de qualquer canal e qualquer status; `checkedIn = checkedInAt !== null`.
- Inexistente: `404 {"error":"ticket_not_found"}`.

### 6.5 Demais caminhos sob `/api/partner`

- Sem chave válida: 401 (§6.1).
- Com chave válida, rota ou método inexistente: `404 {"error":"not_found"}`.
- Erro inesperado: `500 {"error":"internal_error"}`, sem detalhes no corpo.

## 7. Arquivos e módulos

| Arquivo | Conteúdo |
|---------|----------|
| `src/partner/auth.ts` | `isPartnerPath(url)`, `isValidPartnerKey(header, expected)` (tempo constante) e o hook `onRequest` |
| `src/partner/validation.ts` | `parsePurchaseBody(body: unknown): { buyerEmail: string; cardNumber: string } \| null` (puro) |
| `src/partner/serialize.ts` | `formatStartsAt(d: Date): string`, `toPartnerEvent(e)`, `toPartnerTicket(t)` (puros) |
| `src/partner/routes.ts` | Plugin com prefixo `/api/partner`: três rotas, error handler (422/500) e not-found handler JSON |
| `src/app.ts` (alteração) | Registro do hook de autenticação no contexto raiz e do plugin; redação do cabeçalho no logger |
| `tests/partner/validation.test.ts` | Tabela de corpos válidos e inválidos |
| `tests/partner/serialize.test.ts` | `startsAt` com `-03:00`, chaves exatas e ordem |
| `tests/partner/auth.test.ts` | 401 nas três rotas, em rota inexistente e antes do 422; chave vinda da config (X04) |
| `tests/partner/events.test.ts` | Rascunho fora, publicado dentro com forma exata, `availableSeats` após compra |
| `tests/partner/purchases.test.ts` | 202 com forma exata, matriz de ordem de erros, nenhum ingresso criado em erro |
| `tests/partner/tickets.test.ts` | Consulta de ingresso `partner` e `web`, `checkedIn`, 404 |
| `tests/partner/gateway.test.ts` | X12 com atraso escalado: 0004 pendente ocupa vaga, depois `declined` e vaga devolvida |
| `tests/partner/concurrency.test.ts` | Rajada HTTP real de 30 compras, lotação 5, 10 rodadas em eventos novos |

Nenhuma migração (design contract §9). Nenhuma dependência nova.

## 8. Testes automatizados (entram em `npm run gates`)

Vitest contra o Postgres real do `docker-compose.gates.yml`, com `buildApp()` e `app.inject`, exceto a rajada,
que usa `app.listen({ port: 0 })` e 30 `fetch` simultâneos (`Promise.all`) para passar pelo socket HTTP real.
`GATEWAY_DELAY_SCALE` reduzido pelos gates (D8). Casos mínimos:

1. `parsePurchaseBody`: aceita o exemplo do brief; rejeita cada caso de §6.3.1.
2. `formatStartsAt(new Date('2026-12-06T00:00:00Z'))` = `2026-12-05T21:00:00-03:00`.
3. Autenticação: sem cabeçalho, chave errada e chave vazia dão 401 nas três rotas; rota inexistente sem chave dá
   401; POST com JSON malformado sem chave dá 401; app criado com outra chave recusa
   `catraca-partner-key-2026` e aceita a nova (X04).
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

## 10. Riscos de integração

- `src/app.ts` é alterado também por F04 e F06 na mesma wave: conflito de merge esperado; manter os três
  registros e o hook de autenticação no contexto raiz.
- O item X04 do contrato troca a chave reiniciando o container `app` com `PARTNER_API_KEY` no ambiente; exige que
  o `docker-compose.yml` da F01 interpole `${PARTNER_API_KEY:-catraca-partner-key-2026}`. Se a F01 fixou a chave
  de outro jeito, o implementador ajusta o compose nesta feature e registra.
- Confirmação "em até 5 s" do cartão 0001 depende do atraso sorteado pela F03 mais o intervalo de 250 ms do
  worker; o contrato mede o tempo real.
