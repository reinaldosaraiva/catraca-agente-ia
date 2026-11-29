# F04 - Vitrine e Meus ingressos: spec

> Wave 3 (paralela com F05 e F06). Fonte: `docs/brief.md`, `plans/P001-design-contract.md` §17 (D1..D15),
> `docs/prd.md` §3, §6 (F04-C01..C05) e §7 (X03, X07, X11, X18). Em conflito, vale a ordem de autoridade do
> design contract §7: brief, depois P001, depois design contract, depois PRD, depois esta spec.

## 1. Objetivo

Dar ao visitante e ao participante a superfície web de venda: a vitrine `/`, a página pública do evento
`/events/:id` com a compra web (um ingresso por compra) e a página "Meus ingressos" `/me/tickets`. A F04 não
decide vaga, preço, status nem código de ingresso: tudo isso vem de F02 (`listPublicEvents`) e de F03
(`purchaseTicket`, `listTicketsByUser`). A F04 só renderiza e traduz resultados em HTML.

## 2. Escopo

### 2.1 Dentro

- `GET /`: vitrine com os eventos publicados e não cancelados, igual para visitante e para usuário logado.
- `GET /events/:id`: dados públicos do evento e, conforme o caso, formulário de compra, link para o login ou
  `Ingressos esgotados`.
- `POST /events/:id/purchase`: compra web de um ingresso pelo participante logado, campo `cardNumber`.
- `GET /me/tickets`: ingressos do participante logado, com evento, status (rótulo em português) e código.
- Mapa de rótulos de status (pendente, confirmado, recusado, cancelado, estornado).
- Testes automatizados da feature nos gates (Vitest contra Postgres real).

### 2.2 Fora

- Cadastro, login, logout e sessão (F01). A F04 só consome.
- Criação, edição e publicação de eventos, página de gestão (F02); check-in e painel (F06); cancelamento (F07).
- Cálculo de vagas, validação do cartão, gateway e worker (F03). A F04 não recalcula R05 (D6).
- API de parceiros (F05).
- Atualização em tempo real: o participante recarrega `/me/tickets` para ver o status novo (fora de escopo do
  brief).
- Qualidade visual, CSS e JavaScript no navegador.

## 3. Regras do brief atendidas

| Regra | Como a F04 atende |
|-------|-------------------|
| R02 | Vitrine e página do evento mostram só o que `listPublicEvents()` devolve (publicado e não cancelado). Rascunho, cancelado ou inexistente em `/events/:id` responde 404 sem nenhum dado do evento. |
| R05 | Vagas exibidas = `availableSeats` de `listPublicEvents()` (lido de `event_stats`, D6). Nenhuma conta local. |
| R06 | Compra web de um ingresso, feita só pelo participante, via `purchaseTicket({channel: 'web'})`; nasce pendente e a resposta não espera o gateway. |
| R07 | `availableSeats = 0` troca o formulário por `<p data-soldout>Ingressos esgotados</p>`; `sold_out` de `purchaseTicket` (corrida) responde com o mesmo marcador. |
| R08 | Status atualizado pelo worker da F03 aparece em `/me/tickets` ao recarregar. |
| R09 | `/me/tickets` mostra evento, status e código de cada ingresso do participante, e só dele. |
| R13 | Participante e visitante não ganham nenhuma rota de organizador pela F04; o organizador logado não compra (403). |

## 4. Interfaces consumidas (assumidas do PRD)

As assinaturas abaixo são as declaradas em `docs/prd.md` §3.1 e no design contract §5.1. F02 e F03 foram
implementadas em paralelo na wave 2, então **antes de começar, o implementador confere as assinaturas reais
na `main`** (`src/auth.ts`, `src/html.ts`, `src/config.ts` ou equivalente, `src/events/*`, `src/tickets/*`).
Qualquer divergência de nome, forma de retorno ou ordenação é adaptada no código da F04 (nunca no provedor) e
registrada em "Decisões locais" desta spec no mesmo PR.

### 4.1 F01 (fundação)

