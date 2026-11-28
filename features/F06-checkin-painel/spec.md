# F06 - Check-in e painel: spec

> Wave W3 (paralela com F04 e F05). Fonte de comportamento: `docs/brief.md` (R04, R05, R10, R12, R13).
> Decisões congeladas: `plans/P001-design-contract.md` §17 (D1..D15; D15 diz que a spec provedora vence). Critérios: `docs/prd.md` F06-C01..C04
> e cross-feature X05, X09, X13, X19 (seção 9 do PRD).

## 1. Objetivo

Acrescentar à página de gestão do evento (`GET /org/events/:id`, da F02) duas seções:

1. **Check-in** (R10): campo `code` que devolve exatamente uma das cinco mensagens do brief, na ordem do brief,
   e marca o ingresso como utilizado de forma atômica.
2. **Painel** (R12): Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados, lidos
   exclusivamente da view `event_stats` (D6).

Ambas só existem para o organizador dono do evento (R13).

## 2. Escopo

### Dentro

- Serviço de check-in com normalização do código, ordem de R10 e marcação atômica (`checked_in_at`).
- Ação `checkin` registrada com `registerManageAction` (F02 §4.3): atende `POST /org/events/:id/checkin` (D10)
  pelo despachante `POST /org/events/:id/:action` da F02, que já exige `requireRole('organizer')` e confere o
  dono (404 antes de chamar a ação).
- Seções `checkin` e `panel` registradas com `registerManageSection` (F02 §4.3).
- Painel renderizado a partir de `ctx.stats` (`EventStats`, lido de `event_stats` por `getEventStats` da F01 no
  momento da renderização), com os marcadores `data-stat` (D13).
- Formatação de receita em reais (`R$ 350,00`).
- Testes Vitest contra Postgres real cobrindo F06-C01..C04, X05, X09, X13 e X19.

### Fora

- Cancelamento de evento e cascata de status (F07). A F06 só trata o caso "evento cancelado" na ordem de R10,
  lendo `events.status`.
- Qualquer cálculo de ocupação, receita ou contagem fora de `event_stats` (D6).
- Compra, gateway e confirmação de ingressos (F03); vitrine (F04); API de parceiros (F05).
- Edição, publicação e listagem de eventos (F02).
- Desfazer check-in, check-in por QR code, check-in em lote.
- Atualização em tempo real do painel (recarregar basta).
- Arquivo de rotas próprio e edição do app raiz (D15): check-in e painel entram só pelo ponto de extensão da F02.

## 3. Arquivos e módulos criados

| Caminho | Conteúdo |
|---------|----------|
| `src/checkin/checkin.ts` | `CHECKIN_MESSAGES`, `normalizeCode(raw)`, `checkIn({ eventId, code })` (consulta SQL própria dentro de `withTx`/`lockEvent`, RN03) |
| `src/checkin/section.ts` | no nível do módulo: `registerManageSection({ id: 'checkin', order: 10, render })` e `registerManageAction({ name: 'checkin', handle })`; exporta `renderCheckinSection({ eventId, result? })` (formulário e resultado) |
| `src/panel/panel.ts` | `formatCentsBRL(cents)` e `toPanel(stats: EventStats)` (puros; recebem o `EventStats` já lido de `event_stats`) |
| `src/panel/section.ts` | no nível do módulo: `registerManageSection({ id: 'panel', order: 20, render })`; exporta `renderPanelSection(stats: EventStats)` (lista `<dl>` com `data-stat`, a partir de `ctx.stats`) |
| `tests/f06/format.test.ts` | formatação de receita |
| `tests/f06/checkin.test.ts` | ordem de R10, normalização, marcação sem mudar status |
| `tests/f06/checkin-concurrency.test.ts` | check-ins simultâneos do mesmo código |
| `tests/f06/panel.test.ts` | painel = `event_stats` após compras, recusas, check-ins, troca de preço |
| `tests/f06/routes.test.ts` | HTTP via `app.inject`: seções, mensagens, isolamento R13 |

Arquivo alterado (único): `src/events/sections/index.ts`, com duas linhas acrescentadas
(`import '../../checkin/section.js';` e `import '../../panel/section.js';`), conforme F02 §4.3 e D15. A F06 não
cria arquivo de rotas, não chama `app.post`/`app.register` e não edita `src/app.ts` nem `src/events/routes.ts`.
Nenhuma migração nova (§9 do design contract).

