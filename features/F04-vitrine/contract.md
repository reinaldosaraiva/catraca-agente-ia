# F04 - Vitrine e Meus ingressos: contrato

> Acordo entre implementador e avaliador independente (D11). O avaliador recebe só este arquivo, o commit e o
> acesso ao host de avaliação. Cada item tem comando copiável e resultado binário. Critérios em
> `docs/prd.md` §6 (F04-C01..C05) e §7 (X03, X07, X11, X18, atribuídos a este contrato pela §9).

## Pré-requisitos de ambiente

1. Host Linux com Docker (docker CLI e compose v2), Git, `bash`, `curl`, GNU `date`, `grep`, `sed`. O avaliador
   acessa o host por `ssh`; não há navegador obrigatório: tudo é verificado com `curl`, cookie jar
   (`-c`/`-b`) e formulários `application/x-www-form-urlencoded`, lendo os marcadores `data-*` de D13.
2. Checkout do commit avaliado em pasta limpa e, na raiz dele, `npm run up` (equivale a
   `docker compose -p catraca up -d --build --wait`, D2). Todos os comandos abaixo rodam **na raiz do
   checkout, na mesma sessão de `bash`, na ordem dos itens** (itens posteriores usam variáveis dos anteriores).
3. O commit avaliado precisa conter a F05 integrada para o item F04-I18 (X18). Confirmação:
   `curl -s -o /dev/null -w '%{http_code}\n' -H "X-Api-Key: catraca-partner-key-2026" http://localhost:3000/api/partner/events`
   imprime `200`. Se imprimir outra coisa, a avaliação deve ser feita na `main` depois do merge de F04 e F05.
4. Credenciais da seed (D4): organizador A `org.a@catraca.dev`, organizador B `org.b@catraca.dev`,
   participante `participante@catraca.dev`, senha `catraca123` para os três. Chave de parceiro
   `catraca-partner-key-2026`.
5. Eventos de teste são criados e publicados pelo avaliador com as rotas do organizador de D10
   (`POST /org/events/new` com `name`, `startsAt`, `venue`, `capacity`, `price`; `POST /org/events/:id/publish`).
6. Variáveis e funções auxiliares (colar uma vez no início da sessão):