```ts
// src/auth.ts
type Role = 'participant' | 'organizer';
interface SessionUser { id: string; name: string; email: string; role: Role }
requireRole(role: Role): preHandlerHookHandler;
//   visitante -> redireciona para /login (302 ou 303); papel diferente -> 403
request.user: SessionUser | null;   // preenchido por registerSessionHook (F01 §5.5, design contract D15)

// src/html.ts (F01 §5.6)
interface PageOptions { title: string; body: string; user?: SessionUser | null }
page(opts: PageOptions): string;                                       // layout HTML completo
sendPage(reply: FastifyReply, status: number, opts: PageOptions): FastifyReply;
esc(value: unknown): string;                                           // escape de HTML

// src/app.ts (F01 §5.10) - a F04 NÃO edita este arquivo
buildApp(): Promise<FastifyInstance>; // sem parâmetros; já registra registerVitrineRoutes (F01 §6)

// src/vitrine/routes.ts (F01 §6) - esqueleto cujo CONTEÚDO a F04 substitui
registerVitrineRoutes(app: FastifyInstance): Promise<void>;
```

Nos testes, `buildApp()` é chamado sem argumentos (ou via `buildTestApp()` da F01); qualquer configuração de
teste (por exemplo `GATEWAY_DELAY_SCALE`) vem de variáveis de ambiente definidas no `docker-compose.gates.yml`
ou em `process.env` antes de construir o app, nunca de parâmetro de `buildApp`.

### 4.2 F02 (eventos)

```ts
// src/events/*
interface PublicEvent {
  id: string;            // 'evt_' + 8
  name: string;
  venue: string;
  startsAt: Date;
  priceCents: number;    // preço vigente
  availableSeats: number;// de event_stats (D6)
}
listPublicEvents(): Promise<PublicEvent[]>; // só publicados e não cancelados, ordenados por startsAt
```

### 4.3 F03 (ingressos, F03 §4.1 e §4.2)

```ts
// src/tickets/types.ts
type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';
interface TicketView {
  ticketId: string; code: string; eventId: string; status: TicketStatus;
  checkedIn: boolean; channel: 'web' | 'partner'; buyerEmail: string; userId: string | null;
  priceCents: number; createdAt: Date; resolvedAt: Date | null;
}
interface UserTicketView extends TicketView { eventName: string; eventStartsAt: Date }

// src/tickets/service.ts
purchaseTicket(input: PurchaseInput): Promise<{ ok: true; ticket: TicketView }
          | { ok: false; error: 'invalid_request' | 'event_not_available' | 'sold_out' }>;
getTicket(ticketId: string): Promise<TicketView | null>;
listTicketsByUser(userId: string): Promise<UserTicketView[]>; // created_at DESC (mais recente primeiro)
```

A F04 lê só `ticketId`, `code`, `eventId`, `status`, `checkedIn` e `eventName` desses objetos; não usa nomes
de coluna (`id`, `event_id`, `checked_in_at`) nem consulta `tickets` diretamente.

## 5. Interfaces providas

| Para | O quê |
|------|-------|
| F07 (X15) | Vitrine e `/events/:id` que somem com o evento cancelado sem mudança na F04 (o filtro é de `listPublicEvents`), e `/me/tickets` que exibe `cancelado` e `estornado` pelo mapa de rótulos. |
| Avaliador | Marcadores D13 estáveis para `curl`. |

## 6. Rotas HTTP

Todas renderizam HTML com `page({ title, body, user: request.user })` (ou `sendPage(reply, status, opts)`) e escapam todo texto vindo do banco com `esc()`. Formulários são
`application/x-www-form-urlencoded` (D13).

| Método e rota | Quem | Resposta |
|---------------|------|----------|
| `GET /` | todos | 200. Lista `<ul data-events>` com um `<li data-event-id="<id>">` por evento de `listPublicEvents()`, cada um com link `href="/events/<id>"`, nome, data `dd/mm/aaaa HH:MM`, local, preço `R$ 100,00` e `<span data-available>N</span>`. Sem eventos: `<p data-empty>Nenhum evento à venda.</p>`. |
| `GET /events/:id` | todos | Evento fora de `listPublicEvents()`: 404 com `<p class="error" data-error>Evento indisponível.</p>` e nenhum dado do evento. Senão 200 com `<h1 data-event-name>`, data, local, preço, `<span data-available>N</span>` e um dos blocos de 6.1. |
| `POST /events/:id/purchase` | participante | Campo `cardNumber`. Ver 6.2. |
| `GET /me/tickets` | participante | 200 com a tabela de 6.3. Visitante: redirecionado para `/login` por `requireRole`. Organizador: 403. |

### 6.1 Bloco de compra em `GET /events/:id` (primeira condição verdadeira vence)

1. `availableSeats = 0`: `<p data-soldout>Ingressos esgotados</p>` e nenhum formulário (para qualquer usuário).
2. Visitante: `<p><a href="/login?next=/events/<id>">Entre para comprar</a></p>` e nenhum formulário.
3. Organizador: `<p>Compras são feitas por participantes.</p>` e nenhum formulário.
4. Participante: `<form method="post" action="/events/<id>/purchase">` com `<input name="cardNumber" required>`
   e botão `Comprar`.

