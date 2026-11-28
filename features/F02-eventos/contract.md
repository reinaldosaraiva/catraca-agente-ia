# F02 - Eventos do organizador: contrato

> Acordo entre implementador e avaliador independente (D11). O avaliador recebe só este arquivo, o commit e
> acesso ao host Linux. Cada item é julgado APROVADO ou REPROVADO apenas pela saída dos comandos. A F02 é
> avaliada no commit do seu branch (W2), sem a F03: ingressos usados aqui são inseridos por SQL (D14).

## Pré-requisitos de ambiente

1. Host Linux com `docker` CLI (podman por baixo) e `docker compose`, acessado por ssh; `git`, `curl`,
   `node`/`npm` (LTS), `bash` e GNU `date`. Nenhum navegador é necessário.
2. Checkout do commit avaliado e subida:

   ```bash
   docker compose -p catraca down --remove-orphans
   rm -rf /tmp/catraca-f02 && git clone <URL-do-repo> /tmp/catraca-f02 && cd /tmp/catraca-f02 && git checkout <commit>
   npm run up; echo "exit=$?"     # deve imprimir exit=0
   ```

3. Variáveis e funções auxiliares, no mesmo shell bash, dentro da pasta do checkout:

   ```bash
   export WEB=http://localhost:3000 API=http://localhost:3000 KEY=catraca-partner-key-2026
   export RUN=$(date +%s)
   export FUT=$(date -d '+30 days' +%Y-%m-%dT20:00)
   export PAST=$(date -d '-1 day' +%Y-%m-%dT%H:%M)
   sql()   { docker compose -p catraca exec -T db psql -U catraca -qtA -c "$1"; }
   tool()  { docker compose -p catraca exec -T app node "dist/tools/$1" "${@:2}"; }
   login() { rm -f "$1"; curl -s -c "$1" -b "$1" -o /dev/null -w '%{http_code} %{redirect_url}\n' \
               -X POST "$WEB/login" --data-urlencode "email=$2" --data-urlencode "password=$3"; }
   # envia o formulário de evento: $1=jar $2=url $3=name $4=startsAt $5=venue $6=capacity $7=price
   # imprime "<status> <location>" e guarda o corpo em /tmp/f02-body.html
   evform() { curl -s -b "$1" -c "$1" -o /tmp/f02-body.html -w '%{http_code} %{redirect_url}\n' -X POST "$2" \
               --data-urlencode "name=$3" --data-urlencode "startsAt=$4" --data-urlencode "venue=$5" \
               --data-urlencode "capacity=$6" --data-urlencode "price=$7"; }
   evid()  { sed -n 's#.*/org/events/\(evt_[a-z0-9]\{8\}\)$#\1#p'; }
   login /tmp/f02-a.jar org.a@catraca.dev catraca123          # 303 http://localhost:3000/org/events
   login /tmp/f02-b.jar org.b@catraca.dev catraca123          # 303 http://localhost:3000/org/events
   login /tmp/f02-p.jar participante@catraca.dev catraca123   # 303 http://localhost:3000/
   ```

4. Credenciais da seed (D4): organizador A `org.a@catraca.dev` / `catraca123`; organizador B
   `org.b@catraca.dev` / `catraca123`; participante `participante@catraca.dev` / `catraca123`.
5. Executar os itens na ordem da tabela: itens posteriores usam `E1`, `E2` e `E3` definidos nos anteriores.

## Itens verificáveis

