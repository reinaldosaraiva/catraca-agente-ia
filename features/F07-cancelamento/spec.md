# F07 - Cancelamento de evento: spec

> Wave W4 (sequencial, atravessa todas as features). Fonte de comportamento: `docs/brief.md` (R02, R04, R05,
> R07, R08, R10, R11, R12, R13). Decisões congeladas: `plans/P001-design-contract.md` §17 (D1..D14, em especial
> D7, D8, D9 e D10). Critérios: `docs/prd.md` F07-C01..C04 e cross-feature X06, X10, X14, X15, X16, X17 (seção 9
> do PRD).

## 1. Objetivo

Permitir que o organizador cancele um evento publicado seu, de forma irreversível e atômica: na mesma
transação, sob `lockEvent`, o evento vira `cancelled`, os ingressos `confirmed` viram `refunded` e os `pending`
viram `cancelled` (D9). Depois disso, nenhuma parte do produto vende, edita, republica ou libera entrada para o
evento, e resposta tardia do gateway não muda ingresso nenhum.

## 2. Escopo

### Dentro

- Serviço `cancelEvent` com a cascata de D9 numa única transação.
- Rota `POST /org/events/:id/cancel` (D10) e seção com o botão de cancelar na página de gestão, só para evento
  publicado do dono.
- Bloqueio de edição e republicação de evento cancelado: guarda nas operações `edit` e `publish` da F02 e página
  de gestão sem formulário de edição, de publicação ou de cancelamento.
- Verificação, por testes, de que vitrine (F04), API de parceiros (F05), worker do gateway (F03), check-in e painel
  (F06) já se comportam como R11 exige diante de um evento cancelado; correção mínima onde não se comportarem.
- Testes Vitest contra Postgres real para F07-C01..C04 e X06, X10, X14, X15, X16, X17.

### Fora

- Cancelamento ou estorno de ingresso individual pelo participante ou pelo organizador.
- Estorno real no gateway, notificação ou e-mail aos compradores.
- Reverter cancelamento, despublicar, cancelar rascunho (rascunho não é cancelável; ver F07-RN02).
- Nova coluna ou migração (não há `cancelled_at`; o status basta).
- Mudanças de layout além das seções citadas.

## 3. Arquivos e módulos

| Caminho | Conteúdo |
|---------|----------|
| `src/cancel/cancel.ts` | `cancelEvent({ orgId, eventId }): Promise<'cancelled' \| 'not_found' \| 'not_published'>` |
| `src/cancel/routes.ts` | registro de `POST /org/events/:id/cancel` |
| `src/cancel/section.ts` | `renderCancelSection(event)`: formulário de cancelar se `published`; aviso `data-event-cancelled` se `cancelled`; nada se `draft` |
| `tests/f07/cancel.test.ts` | cascata, dono, estados inválidos, irreversibilidade |
| `tests/f07/cancel-late-gateway.test.ts` | resposta tardia do gateway (X14, F07-C03) |
| `tests/f07/cancel-concurrency.test.ts` | compras concorrentes durante o cancelamento (X06) |
| `tests/f07/cancel-routes.test.ts` | HTTP do cancelamento, página de gestão, edit/publish recusados, isolamento |
| `tests/f07/cancel-cross.test.ts` | vitrine, API de parceiros, "Meus ingressos", check-in e painel após cancelar (X15, X16, X17) |

Arquivos alterados (mínimo, com justificativa no PR): serviços de edição e publicação da F02 (guarda de status
cancelado sob o mesmo `lockEvent`), renderização da página de gestão da F02 (omitir formulários de edição e
publicação quando cancelado) e registro de rotas/seções. Se algum teste cross-feature revelar defeito em F03, F04,
F05 ou F06 (por exemplo, worker sem `AND status = 'pending'`), a correção é feita aqui, com teste, e registrada no
PR como achado de integração.

## 4. Interfaces consumidas (assumidas do PRD)

Assinaturas do PRD 3.1 e do design contract 5.1. O implementador confere as assinaturas reais na `main` antes de
começar e adapta nomes sem mudar comportamento.