## 4. Interfaces consumidas

Assinaturas das specs provedoras (F01, F02, F03), que vencem em caso de divergência (D15). O implementador
confere as assinaturas reais na `main` antes de começar; divergência relevante vai para a descrição do PR.

| Provedor | Interface assumida | Uso na F06 |
|----------|-------------------|------------|
| F01 | view `event_stats` (`event_id, capacity, event_status, pending, confirmed, declined, cancelled, refunded, checkins, occupied, available, revenue_cents`) e `EventStats` (`confirmed`, `pending`, `checkins`, `available`, `revenueCents`, `refunded`, ...) via `getEventStats(q, id)` | única fonte do painel (D6) |
| F01 | `withTx<T>(fn: (tx: pg.PoolClient) => Promise<T>): Promise<T>` | transação do check-in |
| F01 | `lockEvent(tx, eventId): Promise<EventRow \| null>` (`SELECT ... FOR UPDATE`) | serializa check-in com cancelamento e compras (D7) |
| F01 | `page(opts: PageOptions)`, `esc(value)` (F01 §5.6) | escape de HTML nas seções (a página inteira é montada pela F02) |
| F02 | `registerManageSection(section: ManageSection)`, `registerManageAction(action: ManageAction)`, `ManageSectionContext { event, stats, organizer, flash }`, `ManageActionResult` (F02 §4.3) | plugar seções `checkin` e `panel` e a ação `checkin` |
| F02 | despachante `POST /org/events/:id/:action`: `requireRole('organizer')` (visitante 303 `/login`, participante 403) e verificação de dono com 404 antes de chamar `handle` (F02 §5) | proteção e isolamento R13 da ação `checkin` |
| F03 | `TicketView { ticketId, code, eventId, status, checkedIn, ... }` e `findTicketByCode(eventId, code): Promise<TicketView \| null>` (F03 §4.1, §4.2) | asserções dos testes (ingresso marcado, status inalterado); a F06 não usa `id`, `event_id` nem `checked_in_at` de objetos da F03 |
| F03 | status `pending \| confirmed \| declined \| cancelled \| refunded`; worker com `UPDATE ... WHERE status = 'pending'` | semântica de "não confirmado" |
| F03 | `purchaseTicket(...)` e `processDueTickets()` (F03 §4.4) | só nos testes, para montar cenários |

`findTicketByCode` não recebe transação nem trava a linha. Por isso o caminho de escrita do check-in não o usa:
`checkIn` faz a própria consulta SQL dentro de `withTx`, depois de `lockEvent`,
`SELECT id, status, checked_in_at FROM tickets WHERE event_id = $1 AND code = $2 FOR UPDATE`, e o `UPDATE`
condicional de RN03 (decisão local DL3). Essas colunas são lidas só dentro de `src/checkin/checkin.ts` e não
vazam para fora dele.

## 5. Rotas HTTP

| Método e rota | Quem | Entrada | Resposta |
|---------------|------|---------|----------|
| `GET /org/events/:id` (F02) | dono | — | 200; página de gestão inclui `<section data-section="checkin">` e `<section data-section="panel">` |
| `GET /org/events/:id` (F02) | outro organizador | — | 404 sem nenhum dado do evento (comportamento da F02, mantido) |
| `POST /org/events/:id/checkin` (despachante da F02, ação `checkin`) | dono | `application/x-www-form-urlencoded`, campo `code` | `handle` devolve `{ kind: 'render', status: 200, flash: { checkin: { message } } }`; a F02 responde 200 com a página de gestão completa contendo `<p data-checkin-result>MENSAGEM</p>` e o painel já atualizado (`ctx.stats` é lido na renderização, depois do commit) |
| `POST /org/events/:id/checkin` | outro organizador ou evento inexistente | `code` | 404 da F02 antes de chamar `handle`; corpo genérico sem nome, números, códigos ou mensagem de check-in; nenhum ingresso alterado |
| `POST /org/events/:id/checkin` | participante | `code` | 403 (`requireRole` da F02); nada alterado |
| `POST /org/events/:id/checkin` | visitante | `code` | 303 para `/login` (`requireRole` da F02); nada alterado |

