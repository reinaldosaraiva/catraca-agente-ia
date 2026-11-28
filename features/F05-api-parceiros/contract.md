# F05 - API de parceiros: contrato

> Acordo entre implementador e avaliador independente (D11). O avaliador recebe só este arquivo, o commit e o
> acesso ao host de avaliação. Cada item tem comando copiável e resultado binário. Critérios em
> `docs/prd.md` §6 (F05-C01..C06) e §7 (X04, X08, X12, atribuídos a este contrato pela §9). O contrato fixo da
> API está na seção "API de parceiros (contrato fixo)" de `docs/brief.md`.

## Pré-requisitos de ambiente

1. Host Linux com Docker (docker CLI e compose v2), Git, `bash`, `curl`, GNU `date`, `grep`, `sed`, `xargs`,
   `sort`, `uniq`. O avaliador acessa o host por `ssh`; não há navegador obrigatório: tudo é verificado com
   `curl`; para criar e publicar eventos de teste usa cookie jar (`-c`/`-b`) e formulários
   `application/x-www-form-urlencoded` nas rotas do organizador de D10 (`POST /org/events/new` com `name`,
   `startsAt`, `venue`, `capacity`, `price`; `POST /org/events/:id/publish`), lendo `data-event-id` (D13).
2. Checkout do commit avaliado em pasta limpa e, na raiz dele, `npm run up` (equivale a
   `docker compose -p catraca up -d --build --wait`, D2). Todos os comandos abaixo rodam **na raiz do
   checkout, na mesma sessão de `bash`, na ordem dos itens** (itens posteriores usam variáveis dos anteriores).
   Os itens F05-I10 a F05-I12 dependem de tempo: rodar em sequência, sem pausa entre eles.
3. O item F05-I14 (consulta de ingresso vendido na vitrine) precisa da F04 no commit avaliado. Confirmação:
   `curl -s -o /dev/null -w '%{http_code}\n' -X POST http://localhost:3000/events/evt_inexistente/purchase`
   imprime `302` ou `303` (visitante levado ao login pela F04; sem a F04 a rota não existe e a resposta é `404`).
   Se a F04 não estiver presente, a avaliação deve ser feita na `main` depois do merge de F04 e F05.
4. Credenciais da seed (D4): organizador A `org.a@catraca.dev`, organizador B `org.b@catraca.dev`,
   participante `participante@catraca.dev`, senha `catraca123` para os três. Chave de parceiro
   `catraca-partner-key-2026`.
5. Variáveis e funções auxiliares (colar uma vez no início da sessão):

