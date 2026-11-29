# F03 - Motor de ingressos e gateway simulado: contrato

> Acordo entre implementador e avaliador independente (D11). O avaliador recebe só este arquivo, o commit e
> acesso ao host Linux. Cada item é julgado APROVADO ou REPROVADO apenas pela saída dos comandos. A F03 não
> tem superfície HTTP própria na W2: tudo é exercitado pelas ferramentas D14 (`dist/tools/*.js`) e por SQL.

## Pré-requisitos de ambiente

1. Host Linux com `docker` CLI (podman por baixo) e `docker compose`, acessado por ssh; `git`, `curl`,
   `node`/`npm` (LTS), `bash`, `sed`, `paste`, `awk`. Nenhum navegador é necessário.
2. Checkout do commit avaliado e subida:

   ```bash
   docker compose -p catraca down --remove-orphans
   rm -rf /tmp/catraca-f03 && git clone <URL-do-repo> /tmp/catraca-f03 && cd /tmp/catraca-f03 && git checkout <commit>
   npm run up; echo "exit=$?"     # deve imprimir exit=0
   ```

3. Variáveis e funções auxiliares, no mesmo shell bash, dentro da pasta do checkout:

   ```bash
   export WEB=http://localhost:3000 API=http://localhost:3000 KEY=catraca-partner-key-2026
   export RUN=$(date +%s)
   sql()  { docker compose -p catraca exec -T db psql -U catraca -qtA -c "$1"; }
   tool() { docker compose -p catraca exec -T app node "dist/tools/$1" "${@:2}"; }
   jget() { sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p"; }   # extrai o valor string de uma chave JSON
   mkev() { tool make-event.js "$@" | jget id; }              # cria evento de teste e imprime o id
   buy()  { tool purchase.js "$@"; }                          # uma linha JSON por --card
   tid()  { jget ticketId; }
   st()   { sql "SELECT status FROM tickets WHERE id = '$1'"; }
   ids()  { sed "s/.*/'&'/" "$1" | paste -sd, -; }            # arquivo de ids -> lista SQL
   ```

4. Credenciais da seed (D4): organizador A `org.a@catraca.dev` / `catraca123`; organizador B
   `org.b@catraca.dev` / `catraca123`; participante `participante@catraca.dev` / `catraca123`. As
   ferramentas usam e-mails da seed para resolver organizador e participante; não há login HTTP nesta feature.
5. Temporização: o produto roda com `GATEWAY_DELAY_SCALE=1` (item F03-I19). Tolerâncias, medidas no servidor
   por `resolved_at - created_at` (instante em que o worker aplicou a resposta menos o instante da compra):
   - cartões rápidos: resolvido com duração entre **2,00 s e 5,00 s** inclusive;
   - cartões lentos: resolvido com duração entre **30,00 s e 40,00 s** inclusive;
   - as esperas de relógio do avaliador (`sleep 6`, `sleep 25`, `sleep 42` no total) já incluem pelo menos
     1 s de folga para a inicialização das ferramentas.
6. Executar os itens na ordem da tabela; alguns reutilizam variáveis de itens anteriores.

## Itens verificáveis

