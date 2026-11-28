# F01 - Fundação, contas e harness: contrato

> Acordo entre implementador e avaliador independente (D11). O avaliador recebe só este arquivo, o commit e
> acesso ao host Linux. Cada item é julgado APROVADO ou REPROVADO apenas pela saída dos comandos.

## Pré-requisitos de ambiente

1. Host Linux com `docker` CLI (podman por baixo) e `docker compose`, acessado por ssh; `git`, `curl`,
   `node`/`npm` (LTS) e `bash`. Nenhum navegador é necessário.
2. Nenhum outro projeto escutando na porta 3000 e nenhum container do projeto `catraca` rodando antes do
   item F01-I01 (`docker compose -p catraca down --remove-orphans -v` limpa resíduos de avaliações
   anteriores; `-v` só aqui, para simular clone limpo).
3. Checkout do commit avaliado em pasta vazia:

   ```bash
   rm -rf /tmp/catraca-f01 && git clone <URL-do-repo> /tmp/catraca-f01 && cd /tmp/catraca-f01 && git checkout <commit>
   ```

4. Variáveis e funções auxiliares, definidas no mesmo shell bash, dentro da pasta do checkout:

   ```bash
   export WEB=http://localhost:3000 API=http://localhost:3000 KEY=catraca-partner-key-2026
   sql()   { docker compose -p catraca exec -T db psql -U catraca -qtA -c "$1"; }
   login() { rm -f "$1"; curl -s -c "$1" -b "$1" -o /dev/null -w '%{http_code} %{redirect_url}\n' \
               -X POST "$WEB/login" --data-urlencode "email=$2" --data-urlencode "password=$3"; }
   ```

5. Credenciais da seed (D4): organizador A `org.a@catraca.dev` / `catraca123`; organizador B
   `org.b@catraca.dev` / `catraca123`; participante `participante@catraca.dev` / `catraca123`. Chave de
   parceiro `catraca-partner-key-2026`.
6. Executar os itens na ordem da tabela (I01 sobe o ambiente; I15..I17 derrubam e sobem de novo; I18 roda
   os gates).

## Itens verificáveis

Comandos longos estão na seção "Scripts", identificados pelo ID do item.

