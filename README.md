# Catraca

Venda de ingressos com check-in: vitrine, compra pela web e pela API de parceiros, gateway de pagamento
simulado, área do organizador com painel, check-in e cancelamento. Construído por agentes a partir de
`docs/brief.md`, com PRD, spec, plano e contrato por feature e avaliação independente de cada uma.

## Como rodar

Pré-requisitos: Docker (ou podman com a CLI do Docker e `docker compose`) e npm. Nada mais é instalado no host:
o `npm ci` roda dentro da imagem.

```bash
npm run up      # constrói e sobe app + banco, aplica migrações e seed, espera ficarem saudáveis
npm run down    # derruba tudo que o up subiu (o volume do banco é preservado)
npm run gates   # tsc --noEmit + Vitest contra Postgres real, em containers descartáveis
```

O produto sobe e vende no modo simulado sem nenhuma chave de pagamento. Para conferir o produto inteiro, com o
produto no ar:

```bash
SKIP_UP=1 bash scripts/evaluator-flow.sh   # passos 1 a 17 do Fluxo do avaliador, por curl
```

## Endereços

- Produto (`$WEB`): <http://localhost:3000>
- API de parceiros (`$API`): <http://localhost:3000> (rotas em `/api/partner/*`)
- Healthcheck: <http://localhost:3000/healthz>

## Credenciais da seed (uso local)

| Papel | E-mail | Senha |
|-------|--------|-------|
| Organizador A | `org.a@catraca.dev` | `catraca123` |
| Organizador B | `org.b@catraca.dev` | `catraca123` |
| Participante | `participante@catraca.dev` | `catraca123` |

Chave da API de parceiros (`$KEY`): `catraca-partner-key-2026`, trocável pela variável `PARTNER_API_KEY`.

## Mapa dos artefatos

| Artefato | Onde |
|----------|------|
| Enunciado (fonte de verdade) | `docs/brief.md` |
| PRD (features, provê/consome, grafo, waves, critérios Fxx-Cnn e cross-feature Xnn, fora de escopo) | `docs/prd.md` |
| Feature F01 fundação, contas e harness | `features/F01-fundacao/` |
| Feature F02 eventos do organizador | `features/F02-eventos/` |
| Feature F03 motor de ingressos e gateway simulado | `features/F03-ingressos/` |
| Feature F04 vitrine e Meus ingressos | `features/F04-vitrine/` |
| Feature F05 API de parceiros | `features/F05-api-parceiros/` |
| Feature F06 check-in e painel | `features/F06-checkin-painel/` |
| Feature F07 cancelamento de evento | `features/F07-cancelamento/` |
| Spec, plano e contrato de cada feature | `features/F0X-*/spec.md`, `plan.md`, `contract.md` |
| Relatórios de avaliação independente (imutáveis) | `features/F0X-*/reports/` |
| Arquivo de estado | `project-state.json` |
| Regras para agentes e pessoas | `AGENTS.md` (o `CLAUDE.md` aponta para ele) |
| Decisões congeladas (D1..D15) e plano de sessões | `plans/P001-design-contract.md`, `plans/P001.md` |
| Fluxo do avaliador automatizado | `scripts/evaluator-flow.sh`; relatório da execução final (passos 1 a 18, clone limpo da `main`) em `docs/evaluator-flow/` |

Pull requests, por wave:

| Wave | Features | PRs |
|------|----------|-----|
| W1 | F01 | [#2](https://github.com/reinaldosaraiva/catraca-agente-ia/pull/2) |
| W2 (paralela) | F02, F03 | [#5](https://github.com/reinaldosaraiva/catraca-agente-ia/pull/5), [#6](https://github.com/reinaldosaraiva/catraca-agente-ia/pull/6) |
| W3 (paralela) | F05, F04, F06 | [#7](https://github.com/reinaldosaraiva/catraca-agente-ia/pull/7), [#8](https://github.com/reinaldosaraiva/catraca-agente-ia/pull/8), [#9](https://github.com/reinaldosaraiva/catraca-agente-ia/pull/9) |
| W4 | F07 | [#10](https://github.com/reinaldosaraiva/catraca-agente-ia/pull/10) |

Nas waves paralelas, o primeiro commit de cada PR é anterior ao último commit dos outros
(`gh pr view <n> --json commits`). Os PRs #8 e #9 também listam commits da F05, porque os contratos de F04 e F06
compram pela API de parceiros e a F05 foi integrada às branches deles antes da avaliação.

## Decisões

**Stack e por quê.** Node.js 22 + TypeScript, Fastify 5, `pg` e PostgreSQL 17, HTML renderizado no servidor e
Vitest. O Postgres dá a garantia de concorrência que R07 exige com um lock de linha, sem serviço extra; HTML no
servidor deixa o Fluxo do avaliador verificável só com `curl` e marcadores `data-*` estáveis; TypeScript compilado
na imagem mantém o host limpo (só Docker). Senhas com `scrypt` do `node:crypto`, sem dependência nativa.

**R07 sob concorrência.** Toda operação que lê ou muda ocupação ou status do evento abre uma transação e trava a
linha do evento (`SELECT ... FROM events WHERE id = $1 FOR UPDATE`, `lockEvent` em `src/db.ts`) antes de decidir:
compra web e de parceiro, edição de lotação e preço, publicação, check-in e cancelamento. Com o lock, compras do
mesmo evento são serializadas e a vaga é contada sob ele, na view `event_stats`, a única fonte de ocupadas,
disponíveis, confirmados, pendentes, check-ins, receita e estornados. A rajada de 30 compras simultâneas em
lotação 5 dá exatamente 5 respostas 202 e 25 respostas 409, repetida em 10 eventos novos nos gates e pela
ferramenta `dist/tools/burst.js`.

**Gateway assíncrono.** A compra decide o resultado e o atraso pela tabela de cartões do brief, grava o ingresso
`pending` com `gateway_outcome` e `gateway_respond_at` e responde na hora (202 na API, redirecionamento na
vitrine). Um worker no próprio processo do app varre a cada 250 ms os pendentes vencidos e aplica
`UPDATE tickets SET status = ... WHERE id = $1 AND status = 'pending'`. A fila mora na tabela, então sobrevive a
restart; o `AND status = 'pending'` impede que uma resposta tardia mude ingresso já cancelado ou estornado (R11).
`GATEWAY_DELAY_SCALE` (padrão `1`) só é reduzido nos gates.

**Avaliação isolada do implementador.** Quem implementa nunca avalia. Cada feature tem um contrato com comandos
copiáveis e resultado binário; o avaliador é um agente novo, de contexto vazio, que recebe só o contrato, o
commit e acesso ao host de containers, executa os comandos num clone limpo e escreve o relatório com data,
commit, ferramenta, modelo e veredito por item com evidência. Relatórios são imutáveis: correção gera relatório
novo, e cada relatório aparece em um único commit. W1 e W2 foram implementadas pelo Anakin (worker autônomo do
MAS, em worktree própria, terminando em PR); da W3 em diante, por decisão do dono, pela sessão do agente
orquestrador, sempre com avaliação por agente novo.