```bash
export WEB=http://localhost:3000 API=http://localhost:3000 KEY=catraca-partner-key-2026
export W=$(mktemp -d) S=$(date +%s) DATA=$(date -d '+30 days' +%Y-%m-%dT20:00)

# login <jar> <email>: abre sessão gravando o cookie em $W/<jar>; imprime o status do POST
login() { curl -s -c "$W/$1" -b "$W/$1" -o /dev/null -w '%{http_code}\n' -X POST "$WEB/login" \
  --data-urlencode "email=$2" --data-urlencode "password=catraca123"; }

# evento <jar-org> <nome> <lotacao> <preco>: cria rascunho com data daqui a 30 dias e imprime o id
evento() { curl -s -b "$W/$1" -o /dev/null -X POST "$WEB/org/events/new" --data-urlencode "name=$2" \
    --data-urlencode "startsAt=$DATA" --data-urlencode "venue=Bar do Teste" \
    --data-urlencode "capacity=$3" --data-urlencode "price=$4"
  curl -s -b "$W/$1" "$WEB/org/events" | tr '\n' ' ' | sed 's/<li /\n<li /g' | grep -F "$2" \
    | grep -o 'evt_[A-Za-z0-9]*' | head -1; }

# publicar <jar-org> <id>: imprime o status do POST
publicar() { curl -s -b "$W/$1" -o /dev/null -w '%{http_code}\n' -X POST "$WEB/org/events/$2/publish"; }

# api <metodo> <caminho> [corpo]: chamada com a chave válida; imprime "corpo status"
api() { if [ $# -ge 3 ]; then curl -s -w ' %{http_code}\n' -X "$1" "$API$2" -H "X-Api-Key: $KEY" \
    -H 'Content-Type: application/json' --data-raw "$3"
  else curl -s -w ' %{http_code}\n' -X "$1" "$API$2" -H "X-Api-Key: $KEY"; fi; }

# campo <nome>: extrai o valor de um campo do JSON lido da entrada padrão
campo() { sed -n "s/.*\"$1\":\"\{0,1\}\([^\",}]*\).*/\1/p"; }

# comprar <id> <cartao> [email]: compra pela API; guarda a resposta em R, o ticketId em TID e o code em CODE
comprar() { R=$(api POST "/api/partner/events/$1/purchases" \
    "{\"buyerEmail\":\"${3:-parceiro.$S@example.com}\",\"cardNumber\":\"$2\"}")
  TID=$(printf '%s\n' "$R" | campo ticketId); CODE=$(printf '%s\n' "$R" | campo code); echo "$R"; }

# confere <regex>: imprime 1 se a última resposta guardada em R casa com a regex (ERE), senão 0
confere() { printf '%s\n' "$R" | grep -Ec -- "$1"; }

evento_api() { api GET /api/partner/events | grep -o "{[^}]*\"id\":\"$1\"[^}]*}"; } # objeto do evento
na_lista()   { evento_api "$1" | wc -l; }                                             # 1 se listado
ingresso()   { api GET "/api/partner/tickets/$1"; }

# espera <ticketId> <status> <limite_ms>: consulta até o status ou o limite; imprime "status Nms"
espera() { local t0=$(date +%s%3N) s; while :; do s=$(ingresso "$1" | campo status)
  [ "$s" = "$2" ] && break; [ $(( $(date +%s%3N) - t0 )) -ge "$3" ] && break; sleep 0.2; done
  echo "$s $(( $(date +%s%3N) - t0 ))ms"; }

# sql <comando>: consulta no banco do produto (D14), colunas separadas por espaço
sql() { docker compose -p catraca exec -T db psql -U catraca -tA -F ' ' -c "$1"; }

# tres_rotas [args extras do curl]: chama as três rotas com os argumentos dados
tres_rotas() {
  curl -s -w ' %{http_code}\n' "$@" "$API/api/partner/events"
  curl -s -w ' %{http_code}\n' "$@" -X POST "$API/api/partner/events/evt_inexistente/purchases" \
    -H 'Content-Type: application/json' -d '{"buyerEmail":"a@example.com","cardNumber":"4000000000000001"}'
  curl -s -w ' %{http_code}\n' "$@" "$API/api/partner/tickets/tkt_inexistente"; }
```

6. Comandos da rajada do passo 15 do Fluxo do avaliador, copiados literalmente do brief (usados em F05-I22 e
   F05-I23):

Bloco **Rajada E4**:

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

Nos resultados, `<CÓDIGO>` é uma sequência de 8 caracteres de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (D12) e
`publicar` aceita `200`, `302` ou `303`.

## Itens verificáveis