| ID | Item | Como verificar | Resultado esperado |
|----|------|----------------|--------------------|
| F01-I01 | Subida em clone limpo com um comando | `npm run up; echo "exit=$?"` | última linha `exit=0` |
| F01-I02 | Produto acessível | `curl -s -o /dev/null -w '%{http_code}\n' "$WEB/"` | `200` |
| F01-I03 | Healthcheck | `curl -s "$WEB/healthz"` | `{"ok":true}` |
| F01-I04 | Dois containers do projeto, ambos saudáveis | `for c in $(docker ps -q --filter label=com.docker.compose.project=catraca); do docker inspect --format '{{.Name}} {{.State.Health.Status}}' $c; done` | exatamente 2 linhas, cada uma terminando em `healthy` (formato aceito por Docker e podman) |
| F01-I05 | Postgres não publica porta no host (D3) | `docker ps --filter label=com.docker.compose.project=catraca --filter label=com.docker.compose.service=db --format '{{.Ports}}'` | saída sem `5432->` e sem `0.0.0.0` |
| F01-I06 | Migração aplicada com todas as tabelas e a view | Script F01-I06 | linha 1 `001_schema.sql`; linha 2 `events,schema_migrations,sessions,tickets,users`; linha 3 `event_stats` |
| F01-I07 | Seed com os 3 usuários e papéis | Script F01-I07 | exatamente 3 linhas: `org.a@catraca.dev:organizer`, `org.b@catraca.dev:organizer`, `participante@catraca.dev:participant` |
| F01-I08 | Senha guardada com scrypt, nunca em claro | `sql "SELECT count(*) FROM users WHERE password_hash LIKE 'scrypt\$%' AND password_hash NOT LIKE '%catraca123%' AND email LIKE '%@catraca.dev'"` | `3` |
| F01-I09 | Login de cada conta da seed | Script F01-I09 | 3 linhas: `303 http://localhost:3000/org/events`, `303 http://localhost:3000/org/events`, `303 http://localhost:3000/` |
| F01-I10 | Cookie de sessão `sid` httpOnly e SameSite=Lax | Script F01-I10 | uma linha contendo `sid=`, `HttpOnly` e `SameSite=Lax` (sem diferenciar caixa) |
| F01-I11 | Sessão reconhecida na página | Script F01-I11 | `1` |
| F01-I12 | Senha errada rejeitada | Script F01-I12 | `401` e depois `1` |
| F01-I13 | Cadastro de participante (nome, e-mail, senha) | Script F01-I13 | `303 http://localhost:3000/`, depois `1`, depois `participant` |
| F01-I14 | E-mail duplicado rejeitado, inclusive com outra caixa | Script F01-I14 | `422`, `1`, `422`, `1`, `1` |
| F01-I15 | Logout encerra a sessão | Script F01-I15 | `303 http://localhost:3000/`, depois `0`, depois `0`, depois `0` |
| F01-I16 | Visitante em `/org/events` vai para o login | `curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' "$WEB/org/events"` | `303 http://localhost:3000/login` |
| F01-I17 | Participante em `/org/events` recebe 403 | Script F01-I17 | `403` |
| F01-I18 | Organizador em `/org/events` recebe 200 | Script F01-I18 | `200` |
| F01-I19 | Derrubar encerra tudo | Script F01-I19 | `exit=0`, depois `0`, depois `000` |
| F01-I20 | Subir de novo funciona, seed roda de novo sem duplicar | Script F01-I20 | `exit=0`, `200`, `3`, `303 http://localhost:3000/org/events` |
| F01-I21 | Gates rodam tsc e Vitest contra Postgres real e passam | Script F01-I21 | `exit=0`; `grep` imprime `== tsc --noEmit ==` e `== vitest ==`; a linha `Test Files` contém `passed` e não contém `failed`; contagem final `0` |
| F01-I22 | Gates incluem testes da F01 | `ls tests/f01/*.test.ts` | lista contém `auth.test.ts`, `access.test.ts`, `event-stats.test.ts`, `seed.test.ts`, `migrate.test.ts`, `db.test.ts` |
| F01-I23 | `package.json` só chama os scripts | `node -e "console.log(JSON.stringify(require('./package.json').scripts))"` | `{"up":"sh scripts/up.sh","down":"sh scripts/down.sh","gates":"sh scripts/gates.sh"}` |
| F01-I24 | AGENTS.md com comandos, regras e mapa; CLAUDE.md aponta para ele | Script F01-I24 | 9 linhas, todas terminando em `OK` |
| F01-I25 | Modo padrão sem chave de pagamento nem segredo real | Script F01-I25 | `no-env`, `0`, `1` |
| F01-I26 | Arquivo de estado inicial válido | Script F01-I26 | `F01,F02,F03,F04,F05,F06,F07` |

## Scripts

Todos rodam na pasta do checkout, no shell em que os pré-requisitos foram definidos.

```bash
# F01-I06
sql "SELECT string_agg(version, ',' ORDER BY version) FROM schema_migrations"
sql "SELECT string_agg(table_name, ',' ORDER BY table_name) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'"
sql "SELECT string_agg(table_name, ',' ORDER BY table_name) FROM information_schema.views WHERE table_schema='public'"
```

```bash
# F01-I07
sql "SELECT email || ':' || role FROM users WHERE email LIKE '%@catraca.dev' ORDER BY email"
```

```bash
# F01-I09
login /tmp/f01-a.jar org.a@catraca.dev catraca123
login /tmp/f01-b.jar org.b@catraca.dev catraca123
login /tmp/f01-p.jar participante@catraca.dev catraca123
```

