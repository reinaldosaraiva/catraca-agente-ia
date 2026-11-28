# F06 - Check-in e painel: contrato

> Acordo entre implementador e avaliador independente (D11). O avaliador recebe só este arquivo, o commit e o
> acesso ao host. Critérios: `docs/prd.md` F06-C01..C04 e X05, X09, X13, X19. Relatório em
> `features/F06-checkin-painel/reports/YYYY-MM-DDTHHMM-<commit7>.md`, com veredito `APROVADO | REPROVADO` por
> item e no total.

## Pré-requisitos de ambiente

1. Host Linux com Docker (docker CLI e compose v2), `git`, `curl`, `bash`, `grep`, `sed`, `date` GNU, acessado
   por ssh. Navegador não é necessário. `npm` (Node.js LTS) disponível para `npm run up` e `npm run gates`.
2. Checkout do commit avaliado, numa pasta vazia, e todos os comandos rodam na raiz desse checkout:

   ```bash
   git clone https://github.com/reinaldosaraiva/catraca-agente-ia.git catraca-f06 && cd catraca-f06
   git checkout <COMMIT_AVALIADO>
   npm run up
   ```

   O commit avaliado precisa conter F01, F02, F03 e F05 já mergeados (a F06 usa a API de parceiros para comprar).
   Se `GET /api/partner/events` com a chave responder 404, o avaliador registra pré-requisito ausente e não
   avalia os itens.
3. Endereços e chave: `WEB=http://localhost:3000`, `API=http://localhost:3000`, `KEY=catraca-partner-key-2026`.
4. Seed: organizador A `org.a@catraca.dev`, organizador B `org.b@catraca.dev`, participante
   `participante@catraca.dev`, todos com senha `catraca123`.
5. Interação: `curl` com cookie jar (`-c`/`-b`), formulários `application/x-www-form-urlencoded` com os campos de
   D13, valores lidos pelos marcadores `data-stat`, `data-checkin-result`, `data-error`, `data-event-id`.
   Compras pela API de parceiros com os cartões do brief (0001 aprovado em 2 a 5 s, 0003 aprovado em 30 a 40 s,
   0004 recusado em 30 a 40 s).
6. Preparação do shell (colar uma vez, na mesma sessão `bash` usada para todos os itens):

   ```bash
   export WEB=http://localhost:3000 API=http://localhost:3000 KEY=catraca-partner-key-2026
   export J=$(mktemp -d) RUN=$(date +%s)
   DIA=$(date -d '+30 days' +%Y-%m-%d)
   login() { curl -s -o /dev/null -w '%{http_code}\n' -c "$J/$1" -b "$J/$1" -X POST "$WEB/login" --data-urlencode "email=$2" --data-urlencode "password=catraca123"; }
   novo_evento() { curl -s -o /dev/null -w '%{redirect_url}\n' -b "$J/$1" -X POST "$WEB/org/events/new" --data-urlencode "name=$2" --data-urlencode "startsAt=${DIA}T21:00" --data-urlencode "venue=Bar do Teste" --data-urlencode "capacity=$3" --data-urlencode "price=$4" | sed -E 's#.*/org/events/([^/?]+).*#\1#'; }
   publicar() { curl -s -o /dev/null -w '%{http_code}\n' -b "$J/$1" -X POST "$WEB/org/events/$2/publish"; }
   editar() { curl -s -w '\nHTTP %{http_code}\n' -b "$J/$1" -X POST "$WEB/org/events/$2/edit" --data-urlencode "name=$3" --data-urlencode "startsAt=${DIA}T21:00" --data-urlencode "venue=Bar do Teste" --data-urlencode "capacity=$4" --data-urlencode "price=$5" | grep -oE 'data-error[^>]*>[^<]*|^HTTP [0-9]+$'; }
   comprar() { curl -s -X POST "$API/api/partner/events/$1/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d "{\"buyerEmail\":\"$2\",\"cardNumber\":\"$3\"}"; }
   campo() { grep -o "\"$1\":[^,}]*" | head -1 | cut -d: -f2- | tr -d '"'; }
   ingresso() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/tickets/$1"; }
   vagas() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events" | grep -o "\"id\":\"$1\"[^}]*" | campo availableSeats; }
   painel() { curl -s -b "$J/$1" "$WEB/org/events/$2" | grep -oE 'data-stat="[a-z]+">[^<]*' | sed -E 's/data-stat="([a-z]+)">/\1=/' | LC_ALL=C sort | paste -sd' '; }
   checkin() { curl -s -b "$J/$1" -X POST "$WEB/org/events/$2/checkin" --data-urlencode "code=$3" | grep -o 'data-checkin-result>[^<]*' | sed 's/^data-checkin-result>//'; }
   espera() { for i in $(seq "$3"); do [ "$(ingresso "$1" | campo status)" = "$2" ] && { echo ok; return; }; sleep 1; done; echo "timeout: $(ingresso "$1" | campo status)"; }
   ate() { s=$(( $1 - $(date +%s) )); [ "$s" -gt 0 ] && sleep "$s"; true; }
   sql() { docker compose -p catraca exec -T db psql -U catraca -tAc "$1"; }
   login A org.a@catraca.dev; login B org.b@catraca.dev; login P participante@catraca.dev
   ```

   Resultado esperado da preparação: três linhas `302` ou `303` (login aceito). Em macOS, trocar `date -d '+30 days'`
   por `date -v+30d`.

