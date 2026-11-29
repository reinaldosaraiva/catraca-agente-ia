#!/usr/bin/env bash
# Executa os passos 1 a 17 do "Fluxo do avaliador" de docs/brief.md contra o produto, só com curl, na raiz do
# repositório. Imprime "PASSO N: OK" ou "PASSO N: FALHOU <motivo>" e sai com 1 se algum passo falhar.
# Variáveis: WEB, API, KEY (padrões do README); SKIP_UP=1 pula o "npm run up" do passo 1; SKIP_17=1 pula o passo 17.
set -u

WEB=${WEB:-http://localhost:3000}
API=${API:-http://localhost:3000}
KEY=${KEY:-catraca-partner-key-2026}
PASSWORD=catraca123
J=$(mktemp -d)
RUN=$(date +%s)
NEXT_MONTH=$(TZ=America/Sao_Paulo date -d '+1 month' +%Y-%m-%dT20:00 2>/dev/null || TZ=America/Sao_Paulo date -v+1m +%Y-%m-%dT20:00)
YESTERDAY=$(TZ=America/Sao_Paulo date -d '-1 day' +%Y-%m-%dT20:00 2>/dev/null || TZ=America/Sao_Paulo date -v-1d +%Y-%m-%dT20:00)
FAILED=0
REASON=''
E1='' E1_NAME='' C1='' C2='' T2='' E3='' T5='' T6='' C6='' T6_INI=0 T5_INI=0 CANCEL_MS=0

fail() { REASON="$*"; return 1; }

step() {
  local n=$1; shift
  REASON=''
  if "$@"; then echo "PASSO $n: OK"; else echo "PASSO $n: FALHOU ${REASON:-sem motivo registrado}"; FAILED=$((FAILED + 1)); fi
}

now_ms() { local t; t=$(date +%s%3N); case "$t" in *N) echo $(( $(date +%s) * 1000 ));; *) echo "$t";; esac; }

# --- HTTP -----------------------------------------------------------------------------------------------
login() { curl -s -o /dev/null -w '%{http_code}' -c "$J/$1" -b "$J/$1" -X POST "$WEB/login" \
  --data-urlencode "email=$2" --data-urlencode "password=$PASSWORD"; }

page() { if [ "$1" = - ]; then curl -s "$WEB$2"; else curl -s -b "$J/$1" "$WEB$2"; fi; }
status_of() { if [ "$1" = - ]; then curl -s -o /dev/null -w '%{http_code}' "$WEB$2"; else curl -s -o /dev/null -w '%{http_code}' -b "$J/$1" "$WEB$2"; fi; }

# event_form <jar> <url> <name> <startsAt> <capacity> <price>: imprime "<status> <redirect_url>"
event_form() { curl -s -o "$J/form.html" -w '%{http_code} %{redirect_url}' -b "$J/$1" -X POST "$WEB$2" \
  --data-urlencode "name=$3" --data-urlencode "startsAt=$4" --data-urlencode "venue=Bar do Fluxo" \
  --data-urlencode "capacity=$5" --data-urlencode "price=$6"; }

# create_event <jar> <name> <capacity> <price>: imprime o id do rascunho
create_event() { event_form "$1" /org/events/new "$2" "$NEXT_MONTH" "$3" "$4" | sed -n 's#^303 .*/org/events/\(evt_[a-z0-9]*\)$#\1#p'; }
publish() { curl -s -o /dev/null -w '%{http_code}' -b "$J/$1" -X POST "$WEB/org/events/$2/publish"; }

api_list() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events"; }
# api_event <id>: objeto JSON do evento na listagem (vazio se ausente)
api_event() { api_list | tr '{' '\n' | grep "\"id\":\"$1\"" || true; }
api_buy() { curl -s -w ' %{http_code}' -X POST "$API/api/partner/events/$1/purchases" -H "X-Api-Key: $KEY" \
  -H 'Content-Type: application/json' -d "{\"buyerEmail\":\"$2\",\"cardNumber\":\"$3\"}"; }
api_ticket() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/tickets/$1"; }
# field <nome>: valor de um campo JSON (string, número ou booleano) lido da entrada
field() { grep -o "\"$1\":[^,}]*" | head -1 | cut -d: -f2- | tr -d '"'; }
ticket_status() { api_ticket "$1" | field status; }

