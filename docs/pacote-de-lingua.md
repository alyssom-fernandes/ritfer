# Pacote de língua, formato 1

Cada língua do Ritfer é um pacote: textos, exercícios, dicionário, frases e áudio, com um manifesto que diz o que há dentro. O app não sabe nada de uma língua além do que o pacote e a ficha dela (`ui/src/lib/idioma/linguas.ts`) dizem. Decidido em 22/12/2026.

## Onde cada coisa mora

| Pasta | O que é | Quem escreve |
|---|---|---|
| `conteudo/<l>/lingua.json` | ficha: região, vozes, níveis, exercícios próprios, fontes | à mão |
| `conteudo/<l>/textos/*.json` | textos próprios, com perguntas | à mão |
| `conteudo/<l>/pratica/*.json` | contrastes, diálogos, situações, sistema, perguntas, ditado, capacidades | à mão (o ditado sai do Tatoeba e é revisado) |
| `conteudo/<l>/proprios/<exercicio>.json` | exercícios que só essa língua tem | à mão |
| `conteudo/<l>/correcoes.json` | palavra → tradução certa, no lugar da automática (falsos cognatos, as mais comuns) | à mão |
| `conteudo/<l>/dados/` | frases, dicionário, formas e frequência gerados de fontes livres | `lingua.mjs`; fora do git |
| `conteudo/<l>/audio/` | lotes de áudio prontos, com índice | GitHub (`audio.yml`) |
| `ui/public/pacotes/<l>/` | o pacote que o app baixa | `montar-lingua.mjs` |

Línguas: `en`, `es`, `fr`, `de`, `ja`.

## Regras que valem para todo arquivo

- UTF-8, NFC. `t` é o texto na língua; `pt`, a tradução em português do Brasil.
- `o` são as opções; `c`, o índice da certa; `e`, a explicação em até 15 palavras; `r`, a lista de respostas aceitas; `nivel`, A1, A2, B1 ou B2.
- `id` é único no pacote, em minúsculas sem acento, com hífen (`pedir-comida`, `cafe-01`).
- Nada de HTML nem de marcação dentro de `t`. Realce, leitura e corte de palavras o montador calcula.
- **Japonês:** escreve-se só `t`, com os kanji de uso normal. O montador calcula as palavras e a leitura; quando a leitura automática errar, o item leva `le` com a leitura inteira em kana.

## Os arquivos de conteúdo

### Texto (`textos/<lote>.json`: lista)

```json
{
  "id": "comida-a1-03", "nivel": "A1", "tema": "comida", "capacidade": "pedir-comida", "genero": "dialogo",
  "titulo": "Dos cafés", "titulo_pt": "Dois cafés",
  "vozes": { "Camila": "f", "mesero": "m" },
  "paragrafos": [
    { "f": [["Camila entra en un café.", "Camila entra num café."], ["Tiene hambre.", "Ela está com fome."]] },
    { "q": "mesero", "f": [["Buenos días.", "Bom dia."], ["¿Qué va a tomar?", "O que vai querer?"]] }
  ],
  "palavras": [{ "t": "hambre", "pt": "fome" }],
  "perguntas": [
    { "tipo": "assunto", "q": "Onde a Camila está?", "o": ["Num café", "Em casa", "No trabalho"], "c": 0, "onde": 0 }
  ]
}
```

- Uma frase por par `[t, pt]`, na ordem. `q` é quem fala: aparece na tela e nunca é lido em voz alta.
- `vozes` diz se cada personagem é `f` ou `m`; a narração usa a voz do texto. Tradução concorda com o gênero.
- `palavras`: de 4 a 6, na forma em que aparecem no texto, com o sentido daquele uso.
- `perguntas`: três, de `assunto`, `detalhe` e `conclusao`. Em português no A1 e no A2; na língua no B1 e no B2 (aí `q` e `o` são na língua). `onde` é o índice da frase que prova a resposta, contando todas as frases do texto a partir de 0.

### Contrastes (`pratica/contrastes.json`)

`{ "id", "nivel", "titulo", "regra", "contraste": ["errado", "certo"], "itens": [{ "f": "Este es ___ mejor.", "pt", "o", "c", "e" }] }`, com 8 itens; em pelo menos 4, três opções. Só uma opção pode ser aceita por um nativo.