Os itens rodam em ordem, na mesma sessão, porque compartilham variáveis (`E1`, `T1`, `C1` e outras). Os itens
I01 a I08 reproduzem os passos 9 e 10 do Fluxo do avaliador; a única adaptação é que C1 é comprado pela API
(o canal web é coberto pela F04 e pelo fluxo final na `main`).

## Itens verificáveis

| ID | Item | Como verificar | Resultado esperado |
|----|------|----------------|--------------------|
| F06-I01 | Painel conta compras pendentes logo após a compra (passos 5 e 6) | `E1=$(novo_evento A "F06 E1 $RUN" 2 100,00); publicar A "$E1"; R1=$(comprar "$E1" "c1-$RUN@example.com" 4000000000000001); T1=$(echo "$R1" \| campo ticketId); C1=$(echo "$R1" \| campo code); R2=$(comprar "$E1" "t2-$RUN@example.com" 4000000000000004); T2_INI=$(date +%s); T2=$(echo "$R2" \| campo ticketId); C2=$(echo "$R2" \| campo code); echo "E1=$E1 C1=$C1 C2=$C2"; painel A "$E1"` (colar como um bloco) | `E1`, `C1`, `C2` não vazios; `publicar` imprime 302 ou 303; última linha exatamente `available=0 checkins=0 confirmed=0 pending=2 refunded=0 revenue=R$ 0,00` |
| F06-I02 | Ingresso pendente no check-in (R10 item 3) | `checkin A "$E1" "$C2"` | `Ingresso não confirmado` |
| F06-I03 | Painel após confirmação e recusa (passo 8) | `ate $((T2_INI + 45)); ingresso "$T1" \| campo status; ingresso "$T2" \| campo status; vagas "$E1"; painel A "$E1"` | linhas `confirmed`, `declined`, `1` e `available=1 checkins=0 confirmed=1 pending=0 refunded=0 revenue=R$ 100,00` |
| F06-I04 | Terceira compra confirma (passo 8, T3) | `R3=$(comprar "$E1" "t3-$RUN@example.com" 4000000000000001); T3=$(echo "$R3" \| campo ticketId); espera "$T3" confirmed 6` | `ok` |
| F06-I05 | Redução de lotação abaixo das ocupadas é rejeitada (passo 9) | `editar A "$E1" "F06 E1 $RUN" 1 100,00; sql "select capacity \|\| '\|' \|\| price_cents from events where id = '$E1'"` | saída contém uma linha iniciada por `data-error`; última linha `2\|10000` |
| F06-I06 | Preço 150 e lotação 3 aceitos; receita com preço vigente (passo 9) | `editar A "$E1" "F06 E1 $RUN" 3 150,00; sql "select capacity \|\| '\|' \|\| price_cents from events where id = '$E1'"; R4=$(comprar "$E1" "t4-$RUN@example.com" 4000000000000001); T4=$(echo "$R4" \| campo ticketId); C4=$(echo "$R4" \| campo code); espera "$T4" confirmed 6; painel A "$E1"` | nenhuma linha iniciada por `data-error`; `3\|15000`; `ok`; última linha exatamente `available=0 checkins=0 confirmed=3 pending=0 refunded=0 revenue=R$ 350,00` |
| F06-I07 | Mensagens do passo 10 | `checkin A "$E1" "$C1"; checkin A "$E1" "$C1"; checkin A "$E1" "$C2"; checkin A "$E1" ZZZZZZZZ` | quatro linhas, nesta ordem: `Entrada liberada`, `Ingresso já utilizado`, `Ingresso não confirmado`, `Ingresso inválido para este evento` |
| F06-I08 | Painel após check-in; check-in não muda status (passo 10) | `painel A "$E1"; ingresso "$T1" \| campo status; ingresso "$T1" \| campo checkedIn` | `available=0 checkins=1 confirmed=3 pending=0 refunded=0 revenue=R$ 350,00`, depois `confirmed`, depois `true` |
| F06-I09 | Painel bate com o estado dos ingressos no banco | `sql "select count(*) filter (where status='confirmed') \|\| '\|' \|\| count(*) filter (where status='pending') \|\| '\|' \|\| count(*) filter (where status='confirmed' and checked_in_at is not null) \|\| '\|' \|\| coalesce(sum(price_cents) filter (where status='confirmed'),0) \|\| '\|' \|\| count(*) filter (where status='refunded') from tickets where event_id = '$E1'"` | `3\|0\|1\|35000\|0` (mesmos números de I08) |
| F06-I10 | Painel lê só de `event_stats` (via `EventStats` da F01) | `grep -rniE 'count\(\|sum\(\|from +tickets' src/panel/ \| wc -l; grep -rnE 'EventStats\|event_stats' src/panel/ \| wc -l` | primeira linha `0`; segunda linha maior ou igual a `1` |
| F06-I11 | Pendente vira liberado após confirmar; código normalizado (trim e maiúsculas) | `E6=$(novo_evento A "F06 E6 $RUN" 5 20,00); publicar A "$E6"; R7=$(comprar "$E6" "t7-$RUN@example.com" 4000000000000001); T7=$(echo "$R7" \| campo ticketId); C7=$(echo "$R7" \| campo code); checkin A "$E6" "$C7"; espera "$T7" confirmed 6; checkin A "$E6" "  $(echo "$C7" \| tr 'A-Z' 'a-z')  "; checkin A "$E6" "$C7"` (colar como um bloco) | linhas `302` ou `303`, `Ingresso não confirmado`, `ok`, `Entrada liberada`, `Ingresso já utilizado` |
| F06-I12 | Código de outro evento é inválido (passo 11, C3 de B e código de outro evento de A) | `E2=$(novo_evento B "F06 E2 $RUN" 1 20,00); publicar B "$E2"; C3=$(comprar "$E2" "c3-$RUN@example.com" 4000000000000001 \| campo code); checkin A "$E1" "$C3"; checkin A "$E1" "$C7"` | `302` ou `303`; depois duas linhas `Ingresso inválido para este evento` |
| F06-I13 | Check-in atômico: 10 POSTs simultâneos do mesmo código, 3 rodadas | `for r in 1 2 3; do R=$(comprar "$E6" "ci$r-$RUN@example.com" 4000000000000001); T=$(echo "$R" \| campo ticketId); C=$(echo "$R" \| campo code); espera "$T" confirmed 6 >/dev/null; rm -f "$J"/ci*.html; seq 10 \| xargs -P 10 -I{} curl -s -o "$J/ci{}.html" -b "$J/A" -X POST "$WEB/org/events/$E6/checkin" --data-urlencode "code=$C"; echo "rodada $r"; cat "$J"/ci*.html \| grep -o 'data-checkin-result>[^<]*' \| sed 's/^data-checkin-result>//' \| sort \| uniq -c; done` | em cada uma das 3 rodadas, exatamente duas linhas de contagem: `1 Entrada liberada` e `9 Ingresso já utilizado` |
| F06-I14 | Ordem de R10 com evento cancelado (status alterado direto no banco, pois a F07 ainda não existe) | `E7=$(novo_evento A "F06 E7 $RUN" 5 20,00); publicar A "$E7"; Ra=$(comprar "$E7" "a-$RUN@example.com" 4000000000000001); Rb=$(comprar "$E7" "b-$RUN@example.com" 4000000000000001); Rc=$(comprar "$E7" "c-$RUN@example.com" 4000000000000003); Ca=$(echo "$Ra" \| campo code); Cb=$(echo "$Rb" \| campo code); Cc=$(echo "$Rc" \| campo code); espera "$(echo "$Ra" \| campo ticketId)" confirmed 6; espera "$(echo "$Rb" \| campo ticketId)" confirmed 6; checkin A "$E7" "$Ca"; sql "update events set status = 'cancelled' where id = '$E7'"; checkin A "$E7" ZZZZZZZZ; checkin A "$E7" "$C1"; checkin A "$E7" "$Ca"; checkin A "$E7" "$Cb"; checkin A "$E7" "$Cc"; curl -s -b "$J/A" "$WEB/org/events/$E7" \| grep -c "action=\"/org/events/$E7/checkin\""` (colar como um bloco) | `302` ou `303`; `ok`; `ok`; `Entrada liberada`; `UPDATE 1`; `Ingresso inválido para este evento`; `Ingresso inválido para este evento`; `Evento cancelado`; `Evento cancelado`; `Evento cancelado`; `1` |
| F06-I15 | Organizador B não vê E1 nem pela lista nem pelo endereço direto (passo 11) | `curl -s -o "$J/b.html" -w '%{http_code}\n' -b "$J/B" "$WEB/org/events/$E1"; grep -cE "F06 E1 $RUN\|data-stat\|data-checkin\|$C1\|$C2" "$J/b.html"; curl -s -b "$J/B" "$WEB/org/events" \| grep -c "data-event-id=\"$E1\""` | `404`, `0`, `0` |
| F06-I16 | Check-in de B no evento de A responde 404 e não altera nada | `curl -s -o "$J/bp.html" -w '%{http_code}\n' -b "$J/B" -X POST "$WEB/org/events/$E1/checkin" --data-urlencode "code=$C4"; grep -cE "data-checkin-result\|data-stat\|F06 E1 $RUN" "$J/bp.html"; ingresso "$T4" \| campo checkedIn; painel A "$E1"` | `404`, `0`, `false`, `available=0 checkins=1 confirmed=3 pending=0 refunded=0 revenue=R$ 350,00` |
| F06-I17 | Participante e visitante não acessam painel nem check-in (passo 11) | `curl -s -o "$J/p.html" -w '%{http_code}\n' -b "$J/P" "$WEB/org/events/$E1"; grep -cE "F06 E1 $RUN\|data-stat" "$J/p.html"; curl -s -o /dev/null -w '%{http_code}\n' -b "$J/P" -X POST "$WEB/org/events/$E1/checkin" --data-urlencode "code=$C4"; curl -s -o "$J/v.html" -w '%{http_code} %{redirect_url}\n' "$WEB/org/events/$E1"; grep -cE "F06 E1 $RUN\|data-stat" "$J/v.html"; curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' -X POST "$WEB/org/events/$E1/checkin" --data-urlencode "code=$C4"; ingresso "$T4" \| campo checkedIn` | `403`, `0`, `403`, `302` ou `303` com URL terminada em `/login`, `0`, `302` ou `303` com URL terminada em `/login`, `false` |
| F06-I18 | Página de gestão do dono tem as duas seções e os seis números | `curl -s -b "$J/A" "$WEB/org/events/$E1" \| grep -oE 'data-section="(checkin\|panel)"\|name="code"\|data-stat="[a-z]+"' \| LC_ALL=C sort -u \| paste -sd' '` | exatamente `data-section="checkin" data-section="panel" data-stat="available" data-stat="checkins" data-stat="confirmed" data-stat="pending" data-stat="refunded" data-stat="revenue" name="code"` |
| F06-I19 | Gates passam com os testes da F06 | `npm run gates 2>&1 \| tee "$J/gates.log"; echo "exit=${PIPESTATUS[0]}"; grep -oE 'tests/f06/[a-z-]+\.test\.ts' "$J/gates.log" \| sort -u` | `exit=0` e os cinco arquivos `tests/f06/checkin-concurrency.test.ts`, `tests/f06/checkin.test.ts`, `tests/f06/format.test.ts`, `tests/f06/panel.test.ts`, `tests/f06/routes.test.ts` |
| F06-I20 | Passo 15: rajada de 30 compras em evento novo de lotação 5 dá 5x202 e 25x409 e, em até 10 s, o painel mostra Confirmados 5 e Vagas disponíveis 0; repetido em E5 | `E4=$(novo_evento A "F06 E4 $RUN" 5 10,00); publicar A "$E4"; echo "$E4"`, depois colar o bloco **Rajada E4**, depois `T0=$(date +%s); until painel A "$E4" \| grep -q 'available=0 checkins=0 confirmed=5' \|\| [ $(( $(date +%s) - T0 )) -ge 10 ]; do sleep 1; done; echo "decorrido=$(( $(date +%s) - T0 ))"; painel A "$E4"`; em seguida o mesmo com `E5=$(novo_evento A "F06 E5 $RUN" 5 10,00); publicar A "$E5"; echo "$E5"`, o bloco **Rajada E5** e a espera com `$E5` no lugar de `$E4` | Para E4 e depois para E5: `302` ou `303`; linha começando com `evt_`; saída da rajada com exatamente duas linhas, `5 202` e `25 409` (contagem antes do código, espaços à esquerda ignorados); `decorrido=N` com N menor ou igual a 10; última linha exatamente `available=0 checkins=0 confirmed=5 pending=0 refunded=0 revenue=R$ 50,00` |

