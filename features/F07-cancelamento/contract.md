# F07 - Cancelamento de evento: contrato

> Acordo entre implementador e avaliador independente (D11). O avaliador recebe só este arquivo, o commit e o
> acesso ao host. Critérios: `docs/prd.md` F07-C01..C04 e X06, X10, X13, X14, X15, X16, X17. Relatório em
> `features/F07-cancelamento/reports/YYYY-MM-DDTHHMM-<commit7>.md`, com veredito `APROVADO | REPROVADO` por item e
> no total.

## Pré-requisitos de ambiente

1. Host Linux com Docker (docker CLI e compose v2), `git`, `curl`, `bash`, `grep`, `sed`, `date` GNU, acessado
   por ssh. Navegador não é necessário. `npm` (Node.js LTS) disponível para `npm run up` e `npm run gates`.
2. Checkout do commit avaliado, numa pasta vazia, e todos os comandos rodam na raiz desse checkout:

   ```bash
   git clone https://github.com/reinaldosaraiva/catraca-agente-ia.git catraca-f07 && cd catraca-f07
   git checkout <COMMIT_AVALIADO>
   npm run up
   ```

   O commit avaliado contém F01 a F06 mergeadas (W4 começa depois da W3).
3. Endereços e chave: `WEB=http://localhost:3000`, `API=http://localhost:3000`, `KEY=catraca-partner-key-2026`.
4. Seed: organizador A `org.a@catraca.dev`, organizador B `org.b@catraca.dev`, participante
   `participante@catraca.dev`, todos com senha `catraca123`.
5. Interação: `curl` com cookie jar (`-c`/`-b`), formulários `application/x-www-form-urlencoded` com os campos de
   D13, valores lidos pelos marcadores `data-stat`, `data-checkin-result`, `data-error`, `data-event-id`,
   `data-status`, `data-event-cancelled`. Compras pela API de parceiros com os cartões do brief (0001 aprovado em
   2 a 5 s, 0003 aprovado em 30 a 40 s) e compra web com `cardNumber`.
6. Preparação do shell (colar uma vez, na mesma sessão `bash` usada para todos os itens):

   ```bash
   export WEB=http://localhost:3000 API=http://localhost:3000 KEY=catraca-partner-key-2026
   export J=$(mktemp -d) RUN=$(date +%s)
   DIA=$(date -d '+30 days' +%Y-%m-%d)
   login() { curl -s -o /dev/null -w '%{http_code}\n' -c "$J/$1" -b "$J/$1" -X POST "$WEB/login" --data-urlencode "email=$2" --data-urlencode "password=catraca123"; }
   novo_evento() { curl -s -o /dev/null -w '%{redirect_url}\n' -b "$J/$1" -X POST "$WEB/org/events/new" --data-urlencode "name=$2" --data-urlencode "startsAt=${DIA}T21:00" --data-urlencode "venue=Bar do Teste" --data-urlencode "capacity=$3" --data-urlencode "price=$4" | sed -E 's#.*/org/events/([^/?]+).*#\1#'; }
   publicar() { curl -s -o /dev/null -w '%{http_code}\n' -b "$J/$1" -X POST "$WEB/org/events/$2/publish"; }
   cancelar() { curl -s -o /dev/null -w '%{http_code}\n' -b "$J/$1" -X POST "$WEB/org/events/$2/cancel"; }
   editar() { curl -s -w '\nHTTP %{http_code}\n' -b "$J/$1" -X POST "$WEB/org/events/$2/edit" --data-urlencode "name=$3" --data-urlencode "startsAt=${DIA}T21:00" --data-urlencode "venue=Bar do Teste" --data-urlencode "capacity=$4" --data-urlencode "price=$5" | grep -oE 'data-error[^>]*>[^<]*|^HTTP [0-9]+$'; }
   comprar() { curl -s -X POST "$API/api/partner/events/$1/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d "{\"buyerEmail\":\"$2\",\"cardNumber\":\"$3\"}"; }
   campo() { grep -o "\"$1\":[^,}]*" | head -1 | cut -d: -f2- | tr -d '"'; }
   ingresso() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/tickets/$1"; }
   na_api() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events" | grep -c "\"id\":\"$1\""; }
   na_vitrine() { curl -s ${2:+-b "$J/$2"} "$WEB/" | grep -c "data-event-id=\"$1\""; }
   painel() { curl -s -b "$J/$1" "$WEB/org/events/$2" | grep -oE 'data-stat="[a-z]+">[^<]*' | sed -E 's/data-stat="([a-z]+)">/\1=/' | LC_ALL=C sort | paste -sd' '; }
   checkin() { curl -s -b "$J/$1" -X POST "$WEB/org/events/$2/checkin" --data-urlencode "code=$3" | grep -o 'data-checkin-result>[^<]*' | sed 's/^data-checkin-result>//'; }
   meu_status() { curl -s -b "$J/P" "$WEB/me/tickets" | tr -d '\n' | sed 's/<tr/\n<tr/g' | grep "$1" | grep -oE 'data-status[^>]*>[^<]*' | sed 's/.*>//'; }
   espera() { for i in $(seq "$3"); do [ "$(ingresso "$1" | campo status)" = "$2" ] && { echo ok; return; }; sleep 1; done; echo "timeout: $(ingresso "$1" | campo status)"; }
   ate() { s=$(( $1 - $(date +%s) )); [ "$s" -gt 0 ] && sleep "$s"; true; }
   sql() { docker compose -p catraca exec -T db psql -U catraca -tAc "$1"; }
   login A org.a@catraca.dev; login B org.b@catraca.dev; login P participante@catraca.dev
   ```

   Resultado esperado da preparação: três linhas `302` ou `303` (login aceito). Em macOS, trocar `date -d '+30 days'`
   por `date -v+30d`.