| ID | Item | Como verificar | Resultado esperado |
|----|------|----------------|--------------------|
| F03-I01 | Compra nasce `pending`, ocupa vaga na hora em `event_stats` e responde sem esperar o gateway (X02, R05, R06) | Script F03-I01 | linha `EA=evt_...`; `0\|2`; JSON com `"ok":true` e `"status":"pending"`; `1\|1\|1`; `RAPIDO` |
| F03-I02 | Cartão sem 16 dígitos rejeitado antes de criar ingresso | Script F03-I02 | linha `EB=evt_...`; 5 linhas `"error":"invalid_request"`; `0` |
| F03-I03 | Cartões rápidos: 0001 confirma, 0002 e outros finais recusam, entre 2 e 5 s (R08) | Script F03-I03 | linha `EC=evt_...`; `5`; depois `0000:declined`, `0001:confirmed`, `0002:declined`, `0005:declined`, `9999:declined`; depois `5` |
| F03-I04 | Cartões lentos: 0003 confirma e 0004 recusa entre 30 e 40 s; pendentes ocupam vaga até lá e a recusa devolve a vaga (R05, R08) | Script F03-I04 | linha `ED=evt_...`; `2`; `2`; `0003:confirmed`; `0004:declined`; `2`; `1` |
| F03-I05 | Recusa libera a vaga (R05, R08) | Script F03-I05 | linha `EE=evt_...`; `"status":"pending"`; `"error":"sold_out"`; `0`; `declined`; `1`; `"status":"pending"` |
| F03-I06 | Sem vaga, `sold_out` sem criar ingresso, nos dois canais (R07) | Script F03-I06 | linha `EF=evt_...`; `"status":"pending"`; 3 linhas `"error":"sold_out"`; `"error":"sold_out"`; `1` |
| F03-I07 | Rajada: 30 compras simultâneas, conexões separadas, 10 eventos novos de lotação 5 (R07) | Script F03-I07 | 10 linhas de rodada e 1 de resumo com `"allExact":true`; `exit=0`; `RID=...`; `10`; `10`; `10`; `10` |
| F03-I08 | Rajada repetida em mais 10 eventos novos (R07) | Script F03-I08 | `exit=0`; `10`; `10`; `10` |
| F03-I09 | Código único de 8 caracteres do alfabeto D12 (R09) | Script F03-I09 | `0`; `0`; `1`; número maior ou igual a `100` |
| F03-I10 | Ingresso guarda o preço vigente na compra (R03, R12) | Script F03-I10 | linha `EG=evt_...`; `10000,15000`; `2\|25000` |
| F03-I11 | Evento inexistente, rascunho ou cancelado: `event_not_available` sem criar ingresso (R02) | Script F03-I11 | 3 linhas `"error":"event_not_available"`; `0` |
| F03-I12 | Ordem dos erros: `invalid_request`, depois `event_not_available`, depois `sold_out` | Script F03-I12 | `"error":"invalid_request"`, `"error":"sold_out"`, `"error":"event_not_available"`, `"error":"invalid_request"` |
| F03-I13 | `getTicket` de qualquer canal; inexistente | Script F03-I13 | `1`, `1`, `1`, `1`, `1`, depois `{"error":"ticket_not_found"}` |
| F03-I14 | `listTicketsByUser` mostra evento, status e código só do próprio usuário (R09) | Script F03-I14 | `1`; `1`; `1`; `0`; `web\|true` |
| F03-I15 | `findTicketByCode(eventId, code)`: mesmo evento encontra, outro evento e código inexistente não | Script F03-I15 | `1`; `1`; `null`; `null` |
| F03-I16 | Resposta tardia do gateway não altera `cancelled` nem `refunded` (R08, R11) | Script F03-I16 | `confirmed`; `cancelled\|true`; `refunded`; `1` |
| F03-I17 | Fila durável: ingresso pendente é resolvido após restart do `app` (D8) | Script F03-I17 | `confirmed` |
| F03-I18 | Número completo do cartão nunca persistido nem logado (D5) | Script F03-I18 | `card_last4`; `0`; `0` |
| F03-I19 | Modo padrão com escala 1, worker de 250 ms com update condicional, compra sob `lockEvent` | Script F03-I19 | `1`; número >= `1`; número >= `1`; `1`; `1` |
| F03-I20 | Gates passam com os testes da F03, incluindo a prova de concorrência | Script F03-I20 | `exit=0`; a linha `Test Files` contém `passed` e não contém `failed`; 7 linhas `OK` |

Onde a tabela mostra `\|`, o valor real tem `|` (escape apenas da tabela Markdown).

## Scripts