| ID | Item | Como verificar | Resultado esperado |
|----|------|----------------|--------------------|
| F02-I01 | Sem sessão, `GET /org/events/new` vai ao login (X01) | `curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' "$WEB/org/events/new"` | `303 http://localhost:3000/login` |
| F02-I02 | Sem sessão, `POST /org/events/new` vai ao login e não cria evento (X01) | Script F02-I02 | `303 http://localhost:3000/login`, depois `0` |
| F02-I03 | Participante não acessa a criação | `curl -s -b /tmp/f02-p.jar -o /dev/null -w '%{http_code}\n' "$WEB/org/events/new"` | `403` |
| F02-I04 | Organizador A (sessão da F01) cria E1 como rascunho (X01, R01, R02) | Script F02-I04 | linha 1 casa `^303 http://localhost:3000/org/events/evt_[a-z0-9]{8}$`; linha 2 começa com `E1=evt_`; linha 3 `draft\|2\|10000\|usr_seedorga`; linha 4 `OK` |
| F02-I05 | Valores inválidos rejeitados com mensagem e sem criar evento (R01) | Script F02-I05 | 9 linhas, todas `422 1`; última linha `IGUAL` |
| F02-I06 | Data no passado rejeitada ao criar (R01) | Script F02-I06 | `422`, depois `1`, depois `0` |
| F02-I07 | Página de gestão com URL própria, edição e publicação (R04) | Script F02-I07 | `200`, `1`, `1`, `1`, `1`, `1` |
| F02-I08 | Rascunho fora de `listPublicEvents` (R02) | `tool public-events.js --id "$E1"` | `null` |
| F02-I09 | Data no passado rejeitada ao editar, sem alterar o evento (R01) | Script F02-I09 | `422`, `1`, `OK` |
| F02-I10 | Edição válida aceita (R04) | Script F02-I10 | `303 http://localhost:3000/org/events/<E1>`, depois `Show F02 editado <RUN>\|Porão <RUN>` |
| F02-I11 | Publicar muda para publicado e entra em `listPublicEvents` com `availableSeats` = lotação (R02, R05) | Script F02-I11 | `303 http://localhost:3000/org/events/<E1>`; `published`; JSON com `"id":"<E1>"`, `"priceCents":10000`, `"capacity":2`, `"availableSeats":2` e `startsAt` terminando em `-03:00`; `0` |
| F02-I12 | Publicar de novo é recusado | Script F02-I12 | `409`, depois `1` |
| F02-I13 | Lotação abaixo das vagas ocupadas rejeitada; igual e maior aceitas (R03, R05) | Script F02-I13 | `409`, `1`, `2`, `303`, `2`, `303`, `3`, `"availableSeats":1` |
| F02-I14 | Mudança de preço vale só para compras futuras (R03) | Script F02-I14 | `303`, `15000`, `10000` |
| F02-I15 | Lista do organizador só com os próprios eventos (R13) | Script F02-I15 | `1`, `0`, `0` |
| F02-I16 | Organizador B no endereço de gestão de E1: 404 sem nenhum dado (R13) | Script F02-I16 | `404`, `0`, `0`, `0`, `0` |
| F02-I17 | Organizador B não edita nem publica evento de A (R13) | Script F02-I17 | linha iniciando com `E2=evt_`, depois `404`, `OK`, `404`, `draft` |
| F02-I18 | Participante e visitante na gestão de E1 (R13) | Script F02-I18 | `403`, `0`, `303 http://localhost:3000/login` |
| F02-I19 | `listPublicEvents` exclui rascunho e cancelado e coincide com os publicados (R02) | Script F02-I19 | linha iniciando com `E3=evt_`, depois `null`, `null`, `IGUAL` |
| F02-I20 | Evento cancelado não pode ser editado nem publicado e a gestão não oferece formulários (R11) | Script F02-I20 | `409`, `409`, `0`, `0`, `1` |
| F02-I21 | Ponto de extensão da gestão existe e é carregado pela rota | Script F02-I21 | `1`, `1`, `1` |
| F02-I22 | Edição e publicação usam `lockEvent` (D7) | `grep -c 'lockEvent' src/events/service.ts` | número maior ou igual a `2` |
| F02-I23 | Gates passam com os testes da F02 | Script F02-I23 | `exit=0`; a linha `Test Files` contém `passed` e não contém `failed`; 7 linhas `OK` |

## Scripts

```bash
# F02-I02
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' -X POST "$WEB/org/events/new" \
  --data-urlencode "name=Anon $RUN" --data-urlencode "startsAt=$FUT" --data-urlencode "venue=X" \
  --data-urlencode "capacity=2" --data-urlencode "price=100"
sql "SELECT count(*) FROM events WHERE name = 'Anon $RUN'"
```

