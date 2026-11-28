# F01 - Fundação, contas e harness: plano

> Segue `features/F01-fundacao/spec.md`. Branch `feat/F01-fundacao` em worktree própria. Containers só no
> kalevala (`ssh kalevala`); nada de `npm install`, `docker run` ou Postgres no MacBook.

Cada etapa termina com a entrega verificável e o teste que a prova. Não avance com teste vermelho.

1. **Esqueleto do projeto.** Criar `package.json` (`"type": "module"`, só os scripts `up`/`down`/`gates`),
   `tsconfig.json`, `tsconfig.build.json`, `.gitignore`, `.dockerignore`, `vitest.config.ts`. Gerar
   `package-lock.json` dentro de container (comando da spec §3.3).
   - Entrega: `package-lock.json` versionado; `node -e "console.log(JSON.stringify(require('./package.json').scripts))"`
     imprime exatamente `{"up":"sh scripts/up.sh","down":"sh scripts/down.sh","gates":"sh scripts/gates.sh"}`.

2. **Dockerfile e compose de gates com teste-sentinela.** Escrever `Dockerfile` (4 estágios),
   `docker-compose.gates.yml`, `scripts/gates.sh` e um `tests/f01/smoke.test.ts` que faz `SELECT 1` no banco.
   - Entrega: `npm run gates` no kalevala imprime `== tsc --noEmit ==`, `== vitest ==`, 1 teste passando,
     sai com 0 e `docker ps -a --filter label=com.docker.compose.project=catraca-gates -q` fica vazio.

3. **Migração e executor.** `migrations/001_schema.sql` (spec §4), `src/config.ts`, `src/db.ts`
   (`createPool`, `getPool`, `withTx`, `lockEvent`, `getEventStats`, mapeadores), `src/migrate.ts`,
   `tests/global-setup.ts`.
   - Teste: `tests/f01/migrate.test.ts` e `tests/f01/db.test.ts` (rollback, bloqueio de `lockEvent`, `null`
     para id inexistente).

4. **View `event_stats`.** `tests/helpers/factories.ts` (`createUser`, `createEvent`, `insertTicket`) e
   `src/ids.ts`, `src/domain.ts`.
   - Teste: `tests/f01/event-stats.test.ts` cobrindo cada coluna, check-in só de confirmados, receita só de
     confirmados e `available = 0` em evento cancelado.

5. **Formatação e HTML.** `src/format.ts`, `src/html.ts` (`esc`, `errorMessage`, `page`, `sendPage`).
   - Teste: `tests/f01/format.test.ts` e `tests/f01/html.test.ts`.

6. **Senhas, sessões e seed.** `src/auth.ts` (`hashPassword`, `verifyPassword`, `createSession`,
   `destroySession`, `loadSessionUser`, `registerSessionHook`, `requireRole`), `src/seed.ts`.
   - Teste: `tests/f01/seed.test.ts` (duas execuções, 3 usuários, hash `scrypt$`) e parte unitária de
     `tests/f01/auth.test.ts`.

7. **App e rotas de conta.** `src/app.ts`, `src/account/routes.ts`, `GET /healthz`, handlers de 404/500,
   `tests/helpers/app.ts` (`buildTestApp`, `loginAs`, `cookieFrom` via `app.inject`).
   - Teste: `tests/f01/auth.test.ts` completo (signup, duplicado com caixa diferente 422, login 303 e
     atributos do cookie, senha errada 401, logout invalida o `sid`).

8. **Esqueletos e registro de jobs.** `src/events/routes.ts` (só `GET /org/events` com
   `requireRole('organizer')`), `src/vitrine/routes.ts` (`GET /` provisório), `src/partner/routes.ts` (vazio),
   `src/jobs.ts` (array vazio), `src/tools/run-tool.ts`. Comentário no topo de cada esqueleto:
   "ESQUELETO F01 - substituído por F0X; manter o nome do export".
   - Teste: `tests/f01/access.test.ts` (visitante 303 `/login`, participante 403, organizador 200).

9. **Servidor e compose do produto.** `src/server.ts` (espera o banco, migra, semeia, escuta 3000, inicia
   `backgroundJobs`, encerramento gracioso), `docker-compose.yml`, `scripts/up.sh`, `scripts/down.sh`.
   - Entrega no kalevala: `npm run up` sai com 0; `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/`
     imprime `200`; `npm run down` sai com 0 e `docker ps --filter label=com.docker.compose.project=catraca -q`
     fica vazio; `npm run up` de novo sai com 0 e o login de `org.a@catraca.dev` responde 303.

10. **Documentos do harness.** `AGENTS.md`, `CLAUDE.md` (aponta para `AGENTS.md`), `README.md` mínimo,
    `project-state.json` inicial (spec §10).
    - Entrega: `grep -c 'npm run up' AGENTS.md`, `grep -c 'npm run down' AGENTS.md`,
      `grep -c 'npm run gates' AGENTS.md` maiores que 0; `grep -c AGENTS.md CLAUDE.md` maior que 0;
      `node -e "JSON.parse(require('fs').readFileSync('project-state.json','utf8'))"` sem erro.

11. **Remover o teste-sentinela** da etapa 2 se tiver ficado redundante com `db.test.ts`.

12. **Ensaio do contrato.** Executar no kalevala, em clone limpo do branch, os itens de
    `features/F01-fundacao/contract.md` como o avaliador faria, e corrigir o que falhar.

13. **Rodar `npm run gates`** no kalevala: sai com 0.

14. **Abrir PR** `feat/F01-fundacao` -> `main` com título `feat(F01): fundação, contas e harness`, corpo com
    a lista dos critérios F01-C01..C08 e o commit avaliável. A avaliação é feita por subagente novo (D11).
