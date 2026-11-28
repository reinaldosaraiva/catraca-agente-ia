# PRD - Catraca MVP

> Fonte: `docs/brief.md` (verbatim). Decisões técnicas congeladas em `plans/P001-design-contract.md` §17
> (referidas aqui como D1..D12). Cada feature tem pasta própria em `features/` com `spec.md`, `plan.md`,
> `contract.md` e `reports/`.

## 1. Visão

A Catraca vende ingressos para eventos pequenos. Organizadores (contas da seed) criam e operam eventos;
participantes criam conta e compram na vitrine; parceiros compram pela API com chave. O pagamento passa por
um gateway simulado assíncrono. A primeira tentativa falhou na integração (evento cancelado deixava entrar,
painel somava estorno, oversell sob pico). Este PRD existe para que cada feature declare o que entrega e o
que consome, e para que os critérios cross-feature provem que as partes funcionam juntas.

## 2. Personas

| Persona | Acesso | Faz |
|---------|--------|-----|
| Visitante | sem login | vê a vitrine |
| Participante | conta própria (nome, e-mail, senha) | entra, sai, compra, vê "Meus ingressos" |
| Organizador | conta da seed | cria, edita, publica, cancela, faz check-in, vê painel dos próprios eventos |
| Parceiro | `X-Api-Key` | lista eventos, compra, consulta ingresso |

## 3. Features

| ID | Nome | Pasta | Wave |
|----|------|-------|------|
| F01 | Fundação, contas e harness | `features/F01-fundacao/` | 1 |
| F02 | Eventos do organizador | `features/F02-eventos/` | 2 |
| F03 | Motor de ingressos e gateway simulado | `features/F03-ingressos/` | 2 |
| F04 | Vitrine e Meus ingressos | `features/F04-vitrine/` | 3 |
| F05 | API de parceiros | `features/F05-api-parceiros/` | 3 |
| F06 | Check-in e painel | `features/F06-checkin-painel/` | 3 |
| F07 | Cancelamento de evento | `features/F07-cancelamento/` | 4 |

### 3.1 Provê e consome

| Feature | Provê | Consome |
|---------|-------|---------|
| F01 | Schema completo (`users`, `sessions`, `events`, `tickets`) e view `event_stats` (definição única de R05/R12, D6); `withTx` e `lockEvent` (D7); sessões, `requireRole`, cadastro/login/logout; layout HTML `page`/`esc`; seed; harness `up`/`down`/`gates`; AGENTS.md; config `PARTNER_API_KEY` | — |
| F02 | Área `/org/events` (lista, criação, página de gestão `/org/events/:id`, editar, publicar); `getOwnedEvent(orgId, eventId)` (isolamento R13); `listPublicEvents()` (publicados e não cancelados com `availableSeats`); ponto de extensão da página de gestão (seções) | F01: schema, `event_stats`, `withTx`/`lockEvent`, `requireRole`, `page` |
| F03 | `purchaseTicket({eventId, channel, buyerEmail, userId, cardNumber})` atômica sob lock (R05-R07) com preço congelado; código único (R09); gateway simulado e worker (R08, D8); `getTicket`, `listTicketsByUser`, `findTicketByCode` | F01: schema, `event_stats`, `withTx`/`lockEvent` |
| F04 | Vitrine `/`, página `/events/:id` com compra web, "Ingressos esgotados", `/me/tickets` | F01: sessão de participante, `page`; F02: `listPublicEvents`; F03: `purchaseTicket`, `listTicketsByUser` |
| F05 | `GET /api/partner/events`, `POST /api/partner/events/:id/purchases`, `GET /api/partner/tickets/:id`, autenticação `X-Api-Key` | F01: `PARTNER_API_KEY`; F02: `listPublicEvents`; F03: `purchaseTicket`, `getTicket` |
| F06 | Seção de check-in (R10) e seção de painel (R12) na página de gestão | F01: `event_stats`; F02: página de gestão e `getOwnedEvent`; F03: `findTicketByCode`, status dos ingressos |
| F07 | `POST /org/events/:id/cancel` com cascata de status (R11, D9), bloqueio de edição/republicação | F01: `lockEvent`; F02: página de gestão e regras de edição; F03: ingressos e worker condicional; F04: filtro da vitrine; F05: filtro e 404 da API; F06: check-in e painel |

## 4. Grafo de dependências