```bash
export WEB=http://localhost:3000 API=http://localhost:3000 KEY=catraca-partner-key-2026
export W=$(mktemp -d) S=$(date +%s) DATA=$(date -d '+30 days' +%Y-%m-%dT20:00)

# login <jar> <email>: abre sessão gravando o cookie em $W/<jar>; imprime o status do POST
login() { curl -s -c "$W/$1" -b "$W/$1" -o /dev/null -w '%{http_code}\n' -X POST "$WEB/login" \
  --data-urlencode "email=$2" --data-urlencode "password=catraca123"; }

# cadastro <jar>: cria participante novo pela interface, entra com ele e imprime o e-mail
cadastro() { local e="f04.$1.$(date +%s%N)@example.com"
  curl -s -c "$W/$1" -b "$W/$1" -o /dev/null -X POST "$WEB/signup" --data-urlencode "name=Participante $1" \
    --data-urlencode "email=$e" --data-urlencode "password=catraca123"
  login "$1" "$e" >/dev/null; echo "$e"; }

# evento <jar-org> <nome> <lotacao> <preco>: cria rascunho com data daqui a 30 dias e imprime o id
evento() { curl -s -b "$W/$1" -o /dev/null -X POST "$WEB/org/events/new" --data-urlencode "name=$2" \
    --data-urlencode "startsAt=$DATA" --data-urlencode "venue=Bar do Teste" \
    --data-urlencode "capacity=$3" --data-urlencode "price=$4"
  curl -s -b "$W/$1" "$WEB/org/events" | tr '\n' ' ' | sed 's/<li /\n<li /g' | grep -F "$2" \
    | grep -o 'evt_[A-Za-z0-9]*' | head -1; }

# publicar <jar-org> <id>: imprime o status do POST
publicar() { curl -s -b "$W/$1" -o /dev/null -w '%{http_code}\n' -X POST "$WEB/org/events/$2/publish"; }

# jar "-" = visitante (sem cookie)
pagina()    { local c=(); [ "$1" != - ] && c=(-b "$W/$1"); curl -s "${c[@]}" "$WEB$2"; }
status_de() { local c=(); [ "$1" != - ] && c=(-b "$W/$1")
  curl -s "${c[@]}" -o /dev/null -w '%{http_code} %{redirect_url}\n' "$WEB$2"; }
conta()     { pagina "$1" "$2" | grep -oF -- "$3" | wc -l; }   # ocorrências do texto na página

# comprar <jar> <id> <cartao>: POST da compra web; corpo salvo em $W/resposta.html
comprar() { local c=(); [ "$1" != - ] && c=(-b "$W/$1")
  curl -s "${c[@]}" -o "$W/resposta.html" -w '%{http_code} %{redirect_url}\n' -X POST \
    "$WEB/events/$2/purchase" --data-urlencode "cardNumber=$3"; }
na_resposta() { grep -oF -- "$1" "$W/resposta.html" | wc -l; }

# ingresso <jar> <nome-do-evento>: "CODIGO rotulo" da linha mais recente desse evento em /me/tickets
ingresso() { pagina "$1" /me/tickets | tr '\n' ' ' | sed 's/<tr /\n<tr /g' | grep 'data-ticket=' \
  | grep -F "data-event>$2<" | head -1 \
  | sed -n 's/.*data-ticket="\([^"]*\)".*data-status[^>]*>\([^<]*\)<.*/\1 \2/p'; }

# espera <jar> <nome> <rotulo> <t0_ms> <limite_ms>: recarrega /me/tickets até o rótulo ou o limite
espera() { local s; while :; do s=$(ingresso "$1" "$2"); case "$s" in *" $3") break;; esac
  [ $(( $(date +%s%3N) - $4 )) -ge "$5" ] && break; sleep 0.2; done
  echo "$s $(( $(date +%s%3N) - $4 ))ms"; }

# ingressos_db <id>: total de ingressos do evento no banco (D14)
ingressos_db() { docker compose -p catraca exec -T db psql -U catraca -tAc \
  "select count(*) from tickets where event_id='$1'"; }

# api_comprar <id> <cartao>: compra pela API de parceiros (F05); imprime corpo e status
api_comprar() { curl -s -w ' %{http_code}\n' -X POST "$API/api/partner/events/$1/purchases" \
  -H "X-Api-Key: $KEY" -H 'Content-Type: application/json' \
  -d "{\"buyerEmail\":\"x18.$S@example.com\",\"cardNumber\":\"$2\"}"; }
```

