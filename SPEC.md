# SPEC: Dashboard do canal dark

## 1. Objetivo
Página no navegador que funciona como quadro de produção dos vídeos de um canal dark do YouTube. Mostra cada vídeo, a etapa em que está, o que está atrasado e o que vem a seguir. O canal ainda não existe; os dados são fictícios.

## 2. Stack e estrutura

| Caminho | Conteúdo |
|---|---|
| `index.html` | Página única |
| `css/style.css` | Estilos (mobile-first) |
| `src/rules.js` | Regras de negócio (funções puras) |
| `src/app.js` | DOM, carregamento de dados, eventos, cálculo de "hoje" |
| `src/storage.js` | localStorage (v2b) |
| `data/videos.json` | Dados iniciais fictícios |
| `tests/rules.test.js` | Testes das regras (`node --test`) |
| `tests/storage.test.js` | Testes do armazenamento (`node --test`) |
| `package.json` | `{"type": "module", "scripts": {"test": "node --test"}}`, sem dependências |
| `README.md` | v3 |

Execução: `python -m http.server` na raiz → http://localhost:8000.
Testes: `npm test` (Node 20 ou mais recente).

## 3. Contrato de dados

### 3.1 Etapas (ordem fixa)

| Identificador | Rótulo na tela |
|---|---|
| `idea` | Ideia |
| `script` | Roteiro |
| `voiceover` | Narração |
| `editing` | Edição |
| `thumbnail` | Thumbnail |
| `published` | Publicado |

`rules.js` exporta `STAGES` (array de ids na ordem acima) e `STAGE_LABELS` (id → rótulo).

### 3.2 Vídeo

| Campo | Tipo | Regra |
|---|---|---|
| `id` | string | Único na lista, não vazio (ex.: "v001") |
| `title` | string | Não vazio após trim |
| `theme` | string | Não vazio após trim |
| `dueDate` | string | Formato "AAAA-MM-DD" |
| `stage` | string | Um dos ids de `STAGES` |

### 3.3 Arquivo JSON

```json
{
  "version": 1,
  "videos": [
    {
      "id": "v001",
      "title": "O farol que ninguém visita",
      "theme": "Mistérios",
      "dueDate": "2026-12-20",
      "stage": "script"
    }
  ]
}
```

O campo `version` permite validar o conteúdo do localStorage (v2b) e as importações (v3), e mudar o formato no futuro. O mesmo formato serve para `data/videos.json`, para o localStorage e para exportar e importar.

## 4. Regras de negócio (src/rules.js)

Convenções: `today` é sempre uma string "AAAA-MM-DD". Datas são comparadas como texto (`<`, `===`, `>`); a comparação é correta porque o formato tem tamanho fixo e zeros à esquerda. As funções não alteram os argumentos.

### R1 · Atrasado: `isOverdue(video, today) → boolean`
Verdadeiro se `dueDate < today` e `stage !== "published"`.

| # | Caso | Esperado |
|---|---|---|
| 1 | dueDate ontem, stage `editing` | true |
| 2 | dueDate hoje, stage `editing` (vence hoje) | false |
| 3 | dueDate amanhã, stage `idea` | false |
| 4 | dueDate no passado, stage `published` | false |
| 5 | Virada de mês: dueDate "2026-11-30", today "2026-12-01" | true |
| 6 | Virada de ano: dueDate "2026-12-31", today "2027-01-01" | true |
| 7 | Cada etapa ≠ published com data passada | true para as 5 |
| 8 | O objeto de entrada não é alterado | — |

### R2 · Quantidade de atrasados: `countOverdue(videos, today) → number`
Quantidade de vídeos para os quais `isOverdue(video, today)` é verdadeiro.

| # | Caso | Esperado |
|---|---|---|
| 1 | Lista vazia | 0 |
| 2 | Nenhum atrasado (futuros, vencendo hoje, publicados) | 0 |
| 3 | Mistura: 2 atrasados + 1 publicado com data passada + 1 vencendo hoje + 1 futuro | 2 |
| 4 | Todos atrasados | tamanho da lista |
| 5 | A lista de entrada não é alterada | — |

### R3 · Próximo a publicar: `getNextToPublish(videos, today) → video | null`
Entre os vídeos com `stage !== "published"` e `dueDate >= today`, retorna o de menor dueDate. Em caso de empate, vence o que aparece primeiro na lista. Se nenhum vídeo se qualificar, retorna `null`; a tela mostra "Nenhum vídeo programado".

| # | Caso | Esperado |
|---|---|---|
| 1 | Lista vazia | null |
| 2 | Vídeo que vence hoje, não publicado | esse vídeo |
| 3 | Um vence hoje, outro amanhã | o de hoje |
| 4 | Lista fora de ordem de data | o de menor data, independente da posição |
| 5 | Só há vídeos atrasados | null |
| 6 | Só há vídeos publicados (inclusive com data futura) | null |
| 7 | Publicado com data mais próxima + não publicado mais distante | o não publicado |
| 8 | Dois vídeos com a mesma data mínima | o primeiro da lista |
| 9 | A lista de entrada não é alterada (nem reordenada) | — |