| ID | Item | Como verificar | Resultado esperado |
|----|------|----------------|--------------------|
| F05-I01 | Sem `X-Api-Key`, as três rotas respondem 401 | `tres_rotas` | Três linhas, cada uma exatamente `{"error":"unauthorized"} 401` |
| F05-I02 | Com chave errada, as três rotas respondem 401 | `tres_rotas -H 'X-Api-Key: chave-errada'` | Três linhas, cada uma exatamente `{"error":"unauthorized"} 401` |
| F05-I03 | Com chave vazia, as três rotas respondem 401 | `tres_rotas -H 'X-Api-Key;'` | Três linhas, cada uma exatamente `{"error":"unauthorized"} 401` |
| F05-I04 | Com a chave válida (nome do cabeçalho em qualquer caixa), as rotas passam da autenticação | `tres_rotas -H "X-Api-Key: $KEY"; tres_rotas -H "x-api-key: $KEY"` | Nos dois grupos de três linhas: linha 1 começa com `[` e termina com ` 200`; linha 2 exatamente `{"error":"event_not_available"} 404`; linha 3 exatamente `{"error":"ticket_not_found"} 404` |
| F05-I05 | 401 vale para qualquer caminho sob `/api/partner` e vem antes do 422; com chave, caminho inexistente dá 404 JSON | `curl -s -w ' %{http_code}\n' "$API/api/partner/nada"; curl -s -w ' %{http_code}\n' -X POST "$API/api/partner/events/evt_inexistente/purchases" -H 'Content-Type: application/json' -d '{malformado'; api GET /api/partner/nada` | `{"error":"unauthorized"} 401`, `{"error":"unauthorized"} 401`, `{"error":"not_found"} 404` |
| F05-I06 | Rascunho não aparece na listagem; a listagem é JSON | `login orgA org.a@catraca.dev; E1=$(evento orgA "F05 Jazz $S" 2 100,00); echo "$E1"; na_lista $E1; curl -s -o /dev/null -w '%{http_code} %{content_type}\n' -H "X-Api-Key: $KEY" "$API/api/partner/events"` | `302` ou `303`; linha começando com `evt_`; `0`; `200 application/json; charset=utf-8` |
| F05-I07 | Publicado aparece com os cinco campos exatos, `startsAt` com `-03:00`, `priceCents` 10000 e `availableSeats` igual à lotação | `publicar orgA $E1; evento_api $E1; echo "{\"id\":\"$E1\",\"name\":\"F05 Jazz $S\",\"startsAt\":\"$DATA:00-03:00\",\"priceCents\":10000,\"availableSeats\":2}"` | Linha 1: código de publicação. Linhas 2 e 3 idênticas |
| F05-I08 | Compra responde 202 com `ticketId` e `code` string e `status` pending | `comprar $E1 4000000000000001 t1@example.com; T1=$TID; confere '^\{"ticketId":"tkt_[A-Za-z0-9]+","code":"[A-Z0-9]{8}","status":"pending"\} 202$'` | Linha 1 termina com ` 202`; linha 2: `1` |
| F05-I09 | Consulta devolve os cinco campos exatos; final 0001 confirma em até 5 s | `espera $T1 confirmed 5000; R=$(ingresso $T1); echo "$R"; confere "^\{\"ticketId\":\"$T1\",\"code\":\"[A-Z0-9]{8}\",\"eventId\":\"$E1\",\"status\":\"confirmed\",\"checkedIn\":false\} 200$"` | Linha 1: `confirmed Nms` com N menor ou igual a 5000; linha 2: o JSON; linha 3: `1` |
| F05-I10 | Passo 6: compra com final 0004 nasce pendente e ocupa vaga | `comprar $E1 4000000000000004 t2@example.com; T2=$TID; C2=$CODE; T0=$(date +%s); evento_api $E1; ingresso $T2` | Linha 1 termina com `"status":"pending"} 202`. Linha 2 termina com `"availableSeats":0}`. Linha 3 termina com `"status":"pending","checkedIn":false} 200` |
| F05-I11 | Passo 7: antes de 30 s, nova compra responde 409 `sold_out`; com corpo inválido no evento esgotado, 422 vem antes do 409 | `comprar $E1 4000000000000001 t3@example.com; api POST /api/partner/events/$E1/purchases '{"buyerEmail":"x@example.com","cardNumber":"123"}'; echo "$(( $(date +%s) - T0 ))s"` | `{"error":"sold_out"} 409`; `{"error":"invalid_request"} 422`; número de segundos menor que 30 |
| F05-I12 | Passo 8: passados 45 s, o 0004 está `declined` e a vaga voltou | `w=$(( T0 + 45 - $(date +%s) )); [ $w -gt 0 ] && sleep $w; ingresso $T2; evento_api $E1` | Linha 1 termina com `"status":"declined","checkedIn":false} 200`. Linha 2 termina com `"availableSeats":1}` |
| F05-I13 | Passo 8: nova compra com final 0001 confirma em até 5 s e esgota de novo | `comprar $E1 4000000000000001 t4@example.com; T3=$TID; espera $T3 confirmed 5000; evento_api $E1` | Linha 1 termina com `"status":"pending"} 202`; linha 2: `confirmed Nms` com N menor ou igual a 5000; linha 3 termina com `"availableSeats":0}` |
| F05-I14 | Consulta vale para ingresso vendido na vitrine, e a compra web conta na lotação vista pela API | `login part participante@catraca.dev; EW=$(evento orgA "F05 Web $S" 3 20,00); publicar orgA $EW; curl -s -b "$W/part" -o /dev/null -w '%{http_code}\n' -X POST "$WEB/events/$EW/purchase" --data-urlencode cardNumber=4000000000000001; TW=$(sql "select id from tickets where event_id='$EW' and channel='web'"); echo "$TW"; ingresso $TW; evento_api $EW` | `302` ou `303`; código de publicação; `303`; linha começando com `tkt_`; `{"ticketId":"<TW>","code":"<CÓDIGO>","eventId":"<EW>","status":"pending","checkedIn":false} 200` ou o mesmo com `"status":"confirmed"`; linha terminando com `"availableSeats":2}` |
| F05-I15 | Ingresso inexistente responde 404 `ticket_not_found` (passo 16) | `ingresso tkt_naoexiste` | `{"error":"ticket_not_found"} 404` |
| F05-I16 | Corpo inválido: JSON malformado, corpo vazio, sem corpo e `Content-Type` não JSON dão 422 | `EV=$(evento orgA "F05 Valida $S" 5 10,00); publicar orgA $EV; api POST /api/partner/events/$EV/purchases '{"buyerEmail":'; api POST /api/partner/events/$EV/purchases ''; curl -s -w ' %{http_code}\n' -X POST "$API/api/partner/events/$EV/purchases" -H "X-Api-Key: $KEY"; curl -s -w ' %{http_code}\n' -X POST "$API/api/partner/events/$EV/purchases" -H "X-Api-Key: $KEY" -H 'Content-Type: text/plain' -d '{"buyerEmail":"a@example.com","cardNumber":"4000000000000001"}'` | Código de publicação; depois quatro linhas, cada uma exatamente `{"error":"invalid_request"} 422` |
| F05-I17 | Corpo inválido: campo faltando, corpo que não é objeto e cartão como número dão 422 | `api POST /api/partner/events/$EV/purchases '{"buyerEmail":"a@example.com"}'; api POST /api/partner/events/$EV/purchases '{"cardNumber":"4000000000000001"}'; api POST /api/partner/events/$EV/purchases '[]'; api POST /api/partner/events/$EV/purchases '{"buyerEmail":"a@example.com","cardNumber":4000000000000001}'` | Quatro linhas, cada uma exatamente `{"error":"invalid_request"} 422` |
| F05-I18 | E-mail mal formado dá 422 | `api POST /api/partner/events/$EV/purchases '{"buyerEmail":"nao-e-email","cardNumber":"4000000000000001"}'; api POST /api/partner/events/$EV/purchases '{"buyerEmail":"a@","cardNumber":"4000000000000001"}'; api POST /api/partner/events/$EV/purchases '{"buyerEmail":"@example.com","cardNumber":"4000000000000001"}'` | Três linhas, cada uma exatamente `{"error":"invalid_request"} 422` |
| F05-I19 | Cartão sem 16 dígitos (inclui `"123"` do passo 16) dá 422 e nenhum erro de corpo cria ingresso | `comprar $EV 123; comprar $EV 400000000000001; comprar $EV 40000000000000001; comprar $EV 400000000000000A; sql "select count(*) from tickets where event_id='$EV'"; evento_api $EV` | Quatro linhas `{"error":"invalid_request"} 422`; `0`; linha terminando com `"availableSeats":5}` |
| F05-I20 | Ordem: corpo inválido em evento inexistente dá 422; corpo válido em evento inexistente ou rascunho dá 404, sem criar ingresso | `api POST /api/partner/events/evt_naoexiste/purchases '{"cardNumber":"123"}'; comprar evt_naoexiste 4000000000000001; ER=$(evento orgA "F05 Rascunho $S" 1 10,00); comprar $ER 4000000000000001; sql "select count(*) from tickets where event_id='$ER'"` | `{"error":"invalid_request"} 422`; `{"error":"event_not_available"} 404`; `{"error":"event_not_available"} 404`; `0` |
| F05-I21 | Ordem: evento cancelado e esgotado dá 404 (não 409) e sai da listagem. O cancelamento é simulado no banco só para este item; o fluxo real é da F07 | `EC=$(evento orgA "F05 Cancelado $S" 1 10,00); publicar orgA $EC; comprar $EC 4000000000000001; comprar $EC 4000000000000001; sql "update events set status='cancelled' where id='$EC'"; comprar $EC 4000000000000001; na_lista $EC` | Código de publicação; linha terminando com ` 202`; `{"error":"sold_out"} 409`; `UPDATE 1`; `{"error":"event_not_available"} 404`; `0` |
| F05-I22 | Passo 15, rodada 1: 30 compras simultâneas em E4 (lotação 5) dão exatamente 5x202 e 25x409; em até 10 s, 5 confirmados e nenhuma vaga | `E4=$(evento orgA "F05 Carga E4 $S" 5 10,00); publicar orgA $E4; echo "$E4"`, depois colar o bloco **Rajada E4**, depois `sleep 10; sql "select status, count(*) from tickets where event_id='$E4' group by status"; evento_api $E4` | Código de publicação; linha começando com `evt_`; saída da rajada com exatamente duas linhas, `5 202` e `25 409` (contagem antes do código, espaços à esquerda ignorados); `confirmed 5` como única linha do `sql`; linha terminando com `"availableSeats":0}` |
| F05-I23 | Passo 15, rodada 2: o mesmo em um evento novo E5 | `E5=$(evento orgA "F05 Carga E5 $S" 5 10,00); publicar orgA $E5; echo "$E5"`, depois colar o bloco **Rajada E5**, depois `sleep 10; sql "select status, count(*) from tickets where event_id='$E5' group by status"; evento_api $E5` | Mesmos resultados de F05-I22 para E5 |
| F05-I24 | A chave aceita é a de `PARTNER_API_KEY` configurada na F01: trocar a variável invalida a antiga, e voltar restaura | `PARTNER_API_KEY=chave-x04-$S docker compose -p catraca up -d --wait app >/dev/null 2>&1; curl -s -o /dev/null -w '%{http_code}\n' -H "X-Api-Key: $KEY" "$API/api/partner/events"; curl -s -o /dev/null -w '%{http_code}\n' -H "X-Api-Key: chave-x04-$S" "$API/api/partner/events"; docker compose -p catraca up -d --wait app >/dev/null 2>&1; curl -s -o /dev/null -w '%{http_code}\n' -H "X-Api-Key: $KEY" "$API/api/partner/events"; curl -s -o /dev/null -w '%{http_code}\n' -H "X-Api-Key: chave-x04-$S" "$API/api/partner/events"` | `401`, `200`, `200`, `401` |
| F05-I25 | Os gates passam e incluem os testes da feature (rajada em 10 rodadas, ordem de erros, X04, X12) | `npm run gates > "$W/gates.log" 2>&1; echo "exit=$?"; grep -c 'tests/partner/' "$W/gates.log"` | `exit=0`; depois número maior ou igual a `1` |