Notas para o avaliador: na tabela, `\|` é o caractere `|` escapado pelo Markdown; ao copiar, use `|`. Em I01, I11
e I14 os comandos precisam rodar em sequência imediata, porque a primeira checagem acontece antes da resposta
mais rápida do gateway (2 s). Em F06-I20 a rajada é o comando literal do passo 15 do brief; a espera começa
logo depois da rajada.

Bloco **Rajada E4** (comando literal do passo 15):

```bash
seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
  -X POST "$API/api/partner/events/$E4/purchases" \
  -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c
```

Bloco **Rajada E5** (o mesmo comando, no evento novo E5):

```bash
seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
  -X POST "$API/api/partner/events/$E5/purchases" \
  -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c
```

## Mapeamento critério -> itens

| Critério | Itens |
|----------|-------|
| F06-C01 (mensagens e ordem de R10) | F06-I02, F06-I07, F06-I11, F06-I12, F06-I13, F06-I14 |
| F06-C02 (check-in marca `checkedIn` sem mudar status) | F06-I08, F06-I09 |
| F06-C03 (painel a partir de `event_stats`) | F06-I01, F06-I03, F06-I06, F06-I08, F06-I09, F06-I10, F06-I18, F06-I20 |
| F06-C04 (check-in e painel só para o dono, R13) | F06-I15, F06-I16, F06-I17 |
| X05 (painel bate com `event_stats` após compras, recusas e check-ins) | F06-I01, F06-I03, F06-I06, F06-I08, F06-I09, F06-I10 |
| X09 (check-in e painel na página de gestão da F02, só para o dono) | F06-I15, F06-I16, F06-I17, F06-I18 |
| X13 (pendente da F03 dá não confirmado; confirmado dá liberado) | F06-I02, F06-I11 |
| X19 (troca de preço na F02 afeta só compras novas na receita) | F06-I06, F06-I09 |
| Passo 15 do brief (painel de E4 e E5 com Confirmados 5 e Vagas disponíveis 0 em até 10 s após a rajada; R05, R07, R12) | F06-I20 |

## Fora do contrato

- Cancelamento real de evento e cascata de status (F07); aqui o cancelamento é simulado por SQL só para provar a
  ordem de R10.
- Compra pela vitrine e "Meus ingressos" (F04); o C1 do passo 5 é comprado pela API neste contrato.
- Contrato fixo da API de parceiros (F05), além do uso como ferramenta de compra e consulta.
- Criação, validação de datas e publicação de eventos (F02), além do necessário para montar os cenários.
- Repetição da rajada em 10 rodadas e prova de lotação sob concorrência pelo banco (F03, F05). Aqui a rajada do
  passo 15 roda só em E4 e E5, para provar o painel (F06-I20).
- Aparência visual da página de gestão.