```bash
# F03-I01
export EA=$(mkev --capacity 2 --price-cents 10000); echo "EA=$EA"
sql "SELECT occupied || '|' || available FROM event_stats WHERE event_id = '$EA'"
OUT=$(buy --event "$EA" --card 4000000000000003); echo "$OUT"
sql "SELECT occupied || '|' || available || '|' || pending FROM event_stats WHERE event_id = '$EA'"
echo "$OUT" | grep -o '"elapsedMs":[0-9]*' | cut -d: -f2 | awk '{ print ($1 < 1000) ? "RAPIDO" : "LENTO" }'
```

```bash
# F03-I02
export EB=$(mkev --capacity 5); echo "EB=$EB"
for c in 123 400000000000000 40000000000000011 400000000000000a "4000 0000 0000 0001"; do
  buy --event "$EB" --card "$c" | grep -o '"error":"[a-z_]*"'
done
sql "SELECT count(*) FROM tickets WHERE event_id = '$EB'"
```

```bash
# F03-I03 (as 5 compras saem de um único processo, milissegundos entre elas)
export EC=$(mkev --capacity 10); echo "EC=$EC"
buy --event "$EC" --card 4000000000000001 --card 4000000000000002 --card 4000000000000000 \
    --card 4000000000000005 --card 4000000000009999 | tid > /tmp/f03-fast.txt
sql "SELECT count(*) FROM tickets WHERE id IN ($(ids /tmp/f03-fast.txt)) AND status = 'pending'"
sleep 6
sql "SELECT card_last4 || ':' || status FROM tickets WHERE id IN ($(ids /tmp/f03-fast.txt)) ORDER BY card_last4"
sql "SELECT count(*) FROM tickets WHERE id IN ($(ids /tmp/f03-fast.txt)) AND resolved_at - created_at BETWEEN interval '2 seconds' AND interval '5 seconds'"
```

```bash
# F03-I04 (cerca de 45 s)
export ED=$(mkev --capacity 10); echo "ED=$ED"
buy --event "$ED" --card 4000000000000003 --card 4000000000000004 | tid > /tmp/f03-slow.txt
sleep 25
sql "SELECT count(*) FROM tickets WHERE id IN ($(ids /tmp/f03-slow.txt)) AND status = 'pending'"
sql "SELECT occupied FROM event_stats WHERE event_id = '$ED'"
sleep 17
sql "SELECT card_last4 || ':' || status FROM tickets WHERE id IN ($(ids /tmp/f03-slow.txt)) ORDER BY card_last4"
sql "SELECT count(*) FROM tickets WHERE id IN ($(ids /tmp/f03-slow.txt)) AND resolved_at - created_at BETWEEN interval '30 seconds' AND interval '40 seconds'"
sql "SELECT occupied FROM event_stats WHERE event_id = '$ED'"
```

```bash
# F03-I05 (as duas primeiras compras saem do mesmo processo)
export EE=$(mkev --capacity 1); echo "EE=$EE"
buy --event "$EE" --card 4000000000000002 --card 4000000000000001 | grep -o '"status":"pending"\|"error":"[a-z_]*"'
sql "SELECT available FROM event_stats WHERE event_id = '$EE'"
sleep 6
sql "SELECT status FROM tickets WHERE event_id = '$EE'"
sql "SELECT available FROM event_stats WHERE event_id = '$EE'"
buy --event "$EE" --card 4000000000000001 | grep -o '"status":"pending"'
```

```bash
# F03-I06
export EF=$(mkev --capacity 1); echo "EF=$EF"
buy --event "$EF" --card 4000000000000003 --card 4000000000000001 --card 4000000000000001 --card 4000000000000002 \
  | grep -o '"status":"pending"\|"error":"[a-z_]*"'
buy --event "$EF" --channel web --user-email participante@catraca.dev --card 4000000000000001 | grep -o '"error":"[a-z_]*"'
sql "SELECT count(*) FROM tickets WHERE event_id = '$EF'"
```