```mermaid
graph LR
  F01[F01 Fundação] --> F02[F02 Eventos]
  F01 --> F03[F03 Ingressos]
  F01 --> F04[F04 Vitrine]
  F01 --> F05[F05 API parceiros]
  F01 --> F06[F06 Check-in/painel]
  F01 --> F07[F07 Cancelamento]
  F02 --> F04
  F02 --> F05
  F02 --> F06
  F02 --> F07
  F03 --> F04
  F03 --> F05
  F03 --> F06
  F03 --> F07
  F04 --> F07
  F05 --> F07
  F06 --> F07
```

Arestas (consumidor depende de provedor), 17 no total:

| # | Aresta | # | Aresta | # | Aresta |
|---|--------|---|--------|---|--------|
| E1 | F01 → F02 | E7 | F02 → F04 | E13 | F03 → F06 |
| E2 | F01 → F03 | E8 | F02 → F05 | E14 | F03 → F07 |
| E3 | F01 → F04 | E9 | F02 → F06 | E15 | F04 → F07 |
| E4 | F01 → F05 | E10 | F02 → F07 | E16 | F05 → F07 |
| E5 | F01 → F06 | E11 | F03 → F04 | E17 | F06 → F07 |
| E6 | F01 → F07 | E12 | F03 → F05 | | |

## 5. Waves

| Wave | Features | Execução |
|------|----------|----------|
| W1 | F01 | sequencial (base de tudo) |
| W2 | F02, F03 | **paralela**: branches e worktrees separadas (Anakin), PRs integrados à `main` |
| W3 | F04, F05, F06 | **paralela**: branches e worktrees separadas (Anakin), PRs integrados à `main` |
| W4 | F07 | sequencial (atravessa todas) |

Uma wave só começa quando todas as features da anterior estão `done` em `project-state.json` e mergeadas.

## 6. Critérios de aceite por feature

Formato: `Fxx-Cnn`. Regras do brief entre parênteses. Os números exatos vêm do Fluxo do avaliador.

### F01 - Fundação, contas e harness

- **F01-C01** Em clone limpo, `npm run up` sobe app e banco, aplica migração e seed, e `GET $WEB/` responde 200, sem outro passo.
- **F01-C02** `npm run down` encerra tudo: `docker ps --filter label=com.docker.compose.project=catraca` vazio e porta 3000 sem resposta; `npm run up` de novo sobe sem erro e a seed roda de novo sem erro.
- **F01-C03** `npm run gates` roda `tsc --noEmit` e Vitest com testes automatizados contra Postgres real e termina com código 0.
- **F01-C04** A seed cria organizador A, organizador B e participante com as credenciais do README; login de cada um funciona.
- **F01-C05** Participante cria conta (nome, e-mail, senha), entra e sai; e-mail duplicado é rejeitado.
- **F01-C06** Visitante em `/org/events` é redirecionado ao login e participante recebe 403 (R13).
- **F01-C07** `AGENTS.md` na raiz traz os comandos de subir, derrubar e gates, as regras e o mapa de artefatos; `CLAUDE.md` aponta para ele.
- **F01-C08** O modo padrão sobe sem chave de pagamento; nenhum segredo real é exigido.

### F02 - Eventos do organizador

- **F02-C01** Criar evento com nome, data/hora, local, lotação inteira >= 1 e preço > 0; valores inválidos são rejeitados com mensagem (R01).
- **F02-C02** Data de início no passado é rejeitada ao criar e ao editar (R01).
- **F02-C03** Evento nasce rascunho; publicar muda para publicado (R02).
- **F02-C04** Cada evento tem página de gestão em `/org/events/:id` com edição e publicação (R04).
- **F02-C05** Lotação abaixo das vagas ocupadas é rejeitada; aumentar é aceito (R03, R05).
- **F02-C06** A lista `/org/events` de um organizador mostra só os próprios eventos; o endereço de gestão de evento alheio responde 404 sem nome, números ou ingressos (R13).
- **F02-C07** `listPublicEvents()` retorna só eventos publicados e não cancelados (R02).

### F03 - Motor de ingressos e gateway simulado

- **F03-C01** Compra cria um ingresso `pending` que já ocupa vaga e retorna sem esperar o gateway (R05, R06).
- **F03-C02** Cartão sem 16 dígitos é rejeitado antes de criar ingresso (`invalid_request`).
- **F03-C03** Final 0001 confirma em 2 a 5 s; 0002 recusa em 2 a 5 s; 0003 confirma em 30 a 40 s; 0004 recusa em 30 a 40 s; outros finais recusam em 2 a 5 s (R08).
- **F03-C04** Recusa libera a vaga: `available` volta a subir (R05, R08).
- **F03-C05** Sem vaga, a compra retorna `sold_out` e não cria ingresso (R07).
- **F03-C06** 30 compras concorrentes em evento com lotação 5 geram exatamente 5 ingressos, em pelo menos 10 rodadas com eventos novos (R07).
- **F03-C07** Cada ingresso tem código único de 8 caracteres (R09).
- **F03-C08** O ingresso guarda o preço vigente no momento da compra (R03, R12).
- **F03-C09** Evento inexistente, rascunho ou cancelado retorna `event_not_available` (R02).