### R4 · Resumo por etapa: `countByStage(videos) → { [stageId]: number }`
Retorna um objeto com as 6 chaves de `STAGES`, na ordem de STAGES, sempre presentes.

| # | Caso | Esperado |
|---|---|---|
| 1 | Lista vazia | 6 chaves, todas 0 |
| 2 | Todos na mesma etapa | essa etapa = total, demais 0 |
| 3 | Lista variada | contagens corretas; a soma é igual ao tamanho da lista |
| 4 | Ordem das chaves | igual a STAGES |
| 5 | Vídeo com stage desconhecido | ignorado; nenhuma chave nova |

### R5 · Ordenação da lista: `sortByDueDate(videos) → video[]`
Novo array em ordem crescente de dueDate; empates mantêm a ordem original.

| # | Caso | Esperado |
|---|---|---|
| 1 | Lista vazia | [] |
| 2 | Fora de ordem | crescente |
| 3 | Datas iguais | ordem original mantida |
| 4 | Entrada não é alterada | — |

### R6 · Data na tela: `formatDateBR(date) → "DD/MM/AAAA"`
Converte "AAAA-MM-DD" para "DD/MM/AAAA" só com manipulação de texto (split/join), sem `Date`. Assume entrada em formato válido (a validação fica em R7).

| # | Caso | Esperado |
|---|---|---|
| 1 | "2026-12-14" | "14/12/2026" |
| 2 | Zeros à esquerda: "2027-01-05" | "05/01/2027" |
| 3 | Fim de ano: "2026-12-31" | "31/12/2026" |
| 4 | Início de ano: "2027-01-01" | "01/01/2027" |

### R7 · Validação: `validateVideo(video, existingIds) → string[]` (v2a)
Retorna a lista de erros, em português, prontos para a tela. Lista vazia significa vídeo válido. A data é checada só pelo formato (regex `^\d{4}-\d{2}-\d{2}$`), mais mês entre 01 e 12 e dia entre 01 e 31. A mensagem de data é "Data: informe uma data válida.", sem citar o formato, porque o campo de data da tela mostra DD/MM/AAAA.

`validateVideo` não sabe se o vídeo é novo ou editado: acusa id duplicado sempre que `video.id` está em `existingIds`. Ao editar, quem chama remove de `existingIds` o id do próprio vídeo antes de chamar a função.

Id vazio ou ausente também é erro (seção 3.2).

Casos: vídeo válido → []; id vazio ou ausente; título vazio ou só com espaços; tema vazio; dueDate "2026-1-5", "05/01/2026", "2026-13-01" e vazio; stage inexistente; id presente em `existingIds` → erro de id duplicado; edição com `existingIds` sem o próprio id → sem erro de id.

### R8 · Avançar etapa: `advanceStage(video) → video` (v2a)
Retorna uma cópia com a etapa seguinte de STAGES.

Se a etapa não existir em STAGES, retorna uma cópia sem mudança.

Casos: idea→script, cada transição até thumbnail→published; published permanece published; etapa desconhecida → cópia com a mesma etapa; o original não é alterado.

### R9 · Gerar id: `nextId(videos) → string` (v2a)
Formato "v" + no mínimo 3 dígitos, com o maior número existente + 1. Depois de "v999" vem "v1000".

Casos: lista vazia → "v001"; ["v001","v007"] → "v008"; "v999" → "v1000"; ids fora do padrão são ignorados no cálculo.

### R10 · Leitura do arquivo: `parseVideosFile(text) → { ok: true, videos } | { ok: false, errors }` (v2a)
Lê um texto no formato da seção 3.3. Na v2b, valida o conteúdo do localStorage; na v3, é reutilizada na importação, sem mudanças. Nas mensagens, os vídeos são numerados a partir de 1 ("Vídeo 1: ...").

Casos: JSON válido; texto que não é JSON; sem `videos` ou `videos` que não é array; `version` diferente de 1; vídeo inválido (erros indicam a posição, a partir de 1); ids duplicados; `videos` vazio (aceito).

## 5. Entregas e critérios de aceite

### v1: Visualização
Escopo: carregar `data/videos.json`, mostrar a lista, o painel de resumo e o próximo a publicar. Sem edição.

Dados: 7 vídeos fictícios com temas de canal dark (mistérios, casos reais, lendas urbanas), cobrindo pelo menos 5 etapas distintas. Incluem 1 ou mais `published`, 1 ou mais atrasado (data passada, não publicado) e 1 ou mais com data futura. Pelo menos uma etapa fica com 0 vídeos, para mostrar o zero no resumo.

Datas dos dados: as futuras ficam em 2027, com folga de meses (ex.: entre março e junho de 2027). Atrasados e publicados usam datas passadas de 2026 (ex.: outubro e novembro de 2026). Quando os dados envelhecerem (datas futuras ficarem no passado), basta atualizar as datas em `data/videos.json`; nenhum código muda.