| Provedor | Interface assumida | Uso na F07 |
|----------|-------------------|------------|
| F01 | `withTx<T>(fn: (tx) => Promise<T>)`, `lockEvent(tx, eventId): Promise<EventRow \| null>` | transação única da cascata (D7, D9) |
| F01 | `requireRole('organizer')`, `page`/`esc` | proteção da rota, layout |
| F01 | view `event_stats` (`available = 0` se cancelado; `refunded` contado à parte) | conferência do painel nos testes |
| F02 | `getOwnedEvent(orgId, eventId)`; página `GET /org/events/:id` com ponto de extensão de seções; `POST /org/events/:id/{edit,publish}` | dono, seção de cancelar, guarda de irreversibilidade |
| F02 | `listPublicEvents()` (publicados e não cancelados) | vitrine e API já excluem cancelados (verificado em teste) |
| F03 | `purchaseTicket(...)` sob `lockEvent`, que devolve `event_not_available` para evento cancelado (F03-C09) | compras pós-cancelamento falham |
| F03 | worker do gateway com `UPDATE tickets SET status = ... WHERE id = $1 AND status = 'pending'` (D8); tick exportado, se houver | resposta tardia não muda nada |
| F04 | `GET /`, `POST /events/:id/purchase`, `GET /me/tickets` com rótulo `estornado` | X15 |
| F05 | `GET /api/partner/events`, `POST .../purchases` (404 `event_not_available`), `GET /api/partner/tickets/:id` | X16 |
| F06 | `checkIn` com a ordem de R10 (campo sempre presente) e painel por `event_stats` | X17 |

## 5. Rotas HTTP

| Método e rota | Situação | Resposta |
|---------------|----------|----------|
| `POST /org/events/:id/cancel` | dono, evento `published` | cascata aplicada; 303 com `Location: /org/events/:id` |
| `POST /org/events/:id/cancel` | dono, evento `draft` ou `cancelled` | 409, página de gestão com `<p class="error" data-error>Só evento publicado pode ser cancelado</p>`; nada muda |
| `POST /org/events/:id/cancel` | outro organizador ou evento inexistente | 404 sem dados do evento; nada muda |
| `POST /org/events/:id/cancel` | participante / visitante | 403 / redirecionamento (302 ou 303) para `/login` (via `requireRole`); nada muda |
| `POST /org/events/:id/edit` e `/publish` | dono, evento `cancelled` | 409 com `data-error` `Evento cancelado não pode ser alterado`; nenhuma coluna do evento muda |
| `GET /org/events/:id` | dono, evento `cancelled` | 200; sem formulários com `action` em `/edit`, `/publish` ou `/cancel` e sem campos `name`, `startsAt`, `venue`, `capacity`, `price`; com `<p data-event-cancelled>Evento cancelado</p>`, seção de check-in e painel |
| `GET /org/events/:id` | dono, evento `published` | inclui `<form method="post" action="/org/events/:id/cancel">` com botão `Cancelar evento` |
| `GET /org/events/:id` | dono, evento `draft` | sem formulário de cancelar |

Corpo do POST de cancelar: vazio (`application/x-www-form-urlencoded`, sem campos). Sem etapa de confirmação.

## 6. Regras

- **F07-RN01 Dono.** `cancelEvent` abre `withTx`, executa `lockEvent(eventId)` e verifica
  `organizer_id = orgId`; evento inexistente ou alheio devolve `not_found` sem escrever nada (R13).
- **F07-RN02 Só publicado.** Status diferente de `published` devolve `not_published` sem escrever nada. Segundo
  cancelamento do mesmo evento também é `not_published` (409).
- **F07-RN03 Cascata atômica (D9).** Ainda sob o lock, na mesma transação:
  `UPDATE events SET status = 'cancelled' WHERE id = $1 AND status = 'published'` e
  `UPDATE tickets SET status = CASE status WHEN 'confirmed' THEN 'refunded' WHEN 'pending' THEN 'cancelled' END
  WHERE event_id = $1 AND status IN ('pending', 'confirmed')`. `declined` não muda; `checked_in_at` é preservado.
  O commit torna tudo visível de uma vez, o que cumpre "em até 10 segundos" imediatamente.
- **F07-RN04 Compras concorrentes.** Como `purchaseTicket` também toma `lockEvent`, toda compra é serializada antes
  ou depois do cancelamento: antes, o ingresso criado é atingido pela cascata (`pending -> cancelled`); depois, a
  compra vê `cancelled` e devolve `event_not_available`. Ao final, zero ingressos `pending` ou `confirmed` no
  evento (X06).
- **F07-RN05 Gateway tardio.** O worker só altera ingresso `pending` (D8). Ingresso `cancelled` ou `refunded` nunca
  volta a `confirmed` nem vira `declined` (R11, X14). A F07 não altera `gateway_outcome` nem
  `gateway_respond_at`.
- **F07-RN06 Irreversibilidade.** As operações `edit` e `publish` da F02, dentro do próprio `lockEvent`, recusam
  evento `cancelled` com 409 e não escrevem nada (R11, X10). Não existe rota que mude `cancelled` para outro status.
