# Catraca

Venda de ingressos com check-in. Requer apenas Docker (ou podman com a CLI do Docker) e npm.

## Como rodar

```bash
npm run up      # constrói e sobe app + banco, espera ficarem saudáveis
npm run down    # derruba tudo (o volume do banco é preservado)
npm run gates   # tsc --noEmit + Vitest contra Postgres real, em containers descartáveis
```

## Endereços

- Produto e API: <http://localhost:3000>
- Healthcheck: <http://localhost:3000/healthz>

## Credenciais da seed (uso local)

| Papel | E-mail | Senha |
|-------|--------|-------|
| Organizador A | `org.a@catraca.dev` | `catraca123` |
| Organizador B | `org.b@catraca.dev` | `catraca123` |
| Participante | `participante@catraca.dev` | `catraca123` |

Chave da API de parceiros: `catraca-partner-key-2026` (variável `PARTNER_API_KEY`). O pagamento é simulado e
não usa chave alguma.

Regras para quem desenvolve: ver `AGENTS.md`.