# wait_status <ticketId> <status> <segundos> [<início em ms>]: espera o status até o limite contado do início
wait_status() { local end=$(( ${4:-$(now_ms)} + $3 * 1000 )); while [ "$(now_ms)" -le "$end" ]; do
  [ "$(ticket_status "$1")" = "$2" ] && return 0; sleep 0.2; done; [ "$(ticket_status "$1")" = "$2" ]; }
need() { [ -n "$2" ] || fail "$1 vazio"; }
sleep_until() { local s=$(( $1 - $(date +%s) )); [ "$s" -gt 0 ] && sleep "$s"; return 0; }

panel() { page "$1" "/org/events/$2" | grep -oE 'data-stat="[a-z]+">[^<]*' | sed -E 's/data-stat="([a-z]+)">/\1=/' | LC_ALL=C sort | paste -sd' ' -; }
checkin() { curl -s -b "$J/$1" -X POST "$WEB/org/events/$2/checkin" --data-urlencode "code=$3" \
  | grep -o 'data-checkin-result>[^<]*' | sed 's/^data-checkin-result>//'; }

# my_ticket <jar> <nome do evento>: "CODIGO rotulo" da linha mais recente desse evento em /me/tickets
my_ticket() { page "$1" /me/tickets | tr -d '\n' | sed 's/<tr /\n<tr /g' | grep -F "data-event>$2<" | head -1 \
  | sed -n 's/.*data-ticket="\([^"]*\)".*data-status>\([^<]*\)<.*/\1 \2/p'; }

expect_eq() { [ "$1" = "$2" ] || fail "$3: esperado '$2', obtido '$1'"; }

# --- Passos ---------------------------------------------------------------------------------------------
p1() {
  if [ "${SKIP_UP:-0}" != 1 ]; then npm run up >"$J/up.log" 2>&1 || fail "npm run up falhou (ver $J/up.log)" || return 1; fi
  expect_eq "$(status_of - /)" 200 'GET /' || return 1
  expect_eq "$(login A org.a@catraca.dev)" 303 'login organizador A' || return 1
  expect_eq "$(login B org.b@catraca.dev)" 303 'login organizador B' || return 1
  expect_eq "$(login P participante@catraca.dev)" 303 'login participante da seed'
}

p2() {
  E1_NAME="Fluxo E1 $RUN"
  E1=$(create_event A "$E1_NAME" 2 100,00)
  [ -n "$E1" ] || fail 'criação de E1 sem redirecionamento para /org/events/<id>' || return 1
  page - / | grep -q "data-event-id=\"$E1\"" && { fail 'rascunho E1 aparece na vitrine'; return 1; }
  [ -z "$(api_event "$E1")" ] || fail 'rascunho E1 aparece na listagem da API'
}

p3() {
  local name="Fluxo passado $RUN" res
  res=$(event_form A /org/events/new "$name" "$YESTERDAY" 2 100,00)
  [ "${res%% *}" = 422 ] || fail "evento com data de ontem: status ${res%% *}, esperado 422" || return 1
  page A /org/events | grep -qF "$name" && { fail 'evento com data de ontem foi criado'; return 1; }
  return 0
}

p4() {
  local res obj
  res=$(publish A "$E1"); [ "$res" = 303 ] || [ "$res" = 302 ] || fail "publicar E1: $res" || return 1
  page - / | grep -q "data-event-id=\"$E1\"" || fail 'E1 publicado não aparece na vitrine' || return 1
  obj=$(api_event "$E1")
  expect_eq "$(echo "$obj" | field availableSeats)" 2 'availableSeats de E1' || return 1
  expect_eq "$(echo "$obj" | field priceCents)" 10000 'priceCents de E1'
}

p5() {
  local email="fluxo.p5.$RUN@example.com" res line t0
  res=$(curl -s -o /dev/null -w '%{http_code}' -c "$J/N" -b "$J/N" -X POST "$WEB/signup" --data-urlencode "name=Participante Fluxo" \
    --data-urlencode "email=$email" --data-urlencode "password=$PASSWORD")
  [ "$res" = 303 ] || fail "cadastro do participante: $res" || return 1
  t0=$(now_ms)
  res=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -b "$J/N" -X POST "$WEB/events/$E1/purchase" --data-urlencode 'cardNumber=4000000000000001')
  expect_eq "$res" "303 $WEB/me/tickets" 'compra web de E1' || return 1
  line=$(my_ticket N "$E1_NAME")
  [ "${line#* }" = pendente ] || fail "logo após a compra: '$line', esperado pendente" || return 1
  C1=${line%% *}; need 'código C1' "$C1" || return 1
  while [ $(( $(now_ms) - t0 )) -le 5000 ]; do line=$(my_ticket N "$E1_NAME"); [ "${line#* }" = confirmado ] && break; sleep 0.2; done
  expect_eq "$line" "$C1 confirmado" "Meus ingressos em até 5 s ($(( $(now_ms) - t0 )) ms)"
}