```bash
# F02-I04
OUT=$(evform /tmp/f02-a.jar "$WEB/org/events/new" "Show F02 $RUN" "$FUT" "Bar $RUN" 2 "100,00"); echo "$OUT"
export E1=$(echo "$OUT" | evid); echo "E1=$E1"
sql "SELECT status || '|' || capacity || '|' || price_cents || '|' || organizer_id FROM events WHERE id = '$E1'"
[ "$(sql "SELECT to_char(starts_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') FROM events WHERE id = '$E1'")" = "${FUT/T/ }" ] && echo OK || echo DIVERGE
```

```bash
# F02-I05 (cada linha muda um único campo; os demais são válidos)
BEFORE=$(sql "SELECT count(*) FROM events")
t() { evform /tmp/f02-a.jar "$WEB/org/events/new" "$1" "$2" "$3" "$4" "$5" | cut -d' ' -f1 | tr '\n' ' '; grep -c 'data-error' /tmp/f02-body.html; }
t ""          "$FUT" "Bar" 2   100
t "Inv $RUN"  "amanha" "Bar" 2 100
t "Inv $RUN"  "$FUT" ""    2   100
t "Inv $RUN"  "$FUT" "Bar" 0   100
t "Inv $RUN"  "$FUT" "Bar" 1.5 100
t "Inv $RUN"  "$FUT" "Bar" abc 100
t "Inv $RUN"  "$FUT" "Bar" 2   0
t "Inv $RUN"  "$FUT" "Bar" 2   -5
t "Inv $RUN"  "$FUT" "Bar" 2   abc
[ "$(sql "SELECT count(*) FROM events")" = "$BEFORE" ] && echo IGUAL || echo MUDOU
```

```bash
# F02-I06
evform /tmp/f02-a.jar "$WEB/org/events/new" "Passado $RUN" "$PAST" "Bar" 2 100 | cut -d' ' -f1
grep -c 'A data de início precisa estar no futuro.' /tmp/f02-body.html
sql "SELECT count(*) FROM events WHERE name = 'Passado $RUN'"
```

```bash
# F02-I07
curl -s -b /tmp/f02-a.jar -o /tmp/f02-g.html -w '%{http_code}\n' "$WEB/org/events/$E1"
grep -c "<h1 data-event-name>Show F02 $RUN" /tmp/f02-g.html
grep -c 'data-event-status="draft"' /tmp/f02-g.html
grep -c "action=\"/org/events/$E1/edit\"" /tmp/f02-g.html
grep -c "action=\"/org/events/$E1/publish\"" /tmp/f02-g.html
grep -c 'data-form="publish"' /tmp/f02-g.html
```

```bash
# F02-I09
evform /tmp/f02-a.jar "$WEB/org/events/$E1/edit" "Show F02 $RUN" "$PAST" "Bar $RUN" 2 "100,00" | cut -d' ' -f1
grep -c 'A data de início precisa estar no futuro.' /tmp/f02-body.html
[ "$(sql "SELECT to_char(starts_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') FROM events WHERE id = '$E1'")" = "${FUT/T/ }" ] && echo OK || echo MUDOU
```

```bash
# F02-I10
evform /tmp/f02-a.jar "$WEB/org/events/$E1/edit" "Show F02 editado $RUN" "$FUT" "Porão $RUN" 2 "100,00"
sql "SELECT name || '|' || venue FROM events WHERE id = '$E1'"
```

```bash
# F02-I11
curl -s -b /tmp/f02-a.jar -o /dev/null -w '%{http_code} %{redirect_url}\n' -X POST "$WEB/org/events/$E1/publish"
sql "SELECT status FROM events WHERE id = '$E1'"
tool public-events.js --id "$E1"; echo
curl -s -b /tmp/f02-a.jar "$WEB/org/events/$E1" | grep -c 'data-form="publish"'
```

```bash
# F02-I12
curl -s -b /tmp/f02-a.jar -o /tmp/f02-p2.html -w '%{http_code}\n' -X POST "$WEB/org/events/$E1/publish"
grep -c 'data-error' /tmp/f02-p2.html
```