- **F07-RN07 Página de gestão do cancelado.** Mostra nome, aviso `Evento cancelado`, check-in e painel; não mostra
  edição, publicação nem cancelamento (F07-C04).
- **F07-RN08 Check-in após cancelamento.** O campo de check-in continua disponível (decisão herdada da F06); vale a
  lista de R10: código do evento dá `Evento cancelado`, código inexistente ou de outro evento dá
  `Ingresso inválido para este evento` (X17).
- **F07-RN09 Painel após cancelamento.** Lido de `event_stats`: Confirmados 0, Pendentes 0, Check-ins 0, Vagas 0,
  Receita `R$ 0,00`, Estornados = confirmados no momento do cancelamento (X17).
- **F07-RN10 Visibilidade.** Evento cancelado não aparece na vitrine (F04) nem em `GET /api/partner/events` (F05);
  compra pela API responde 404 `{"error":"event_not_available"}`; `GET /api/partner/tickets/:id` mostra
  `refunded` ou `cancelled`; "Meus ingressos" mostra `estornado` ou `cancelado` (X15, X16).

## 7. Testes automatizados (entram em `npm run gates`)

Vitest contra o Postgres real dos gates, com `GATEWAY_DELAY_SCALE` reduzido e o tick do worker da F03 (ou ajuste de
`gateway_respond_at` no banco de teste).

| Arquivo | Casos |
|---------|-------|
| `tests/f07/cancel.test.ts` | publicado com 1 confirmado, 1 confirmado com check-in, 1 pendente e 1 recusado: após cancelar, `refunded`, `refunded` (com `checked_in_at` preservado), `cancelled`, `declined`; rascunho `not_published`; segundo cancelamento `not_published`; organizador B `not_found`, nada muda |
| `tests/f07/cancel-late-gateway.test.ts` | pendente com resultado `approved` (cartão 0003) e pendente com `declined` (0004), cancelados antes da resposta; após vencer `gateway_respond_at` e rodar o worker, continuam `cancelled`; confirmado estornado continua `refunded` |
| `tests/f07/cancel-concurrency.test.ts` | 20 rodadas, cada uma com evento novo de lotação 50: 30 `purchaseTicket` simultâneas e `cancelEvent` disparado no meio; ao final, 0 `pending`/`confirmed`; cada compra bem-sucedida tem ingresso `cancelled`; as demais falharam só com `event_not_available` |
| `tests/f07/cancel-routes.test.ts` | POST cancel 303; página do cancelado sem `/edit`, `/publish`, `/cancel` e sem campos do formulário de evento, com `data-event-cancelled`; POST edit e publish 409 com `data-error` e banco intacto; rascunho e cancelado 409; B 404; participante 403; visitante redirecionado |
| `tests/f07/cancel-cross.test.ts` | após cancelar: `GET /` sem `data-event-id` do evento; `GET /api/partner/events` sem o id; compra pela API 404 `event_not_available`; compra web não cria ingresso; ticket API `refunded`/`cancelled`; `/me/tickets` com `estornado`; check-in `Evento cancelado` e `Ingresso inválido para este evento`; painel `0, 0, 0, 0, R$ 0,00, N` |

## 8. Decisões locais

- **DL1** Estado inválido para cancelar, editar ou publicar responde 409 com `data-error`; dono inexistente/alheio
  responde 404 (D10).
- **DL2** Cancelamento bem-sucedido responde 303 para a própria página de gestão; sem etapa de confirmação.
- **DL3** Segundo cancelamento não é idempotente: 409 `Só evento publicado pode ser cancelado`, sem escrita.
- **DL4** Campo de check-in mantido em evento cancelado (herdado da F06, DL5); a mensagem `Evento cancelado` vem
  da lista de R10, não de substituição do campo.
- **DL5** Marcador novo `<p data-event-cancelled>Evento cancelado</p>` na página de gestão do cancelado, para
  verificação por `curl` (complementa D13, sem conflito com `data-checkin-result`).
- **DL6** A guarda de irreversibilidade fica dentro dos serviços de edição e publicação da F02 (sob o lock), não só
  na rota, para que nenhum caminho alternativo escreva em evento cancelado.
- **DL7** Nenhuma migração: sem `cancelled_at`, sem tabela de estornos.
- **DL8** `checked_in_at` de ingresso estornado é preservado; o painel conta Check-ins só de `confirmed`, então
  mostra 0 após o cancelamento.