Marcação HTML fixa (D13, decisão local DL6 sobre a forma exata):

```html
<section data-section="checkin">
  <form method="post" action="/org/events/{id}/checkin">
    <input name="code" ...> <button>Fazer check-in</button>
  </form>
  <p data-checkin-result>Entrada liberada</p>   <!-- só na resposta do POST -->
</section>
<section data-section="panel">
  <dl>
    <dt>Confirmados</dt><dd data-stat="confirmed">3</dd>
    <dt>Pendentes</dt><dd data-stat="pending">0</dd>
    <dt>Check-ins</dt><dd data-stat="checkins">0</dd>
    <dt>Vagas disponíveis</dt><dd data-stat="available">0</dd>
    <dt>Receita</dt><dd data-stat="revenue">R$ 350,00</dd>
    <dt>Estornados</dt><dd data-stat="refunded">0</dd>
  </dl>
</section>
```

O elemento `dd` e o `p` levam só o atributo indicado (sem classes ou atributos extras entre a tag e o texto),
para que `grep -o 'data-stat="revenue">[^<]*'` funcione.

## 6. Regras

- **F06-RN01 Normalização.** `normalizeCode(raw) = raw.trim().toUpperCase()` (maiúsculas sem dependência de
  locale). Código vazio após normalizar resulta em `Ingresso inválido para este evento`.
- **F06-RN02 Ordem de R10.** A primeira condição verdadeira define a mensagem, literal e nesta ordem:
  1. código não existe, ou existe mas `event_id` diferente do evento da página: `Ingresso inválido para este evento`
  2. `events.status = 'cancelled'`: `Evento cancelado`
  3. `tickets.status <> 'confirmed'` (pendente, recusado, cancelado ou estornado): `Ingresso não confirmado`
  4. `checked_in_at IS NOT NULL`: `Ingresso já utilizado`
  5. caso contrário: `Entrada liberada`
- **F06-RN03 Atomicidade.** O check-in roda em `withTx`: `lockEvent(eventId)`, leitura do ingresso
  `FOR UPDATE`, decisão pela RN02 e, no caso 5, `UPDATE tickets SET checked_in_at = now() WHERE id = $1 AND
  status = 'confirmed' AND checked_in_at IS NULL`. Se o `UPDATE` afetar 0 linhas, a mensagem é
  `Ingresso já utilizado`. Dois check-ins simultâneos do mesmo código produzem exatamente um
  `Entrada liberada`.
- **F06-RN04 Check-in não é status.** O check-in só preenche `checked_in_at`; `tickets.status` não muda
  (`TicketView.checkedIn` da F03, exposto pela F05, deriva de `checked_in_at`).
- **F06-RN05 Painel só de `event_stats`.** A seção `panel` renderiza `ctx.stats` (`EventStats` que a F02 obtém por
  `getEventStats`, um único `SELECT` em `event_stats`). O diretório `src/panel/` não faz consulta própria e não
  contém `count(`, `sum(` nem `FROM tickets` (D6).
- **F06-RN06 Receita.** `formatCentsBRL(cents)` devolve `R$ ` (com espaço ASCII U+0020, não o espaço não
  separável do `Intl`) + reais com separador de milhar `.` + `,` + dois dígitos de centavos:
  `0 -> R$ 0,00`, `35000 -> R$ 350,00`, `123456 -> R$ 1.234,56`. Os demais números do painel são inteiros sem
  separador.
- **F06-RN07 Isolamento.** A F06 não registra rota. O despachante da F02 confere o dono antes de chamar `handle`
  (404 genérico sem chamar a ação) e as seções só são renderizadas na página de gestão do dono. Check-in de não
  dono não abre transação de escrita.
- **F06-RN08 Campo sempre presente.** A seção de check-in aparece também em evento cancelado; nesse caso vale a
  lista de R10 (código inválido continua `Ingresso inválido para este evento`, qualquer código do evento vira
  `Evento cancelado`).
- **F06-RN09 Texto literal.** Mensagens e rótulos saem em UTF-8 literal; `esc` escapa só `& < > " '`, nunca
  acentos.