```bash
# F02-I13 (1 pendente + 1 confirmado + 1 recusado inseridos por SQL: ocupadas = 2)
sql "INSERT INTO tickets (id, code, event_id, buyer_email, channel, price_cents, status, card_last4, gateway_outcome, gateway_respond_at)
     SELECT 'tkt_' || substr(md5(random()::text), 1, 8), translate(upper(substr(md5(random()::text), 1, 8)), '01', 'XY'),
            '$E1', 'f02@example.com', 'partner', 10000, s, '0003', 'approved', now() + interval '1 hour'
     FROM unnest(ARRAY['pending','confirmed','declined']) AS s"
evform /tmp/f02-a.jar "$WEB/org/events/$E1/edit" "Show F02 editado $RUN" "$FUT" "Porão $RUN" 1 "100,00" | cut -d' ' -f1
grep -c 'data-error' /tmp/f02-body.html
sql "SELECT capacity FROM events WHERE id = '$E1'"
evform /tmp/f02-a.jar "$WEB/org/events/$E1/edit" "Show F02 editado $RUN" "$FUT" "Porão $RUN" 2 "100,00" | cut -d' ' -f1
sql "SELECT capacity FROM events WHERE id = '$E1'"
evform /tmp/f02-a.jar "$WEB/org/events/$E1/edit" "Show F02 editado $RUN" "$FUT" "Porão $RUN" 3 "100,00" | cut -d' ' -f1
sql "SELECT capacity FROM events WHERE id = '$E1'"
tool public-events.js --id "$E1" | grep -o '"availableSeats":[0-9]*'
```

```bash
# F02-I14
evform /tmp/f02-a.jar "$WEB/org/events/$E1/edit" "Show F02 editado $RUN" "$FUT" "Porão $RUN" 3 "150,00" | cut -d' ' -f1
sql "SELECT price_cents FROM events WHERE id = '$E1'"
sql "SELECT string_agg(DISTINCT price_cents::text, ',') FROM tickets WHERE event_id = '$E1'"
```

```bash
# F02-I15
curl -s -b /tmp/f02-a.jar "$WEB/org/events" | grep -c "data-event-id=\"$E1\""
curl -s -b /tmp/f02-b.jar "$WEB/org/events" | grep -c "data-event-id=\"$E1\""
curl -s -b /tmp/f02-b.jar "$WEB/org/events" | grep -c "Show F02 editado $RUN"
```

```bash
# F02-I16
curl -s -b /tmp/f02-b.jar -o /tmp/f02-b.html -w '%{http_code}\n' "$WEB/org/events/$E1"
grep -c "Show F02" /tmp/f02-b.html
grep -c "Porão $RUN" /tmp/f02-b.html
grep -c 'data-event-name' /tmp/f02-b.html
grep -cE 'data-stat|data-form|data-event-status' /tmp/f02-b.html
```

```bash
# F02-I17 (E2 = rascunho novo de A)
export E2=$(evform /tmp/f02-a.jar "$WEB/org/events/new" "Rascunho A $RUN" "$FUT" "Bar" 5 50 | evid); echo "E2=$E2"
evform /tmp/f02-b.jar "$WEB/org/events/$E1/edit" "Invadido $RUN" "$FUT" "Outro" 99 "1,00" | cut -d' ' -f1
[ "$(sql "SELECT name || '|' || capacity || '|' || price_cents FROM events WHERE id = '$E1'")" = "Show F02 editado $RUN|3|15000" ] && echo OK || echo MUDOU
curl -s -b /tmp/f02-b.jar -o /dev/null -w '%{http_code}\n' -X POST "$WEB/org/events/$E2/publish"
sql "SELECT status FROM events WHERE id = '$E2'"
```

```bash
# F02-I18
curl -s -b /tmp/f02-p.jar -o /tmp/f02-pp.html -w '%{http_code}\n' "$WEB/org/events/$E1"
grep -c "Show F02" /tmp/f02-pp.html
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' "$WEB/org/events/$E1"
```

```bash
# F02-I19 (E3 publicado e depois cancelado por SQL, simulando a F07 que ainda não existe)
export E3=$(evform /tmp/f02-a.jar "$WEB/org/events/new" "Cancelado $RUN" "$FUT" "Bar" 5 50 | evid); echo "E3=$E3"
curl -s -b /tmp/f02-a.jar -o /dev/null -X POST "$WEB/org/events/$E3/publish"
sql "UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = '$E3'"
tool public-events.js --id "$E2"; echo
tool public-events.js --id "$E3"; echo
tool public-events.js | grep -o '"id":"evt_[a-z0-9]\{8\}"' | cut -d'"' -f4 | sort > /tmp/f02-tool.txt
sql "SELECT id FROM events WHERE status = 'published'" | sort > /tmp/f02-sql.txt
diff /tmp/f02-tool.txt /tmp/f02-sql.txt > /dev/null && echo IGUAL || echo DIFERENTE
```