p6() {
  local res
  res=$(api_buy "$E1" "t2.$RUN@example.com" 4000000000000004); T6_INI=$(date +%s)
  [ "${res##* }" = 202 ] || fail "compra T2: $res" || return 1
  expect_eq "$(echo "$res" | field status)" pending 'status de T2' || return 1
  T2=$(echo "$res" | field ticketId); C2=$(echo "$res" | field code)
  need 'ticketId T2' "$T2" && need 'código C2' "$C2" || return 1
  expect_eq "$(api_event "$E1" | field availableSeats)" 0 'availableSeats de E1 após T2'
}

p7() {
  local res
  res=$(api_buy "$E1" "t7.$RUN@example.com" 4000000000000001)
  [ $(( $(date +%s) - T6_INI )) -lt 30 ] || fail 'passo 7 executado depois de 30 s do passo 6' || return 1
  expect_eq "$res" '{"error":"sold_out"} 409' 'compra sem vaga pela API' || return 1
  page N "/events/$E1" | grep -q '<p data-soldout>Ingressos esgotados</p>' || fail 'vitrine sem "Ingressos esgotados" para o participante'
}

p8() {
  local res
  sleep_until $((T6_INI + 45))
  expect_eq "$(ticket_status "$T2")" declined 'status de T2 após 45 s' || return 1
  expect_eq "$(api_event "$E1" | field availableSeats)" 1 'availableSeats de E1 após a recusa' || return 1
  local t0; t0=$(now_ms)
  res=$(api_buy "$E1" "t3.$RUN@example.com" 4000000000000001)
  [ "${res##* }" = 202 ] || fail "compra T3: $res" || return 1
  wait_status "$(echo "$res" | field ticketId)" confirmed 5 "$t0" || fail 'T3 não ficou confirmed em 5 s'
}

p9() {
  local res
  res=$(event_form A "/org/events/$E1/edit" "$E1_NAME" "$NEXT_MONTH" 1 100,00)
  [ "${res%% *}" = 409 ] || [ "${res%% *}" = 422 ] || fail "reduzir lotação para 1: status ${res%% *}" || return 1
  grep -q 'data-error' "$J/form.html" || fail 'redução de lotação sem data-error' || return 1
  res=$(event_form A "/org/events/$E1/edit" "$E1_NAME" "$NEXT_MONTH" 3 150,00)
  [ "${res%% *}" = 303 ] || fail "preço 150 e lotação 3: status ${res%% *}" || return 1
  res=$(api_buy "$E1" "t4.$RUN@example.com" 4000000000000001)
  [ "${res##* }" = 202 ] || fail "compra T4: $res" || return 1
  wait_status "$(echo "$res" | field ticketId)" confirmed 6 || fail 'T4 não ficou confirmed' || return 1
  expect_eq "$(panel A "$E1")" 'available=0 checkins=0 confirmed=3 pending=0 refunded=0 revenue=R$ 350,00' 'painel de E1'
}

p10() {
  expect_eq "$(checkin A "$E1" "$C1")" 'Entrada liberada' 'check-in C1' || return 1
  expect_eq "$(checkin A "$E1" "$C1")" 'Ingresso já utilizado' 'check-in C1 de novo' || return 1
  expect_eq "$(checkin A "$E1" "$C2")" 'Ingresso não confirmado' 'check-in C2' || return 1
  expect_eq "$(checkin A "$E1" ZZZZZZZZ)" 'Ingresso inválido para este evento' 'check-in ZZZZZZZZ' || return 1
  panel A "$E1" | grep -q 'checkins=1' || fail 'painel de E1 sem Check-ins 1'
}