### F04 - Vitrine e Meus ingressos

- **F04-C01** A vitrine `/` lista publicados não cancelados e não lista rascunhos, para visitante e logado (R02).
- **F04-C02** Participante logado compra na página do evento com cartão de 16 dígitos; a compra nasce pendente (R06).
- **F04-C03** Sem vaga, a página do evento exibe `Ingressos esgotados` no lugar da compra, e uma tentativa de compra responde com `Ingressos esgotados` (R07).
- **F04-C04** `/me/tickets` mostra evento, status (rótulo em português) e código de cada ingresso do participante, só dele (R09).
- **F04-C05** Visitante que tenta comprar é levado ao login.

### F05 - API de parceiros

- **F05-C01** As três rotas exigem `X-Api-Key`; sem ela ou com chave errada, 401 `{"error":"unauthorized"}`.
- **F05-C02** `GET /api/partner/events` retorna `id`, `name`, `startsAt`, `priceCents`, `availableSeats` dos publicados não cancelados (R02, R05).
- **F05-C03** `POST /api/partner/events/:id/purchases` responde 202 `{ticketId, code, status:"pending"}` (R06).
- **F05-C04** Ordem de erros da compra: 422 `invalid_request`, depois 404 `event_not_available`, depois 409 `sold_out` (R07).
- **F05-C05** `GET /api/partner/tickets/:id` retorna `ticketId`, `code`, `eventId`, `status`, `checkedIn` para qualquer canal; inexistente 404 `ticket_not_found` (R09).
- **F05-C06** 30 compras simultâneas em evento novo de lotação 5 retornam exatamente 5x202 e 25x409, em duas rodadas seguidas (R07).

### F06 - Check-in e painel

- **F06-C01** A página de gestão tem campo de check-in; a mensagem segue a ordem exata de R10: `Ingresso inválido para este evento`, `Evento cancelado`, `Ingresso não confirmado`, `Ingresso já utilizado`, `Entrada liberada` (R10).
- **F06-C02** Check-in liberado marca o ingresso (`checkedIn: true`) sem mudar o status (R10).
- **F06-C03** O painel mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita (R$) e Estornados a partir de `event_stats` (R12).
- **F06-C04** Check-in e painel só para o dono do evento (R13).

### F07 - Cancelamento de evento

- **F07-C01** O organizador cancela evento publicado; o cancelamento é irreversível: não edita, não republica (R11).
- **F07-C02** Na mesma operação, confirmados viram estornados e pendentes viram cancelados (em até 10 s) (R11).
- **F07-C03** Resposta do gateway que chega depois não muda status de ingresso cancelado ou estornado (R11, R08).
- **F07-C04** A página de gestão de evento cancelado não oferece edição (R11, R04).

## 7. Critérios cross-feature (um ou mais por aresta)