Os itens rodam em ordem, na mesma sessão, porque compartilham variáveis. F07-I02 a F07-I09 reproduzem os passos 12
a 14 do Fluxo do avaliador com os tempos reais do gateway: I02 a I06 precisam terminar antes de 30 s da compra de
T5 (I02 imprime o tempo decorrido no cancelamento).

## Itens verificáveis

| ID | Item | Como verificar | Resultado esperado |
|----|------|----------------|--------------------|
| F07-I01 | Rascunho não oferece nem aceita cancelamento | `E9=$(novo_evento A "F07 E9 $RUN" 5 10,00); curl -s -b "$J/A" "$WEB/org/events/$E9" \| grep -c "action=\"/org/events/$E9/cancel\""; cancelar A "$E9"; sql "select status from events where id = '$E9'"` | `0`, `409`, `draft` |
| F07-I02 | Passo 12: E3 com T5 (0003) pendente e T6 (0001) confirmado; cancelamento antes de 30 s | `E3=$(novo_evento A "F07 E3 $RUN" 5 50,00); publicar A "$E3"; R5=$(comprar "$E3" "t5-$RUN@example.com" 4000000000000003); T5_INI=$(date +%s); T5=$(echo "$R5" \| campo ticketId); C5=$(echo "$R5" \| campo code); R6=$(comprar "$E3" "t6-$RUN@example.com" 4000000000000001); T6=$(echo "$R6" \| campo ticketId); C6=$(echo "$R6" \| campo code); espera "$T6" confirmed 6; ingresso "$T5" \| campo status; curl -s -b "$J/A" "$WEB/org/events/$E3" \| grep -c "action=\"/org/events/$E3/cancel\""; cancelar A "$E3"; echo "decorrido=$(( $(date +%s) - T5_INI ))"` (colar como um bloco) | `302` ou `303`; `ok`; `pending`; `1`; `303`; `decorrido=` com valor menor que 30 |
| F07-I03 | Passo 13: cascata imediata (em até 10 s) | `ingresso "$T6"; echo; ingresso "$T5"; echo; sql "select status \|\| '\|' \|\| (cancelled_at is not null) from events where id = '$E3'"` | JSON de T6 com `"eventId":"<E3>"`, `"status":"refunded"`; JSON de T5 com `"status":"cancelled"`; `cancelled\|true` |
| F07-I04 | Passo 13: E3 sai da vitrine e da API; compra pela API recusada | `na_vitrine "$E3"; na_vitrine "$E3" P; na_api "$E3"; curl -s -w ' %{http_code}\n' -X POST "$API/api/partner/events/$E3/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"pos@example.com","cardNumber":"4000000000000001"}'; sql "select count(*) from tickets where event_id = '$E3'"` | `0`, `0`, `0`, `{"error":"event_not_available"} 404`, `2` |
| F07-I05 | Passo 13: página de gestão de E3 não permite editar, publicar nem cancelar | `curl -s -o "$J/e3.html" -w '%{http_code}\n' -b "$J/A" "$WEB/org/events/$E3"; grep -cE "action=\"/org/events/$E3/(edit\|publish\|cancel)\"" "$J/e3.html"; grep -cE 'name="(name\|startsAt\|venue\|capacity\|price)"' "$J/e3.html"; grep -c 'data-event-cancelled' "$J/e3.html"; grep -c "action=\"/org/events/$E3/checkin\"" "$J/e3.html"` | `200`, `0`, `0`, `1`, `1` |
| F07-I06 | POSTs de editar, publicar e cancelar de novo respondem erro e não mudam nada | `editar A "$E3" "Outro $RUN" 10 99,00; publicar A "$E3"; cancelar A "$E3"; sql "select name \|\| '\|' \|\| capacity \|\| '\|' \|\| price_cents \|\| '\|' \|\| status from events where id = '$E3'"; ingresso "$T6" \| campo status` | uma linha iniciada por `data-error` e `HTTP 409`; `409`; `409`; `F07 E3 <RUN>\|5\|5000\|cancelled`; `refunded` |
| F07-I07 | Passo 14: resposta tardia do gateway não muda T5 | `ate $((T5_INI + 45)); ingresso "$T5" \| campo status; ingresso "$T6" \| campo status` | `cancelled`, `refunded` |
| F07-I08 | Passo 14: check-in em evento cancelado | `checkin A "$E3" "$C6"; checkin A "$E3" "$C5"; checkin A "$E3" ZZZZZZZZ` | `Evento cancelado`, `Evento cancelado`, `Ingresso inválido para este evento` |
| F07-I09 | Passo 14: painel de E3 | `painel A "$E3"` | exatamente `available=0 checkins=0 confirmed=0 pending=0 refunded=1 revenue=R$ 0,00` |
| F07-I10 | Canal web: ingresso do participante vira estornado; evento some da vitrine; compra web pós-cancelamento não cria ingresso | `E8=$(novo_evento A "F07 E8 $RUN" 5 30,00); publicar A "$E8"; na_vitrine "$E8"; curl -s -o /dev/null -w '%{http_code}\n' -b "$J/P" -X POST "$WEB/events/$E8/purchase" --data-urlencode "cardNumber=4000000000000001"; sleep 6; meu_status "F07 E8 $RUN"; cancelar A "$E8"; meu_status "F07 E8 $RUN"; na_vitrine "$E8"; na_vitrine "$E8" P; curl -s -o /dev/null -b "$J/P" -X POST "$WEB/events/$E8/purchase" --data-urlencode "cardNumber=4000000000000001"; sql "select count(*) from tickets where event_id = '$E8'"; painel A "$E8"` (colar como um bloco) | `302` ou `303`; `1`; código 2xx ou 3xx; `confirmado`; `303`; `estornado`; `0`; `0`; `1`; `available=0 checkins=0 confirmed=0 pending=0 refunded=1 revenue=R$ 0,00` |
| F07-I11 | Só o dono cancela; participante e visitante não acessam | `E10=$(novo_evento A "F07 E10 $RUN" 5 10,00); publicar A "$E10"; curl -s -o "$J/b.html" -w '%{http_code}\n' -b "$J/B" -X POST "$WEB/org/events/$E10/cancel"; grep -c "F07 E10 $RUN" "$J/b.html"; cancelar P "$E10"; curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' -X POST "$WEB/org/events/$E10/cancel"; sql "select status from events where id = '$E10'"; na_api "$E10"` | `302` ou `303`; `404`; `0`; `403`; `302` ou `303` com URL terminada em `/login`; `published`; `1` |
| F07-I12 | X06: compras concorrentes durante o cancelamento terminam com zero pendentes ou confirmados | `E11=$(novo_evento A "F07 X06 $RUN" 10000 10,00); publicar A "$E11"; X06_INI=$(date +%s); : > "$J/x06.txt"; for w in $(seq 10); do ( fim=$((SECONDS+4)); while [ $SECONDS -lt $fim ]; do curl -s -o /dev/null -w '%{http_code}\n' -X POST "$API/api/partner/events/$E11/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d "{\"buyerEmail\":\"x06-$w@example.com\",\"cardNumber\":\"4000000000000003\"}" >> "$J/x06.txt"; done ) & done; sleep 2; cancelar A "$E11"; wait; sort "$J/x06.txt" \| uniq -c; echo "202=$(grep -c '^202$' "$J/x06.txt")"; sql "select count(*) filter (where status in ('pending','confirmed')) \|\| '\|' \|\| count(*) filter (where status = 'cancelled') \|\| '\|' \|\| count(*) from tickets where event_id = '$E11'"` (colar como um bloco) | `302` ou `303`; `303`; contagem só de linhas `202` e `404`, cada uma com pelo menos 1; `202=N`; última linha `0\|N\|N` com o mesmo N |
| F07-I13 | X06 e X14: depois da resposta do gateway, nada volta a ocupar vaga | `ate $((X06_INI + 45)); sql "select count(*) from tickets where event_id = '$E11' and status <> 'cancelled'"; painel A "$E11"` | `0`; `available=0 checkins=0 confirmed=0 pending=0 refunded=0 revenue=R$ 0,00` |
| F07-I14 | Gates passam com os testes da F07 | `npm run gates 2>&1 \| tee "$J/gates.log"; echo "exit=${PIPESTATUS[0]}"; grep -oE 'tests/f07/[a-z-]+\.test\.ts' "$J/gates.log" \| sort -u` | `exit=0` e os cinco arquivos `tests/f07/cancel-concurrency.test.ts`, `tests/f07/cancel-cross.test.ts`, `tests/f07/cancel-late-gateway.test.ts`, `tests/f07/cancel-routes.test.ts`, `tests/f07/cancel.test.ts` |
| F07-I15 | Passo 10 pelo canal web (X13, R10): ingresso comprado na vitrine pelo participante da seed e confirmado dá `Entrada liberada` no check-in de A e, de novo, `Ingresso já utilizado` | `E12=$(novo_evento A "F07 E12 $RUN" 5 40,00); publicar A "$E12"; curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' -b "$J/P" -X POST "$WEB/events/$E12/purchase" --data-urlencode "cardNumber=4000000000000001"; for i in $(seq 6); do [ "$(meu_status "F07 E12 $RUN")" = confirmado ] && break; sleep 1; done; meu_status "F07 E12 $RUN"; CW=$(curl -s -b "$J/P" "$WEB/me/tickets" \| tr -d '\n' \| sed 's/<tr/\n<tr/g' \| grep "F07 E12 $RUN" \| grep -oE 'data-code[^>]*>[^<]*' \| sed 's/.*>//'); echo "$CW"; checkin A "$E12" "$CW"; checkin A "$E12" "$CW"` (colar como um bloco) | `302` ou `303`; `303 http://localhost:3000/me/tickets`; `confirmado`; código de 8 caracteres de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`; `Entrada liberada`; `Ingresso já utilizado` |

Notas para o avaliador: na tabela, `\|` é o caractere `|` escapado pelo Markdown; ao copiar, use `|`. `<RUN>` e
`<E3>` são os valores das variáveis da sessão. Se I02 imprimir `decorrido` maior ou igual a 30, repetir I02 a I09 com
um evento novo antes de dar veredito (o item testa o produto, não a velocidade de digitação); o veredito vale para
a rodada com `decorrido` menor que 30.

## Mapeamento critério -> itens

| Critério | Itens |
|----------|-------|
| F07-C01 (cancela publicado; irreversível: não edita, não republica) | F07-I01, F07-I02, F07-I06, F07-I11 |
| F07-C02 (confirmados -> estornados, pendentes -> cancelados, em até 10 s; `cancelled_at` preenchido) | F07-I03, F07-I09, F07-I10 |
| F07-C03 (resposta tardia do gateway não muda status) | F07-I07, F07-I13 |
| F07-C04 (página de gestão do cancelado sem edição) | F07-I05 |
| X06 (F01 `lockEvent`: compras concorrentes durante o cancelamento, zero pendentes/confirmados) | F07-I12, F07-I13 |
| X10 (F02: evento cancelado não edita nem republica) | F07-I05, F07-I06 |
| X14 (F03: pendente 0003 continua cancelado após aprovação tardia) | F07-I07, F07-I13 |
| X15 (F04: some da vitrine; ingresso do participante `estornado`) | F07-I04, F07-I10 |
| X16 (F05: some da listagem, compra 404 `event_not_available`, ticket `refunded`/`cancelled`) | F07-I03, F07-I04, F07-I07 |
| X17 (F06: check-in `Evento cancelado`; painel 0, 0, 0, 0, R$ 0,00 e Estornados) | F07-I08, F07-I09, F07-I10 |
| X13 (F03→F06, pelo canal web na W4: passo 10 do brief, ingresso comprado na vitrine e confirmado dá `Entrada liberada`, depois `Ingresso já utilizado`; R10) | F07-I15 |

## Fora do contrato

- Ordem completa de R10 e atomicidade do check-in (F06), além do comportamento em evento cancelado.
- Rajada de 30 compras do passo 15 e lotação sob concorrência sem cancelamento (F03, F05).
- Validações de criação e edição de evento publicado (F02), além da recusa em evento cancelado.
- Contrato fixo da API de parceiros para eventos não cancelados (F05).
- Cancelamento de ingresso individual, estorno real, notificações e aparência visual.