no_e1_data() { # <jar>
  local body; body=$(page "$1" "/org/events/$E1")
  echo "$body" | grep -qF "$E1_NAME" && { fail "jar $1 vê o nome de E1"; return 1; }
  echo "$body" | grep -q 'data-stat=' && { fail "jar $1 vê o painel de E1"; return 1; }
  echo "$body" | grep -qE "$C1|$C2" && { fail "jar $1 vê códigos de ingressos de E1"; return 1; }
  return 0
}

p11() {
  local e2_name="Fluxo E2 $RUN" e2 res c3
  page B /org/events | grep -q "$E1" && { fail 'lista de B mostra E1'; return 1; }
  no_e1_data B || return 1
  e2=$(create_event B "$e2_name" 1 20,00); [ -n "$e2" ] || fail 'criação de E2 por B' || return 1
  res=$(publish B "$e2"); [ "$res" = 303 ] || fail "publicar E2: $res" || return 1
  e2=$(api_list | tr '{' '\n' | grep -F "\"name\":\"$e2_name\"" | field id)
  [ -n "$e2" ] || fail 'E2 não encontrado na listagem da API' || return 1
  res=$(api_buy "$e2" "c3.$RUN@example.com" 4000000000000001); c3=$(echo "$res" | field code)
  [ "${res##* }" = 202 ] || fail "compra C3: $res" || return 1
  need 'código C3' "$c3" || return 1
  no_e1_data P || return 1
  no_e1_data - || return 1
  expect_eq "$(checkin A "$E1" "$c3")" 'Ingresso inválido para este evento' 'check-in C3 em E1'
}

p12() {
  local res t6
  E3=$(create_event A "Fluxo E3 $RUN" 5 50,00); [ -n "$E3" ] || fail 'criação de E3' || return 1
  res=$(publish A "$E3"); [ "$res" = 303 ] || fail "publicar E3: $res" || return 1
  res=$(api_buy "$E3" "t5.$RUN@example.com" 4000000000000003); T5_INI=$(date +%s); T5=$(echo "$res" | field ticketId)
  [ "${res##* }" = 202 ] || fail "compra T5: $res" || return 1
  res=$(api_buy "$E3" "t6.$RUN@example.com" 4000000000000001); T6=$(echo "$res" | field ticketId); C6=$(echo "$res" | field code)
  [ "${res##* }" = 202 ] || fail "compra T6: $res" || return 1
  need 'código C6' "$C6" || return 1
  wait_status "$T6" confirmed 6 || fail 'T6 não ficou confirmed' || return 1
  page A "/org/events/$E3" | grep -q "action=\"/org/events/$E3/edit\"" || fail 'gestão de E3 publicado sem formulário de edição' || return 1
  CANCEL_MS=$(now_ms)
  res=$(curl -s -o /dev/null -w '%{http_code}' -b "$J/A" -X POST "$WEB/org/events/$E3/cancel")
  [ $(( $(date +%s) - T5_INI )) -lt 30 ] || fail 'cancelamento depois de 30 s da compra de T5' || return 1
  expect_eq "$res" 303 'cancelar E3'
}

p13() {
  page - / | grep -q "data-event-id=\"$E3\"" && { fail 'E3 cancelado na vitrine'; return 1; }
  [ -z "$(api_event "$E3")" ] || fail 'E3 cancelado na listagem da API' || return 1
  expect_eq "$(api_buy "$E3" "pos.$RUN@example.com" 4000000000000001)" '{"error":"event_not_available"} 404' 'compra de E3 cancelado' || return 1
  wait_status "$T6" refunded 10 "$CANCEL_MS" || fail "T6 não ficou refunded em 10 s ($(ticket_status "$T6"))" || return 1
  wait_status "$T5" cancelled 10 "$CANCEL_MS" || fail "T5 não ficou cancelled em 10 s ($(ticket_status "$T5"))" || return 1
  local body res; body=$(page A "/org/events/$E3")
  echo "$body" | grep -q 'data-event-cancelled' || fail 'gestão de E3 sem o aviso de cancelado' || return 1
  echo "$body" | grep -q "action=\"/org/events/$E3/edit\"" && { fail 'página de gestão de E3 ainda permite editar'; return 1; }
  res=$(event_form A "/org/events/$E3/edit" "Outro $RUN" "$NEXT_MONTH" 10 99,00)
  [ "${res%% *}" = 409 ] || fail "edição de E3 cancelado: status ${res%% *}, esperado 409"
}