```bash
# F03-I07 (a ferramenta cria 10 eventos novos de lotação 5 e dispara 30 compras simultâneas em cada,
#          com pool próprio de 30 conexões separado do pool do app)
tool burst.js --rounds 10 --count 30 --capacity 5 --card 4000000000000001 | tee /tmp/f03-burst1.txt; echo "exit=${PIPESTATUS[0]}"
export RID=$(tail -1 /tmp/f03-burst1.txt | jget runId); echo "RID=$RID"
grep -c '"ok":5,"sold_out":25,"other":0,"tickets":5,"occupied":5,"distinctBackends":30,"exact":true' /tmp/f03-burst1.txt
sql "SELECT count(*) FROM (SELECT e.id FROM events e JOIN tickets t ON t.event_id = e.id WHERE e.name LIKE 'burst-$RID-%' GROUP BY e.id HAVING count(*) = 5) x"
sql "SELECT count(*) FROM event_stats s JOIN events e ON e.id = s.event_id WHERE e.name LIKE 'burst-$RID-%' AND s.occupied = 5"
sleep 6
sql "SELECT count(*) FROM event_stats s JOIN events e ON e.id = s.event_id WHERE e.name LIKE 'burst-$RID-%' AND s.confirmed = 5 AND s.available = 0"
```

```bash
# F03-I08 (repetição: mais 10 eventos novos)
tool burst.js --rounds 10 --count 30 --capacity 5 --card 4000000000000001 > /tmp/f03-burst2.txt; echo "exit=$?"
export RID2=$(tail -1 /tmp/f03-burst2.txt | jget runId)
grep -c '"ok":5,"sold_out":25,"other":0,"tickets":5,"occupied":5,"distinctBackends":30,"exact":true' /tmp/f03-burst2.txt
sql "SELECT count(*) FROM (SELECT e.id FROM events e JOIN tickets t ON t.event_id = e.id WHERE e.name LIKE 'burst-$RID2-%' GROUP BY e.id HAVING count(*) = 5) x"
sleep 6
sql "SELECT count(*) FROM event_stats s JOIN events e ON e.id = s.event_id WHERE e.name LIKE 'burst-$RID2-%' AND s.confirmed = 5 AND s.available = 0"
```

```bash
# F03-I09
sql "SELECT count(*) FROM tickets WHERE code !~ '^[A-HJ-NP-Z2-9]{8}\$'"
sql "SELECT count(*) - count(DISTINCT code) FROM tickets"
sql "SELECT count(*) FROM pg_constraint WHERE conrelid = 'tickets'::regclass AND contype = 'u' AND pg_get_constraintdef(oid) = 'UNIQUE (code)'"
sql "SELECT count(*) FROM tickets"
```

```bash
# F03-I10 (preço alterado por SQL entre as compras, simulando a edição da F02)
export EG=$(mkev --capacity 5 --price-cents 10000); echo "EG=$EG"
buy --event "$EG" --card 4000000000000001 > /dev/null
sql "UPDATE events SET price_cents = 15000 WHERE id = '$EG'"
buy --event "$EG" --card 4000000000000001 > /dev/null
sleep 6
sql "SELECT string_agg(price_cents::text, ',' ORDER BY created_at) FROM tickets WHERE event_id = '$EG'"
sql "SELECT confirmed || '|' || revenue_cents FROM event_stats WHERE event_id = '$EG'"
```

```bash
# F03-I11
export EH=$(mkev --capacity 5 --status draft) EI=$(mkev --capacity 5 --status cancelled)
buy --event evt_zzzzzzzz --card 4000000000000001 | grep -o '"error":"[a-z_]*"'
buy --event "$EH" --card 4000000000000001 | grep -o '"error":"[a-z_]*"'
buy --event "$EI" --card 4000000000000001 | grep -o '"error":"[a-z_]*"'
sql "SELECT count(*) FROM tickets WHERE event_id IN ('$EH', '$EI', 'evt_zzzzzzzz')"
```

```bash
# F03-I12
buy --event evt_zzzzzzzz --card 123 | grep -o '"error":"[a-z_]*"'
export EJ=$(mkev --capacity 1)
buy --event "$EJ" --card 4000000000000003 > /dev/null
buy --event "$EJ" --card 4000000000000001 | grep -o '"error":"[a-z_]*"'
sql "UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = '$EJ'"
buy --event "$EJ" --card 4000000000000001 | grep -o '"error":"[a-z_]*"'
buy --event "$EJ" --card 123 | grep -o '"error":"[a-z_]*"'
```