### 6.2 `POST /events/:id/purchase`

Pré-handler `requireRole('participant')`: visitante é redirecionado para `/login` (302 ou 303) sem criar
ingresso; organizador recebe 403. Para o participante, a rota chama:

```ts
purchaseTicket({ eventId: id, channel: 'web', buyerEmail: user.email, userId: user.id,
                 cardNumber: String(body.cardNumber ?? '').trim() })
```

| Resultado | Status | Corpo |
|-----------|--------|-------|
| `ok` | 303 `Location: /me/tickets` | — (PRG; o ingresso aparece `pendente`) |
| `invalid_request` | 422 | Página do evento com `<p class="error" data-error>Número do cartão inválido: informe 16 dígitos.</p>` e o formulário de novo |
| `sold_out` | 409 | Página do evento com `<p data-soldout>Ingressos esgotados</p>` no lugar do formulário |
| `event_not_available` | 404 | Mesma página 404 de `GET /events/:id` |

### 6.3 `GET /me/tickets`

```html
<table data-tickets>
  <thead><tr><th>Evento</th><th>Status</th><th>Código</th></tr></thead>
  <tbody>
    <tr data-ticket="K7Q2M9XA"><td data-event>Jazz no Porão</td><td data-status>pendente</td><td data-code>K7Q2M9XA</td></tr>
  </tbody>
</table>
```

Linhas só de `listTicketsByUser(user.id)`, mais recente primeiro. Sem ingressos:
`<p data-empty>Você ainda não tem ingressos.</p>`. Rótulos (D13):

| Valor | Rótulo |
|-------|--------|
| `pending` | pendente |
| `confirmed` | confirmado |
| `declined` | recusado |
| `cancelled` | cancelado |
| `refunded` | estornado |

O check-in não é status e não aparece como rótulo.

## 7. Arquivos e módulos

| Arquivo | Conteúdo |
|---------|----------|
| `src/storefront/labels.ts` | `statusLabel(status: TicketStatus): string` com a tabela de 6.3 (exaustiva, `never` no default) |
| `src/storefront/format.ts` | `formatBRL(cents: number): string` (`R$ 1.234,56`) e `formatDateTime(d: Date): string` (`dd/mm/aaaa HH:MM` em `America/Sao_Paulo`, D12); reutiliza helper da F01/F02 se já existir na `main` |
| `src/storefront/views.ts` | Funções puras de render: `renderStorefront(events)`, `renderEventPage(event, ctx)`, `renderUnavailable()`, `renderMyTickets(tickets)`; todo texto passa por `esc()` |
| `src/vitrine/routes.ts` (substituição do conteúdo) | `registerVitrineRoutes(app: FastifyInstance): Promise<void>` com as quatro rotas de §6; o nome do arquivo e o export ficam iguais aos do esqueleto da F01 (§6 da F01), que já é chamado por `buildApp()`. O `GET /` provisório deixa de existir porque o conteúdo inteiro do arquivo é trocado |
| `tests/storefront/labels.test.ts` | Mapa de rótulos |
| `tests/storefront/views.test.ts` | Marcadores D13, escape de HTML, bloco de compra de 6.1 |
| `tests/storefront/storefront.test.ts` | Vitrine para visitante e logado, rascunho e cancelado fora |
| `tests/storefront/event-page.test.ts` | `GET /events/:id` por papel, esgotado, 404 sem dados |
| `tests/storefront/purchase.test.ts` | Compra web: sucesso, cartão inválido, corrida esgotada, visitante, organizador, indisponível |
| `tests/storefront/my-tickets.test.ts` | Linhas, rótulos, isolamento entre participantes, visitante redirecionado |
| `tests/storefront/cross-channel.test.ts` | X18 e X11 |

Nenhuma migração (design contract §9). Nenhuma dependência nova. A F04 não edita `src/app.ts` (D15): o
registro das rotas já existe na F01.

## 8. Testes automatizados (entram em `npm run gates`)

Vitest contra o Postgres real do `docker-compose.gates.yml`, usando `buildApp()` (sem parâmetros) com `app.inject` e os
helpers de teste da F01 (reset de banco, criação de usuários, login). `GATEWAY_DELAY_SCALE` reduzido pelos
gates (D8). Casos mínimos:

1. `statusLabel` devolve os cinco rótulos exatos.
2. Views: `data-event-id`, `data-soldout` com o texto literal `Ingressos esgotados`, `data-ticket`,
   `data-event`, `data-status`, `data-code`, `class="error" data-error`; nome de evento com `<script>` sai
   escapado.
3. Vitrine: rascunho ausente, publicado presente, cancelado (status gravado direto no banco) ausente, mesmo
   resultado com e sem sessão (R02, F04-C01, X07).
4. `/events/:id`: participante vê `name="cardNumber"`; visitante vê `href="/login` sem formulário; organizador
   sem formulário; `availableSeats = 0` mostra `data-soldout` sem formulário; rascunho e id inexistente dão 404
   sem o nome do evento.
5. Compra: participante com cartão de 16 dígitos recebe 303 para `/me/tickets` e o ingresso existe `pending`
   com `user_id` e `channel = 'web'` (F04-C02); `cardNumber=123` e 15 dígitos dão 422 com `data-error` e
   nenhum ingresso novo; visitante é redirecionado para `/login` e nenhum ingresso é criado (F04-C05);
   organizador recebe 403.
6. Corrida (F04-C03): lotação 1, o participante 1 carrega o formulário, o participante 2 compra, o participante
   1 envia o POST e recebe 409 com `<p data-soldout>Ingressos esgotados</p>`; total de ingressos do evento = 1.
7. `/me/tickets`: participante A vê só os próprios códigos; participante B não vê os de A (X03, F04-C04);
   rótulo `recusado` após recusa e `confirmado` após aprovação; visitante redirecionado.
8. X11: compra web com final 0001 fica `confirmado` em `/me/tickets` após o atraso escalado.
9. X18: lotação 2; uma compra web (inject) e uma `purchaseTicket({channel: 'partner'})` deixam a página com
   `data-soldout`, uma nova compra web dá 409 e uma nova `purchaseTicket` de parceiro dá `sold_out`.

## 9. Decisões locais

- **L1.** Evento único em `/events/:id` é obtido por `listPublicEvents().find(e => e.id === id)`; não há
  interface nova na F02. Custo linear aceitável no MVP.
- **L2.** Evento fora da vitrine (rascunho, cancelado, inexistente) em `GET /events/:id` e no POST responde 404
  com a mesma página genérica, sem nome, local nem vagas.
- **L3.** Ordem do bloco de compra (§6.1): esgotado vence papel; visitante vê `Ingressos esgotados` em vez do
  link de login quando não há vaga.
- **L4.** Organizador logado não compra: página sem formulário e POST 403 (ingresso web é do participante, R06).
- **L5.** Códigos HTTP do POST: 303 sucesso (PRG), 422 cartão inválido, 409 esgotado, 404 indisponível.
- **L6.** `cardNumber` só recebe `trim()`; espaços internos, hífens e letras são repassados como estão e a F03
  rejeita (`invalid_request`), igual à API de parceiros.
- **L7.** `buyerEmail` da compra web é o e-mail da sessão; o participante não digita e-mail.
- **L8.** Marcadores adicionais (aditivos a D13, sem conflito): `data-events`, `data-available`, `data-empty`,
  `data-tickets`. `<h1 data-event-name>` é reutilizado na página pública.
- **L9.** `/me/tickets` ordena do mais recente para o mais antigo (o avaliador lê a primeira linha do evento).
- **L10.** Link de login leva `?next=/events/<id>`; se a F01 ignorar `next`, o comportamento continua válido.
- **L11 (adaptação de L1 na `main`).** A F02 entregou `getPublicEvent(id)` (mesmo filtro de publicados de
  `listPublicEvents`, lendo `event_stats`); a página do evento usa essa função em vez de filtrar a lista inteira.
  Id com mais de 64 caracteres responde 404 sem consultar o banco.
- **L12.** `cardNumber` acima de 64 caracteres é tratado como vazio (422) antes do `trim()`.

## 10. Riscos de integração

- Nenhuma feature da W3 edita `src/app.ts` (D15): a F04 só substitui o conteúdo de `src/vitrine/routes.ts`,
  a F05 o de `src/partner/routes.ts` e a F06 pluga seções em `src/events/sections/index.ts`; não há conflito
  esperado nesse arquivo.
- O `GET /` provisório da F01 some com a substituição do conteúdo de `src/vitrine/routes.ts`; F01-C01 continua
  valendo (200 em `/`).
- Se a F03 sortear atraso até exatamente 5 s, a confirmação visível pode passar de 5 s pelo intervalo de 250 ms
  do worker (X11). A F04 não controla isso; o item do contrato mede o tempo real e acusa.