p14() {
  sleep_until $((T5_INI + 45))
  expect_eq "$(ticket_status "$T5")" cancelled 'T5 após 45 s' || return 1
  expect_eq "$(checkin A "$E3" "$C6")" 'Evento cancelado' 'check-in C6 em E3' || return 1
  expect_eq "$(panel A "$E3")" 'available=0 checkins=0 confirmed=0 pending=0 refunded=1 revenue=R$ 0,00' 'painel de E3'
}

burst() { # <nome>
  local id res out t0
  id=$(create_event A "$1 $RUN" 5 10,00); [ -n "$id" ] || fail "criação de $1" || return 1
  res=$(publish A "$id"); [ "$res" = 303 ] || fail "publicar $1: $res" || return 1
  out=$(seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
    -X POST "$API/api/partner/events/$id/purchases" \
    -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
    -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c | sed 's/^ *//' | paste -sd',' -)
  expect_eq "$out" '5 202,25 409' "rajada de $1" || return 1
  t0=$(date +%s)
  until panel A "$id" | grep -q 'available=0 checkins=0 confirmed=5'; do
    [ $(( $(date +%s) - t0 )) -ge 10 ] && { fail "painel de $1 sem Confirmados 5 em 10 s: $(panel A "$id")"; return 1; }
    sleep 0.5
  done
}

p15() { burst 'Fluxo E4' && burst 'Fluxo E5'; }

p16() {
  local route key res body
  for route in 'GET /api/partner/events' "POST /api/partner/events/$E1/purchases" 'GET /api/partner/tickets/tkt_inexist'; do
    for key in none wrong; do
      body=''; [ "${route%% *}" = POST ] && body='{"buyerEmail":"x@example.com","cardNumber":"4000000000000001"}'
      if [ "$key" = none ]; then
        res=$(curl -s -w ' %{http_code}' -X "${route%% *}" "$API${route#* }" -H 'Content-Type: application/json' ${body:+-d "$body"})
      else
        res=$(curl -s -w ' %{http_code}' -X "${route%% *}" "$API${route#* }" -H 'X-Api-Key: chave-errada' -H 'Content-Type: application/json' ${body:+-d "$body"})
      fi
      expect_eq "$res" '{"error":"unauthorized"} 401' "$route com chave $key" || return 1
    done
  done
  expect_eq "$(api_buy "$E1" "x.$RUN@example.com" 123)" '{"error":"invalid_request"} 422' 'cartão 123' || return 1
  expect_eq "$(curl -s -w ' %{http_code}' -H "X-Api-Key: $KEY" "$API/api/partner/tickets/tkt_inexist")" '{"error":"ticket_not_found"} 404' 'ticket inexistente'
}

p17() {
  local containers
  npm run gates >"$J/gates.log" 2>&1 || fail "npm run gates falhou (ver $J/gates.log)" || return 1
  npm run down >"$J/down.log" 2>&1 || fail 'npm run down falhou' || return 1
  curl -s -o /dev/null --max-time 3 "$WEB/" && { fail 'a porta do produto ainda responde depois do down'; return 1; }
  containers=$(docker ps -q --filter label=com.docker.compose.project=catraca | wc -l | tr -d ' ')
  expect_eq "$containers" 0 'containers do projeto depois do down' || return 1
  npm run up >"$J/up2.log" 2>&1 || fail 'segunda subida falhou' || return 1
  expect_eq "$(login A2 org.a@catraca.dev)" 303 'login da seed depois de subir de novo'
}

echo "Fluxo do avaliador contra $WEB (RUN=$RUN, temporários em $J)"
step 1 p1
step 2 p2
step 3 p3
step 4 p4
step 5 p5
step 6 p6
step 7 p7
step 8 p8
step 9 p9
step 10 p10
step 11 p11
step 12 p12
step 13 p13
step 14 p14
step 15 p15
step 16 p16
SKIPPED=0
if [ "${SKIP_17:-0}" = 1 ]; then echo 'PASSO 17: PULADO (SKIP_17=1)'; SKIPPED=1; else step 17 p17; fi
echo "RESUMO: $FAILED passo(s) com falha, $SKIPPED pulado(s)"
[ "$FAILED" -eq 0 ] || exit 1
[ "$SKIPPED" -eq 0 ] || exit 2
