# F06 - Check-in e painel: spec

> Wave W3 (paralela com F04 e F05). Fonte de comportamento: `docs/brief.md` (R04, R05, R10, R12, R13).
> Decisões congeladas: `plans/P001-design-contract.md` §17 (D1..D14). Critérios: `docs/prd.md` F06-C01..C04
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
- Rota `POST /org/events/:id/checkin` (D10) e seção de check-in na página de gestão.
- Serviço de painel que lê uma linha de `event_stats` e seção de painel com os marcadores `data-stat` (D13).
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

## 3. Arquivos e módulos criados

| Caminho | Conteúdo |
|---------|----------|
| `src/checkin/checkin.ts` | `CHECKIN_MESSAGES`, `normalizeCode(raw)`, `checkIn({ eventId, code })` |
| `src/checkin/routes.ts` | registro de `POST /org/events/:id/checkin` no Fastify |
| `src/checkin/section.ts` | `renderCheckinSection({ eventId, result? })` (formulário e resultado) |
| `src/panel/panel.ts` | `getEventPanel(eventId)` (lê `event_stats`), `formatCentsBRL(cents)` |
| `src/panel/section.ts` | `renderPanelSection(panel)` (lista `<dl>` com `data-stat`) |
| `tests/f06/format.test.ts` | formatação de receita |
| `tests/f06/checkin.test.ts` | ordem de R10, normalização, marcação sem mudar status |
| `tests/f06/checkin-concurrency.test.ts` | check-ins simultâneos do mesmo código |
| `tests/f06/panel.test.ts` | painel = `event_stats` após compras, recusas, check-ins, troca de preço |
| `tests/f06/routes.test.ts` | HTTP via `app.inject`: seções, mensagens, isolamento R13 |

Arquivos alterados (mínimo): o ponto de registro das seções da página de gestão da F02 e o registro de rotas
do app (F01), apenas para plugar as duas seções e a rota. Nenhuma migração nova (§9 do design contract).

## 4. Interfaces consumidas (assumidas do PRD)

Assinaturas abaixo vêm do PRD 3.1 e do design contract 5.1. O implementador confere as assinaturas reais na
`main` antes de começar e adapta os nomes sem mudar o comportamento; divergência relevante vai para a descrição
do PR.

| Provedor | Interface assumida | Uso na F06 |
|----------|-------------------|------------|
| F01 | view `event_stats` com, por evento: `confirmed`, `pending`, `checkins`, `available`, `revenue_cents`, `refunded` | única fonte do painel |
| F01 | `withTx<T>(fn: (tx) => Promise<T>): Promise<T>` | transação do check-in |
| F01 | `lockEvent(tx, eventId): Promise<EventRow \| null>` (`SELECT ... FOR UPDATE`) | serializa check-in com cancelamento e compras (D7) |
| F01 | `requireRole('organizer')` (preHandler: visitante redirecionado ao login, participante 403) | proteção da rota |
| F01 | `page(title, body)`, `esc(s)` | layout e escape de HTML |
| F02 | `getOwnedEvent(orgId, eventId): Promise<Event \| null>` | isolamento R13 |
| F02 | página de gestão `GET /org/events/:id` com ponto de extensão `registerManageSection`/`registerManageAction` de `src/events/manage-sections.ts` (F02 §4.3, design contract D15) | inserir check-in e painel |
| F03 | `findTicketByCode(code)` / consulta de ingresso por código e evento, retornando `id`, `event_id`, `status`, `checked_in_at` | localizar o ingresso |
| F03 | status `pending \| confirmed \| declined \| cancelled \| refunded`; worker do gateway com `UPDATE ... WHERE status = 'pending'` | semântica de "não confirmado" |
| F03 | `purchaseTicket(...)` e o tick do worker (ex.: `processDueGatewayResponses()`), se exportado | só nos testes, para montar cenários |

Se `findTicketByCode` não aceitar a transação corrente ou não travar a linha, o serviço de check-in faz a própria
leitura `SELECT ... FROM tickets WHERE event_id = $1 AND code = $2 FOR UPDATE` dentro da transação (decisão
local DL3). Colunas de `tickets` seguem D5.

