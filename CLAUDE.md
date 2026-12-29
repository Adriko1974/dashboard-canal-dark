# Dashboard do canal dark

Quadro de produção de vídeos de um canal do YouTube (dados fictícios). Especificação completa em SPEC.md: leia antes de implementar.

## Stack
- HTML, CSS e JavaScript puros (módulos ES). Sem frameworks, sem build, sem dependências.
- Mobile-first.
- Rodar a página: `python -m http.server` na raiz e abrir http://localhost:8000.
- Testes: `npm test` (executa `node --test`; arquivos `tests/*.test.js`).

## Regras de código
- Regras de negócio só em `src/rules.js`, como funções puras exportadas.
  - Proibido em rules.js: DOM, localStorage, fetch, `new Date()`/`Date.now()`.
  - A data de hoje entra como parâmetro `today` no formato "AAAA-MM-DD".
  - Não mutar os argumentos; retornar novos objetos/arrays.
- Datas são sempre strings "AAAA-MM-DD", comparadas como texto. Nunca usar `new Date` para comparar.
- A única fonte de "hoje" é `src/app.js`, montada com getFullYear/getMonth/getDate (hora local). Nunca usar `toISOString()`, que usa UTC.
- Toda regra nova ou alterada em rules.js vem com testes.
- Texto vindo de dados vai para a tela com `textContent`, nunca com `innerHTML`.

## Idioma
- Código, comentários, nomes de arquivos e commits: inglês (EUA).
- Textos da página: português do Brasil.
- SPEC.md e README.md: português.

## Git
- Um commit = um assunto. Mensagem curta no imperativo, em inglês (ex.: "Add overdue rule with tests").
- Rodar `npm test` antes de cada commit; não commitar com teste falhando.
- v2 (v2a: regras e testes; v2b: localStorage e tela) é feita na branch `feature/v2-editing`, nessa ordem, e integrada por um único pull request.

## Escopo
Fora do escopo: calendário, login, servidor/backend, dependências npm.