## 7. Testes automatizados (entram em `npm run gates`)

Vitest contra o Postgres real dos gates (D2), com `GATEWAY_DELAY_SCALE` reduzido. Cenários montados com
`purchaseTicket` da F03 e o tick do worker (ou ajuste de `gateway_respond_at` no banco de teste).

| Arquivo | Casos |
|---------|-------|
| `tests/f06/format.test.ts` | `0`, `100`, `35000`, `123456`, `100000000`; ausência de U+00A0 |
| `tests/f06/checkin.test.ts` | as 5 mensagens; `ZZZZZZZZ`; código de outro evento; vazio; `"  abcd2345  "` normalizado; evento cancelado (via `UPDATE events SET status='cancelled'`) com ingresso confirmado, pendente e já utilizado dá `Evento cancelado`; código inexistente em evento cancelado dá `Ingresso inválido para este evento`; recusado, cancelado e estornado dão `Ingresso não confirmado`; status inalterado após check-in |
| `tests/f06/checkin-concurrency.test.ts` | 20 chamadas `checkIn` simultâneas do mesmo código: exatamente 1 `Entrada liberada` e 19 `Ingresso já utilizado`; repetido em 10 rodadas com ingressos novos |
| `tests/f06/panel.test.ts` | `renderPanelSection(await getEventStats(pool, id))` igual à linha de `event_stats` após compra pendente, confirmação, recusa e check-in (X05); preço 100, 100, troca para 150, compra: receita `R$ 350,00` (X19); ingresso estornado (via SQL) conta em Estornados e não na Receita |
| `tests/f06/routes.test.ts` | `getManageAction('checkin')` e as seções `checkin`/`panel` registradas ao importar `src/events/sections/index.ts`; dono vê as duas seções e os seis `data-stat`; POST devolve `data-checkin-result`; `checkedIn` de `findTicketByCode(eventId, code)` vira `true` e `status` continua `confirmed`; organizador B: GET e POST 404 sem nome do evento, sem `data-stat`, sem `data-checkin-result`, e ingresso não marcado; participante 403; visitante redirecionado ao login (X09, F06-C04) |

## 8. Decisões locais

- **DL1** A ação `checkin` devolve `{ kind: 'render', status: 200, flash }`, então o POST responde 200 com a
  página de gestão inteira (sem redirecionamento), para que o resultado e o painel atualizado saiam na mesma
  resposta do `curl`. A seção `checkin` lê `ctx.flash.checkin` para mostrar `data-checkin-result`.
- **DL2** O check-in usa `lockEvent` (D7) mesmo sem mudar ocupação: lê `events.status` e precisa serializar com o
  cancelamento da F07, para que nenhum check-in libere entrada depois de um cancelamento confirmado.
- **DL3** Como `findTicketByCode` da F03 não aceita transação nem trava a linha, o check-in faz a própria leitura
  SQL por `(event_id, code)` com `FOR UPDATE` dentro de `withTx`, depois de `lockEvent`; a busca é sempre por
  código normalizado e, para a regra 1, ingresso de outro evento é tratado como inexistente. Fora desse ponto, a
  F06 consome só `TicketView` (`ticketId`, `eventId`, `checkedIn`).
- **DL4** Código vazio é "não existe" (mensagem 1), sem erro de validação separado.
- **DL5** Campo de check-in nunca é escondido, nem em evento cancelado (RN08). A F07 herda essa escolha.
- **DL6** Forma exata da marcação (seção 5), incluindo `data-section="checkin|panel"`.
- **DL7** `formatCentsBRL` é implementado à mão, sem `Intl`, para evitar o espaço U+00A0. Se a `main` já tiver
  formatador com saída idêntica, ele é reutilizado.
- **DL8** O teste de "Evento cancelado" na F06 muda `events.status` direto no banco de teste, porque a F07 ainda
  não existe na W3.
- **DL9** Ordem das seções: `checkin` 10 e `panel` 20 (antes do bloco de edição da F02, ordem 100).
- **DL10** Sem arquivo de rotas próprio em `src/checkin/` e sem edição do app raiz (D15): a rota
  `POST /org/events/:id/checkin` existe pelo despachante da F02.