### Diálogos (`pratica/dialogos.json`)

`{ "id", "nivel", "capacidade", "titulo", "vozes": { "A": "f", "B": "m" }, "nomes": { "A": "Lucía", "B": "Mateo" }, "eu": "A", "falas": [{ "q": "A", "t", "pt" }], "perguntas": [ ...como nos textos, duas ] }`, com 8 a 12 falas. `eu` é o papel de quem estuda.

### Situações (`pratica/situacoes.json`)

`{ "id", "nivel", "capacidade", "titulo", "voz": "f", "papel": "Você está...", "inicio": "a", "nos": { "a": { "t", "pt", "opcoes": [{ "t", "pt", "vai": "b", "quase"?, "motivo"? }] }, "c": { "t", "pt", "livre": { "pede", "aceita": [], "recusa": [], "modelo", "vai" } }, "z": { "t", "pt", "fim": true } } }`. `aceita` são trechos que a resposta precisa ter; `recusa`, os que mudam o sentido (a negação, por exemplo).

### Sistema (`pratica/sistema.json`)

`{ "transformar": [{ "id", "nivel", "f", "pede", "r", "padrao" }], "corrigir": [{ "id", "nivel", "f", "r", "padrao", "e" }], "natural": [{ "id", "nivel", "a", "b", "c": "a", "e" }] }`, 200 ao todo. `padrao` é o id de um contraste. `pede` em português. Em `corrigir`, `f` é um erro que brasileiro comete de verdade.

### Perguntas para falar (`pratica/perguntas.json`)

`{ "id", "nivel", "capacidade", "t", "pt", "ajuda", "modelo" }`. `ajuda` são três ou quatro palavras úteis, na língua; `modelo`, uma resposta de duas a quatro frases.

### Ditado (`pratica/ditado.json`)

`{ "id": "d1-001", "nivel": "A1", "t", "pt", "fonte": "Tatoeba" ou "Ritfer", "ids": [id, id_pt], "autores": [autor, autor_pt] }`, 150 por nível.

### Capacidades (`pratica/capacidades.json`)

`{ "id", "nivel", "titulo", "consigo": "Consigo pedir comida e bebida.", "passos": [{ "tipo": "dialogo", "id" }, { "tipo": "contraste", "id" }, { "tipo": "proprio", "ex", "tags"? }, { "tipo": "situacao", "id" }, { "tipo": "fala", "id" }, { "tipo": "texto", "id" }] }`. As 45 são as mesmas em todas as línguas.

### Exercícios próprios (`proprios/<ex>.json`)

`{ "ex", "titulo", "frente": "estudar", "motor", "vozes"?, "itens": [...] }`. `frente` é `entender`, `produzir`, `estudar` ou `fluencia`. O `motor` escolhe a tela, e a tela não sabe de que língua é:

| Motor | O que a tela faz | Campos do item | Usam |
|---|---|---|---|
| `escolha` | mostra a frase com lacuna ou destaque, toca, escolhe; verso com a explicação | `f`, `palavra`?, `pergunta`?, `o`, `c`, `pt`, `e`, `par`? | falsos-amigos, tratamiento, homophones, y-en, particulas, contadores, formalidade, genre, artikel, furigana |
| `duplo` | duas escolhas seguidas (a resposta e o porquê); só vale com as duas | `f`, `o`, `c`, `o2`, `c2`, `pt`, `e` | por-para, kasus |
| `pares` | ouvir e escolher entre duas palavras parecidas, com treino e controle | `titulo`, `dica`, `pares` | sonidos, sons, laute, duracao |
| `tocar` | tocar em partes da palavra ou da frase (letras mudas, ligações, sílaba forte, onde a palavra se parte) | `f` ou `palavra`, `partes`, `certas`, `pt`, `e` | lettres-muettes, liaison, gemelas, komposita |
| `montar` | montar a frase com peças, com casas marcadas | `pt`, `pecas`, `r`, `casas`?, `e` | satzbau, trennbar, pronombres |
| `escrita` | ouvir, ver e traçar um sinal, e depois uma palavra | `sinal`, `som`, `tracos`, `confunde`, `palavra` | kana, kanji |