```bash
# F01-I10
curl -s -D - -o /dev/null -X POST "$WEB/login" --data-urlencode email=org.a@catraca.dev \
  --data-urlencode password=catraca123 | grep -i '^set-cookie: sid='
```

```bash
# F01-I11
curl -s -b /tmp/f01-a.jar "$WEB/" | grep -c 'data-session-user="org.a@catraca.dev"'
```

```bash
# F01-I12
curl -s -o /tmp/f01-bad.html -w '%{http_code}\n' -X POST "$WEB/login" \
  --data-urlencode email=org.a@catraca.dev --data-urlencode password=errada999
grep -c 'data-error' /tmp/f01-bad.html
```

```bash
# F01-I13
export NEWMAIL="novo$(date +%s)@example.com"
rm -f /tmp/f01-n.jar
curl -s -c /tmp/f01-n.jar -b /tmp/f01-n.jar -o /dev/null -w '%{http_code} %{redirect_url}\n' -X POST "$WEB/signup" \
  --data-urlencode "name=Pessoa Nova" --data-urlencode "email=$NEWMAIL" --data-urlencode "password=segredo123"
curl -s -b /tmp/f01-n.jar "$WEB/" | grep -c "data-session-user=\"$NEWMAIL\""
sql "SELECT role FROM users WHERE email = '$NEWMAIL'"
```

```bash
# F01-I14 (usa NEWMAIL do item anterior)
curl -s -o /tmp/f01-dup.html -w '%{http_code}\n' -X POST "$WEB/signup" \
  --data-urlencode "name=Outra" --data-urlencode "email=$NEWMAIL" --data-urlencode "password=segredo123"
grep -c 'data-error' /tmp/f01-dup.html
UPPER=$(echo "$NEWMAIL" | tr '[:lower:]' '[:upper:]')
curl -s -o /tmp/f01-dup2.html -w '%{http_code}\n' -X POST "$WEB/signup" \
  --data-urlencode "name=Outra" --data-urlencode "email=$UPPER" --data-urlencode "password=segredo123"
grep -c 'data-error' /tmp/f01-dup2.html
sql "SELECT count(*) FROM users WHERE lower(email) = lower('$NEWMAIL')"
```

```bash
# F01-I15 (usa a sessão de /tmp/f01-n.jar)
OLD=$(awk '$6=="sid"{print $7}' /tmp/f01-n.jar)
curl -s -c /tmp/f01-n.jar -b /tmp/f01-n.jar -o /dev/null -w '%{http_code} %{redirect_url}\n' -X POST "$WEB/logout"
curl -s -b /tmp/f01-n.jar "$WEB/" | grep -c 'data-session-user='
curl -s -H "Cookie: sid=$OLD" "$WEB/" | grep -c 'data-session-user='
sql "SELECT count(*) FROM sessions WHERE id = '$OLD'"
```

```bash
# F01-I17
curl -s -b /tmp/f01-p.jar -o /dev/null -w '%{http_code}\n' "$WEB/org/events"
```

```bash
# F01-I18
curl -s -b /tmp/f01-a.jar -o /dev/null -w '%{http_code}\n' "$WEB/org/events"
```

```bash
# F01-I19
npm run down; echo "exit=$?"
docker ps --filter label=com.docker.compose.project=catraca -q | wc -l
curl -s -o /dev/null -w '%{http_code}\n' --max-time 3 "$WEB/"
```

```bash
# F01-I20
npm run up; echo "exit=$?"
curl -s -o /dev/null -w '%{http_code}\n' "$WEB/"
sql "SELECT count(*) FROM users WHERE email IN ('org.a@catraca.dev','org.b@catraca.dev','participante@catraca.dev')"
login /tmp/f01-a.jar org.a@catraca.dev catraca123
```