```bash
# F02-I20 (usa E3 cancelado do item anterior)
evform /tmp/f02-a.jar "$WEB/org/events/$E3/edit" "Cancelado editado $RUN" "$FUT" "Bar" 9 50 | cut -d' ' -f1
curl -s -b /tmp/f02-a.jar -o /dev/null -w '%{http_code}\n' -X POST "$WEB/org/events/$E3/publish"
curl -s -b /tmp/f02-a.jar "$WEB/org/events/$E3" -o /tmp/f02-c.html
grep -c 'data-form="edit"' /tmp/f02-c.html
grep -c 'data-form="publish"' /tmp/f02-c.html
grep -c 'data-event-status="cancelled"' /tmp/f02-c.html
```

```bash
# F02-I21
grep -c 'export function registerManageSection' src/events/manage-sections.ts
grep -c 'export function registerManageAction' src/events/manage-sections.ts
grep -c "sections/index.js" src/events/routes.ts
```

```bash
# F02-I23 (vários minutos; o produto pode continuar no ar)
npm run gates > /tmp/f02-gates.log 2>&1; echo "exit=$?"
grep -E 'Test Files' /tmp/f02-gates.log
for f in validation routes isolation capacity lock public-events manage-sections; do
  grep -q "tests/f02/$f.test.ts" /tmp/f02-gates.log && ! grep -E "FAIL .*tests/f02/$f.test.ts" /tmp/f02-gates.log > /dev/null && echo "$f OK" || echo "$f FALHOU"
done
```

Notas de leitura:

- Onde a tabela mostra `\|`, o valor real tem `|` (escape apenas da tabela Markdown).
- `<E1>` e `<RUN>` representam os valores das variáveis no shell do avaliador.
- F02-I13: a quinta e a sexta saídas provam que lotação igual às ocupadas (2) é aceita.

## Mapeamento critério -> itens

| Critério (PRD) | Itens |
|----------------|-------|
| F02-C01 criar com nome, data, local, lotação >= 1, preço > 0; inválidos rejeitados com mensagem (R01) | F02-I04, F02-I05 |
| F02-C02 data no passado rejeitada ao criar e ao editar (R01) | F02-I06, F02-I09 |
| F02-C03 nasce rascunho; publicar muda para publicado (R02) | F02-I04, F02-I07, F02-I11, F02-I12 |
| F02-C04 página de gestão `/org/events/:id` com edição e publicação (R04) | F02-I07, F02-I10, F02-I11, F02-I21 |
| F02-C05 lotação abaixo das ocupadas rejeitada; aumentar aceito (R03, R05) | F02-I13, F02-I14, F02-I22, F02-I23 (`lock.test.ts`) |
| F02-C06 lista só dos próprios; gestão de evento alheio 404 sem dados (R13) | F02-I15, F02-I16, F02-I17, F02-I18 |
| F02-C07 `listPublicEvents()` só publicados e não cancelados (R02) | F02-I08, F02-I11, F02-I19 |
| X01 (E1 F01->F02) organizador logado pela sessão da F01 cria evento; sem sessão, `/org/events/new` redireciona ao login (R13) | F02-I01, F02-I02, F02-I03, F02-I04 |

Itens auxiliares: F02-I20 (R11 do lado da F02, antecipa X10 que a F07 cobre), F02-I23 (gates).

## Fora do contrato

- Compra real de ingressos, gateway e worker (F03); aqui ingressos entram por SQL.
- Vitrine `/` e `/events/:id` (F04) e API de parceiros (F05); X07 e X08 são cobertos nesses contratos.
- Check-in e painel (F06), cancelamento pela interface e cascata de status (F07).
- Concorrência entre compra e redução de lotação de ponta a ponta (provada em teste de lock nos gates;
  a combinação com a F03 é exercida no Fluxo do avaliador em S006).
- Qualidade visual das páginas e textos além das mensagens fixadas na spec.