## 5. Rotas HTTP

| Método e rota | Quem | Entrada | Resposta |
|---------------|------|---------|----------|
| `GET /org/events/:id` (F02) | dono | — | 200; página de gestão inclui `<section data-section="checkin">` e `<section data-section="panel">` |
| `GET /org/events/:id` (F02) | outro organizador | — | 404 sem nenhum dado do evento (comportamento da F02, mantido) |
| `POST /org/events/:id/checkin` | dono | `application/x-www-form-urlencoded`, campo `code` | 200 com a página de gestão completa contendo `<p data-checkin-result>MENSAGEM</p>` e o painel já atualizado |
| `POST /org/events/:id/checkin` | outro organizador ou evento inexistente | `code` | 404, corpo genérico sem nome, números, códigos ou mensagem de check-in; nenhum ingresso alterado |
| `POST /org/events/:id/checkin` | participante | `code` | 403 (via `requireRole`); nada alterado |
| `POST /org/events/:id/checkin` | visitante | `code` | redirecionamento (302 ou 303) para `/login`; nada alterado |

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
  (o campo `checkedIn` da F05 deriva de `checked_in_at`).
- **F06-RN05 Painel só de `event_stats`.** `getEventPanel` faz um único `SELECT` em `event_stats` filtrado pelo
  evento. O diretório `src/panel/` não contém `count(`, `sum(` nem `FROM tickets` (D6).
- **F06-RN06 Receita.** `formatCentsBRL(cents)` devolve `R$ ` (com espaço ASCII U+0020, não o espaço não
  separável do `Intl`) + reais com separador de milhar `.` + `,` + dois dígitos de centavos:
  `0 -> R$ 0,00`, `35000 -> R$ 350,00`, `123456 -> R$ 1.234,56`. Os demais números do painel são inteiros sem
  separador.
- **F06-RN07 Isolamento.** Toda rota da F06 chama `getOwnedEvent(orgId, eventId)` antes de ler ou escrever
  qualquer coisa; `null` vira 404 genérico. Check-in de não dono não abre transação de escrita.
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
| `tests/f06/panel.test.ts` | painel igual à linha de `event_stats` após compra pendente, confirmação, recusa e check-in (X05); preço 100, 100, troca para 150, compra: receita `R$ 350,00` (X19); ingresso estornado (via SQL) conta em Estornados e não na Receita |
| `tests/f06/routes.test.ts` | dono vê as duas seções e os seis `data-stat`; POST devolve `data-checkin-result`; organizador B: GET e POST 404 sem nome do evento, sem `data-stat`, sem `data-checkin-result`, e ingresso não marcado; participante 403; visitante redirecionado ao login (X09, F06-C04) |

## 8. Decisões locais

- **DL1** O POST de check-in responde 200 com a página de gestão inteira (sem redirecionamento), para que o
  resultado e o painel atualizado saiam na mesma resposta do `curl`.
- **DL2** O check-in usa `lockEvent` (D7) mesmo sem mudar ocupação: lê `events.status` e precisa serializar com o
  cancelamento da F07, para que nenhum check-in libere entrada depois de um cancelamento confirmado.
- **DL3** Se a consulta da F03 não servir dentro da transação com `FOR UPDATE`, a F06 faz a própria leitura por
  `(event_id, code)`; a busca é sempre por código normalizado e, para a regra 1, ingresso de outro evento é
  tratado como inexistente.
- **DL4** Código vazio é "não existe" (mensagem 1), sem erro de validação separado.
- **DL5** Campo de check-in nunca é escondido, nem em evento cancelado (RN08). A F07 herda essa escolha.
- **DL6** Forma exata da marcação (seção 5), incluindo `data-section="checkin|panel"`.
- **DL7** `formatCentsBRL` é implementado à mão, sem `Intl`, para evitar o espaço U+00A0. Se a `main` já tiver
  formatador com saída idêntica, ele é reutilizado.
- **DL8** O teste de "Evento cancelado" na F06 muda `events.status` direto no banco de teste, porque a F07 ainda
  não existe na W3.