Nos resultados, `redirect` aceito é `302` ou `303`; `<CÓDIGO>` é uma sequência de 8 caracteres de
`ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (D12).

## Itens verificáveis

| ID | Item | Como verificar | Resultado esperado |
|----|------|----------------|--------------------|
| F04-I01 | Sessões da seed abrem e acessam suas áreas | `login orgA org.a@catraca.dev; login part participante@catraca.dev; status_de orgA /org/events; status_de part /me/tickets` | Linhas 1 e 2: `302` ou `303`. Linhas 3 e 4 começam com `200` |
| F04-I02 | Rascunho fica fora da vitrine e da página pública | `E1=$(evento orgA "F04 Show A $S" 2 100,00); echo "$E1"; conta - / "data-event-id=\"$E1\""; status_de - /events/$E1; conta - /events/$E1 "F04 Show A $S"` | Linha 1 começa com `evt_`. Depois: `0`, linha começando com `404`, `0` |
| F04-I03 | Publicado aparece na vitrine do visitante | `publicar orgA $E1; conta - / "data-event-id=\"$E1\""` | Linha 1: `200`, `302` ou `303`. Linha 2: `1` |
| F04-I04 | Publicado aparece na vitrine do participante logado | `conta part / "data-event-id=\"$E1\""` | `1` |
| F04-I05 | Visitante vê o evento sem formulário de compra e com link para o login | `conta - /events/$E1 'name="cardNumber"'; conta - /events/$E1 'href="/login'` | `0`, depois número maior ou igual a `1` |
| F04-I06 | Visitante que tenta comprar é levado ao login e nenhum ingresso é criado | `comprar - $E1 4000000000000001; ingressos_db $E1` | Linha 1: `302` ou `303` seguido de URL que começa com `http://localhost:3000/login`. Linha 2: `0` |
| F04-I07 | Participante criado pela interface entra e vê o formulário de compra | `P1=$(cadastro p1); echo "$P1"; status_de p1 /me/tickets; conta p1 /events/$E1 'name="cardNumber"'` | E-mail `f04.p1.*@example.com`; linha começando com `200`; `1` |
| F04-I08 | Compra web com final 0001 nasce pendente e fica confirmada em até 5 s recarregando "Meus ingressos" | `T0=$(date +%s%3N); comprar p1 $E1 4000000000000001; ingresso p1 "F04 Show A $S"; espera p1 "F04 Show A $S" confirmado $T0 5000` | Linha 1: `303 http://localhost:3000/me/tickets`. Linha 2: `<CÓDIGO> pendente`. Linha 3: o mesmo `<CÓDIGO>`, `confirmado` e um tempo `Nms` com N menor ou igual a 5000 |
| F04-I09 | A linha do ingresso tem evento, status e código nos marcadores D13 | `C1=$(ingresso p1 "F04 Show A $S"); C1=${C1%% *}; echo "$C1"; conta p1 /me/tickets "data-ticket=\"$C1\""; conta p1 /me/tickets "<td data-code>$C1</td>"; conta p1 /me/tickets "<td data-event>F04 Show A $S</td>"; conta p1 /me/tickets "<td data-status>confirmado</td>"` | `<CÓDIGO>`; depois `1`, `1`, `1`, `1` |
| F04-I10 | Outro participante não vê o ingresso | `conta part /me/tickets "$C1"` | `0` |
| F04-I11 | "Meus ingressos" é só do participante: visitante vai ao login e organizador recebe 403 | `status_de - /me/tickets; status_de orgA /me/tickets` | Linha 1: `302` ou `303` com URL que começa com `http://localhost:3000/login`. Linha 2 começa com `403` |
| F04-I12 | Recusa aparece com o rótulo `recusado` | `comprar p1 $E1 4000000000000002; ingresso p1 "F04 Show A $S"; sleep 6; ingresso p1 "F04 Show A $S"` | Linha 1: `303 http://localhost:3000/me/tickets`. Linha 2: `<CÓDIGO> pendente` com código diferente de `$C1`. Linha 3: o mesmo código da linha 2 e `recusado` |
| F04-I13 | Cartão inválido é recusado com `data-error` e sem criar ingresso | `A=$(ingressos_db $E1); comprar p1 $E1 123; na_resposta 'class="error" data-error'; comprar p1 $E1 400000000000000A; comprar p1 $E1 40000000000000001; echo "$A $(ingressos_db $E1)"` | Linha 1 começa com `422`; linha 2: `1`; linhas 3 e 4 começam com `422`; linha 5: dois números iguais |
| F04-I14 | Organizador não compra na vitrine | `conta orgA /events/$E1 'name="cardNumber"'; comprar orgA $E1 4000000000000001` | `0`, depois linha começando com `403` |
| F04-I15 | Sem vaga, `Ingressos esgotados` aparece no lugar do formulário | `E2=$(evento orgA "F04 Show B $S" 1 50,00); publicar orgA $E2; P2=$(cadastro p2); conta p2 /events/$E2 'name="cardNumber"'; comprar p1 $E2 4000000000000001; conta p2 /events/$E2 '<p data-soldout>Ingressos esgotados</p>'; conta p2 /events/$E2 'name="cardNumber"'; conta - /events/$E2 '<p data-soldout>Ingressos esgotados</p>'` | Linha 1: `200`, `302` ou `303`. Depois: `1`, `303 http://localhost:3000/me/tickets`, `1`, `0`, `1` |
| F04-I16 | Tentativa de compra sem vaga (formulário carregado antes de esgotar) responde `Ingressos esgotados` e não cria ingresso | `comprar p2 $E2 4000000000000001; na_resposta '<p data-soldout>Ingressos esgotados</p>'; na_resposta 'name="cardNumber"'; ingressos_db $E2` | Linha 1 começa com `409`; depois `1`, `0`, `1` |
| F04-I17 | Compra pendente ocupa a vaga e a recusa a libera na vitrine | `E3=$(evento orgA "F04 Show C $S" 1 50,00); publicar orgA $E3; comprar p1 $E3 4000000000000002; conta p2 /events/$E3 '<p data-soldout>Ingressos esgotados</p>'; sleep 7; conta p2 /events/$E3 'name="cardNumber"'` | Linha 1: `200`, `302` ou `303`. Depois: `303 http://localhost:3000/me/tickets`, `1`, `1` |
| F04-I18 | Vitrine e API somam na mesma lotação: com lotação 2, uma compra web e uma de API esgotam os dois canais | `E4=$(evento orgA "F04 Show X18 $S" 2 50,00); publicar orgA $E4; comprar p1 $E4 4000000000000001; api_comprar $E4 4000000000000001; conta p2 /events/$E4 '<p data-soldout>Ingressos esgotados</p>'; comprar p2 $E4 4000000000000001; api_comprar $E4 4000000000000001; ingressos_db $E4` | Linha 1: `200`, `302` ou `303`. Linha 2: `303 http://localhost:3000/me/tickets`. Linha 3: `{"ticketId":"tkt_...","code":"<CÓDIGO>","status":"pending"} 202`. Linha 4: `1`. Linha 5 começa com `409`. Linha 6: `{"error":"sold_out"} 409`. Linha 7: `2` |
| F04-I19 | Os gates passam e incluem os testes da feature | `npm run gates > "$W/gates.log" 2>&1; echo "exit=$?"; grep -c 'tests/storefront/' "$W/gates.log"` | `exit=0`; depois número maior ou igual a `1` |