- **X01 (E1 F01→F02)** Organizador A logado pela sessão da F01 cria evento na F02; sem sessão, `/org/events/new` redireciona ao login (R13).
- **X02 (E2 F01→F03)** Ocupação lida de `event_stats` da F01 muda imediatamente após `purchaseTicket` da F03 (pending conta como ocupada) (R05).
- **X03 (E3 F01→F04)** Participante cadastrado pela F01 compra na vitrine e vê o ingresso em `/me/tickets`; outro participante não vê esse ingresso (R09).
- **X04 (E4 F01→F05)** A chave `PARTNER_API_KEY` configurada pela F01 é a única aceita pela F05; trocar a variável invalida a antiga.
- **X05 (E5 F01→F06)** Os números do painel da F06 batem com `event_stats` da F01 após compras, recusas e check-ins (R12).
- **X06 (E6 F01→F07)** Cancelamento da F07 usa `lockEvent` da F01: compras concorrentes durante o cancelamento resultam em zero ingressos pendentes ou confirmados ao final (R07, R11).
- **X07 (E7 F02→F04)** Rascunho criado na F02 não aparece na vitrine da F04; ao publicar, aparece (R02).
- **X08 (E8 F02→F05)** Rascunho não aparece em `GET /api/partner/events`; publicado aparece com `priceCents` e `availableSeats` = lotação (R02, R05).
- **X09 (E9 F02→F06)** Check-in e painel aparecem na página de gestão da F02 e só para o dono; organizador B no endereço de A não vê painel nem check-in (R04, R13).
- **X10 (E10 F02→F07)** Evento cancelado não pode ser editado nem republicado pelas rotas da F02 (R11).
- **X11 (E11 F03→F04)** Compra web feita na F04 com cartão 0001 fica `confirmado` em até 5 s em `/me/tickets`, com o código gerado pela F03 (R06, R08, R09).
- **X12 (E12 F03→F05)** Compra de API com cartão 0004 fica `pending` ocupando vaga (listagem com `availableSeats` reduzido) e, depois de 30 a 40 s, `declined` com a vaga devolvida (R05, R08).
- **X13 (E13 F03→F06)** Ingresso pendente da F03 no check-in da F06 resulta em `Ingresso não confirmado`; depois de confirmado, `Entrada liberada` (R10).
- **X14 (E14 F03→F07)** Pendente com cartão 0003 cancelado pela F07 continua `cancelled` depois que o worker da F03 processa a aprovação tardia (R08, R11).
- **X15 (E15 F04→F07)** Evento cancelado some da vitrine da F04 e o ingresso do participante aparece como `estornado` em `/me/tickets` (R02, R11).
- **X16 (E16 F05→F07)** Evento cancelado some de `GET /api/partner/events`, compra responde 404 `event_not_available` e `GET /api/partner/tickets/:id` mostra `refunded`/`cancelled` (R11).
- **X17 (E17 F06→F07)** Após cancelamento, check-in de ingresso válido do evento resulta em `Evento cancelado`, e o painel mostra Confirmados 0, Pendentes 0, Vagas 0, Receita R$ 0,00 e Estornados = confirmados anteriores (R10, R11, R12).
- **X18 (E3/E4, F04+F05 via F03)** Compras pela API e pela vitrine somam na mesma lotação: com lotação 2, uma compra web e uma de API esgotam o evento para os dois canais (R05, R07).
- **X19 (E8+E11, F02+F03)** Mudar o preço na F02 afeta só compras novas: receita do painel = soma dos preços de cada compra (R03, R12).

## 8. Rastreabilidade das regras

| Regra | Critérios |
|-------|-----------|
| R01 | F02-C01, F02-C02 |
| R02 | F02-C03, F02-C07, F03-C09, F04-C01, F05-C02, X07, X08, X15 |
| R03 | F02-C05, F03-C08, X19 |
| R04 | F02-C04, F07-C04, X09 |
| R05 | F02-C05, F03-C01, F03-C04, F05-C02, X02, X08, X12, X18 |
| R06 | F03-C01, F04-C02, F05-C03, X11 |
| R07 | F03-C05, F03-C06, F04-C03, F05-C04, F05-C06, X06, X18 |
| R08 | F03-C03, F03-C04, F07-C03, X11, X12, X14 |
| R09 | F03-C07, F04-C04, F05-C05, X03, X11 |
| R10 | F06-C01, F06-C02, X13, X17 |
| R11 | F07-C01, F07-C02, F07-C03, F07-C04, X06, X10, X14, X15, X16, X17 |
| R12 | F03-C08, F06-C03, X05, X17, X19 |
| R13 | F01-C06, F02-C06, F06-C04, X01, X09 |

## 9. Cobertura dos critérios cross-feature nos contratos

| Critério | Contrato que o cobre |
|----------|---------------------|
| X01, X02 | F02, F03 |
| X03, X07, X11, X18 | F04 |
| X04, X08, X12 | F05 |
| X05, X09, X13, X19 | F06 |
| X06, X10, X14, X15, X16, X17 | F07 |

## 10. Requisitos não funcionais

- Um comando sobe tudo; só Docker no host (D2). Endereços `$WEB` = `$API` = `http://localhost:3000` (D3).
- R07 sob concorrência garantida por lock de linha do evento (D7) e provada por teste repetido nos gates.
- Gateway assíncrono durável (D8); atraso configurável só nos gates (`GATEWAY_DELAY_SCALE`).
- Avaliação de cada feature por agente de contexto separado do implementador (D11), relatório imutável.

## 11. Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual.
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real (recarregar basta).
- Múltiplos fusos horários (fixo `America/Sao_Paulo`).
- Múltiplos parceiros ou rotação de chave; recuperação de senha; rate limiting.
- Despublicar evento (publicado só sai da vitrine por cancelamento).