## Mapeamento critério -> itens

| Critério | Itens |
|----------|-------|
| F05-C01 As três rotas exigem `X-Api-Key`; sem ela ou com chave errada, 401 `unauthorized` | F05-I01, F05-I02, F05-I03, F05-I04, F05-I05 |
| F05-C02 `GET /api/partner/events` com `id`, `name`, `startsAt`, `priceCents`, `availableSeats` dos publicados não cancelados (R02, R05) | F05-I06, F05-I07, F05-I10, F05-I12, F05-I21 |
| F05-C03 Compra responde 202 `{ticketId, code, status:"pending"}` (R06) | F05-I08, F05-I10, F05-I13 |
| F05-C04 Ordem 422 `invalid_request`, 404 `event_not_available`, 409 `sold_out` (R07) | F05-I05, F05-I11, F05-I16, F05-I17, F05-I18, F05-I19, F05-I20, F05-I21 |
| F05-C05 Consulta com `ticketId`, `code`, `eventId`, `status`, `checkedIn` de qualquer canal; inexistente 404 `ticket_not_found` (R09) | F05-I09, F05-I10, F05-I14, F05-I15 |
| F05-C06 30 compras simultâneas em evento novo de lotação 5: 5x202 e 25x409 em duas rodadas (R07) | F05-I22, F05-I23, F05-I25 |
| X04 (E4 F01→F05) Só a `PARTNER_API_KEY` configurada é aceita; trocar a variável invalida a antiga | F05-I02, F05-I24 |
| X08 (E8 F02→F05) Rascunho fora; publicado com `priceCents` e `availableSeats` = lotação (R02, R05) | F05-I06, F05-I07 |
| X12 (E12 F03→F05) 0004 fica `pending` ocupando vaga e, depois de 30 a 40 s, `declined` com a vaga devolvida (R05, R08) | F05-I10, F05-I11, F05-I12, F05-I13 |

F05-I25 sustenta todos os critérios acima com os testes automatizados de `spec.md` §8.

## Fora do contrato

- Cancelamento real pela página de gestão e a cascata `refunded`/`cancelled` vista pela API (F07, X16). Aqui o
  cancelamento é só simulado no banco em F05-I21 para provar a ordem 404 antes de 409.
- Painel do evento após a rajada ("Confirmados 5" na página de gestão) e efeito do check-in em `checkedIn: true`
  (F06, item F06-I20). Aqui a contagem após a rajada é conferida no banco.
- Compra web, vitrine e "Meus ingressos" (F04), salvo o uso pontual em F05-I14.
- Repetição da rajada em 10 eventos novos pela linha de comando: exigida no closeout da sessão final (P001), e
  coberta aqui pelo teste dos gates.
- Desempenho, rate limiting, múltiplos parceiros e rotação de chave (design contract §15).