## Mapeamento critério -> itens

| Critério | Itens |
|----------|-------|
| F04-C01 Vitrine lista publicados não cancelados, sem rascunhos, para visitante e logado (R02) | F04-I02, F04-I03, F04-I04 |
| F04-C02 Participante logado compra com cartão de 16 dígitos; a compra nasce pendente (R06) | F04-I07, F04-I08, F04-I13, F04-I14 |
| F04-C03 Sem vaga, `Ingressos esgotados` no lugar da compra e como resposta à tentativa (R07) | F04-I15, F04-I16, F04-I17, F04-I18 |
| F04-C04 `/me/tickets` mostra evento, status em português e código, só do participante (R09) | F04-I08, F04-I09, F04-I10, F04-I11, F04-I12 |
| F04-C05 Visitante que tenta comprar é levado ao login | F04-I05, F04-I06, F04-I11 |
| X03 (E3 F01→F04) Participante cadastrado pela F01 compra e vê o ingresso; outro participante não vê (R09) | F04-I07, F04-I08, F04-I09, F04-I10 |
| X07 (E7 F02→F04) Rascunho da F02 fora da vitrine; publicado aparece (R02) | F04-I02, F04-I03 |
| X11 (E11 F03→F04) Compra web com 0001 fica `confirmado` em até 5 s, com o código da F03 (R06, R08, R09) | F04-I08, F04-I09 |
| X18 (F04+F05 via F03) Lotação 2: uma compra web e uma de API esgotam os dois canais (R05, R07) | F04-I18 |

F04-I19 sustenta todos os critérios acima com os testes automatizados de `spec.md` §8.

## Fora do contrato

- Rótulos `cancelado` e `estornado` em situação real e sumiço do evento cancelado da vitrine: dependem da F07 e
  são exercitados no contrato da F07 (X15). Aqui ficam cobertos pelo teste de rótulos dos gates.
- Cadastro, login e logout em si (F01), criação, edição e publicação de evento (F02), regras do gateway por
  final de cartão além de 0001 e 0002 (F03), contrato da API de parceiros (F05), check-in e painel (F06).
- Rajada de compras simultâneas (coberta por F03 e F05).
- Escape de HTML de nomes com marcação: coberto pelos testes dos gates, não pelos comandos acima.
- Aparência, CSS, responsividade e acessibilidade (nenhum critério avalia design).
- Atualização em tempo real: "Meus ingressos" só muda ao recarregar.