```bash
# F03-I13
export EK=$(mkev --capacity 5)
OUT=$(buy --event "$EK" --card 4000000000000003); T=$(echo "$OUT" | tid); C=$(echo "$OUT" | jget code)
tool ticket.js "$T" > /tmp/f03-t.json
grep -c "\"ticketId\":\"$T\"" /tmp/f03-t.json
grep -c "\"code\":\"$C\"" /tmp/f03-t.json
grep -c "\"eventId\":\"$EK\"" /tmp/f03-t.json
grep -c '"status":"pending"' /tmp/f03-t.json
grep -c '"checkedIn":false' /tmp/f03-t.json
tool ticket.js tkt_naoexis; echo
```

```bash
# F03-I14
export EL=$(mkev --capacity 5 --name "Meus F03 $RUN")
OUT=$(buy --event "$EL" --channel web --user-email participante@catraca.dev --card 4000000000000001)
export TW=$(echo "$OUT" | tid) CW=$(echo "$OUT" | jget code)
tool user-tickets.js --email participante@catraca.dev > /tmp/f03-ut.json
grep -c "\"ticketId\":\"$TW\"" /tmp/f03-ut.json
grep -c "\"eventName\":\"Meus F03 $RUN\"" /tmp/f03-ut.json
grep -c "\"code\":\"$CW\"" /tmp/f03-ut.json
tool user-tickets.js --email org.b@catraca.dev | grep -c "$TW"
sql "SELECT channel || '|' || (user_id IS NOT NULL) FROM tickets WHERE id = '$TW'"
```

```bash
# F03-I15 (usa EL, TW, CW do item anterior e EA do F03-I01)
tool find-ticket.js --event "$EL" --code "$CW" | grep -c "\"ticketId\":\"$TW\""
tool find-ticket.js --event "$EL" --code "$(echo "$CW" | tr 'A-Z' 'a-z')" | grep -c "\"ticketId\":\"$TW\""
tool find-ticket.js --event "$EA" --code "$CW"; echo
tool find-ticket.js --event "$EL" --code ZZZZZZZZ; echo
```

```bash
# F03-I16 (cerca de 45 s; o UPDATE simula a cascata da F07, que ainda não existe)
export EM=$(mkev --capacity 5)
buy --event "$EM" --card 4000000000000003 --card 4000000000000001 | tid > /tmp/f03-late.txt
T5=$(sed -n 1p /tmp/f03-late.txt); T6=$(sed -n 2p /tmp/f03-late.txt)
sleep 6
st "$T6"
sql "UPDATE tickets SET status = CASE status WHEN 'pending' THEN 'cancelled' WHEN 'confirmed' THEN 'refunded' END WHERE id IN ('$T5', '$T6')"
sleep 36
sql "SELECT status || '|' || (resolved_at IS NULL) FROM tickets WHERE id = '$T5'"
st "$T6"
sql "SELECT count(*) FROM tickets WHERE id = '$T5' AND gateway_respond_at < clock_timestamp()"
```

```bash
# F03-I17
export EN=$(mkev --capacity 5)
TR=$(buy --event "$EN" --card 4000000000000001 | tid)
docker compose -p catraca restart app
for i in $(seq 1 60); do curl -sf "$WEB/healthz" > /dev/null && break; sleep 1; done
sleep 6
st "$TR"
```

```bash
# F03-I18
sql "SELECT string_agg(column_name, ',' ORDER BY column_name) FROM information_schema.columns WHERE table_name = 'tickets' AND column_name LIKE '%card%'"
docker compose -p catraca logs app 2>&1 | grep -c '40000000000[0-9]\{5\}'
sql "SELECT count(*) FROM tickets WHERE card_last4 !~ '^[0-9]{4}\$'"
```