Critérios de aceite:
- [ ] `npm test` passa e cobre todos os casos de R1 a R6.
- [ ] O comando abaixo não retorna nenhum resultado:
  `Select-String -Path src\rules.js -Pattern '\bdocument\b|\bwindow\b|localStorage|fetch|\bDate\b' -CaseSensitive`
  "dueDate" e "formatDateBR" não acusam, porque `\bDate\b` exige limite de palavra. Os comentários em rules.js também não podem conter essas palavras.
- [ ] Com `python -m http.server`, a página carrega sem erros no console.
- [ ] A lista mostra os 7 vídeos em ordem de data, com título, tema, data formatada por `formatDateBR` (DD/MM/AAAA) e rótulo da etapa em português.
- [ ] Vídeos atrasados aparecem destacados com o texto "Atrasado", e não só por cor.
- [ ] O painel mostra a quantidade de vídeos atrasados (calculada por `countOverdue`).
- [ ] O resumo mostra as 6 etapas na ordem fixa, inclusive as com 0.
- [ ] O bloco "Próximo a publicar" mostra o vídeo certo, ou "Nenhum vídeo programado".
- [ ] Em 360 px de largura não há rolagem horizontal; em 1024 px ou mais o layout aproveita a largura.
- [ ] Se o JSON não carregar, a página mostra uma mensagem de erro em português.

### v2: Edição (branch `feature/v2-editing`, integrada por PR)
A v2 é feita em duas etapas na mesma branch, nesta ordem: v2a e depois v2b. O PR único entra quando as duas estiverem prontas.

#### v2a: Regras e testes
Escopo: implementar R7 a R10 em `src/rules.js`, com testes. Sem mudanças na tela nem no localStorage.

Critérios de aceite:
- [ ] `npm test` passa e cobre todos os casos de R7 a R10.
- [ ] O comando `Select-String` da v1 continua sem resultados.

#### v2b: localStorage e tela
Escopo: adicionar, editar e avançar etapa; persistir no localStorage. Usa as regras da v2a.

- Chave do localStorage: `dashboardCanalDark.videos`, com o formato da seção 3.3.
- Conteúdo inválido: `parseVideosFile` retorna `ok: false` para o texto lido da chave.
- Na inicialização: se a chave não existe ou o conteúdo é inválido, carrega `data/videos.json` e o salva.
- Falha ao gravar (localStorage bloqueado ou cheio): a página mostra um aviso em português e não aplica a mudança; o formulário continua aberto, com o que foi digitado. Na inicialização, a página aparece normalmente, com o aviso.
- Há um só formulário, acima da lista, para adicionar e editar. Ao adicionar, a etapa começa em "Ideia" e aceita qualquer outra.
- O formulário de edição permite escolher qualquer etapa, para corrigir erros. O botão "Avançar etapa" só avança uma etapa.
- Ao editar, a tela chama `validateVideo` com `existingIds` sem o id do vídeo editado (ver R7).

Critérios de aceite:
- [ ] `npm test` continua passando.
- [ ] Adicionar um vídeo válido faz ele aparecer na lista e atualiza o resumo e o próximo a publicar sem recarregar a página.
- [ ] Um formulário inválido não salva e mostra os erros em português ao lado dos campos.
- [ ] Editar altera só o vídeo escolhido; o id não muda.
- [ ] "Avançar etapa" move para a etapa seguinte; em vídeos publicados o botão não aparece ou fica desabilitado.
- [ ] Recarregar a página mantém as alterações.
- [ ] Depois de limpar o localStorage (DevTools) e recarregar, voltam os dados de `data/videos.json`.
- [ ] Gravar lixo na chave (qualquer texto para o qual `parseVideosFile` retorna `ok: false`) e recarregar não quebra a página: ela volta aos dados iniciais.
- [ ] Um título com `<b>teste</b>` aparece como texto literal.
- [ ] Salvar um vídeo editado sem mudar nada não acusa id duplicado.
- [ ] O PR descreve a mudança e os checklists da v2a e da v2b.

### v3: Exportar, importar e README
A importação reutiliza `parseVideosFile` (R10, entregue e testada na v2a). A v3 não exige testes novos da R10.

Critérios de aceite:
- [ ] `npm test` continua passando.
- [ ] "Exportar" baixa `videos-AAAA-MM-DD.json` no formato da seção 3.3.
- [ ] Importar o arquivo exportado reproduz exatamente o mesmo estado (ida e volta).
- [ ] "Importar" pede confirmação antes de substituir os dados atuais.
- [ ] Um arquivo inválido (`parseVideosFile` retorna `ok: false`) não altera nada e mostra os erros em português.
- [ ] O README explica o que é o projeto, como rodar a página, como rodar os testes, a estrutura de pastas e o formato do JSON.

## 6. Fora do escopo
Calendário, login, servidor ou backend, sincronização entre dispositivos, dependências npm, exclusão de vídeos (pode entrar em versão futura).