## Dados gerados

- `frases.tsv`: `t pt id autor pt_id pt_autor nativo`, sem frase repetida, com a tradução brasileira melhor avaliada. `nativo` é 1 quando quem escreveu declara a língua como materna no Tatoeba ou a frase foi aprovada lá.
- `dicionario.json`: `{ palavra: { "t"?, "leitura"?, "ipa", "sentidos": [{ "classe", "genero"?, "pt": [], "via"? }] } }`, chave em minúsculas. `t` só quando a grafia tem maiúscula. `via: "en"` marca a tradução que veio do inglês.
- `formas.json`: forma flexionada → palavra de base (ou lista delas).
- `frequencia.json`: palavras da mais à menos comum.

## O pacote publicado

`manifesto.json`:

```json
{
  "formato": 1, "lingua": "es", "versao": "3f2a9c1be07d",
  "contagens": { "textos": 300, "dialogos": 40 },
  "exercicios": [{ "ex": "falsos-amigos", "titulo": "Parece, mas não é", "motor": "escolha", "frente": "estudar" }],
  "vozes": { "ef_dora": { "nome": "Dora", "genero": "f", "motor": "Kokoro-82M", "licenca": "Apache-2.0" } },
  "partes": {
    "base": [["pratica.3f2a9c1b.gz", 182331, 640112, "3f2a9c1b"]],
    "frases": [["frases.88d1c002.gz", 2411090, 8178398, "88d1c002"]],
    "audio": [["audio-001.5c0f77aa.bin", 2097152, 2097152, "5c0f77aa"]]
  },
  "fontes": [{ "nome": "Tatoeba", "url": "https://tatoeba.org", "licenca": "CC BY 2.0 FR", "usa": "frases e ditado", "versao": "19/12/2026" }]
}
```

- Cada arquivo: nome com o resumo do conteúdo, bytes a baixar, bytes depois de aberto e resumo. Mudou o conteúdo, muda o nome; o que não mudou não se baixa de novo.
- Textos e dados vão comprimidos (gzip) e o app os abre com `DecompressionStream`: ocupam menos no aparelho, e o tamanho mostrado antes de baixar é o que vai trafegar, medido.
- `versao` é o resumo da lista de arquivos.
- **Fora da instalação do app.** O service worker não baixa `/pacotes/`. O pacote só vem quando a pessoa escolhe a língua, com o tamanho à vista, e sai pelo mesmo lugar. Remover um pacote não apaga cartões, palavras nem gravações.
- **Onde fica no aparelho:** no cache `ritfer-audio-v1`, que as versões antigas do app já preservam. Baixa de 3 em 3 arquivos e confere estado, tamanho e resumo antes de guardar. Parou no meio, continua do que falta.
- **Versão nova:** baixa ao lado; o manifesto só troca com tudo conferido; depois sai o que sobrou.

## Áudio

- A chave de uma fala é o resumo curto de `voz|texto` (função `chaveDeAudio`, igual no montador e no app). O texto mudou, a chave muda, e a conferência acusa a fala sem áudio.
- Lotes `.bin` de até 2 MB, com MP3 inteiros colados, e um índice `{ chave: [lote, início, tamanho, ms] }`. O Cloudflare não atende pedido de trecho em arquivo estático; por isso o lote é pequeno e o trecho se corta no aparelho.
- O que se usa junto (um texto, um diálogo) fica no mesmo lote.
- Sem o pacote de áudio baixado, o app busca o lote na hora e o guarda. Sem rede e sem lote, usa a voz do sistema da mesma língua; sem ela, avisa.
- Toda fala passa por um reconhecedor (Whisper), que transcreve e compara. Acima de 12% de diferença, a fala é refeita ou entra numa lista para revisão.

## O que é da pessoa, não do pacote

- Cartões, palavras guardadas, erros, gravações e histórico nunca ficam dentro do pacote.
- `ritfer-pratica` (IndexedDB) continua como está e é o inglês. As outras línguas usam `ritfer-pratica-linguas`, com a língua na chave: assim uma versão antiga do app ainda abre o que é dela.
- O que cada baralho é (uma língua ou outra matéria) fica na chave `ritfer:linguas` da coleção, que sincroniza com o resto.