```bash
# F03-I19
docker compose -p catraca exec -T app printenv GATEWAY_DELAY_SCALE
grep -c "AND status = 'pending'" src/tickets/worker.ts
grep -c 'lockEvent' src/tickets/service.ts
grep -c 'GATEWAY_WORKER_INTERVAL_MS = 250' src/tickets/worker.ts
grep -c 'gateway-worker' src/jobs.ts
```

```bash
# F03-I20 (vários minutos; o produto pode continuar no ar)
npm run gates > /tmp/f03-gates.log 2>&1; echo "exit=$?"
grep -E 'Test Files' /tmp/f03-gates.log
for f in card gateway code purchase worker concurrency queries; do
  grep -q "tests/f03/$f.test.ts" /tmp/f03-gates.log && ! grep -E "FAIL .*tests/f03/$f.test.ts" /tmp/f03-gates.log > /dev/null && echo "$f OK" || echo "$f FALHOU"
done
```

Notas de leitura:

- F03-I03 e F03-I04: a última consulta de cada script é o critério binário de temporização (todas as linhas
  dentro da janela). A linha de status confirma o desfecho de cada final.
- F03-I06: as 4 compras do primeiro comando produzem `pending` e depois 3 `sold_out`; a compra pelo canal
  `web` também recebe `sold_out`.
- F03-I07: a primeira linha esperada da saída da ferramenta é do tipo
  `{"round":1,"eventId":"evt_...","ok":5,"sold_out":25,"other":0,"tickets":5,"occupied":5,"distinctBackends":30,"exact":true}`
  e a última `{"runId":"...","rounds":10,"exact":10,"allExact":true}`.
- F03-I16: a última linha `1` prova que o prazo do gateway de T5 já passou quando o status foi lido.

## Mapeamento critério -> itens

| Critério (PRD) | Itens |
|----------------|-------|
| F03-C01 compra cria `pending` que já ocupa vaga e retorna sem esperar o gateway (R05, R06) | F03-I01, F03-I04, F03-I13 |
| F03-C02 cartão sem 16 dígitos rejeitado antes de criar ingresso (`invalid_request`) | F03-I02, F03-I12 |
| F03-C03 0001 confirma 2-5 s; 0002 recusa 2-5 s; 0003 confirma 30-40 s; 0004 recusa 30-40 s; outros recusam 2-5 s (R08) | F03-I03, F03-I04, F03-I17, F03-I19 |
| F03-C04 recusa libera a vaga (R05, R08) | F03-I05, F03-I04 |
| F03-C05 sem vaga, `sold_out` sem criar ingresso (R07) | F03-I06, F03-I05 |
| F03-C06 30 compras concorrentes em lotação 5 geram exatamente 5 ingressos, em pelo menos 10 rodadas com eventos novos (R07) | F03-I07, F03-I08, F03-I20 |
| F03-C07 código único de 8 caracteres (R09) | F03-I09, F03-I13, F03-I14 |
| F03-C08 ingresso guarda o preço vigente na compra (R03, R12) | F03-I10 |
| F03-C09 evento inexistente, rascunho ou cancelado retorna `event_not_available` (R02) | F03-I11, F03-I12 |
| X02 (E2 F01->F03) ocupação lida de `event_stats` da F01 muda imediatamente após `purchaseTicket` (pending conta como ocupada) (R05) | F03-I01, F03-I04, F03-I07 |

Itens auxiliares: F03-I15 (`findTicketByCode`, consumido pela F06), F03-I16 (base de X14, coberto no
contrato da F07), F03-I18 (D5).

## Fora do contrato

- Rotas HTTP de compra e consulta: vitrine e "Meus ingressos" (F04), API de parceiros com status 202/404/409/422
  e a rajada via `curl` do passo 15 do brief (F05, critério F05-C06).
- Check-in e painel (F06); cascata real de cancelamento pela interface (F07). Aqui o cancelamento é simulado
  por `UPDATE` só para provar o `UPDATE` condicional do worker.
- Validações de criação/edição de evento (F02); `make-event.js` é fixture e as ignora de propósito.
- Desempenho além da rajada de 30 compras por evento.