```bash
# F01-I21 (pode levar vários minutos; o produto continua no ar)
npm run gates > /tmp/f01-gates.log 2>&1; echo "exit=$?"
grep -E '== (tsc --noEmit|vitest) ==' /tmp/f01-gates.log
grep -E 'Test Files' /tmp/f01-gates.log
docker ps -a --filter label=com.docker.compose.project=catraca-gates -q | wc -l
```

```bash
# F01-I24
for p in 'npm run up' 'npm run down' 'npm run gates' 'docs/prd.md' 'project-state.json' 'features/' 'reports/' 'plans/P001-design-contract.md'; do
  grep -qF "$p" AGENTS.md && echo "AGENTS.md:$p OK" || echo "AGENTS.md:$p FALTA"
done
grep -qF 'AGENTS.md' CLAUDE.md && echo "CLAUDE.md->AGENTS.md OK" || echo "CLAUDE.md FALTA"
```

```bash
# F01-I25
test -e .env && echo "tem .env" || echo "no-env"
grep -ciE 'stripe|pagar\.me|pagseguro|mercadopago|GATEWAY_API_KEY|PAYMENT_KEY' docker-compose.yml
docker compose -p catraca exec -T app printenv GATEWAY_DELAY_SCALE
```

```bash
# F01-I26
node -e "const s=JSON.parse(require('fs').readFileSync('project-state.json','utf8')); console.log(s.features.map(f=>f.id).join(','))"
```

Notas de leitura:

- F01-I21: com `docker compose up` a saída do serviço vem prefixada (`test-1  | ...`); o `grep` ignora o
  prefixo. A linha `Test Files` é a do resumo do Vitest.
- F01-I25: a última linha deve ser exatamente `1`; o produto sobe (I01) sem nenhuma variável de pagamento.

## Mapeamento critério -> itens

| Critério (PRD) | Itens |
|----------------|-------|
| F01-C01 clone limpo, `npm run up`, migração e seed, `GET /` 200 | F01-I01, F01-I02, F01-I03, F01-I04, F01-I06, F01-I07 |
| F01-C02 `npm run down` encerra tudo; subir de novo funciona, seed de novo sem erro | F01-I19, F01-I20 |
| F01-C03 `npm run gates` com `tsc --noEmit` e Vitest contra Postgres real, código 0 | F01-I21, F01-I22 |
| F01-C04 seed cria A, B e participante; login de cada um funciona | F01-I07, F01-I08, F01-I09, F01-I20 |
| F01-C05 participante cria conta, entra e sai; e-mail duplicado rejeitado | F01-I10, F01-I11, F01-I12, F01-I13, F01-I14, F01-I15 |
| F01-C06 visitante em `/org/events` vai ao login; participante 403 (R13) | F01-I16, F01-I17, F01-I18 |
| F01-C07 AGENTS.md com comandos, regras e mapa; CLAUDE.md aponta | F01-I24, F01-I23 |
| F01-C08 modo padrão sem chave de pagamento nem segredo real | F01-I25, F01-I01 |
| X01 (citado; coberto no contrato F02) sessão da F01 usada pela área do organizador | F01-I16, F01-I18 (base) |
| X04 (citado; coberto no contrato F05) `PARTNER_API_KEY` configurável | F01-I25 (variável presente no ambiente do `app`; prova completa na F05) |

Critérios auxiliares sem Fxx-Cnn próprio: F01-I05 (D3), F01-I26 (estado do projeto, requisito 6 do brief).

## Fora do contrato

- Regras de evento, compra, gateway, check-in, painel, cancelamento e API de parceiros (F02..F07); os
  esqueletos de `/`, `/org/events` e `src/partner/routes.ts` não são avaliados além de I02, I16..I18.
- Isolamento entre organizadores (F02-C06) e números do painel (F06).
- README final, PRs da wave paralela e relatórios de outras features (S006).
- Qualidade visual das páginas.
- CSRF além de `SameSite=Lax`, rate limiting, recuperação de senha, expiração de sessão por tempo.
