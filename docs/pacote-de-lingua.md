# Pacote de língua, formato 1

Cada língua do Ritfer é um pacote: textos, exercícios, dicionário, frases e áudio, com um manifesto que diz o que há dentro. O app não sabe nada de uma língua além do que o pacote e a ficha dela (`ui/src/lib/lingua/linguas.ts`) dizem. Decidido em 22/12/2026 e provado no mesmo dia com um pacote pequeno em espanhol e outro em japonês (`conteudo/ferramentas/prova`).

## Onde cada coisa mora

| Pasta | O que é | Quem escreve |
|---|---|---|
| `conteudo/<l>/lingua.json` | ficha: região, vozes, níveis, exercícios próprios, fontes | à mão |
| `conteudo/<l>/textos/*.json` | textos próprios, com perguntas | à mão |
| `conteudo/<l>/pratica/*.json` | contrastes, diálogos, situações, sistema, perguntas, ditado, capacidades | à mão (o ditado sai do Tatoeba e é revisado) |
| `conteudo/<l>/proprios/<exercicio>.json` | exercícios que só essa língua tem | à mão |
| `conteudo/<l>/correcoes.json` | palavra → `{ classe: [traduções], "so"?: 1 }`, no lugar da automática (falsos cognatos, as mais comuns); com `so`, só as classes escritas ficam | à mão |
| `conteudo/<l>/revisao.txt` | o dicionário revisto linha por linha: `ejercer: v exercer`, ou `juan: -` para tirar. Vale por cima das fontes e por baixo de `correcoes.json` | revisão em blocos, em duas leituras |
| `conteudo/<l>/voz.json` | só o que se fala: palavra → como a voz deve ler (`"Chefin": "Scheffin"`), para o texto escrito não mudar. `leitura-voz.mjs` também abre número, hora, sigla e abreviatura; no alemão e no francês | à mão |
| `conteudo/<l>/pares-fora.json` | palavra → vozes que não separam aquele som do par | `pares-fora.mjs`, a partir da medida de `sotaque.yml` |
| `conteudo/ja/leitura-verbete.json` | a leitura de um kanji solto no sentido que o dicionário ensina (辛い, からい ou つらい) | à mão |
| `conteudo/ja/vozes/*.wav` | a amostra que fixa cada voz desenhada | `irodori.py` |
| `conteudo/<l>/dados/` | frases, dicionário, formas e frequência gerados de fontes livres | `lingua.mjs`; fora do git |
| `conteudo/<l>/audio/lista.jsonl` | as falas que ainda não têm gravação; o GitHub (`audio.yml`) devolve os lotes, que entram no pacote com `--levas` | `montar-lingua.mjs <l> falas` |
| `ui/public/pacotes/<l>/` | o pacote que o app baixa | `montar-lingua.mjs` |

Línguas: `en`, `es`, `fr`, `de`, `ja`.

Três comandos levam do texto escrito ao pacote:

```
node conteudo/ferramentas/conferir.mjs es          # erros e avisos do que foi escrito
node conteudo/ferramentas/montar-lingua.mjs es falas   # o que falta gravar
node conteudo/ferramentas/montar-lingua.mjs es montar --levas PASTA
```

Com erro no conteúdo ou fala sem gravação, o pacote não sai (`--parcial` deixa sair, para experimentar).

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
  "vozes": { "Camila": "f", "mesero": "m" }, "nomes": ["Camila"], "lugar": "Bogotá",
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
- `nomes` e `lugar` servem ao conferidor: o mesmo nome aparece em até três textos do pacote, e ninguém escreve cinco textos na mesma cidade. Não vão para o app.
- `palavras`: de 4 a 6, na forma em que aparecem no texto, com o sentido daquele uso. Quando `t` é a forma do dicionário, `f` diz como ela está no texto (`{ "t": "llevarse bien", "f": "se llevan bien", "pt": "se dar bem" }`).
- `situacao`: em poucas palavras, o que acontece no texto. Serve para ninguém escrever a mesma cena duas vezes; não vai para o app. `so`, uma lista de vozes, limita quem pode ler o texto ou o diálogo.
- **Aspas:** quem escreve usa “ ”. O montador troca pelas da língua: « » com espaço que não quebra no francês, „ “ no alemão, 「 」 no japonês.
- **Fonte livre** (`livres/*.json`, só no inglês por enquanto): o mesmo formato, com `fonte`, `licenca`, `url` e `creditos` em cada texto.
- `perguntas`: três, de `assunto`, `detalhe` e `conclusao`. Em português no A1 e no A2; na língua no B1 e no B2 (aí `q` e `o` são na língua). `onde` é o índice da frase que prova a resposta, contando todas as frases do texto a partir de 0.

### Contrastes (`pratica/contrastes.json`)

`{ "id", "nivel", "titulo", "regra", "contraste": ["errado", "certo"], "itens": [{ "f": "Este es ___ mejor.", "pt", "o", "c", "e" }] }`, com 8 itens; em pelo menos 4, três opções. Só uma opção pode ser aceita por um nativo.

### Diálogos (`pratica/dialogos.json`)

`{ "id", "nivel", "capacidade", "titulo", "vozes": { "A": "f", "B": "m" }, "nomes": { "A": "Lucía", "B": "Mateo" }, "eu": "A", "falas": [{ "q": "A", "t", "pt" }], "perguntas": [ ...como nos textos, duas ] }`, com 8 a 12 falas. `eu` é o papel de quem estuda. Uma fala pode trazer `nota`, a explicação curta de uma expressão.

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

`{ "ex", "titulo", "como": "Escolha a partícula que completa a frase.", "frente": "estudar", "motor", "vozes"?, "itens": [...] }`. `como` é a instrução da tela, numa frase. A opção `—` quer dizer que não entra nada na lacuna. `frente` é `entender`, `produzir`, `estudar` ou `fluencia`. O `motor` escolhe a tela, e a tela não sabe de que língua é:

| Motor | O que a tela faz | Campos do item | Usam |
|---|---|---|---|
| `escolha` | mostra a frase com lacuna ou destaque, toca, escolhe; verso com a explicação | `f`, `palavra`?, `pergunta`?, `o`, `c`, `pt`, `e`, `par`? | falsos-amigos, tratamiento, homophones, y-en, particulas, contadores, formalidade, genre, artikel, furigana |
| `ditado` | ouvir e escrever a frase inteira | `f`, `pt`, `e` | conectada |
| `lacunas` | ouvir e completar várias palavras da frase | `f` com `___`, `r`, `pt` | fracas |
| `duplo` | duas escolhas seguidas (a resposta e o porquê); só vale com as duas | `f`, `o`, `c`, `o2`, `c2`, `pt`, `e` | por-para, kasus |
| `pares` | ouvir e escolher entre duas palavras parecidas, com treino e controle | `titulo`, `dica`, `pares` | sonidos, sons, laute, duracao |
| `tocar` | tocar em partes da palavra ou da frase (letras mudas, ligações, sílaba forte, onde a palavra se parte) | `f` ou `palavra`, `partes`, `certas`, `pt`, `e` | lettres-muettes, liaison, gemelas, komposita |
| `montar` | montar a frase com peças, com casas marcadas | `pt`, `pecas`, `r`, `casas`?, `e` | satzbau, trennbar, pronombres |
| `escrita` | ouvir, ver e traçar um sinal, e depois uma palavra | `sinal`, `som`, `tracos`, `confunde`, `palavra` | kana, kanji |

O que vale em qualquer língua:

- **Motor por item:** o item pode trazer o seu `motor`, diferente do exercício (gemelas mistura `escolha` e `tocar`). Aí o exercício traz `comoPor`: `{ "escolha": "Complete com el ou la.", "tocar": "Toque na sílaba mais forte." }`.
- **`verPt: true`** no exercício mostra a tradução antes da resposta (partículas do japonês).
- **montar:** em `f`, `[o trecho entre colchetes]` sai marcado. A peça `-lo` cola na de antes e `an-` na de depois. `casas` são posições a partir de 0, e `-1` é o último lugar. Todas as respostas de `r` valem, e cada uma ganha a sua gravação (`ar`, posta pelo montador; `a` é a da primeira).
- **tocar:** quando `palavra` está dentro de uma frase `f`, o montador põe em `ap` a gravação só da palavra.
- **exemplo:** duas amostras do exercício (`exemplo: "embarazada, exquisito"`), para a lista.
- **k** e **pista** (inglês): `k` é a chave do histórico de antes dos pacotes, que não pode mudar; `pista`, o que a frase pede, em português.
- **pares:** o par com `"controle"` no fim nunca aparece no treino e mede se a pessoa ouve a diferença em palavra nova. O montador põe em `sons` a gravação de cada palavra nas vozes do exercício, na ordem delas, com `null` na voz que está em `pares-fora.json`. A tela só pergunta na voz em que as duas palavras têm som, e a prova cobra pelo menos duas por par.
- **O alemão:** `inicio` é o que já vem escrito antes das peças, `verbo` é o infinitivo à mostra, `destaca` são as peças que o verso marca, `lema` é a palavra do dicionário de quem se pergunta o papel, e `vaos: true` põe o toque no vão entre as partes.
- **O japonês:** `figura: ["maca", 3]` desenha o que se conta; `semLeitura` lista as palavras que aparecem sem furigana; `tempos` e `sentidos`, nos pares, são as batidas e a tradução de cada palavra; `cortes` leva a leitura dos trechos que não são frase do pacote; `mostra` é o kanji em cena, `as` a gravação do sinal e `af` a da frase.
- **O que a tela registra:** `detalhe.volta: true` é a segunda tentativa de um item errado e não conta como item visto. Em pares, `item` é `grupo:palavra`, com `detalhe.teste` no controle.

### Ferramentas de quem escreve

| Comando | O que faz |
|---|---|
| `node conteudo/ferramentas/compacto.mjs LINGUA PASTA` | lê a prática escrita em formato curto (uma linha por item) e grava os JSON; abre as respostas com partes opcionais |
| `node conteudo/ferramentas/capacidades.mjs LINGUA` | monta as 45 capacidades com os passos que existem de verdade no pacote |
| `node conteudo/ferramentas/ditado-lingua.mjs LINGUA gravar` | escolhe as frases do ditado no Tatoeba, por nível. `ditado-revisao.tsv` manda: `id<TAB>fora`, `id<TAB>tradução nova` ou `novo<TAB>nível<TAB>frase<TAB>tradução` |
| `node conteudo/ferramentas/revisar.mjs LINGUA …` | aplica as correções de uma revisão, conferindo o trecho antigo |
| `node conteudo/ferramentas/conferir.mjs LINGUA [parte]` | confere tudo e conta a régua |
| `node conteudo/ferramentas/pares-fora.mjs LINGUA medida.jsonl gravar` | tira de cada par as vozes que não o separam e lista o par que ficou com menos de duas |
| `node conteudo/ferramentas/prova.mjs` | confere os pacotes publicados: arquivos, conteúdo em dia com a fonte, aspas, dicionário, som de cada fala, fontes e licenças |

## Dados gerados

- `frases.tsv`: `t pt id autor pt_id pt_autor nativo`, sem frase repetida, com a tradução brasileira melhor avaliada. `nativo` é 1 quando quem escreveu declara a língua como materna no Tatoeba ou a frase foi aprovada lá.
- `dicionario.json`: `{ palavra: { "t"?, "leitura"?, "ipa", "depois"?, "sentidos": [{ "classe", "genero"?, "pt": [], "via"? }] } }`, chave em minúsculas. `t` só quando a grafia tem maiúscula. `via: "en"` marca a tradução que veio do inglês.
- De onde vem o português do dicionário: três fontes de candidatas (o Wikcionário em português, as traduções dos verbetes portugueses e as tabelas do Wiktionary em inglês). Uma candidata só entra com prova: o inglês dela está na definição, o uso no Tatoeba confirma, ou duas fontes dizem o mesmo. `depois: 1` é a grafia que quase sempre é flexão de outra palavra ("saco", de sacar): o app mostra primeiro a palavra de origem.
- Prova não é revisão. As 8.000 palavras mais comuns são lidas linha por linha em `revisao.txt`, duas vezes, e o que é função, falso amigo ou caso delicado fica em `correcoes.json`.
- `formas.json`: forma flexionada → palavra de base (ou lista delas). No pacote ela sai resolvida (`formasDoApp`): plural, feminino e tempo de verbo voltam à origem; palavra de função e de sentido próprio vale por si; a que é nome e verbo ("talla", "building") leva as duas leituras, a mais comum nas frases primeiro, e o app escolhe pela palavra de antes (`ui/src/lib/lingua/contexto.ts`); a que serve a dois verbos ("creo": creer ou crear) segue o que as traduções das frases mostram.
- No inglês, cada sentido do dicionário traz também `defs`, a definição, e `trad`, a tradução com o sentido dela.
- `frequencia.json`: palavras da mais à menos comum.

## O pacote publicado

`manifesto.json`:

```json
{
  "formato": 1, "lingua": "es", "versao": "3f2a9c1be07d",
  "contagens": { "textos": 300, "dialogos": 40 },
  "exercicios": [{ "ex": "falsos-amigos", "titulo": "Parece, mas não é", "motor": "escolha", "frente": "estudar", "como": "Escolha o que a palavra quer dizer." }],
  "vozes": { "ef_dora": { "nome": "Dora", "genero": "f", "motor": "Kokoro-82M", "licenca": "Apache-2.0" } },
  "arquivos": { "textos": "textos-7877856367fe.bin", "pratica": "pratica-031e0be42a07.bin" },
  "partes": {
    "base": [["pratica-031e0be42a07.bin", 182331, 640112, "031e0be42a07"]],
    "frases": [["frases-88d1c0021f4b.bin", 2411090, 8178398, "88d1c0021f4b"]],
    "audio": [["audio-5c0f77aa91e3.bin", 2097152, 2097152, "5c0f77aa91e3"]]
  },
  "fontes": [{ "nome": "Tatoeba", "url": "https://tatoeba.org", "licenca": "CC BY 2.0 FR", "usa": "frases e ditado", "versao": "19/12/2026" }]
}
```

- Cada arquivo: nome com o resumo do conteúdo, bytes a baixar, bytes depois de aberto e resumo (12 dígitos do SHA-256). Mudou o conteúdo, muda o nome; o que não mudou não se baixa de novo.
- `arquivos` liga o nome de sempre ao nome desta versão: `textos`, `pratica`, `dicionario`, `formas`, `frequencia`, `frases`, `falas` (o índice do áudio) e, no japonês, `leituras`.
- Textos e dados vão comprimidos (gzip) e o app os abre com `DecompressionStream`: ocupam menos no aparelho, e o tamanho mostrado antes de baixar é o que vai trafegar, medido. A extensão é `.bin` porque alguns servidores descomprimem `.gz` por conta própria, e aí o resumo não bate.
- `versao` é o resumo da lista de arquivos.
- `/pacotes/linguas.json` lista só as línguas prontas, com o tamanho de cada parte. Língua pela metade não aparece no app: o pacote montado com `--parcial` leva `parcial: 1` no manifesto e fica fora da lista.
- **Fora da instalação do app.** O service worker não baixa `/pacotes/`. O pacote só vem quando a pessoa escolhe a língua, com o tamanho à vista, e sai pelo mesmo lugar. Remover um pacote não apaga cartões, palavras nem gravações.
- **Onde fica no aparelho:** no cache `ritfer-audio-v1`, que as versões antigas do app já preservam. Baixa de 3 em 3 arquivos e confere estado, tamanho e resumo antes de guardar. Parou no meio, continua do que falta.
- **Versão nova:** baixa ao lado; o manifesto só troca com tudo conferido; depois sai o que sobrou.
- **Sem baixar o áudio**, o app busca o lote de uma fala na hora em que ela toca e o guarda.

### Leitura do japonês (`leituras`)

`{ frase: "友[とも]だち|が|来[き]ます>来る|。" }`: palavras separadas por `|`, a leitura entre colchetes só nos kanji e a forma de dicionário depois de `>` quando é outra. Calculada na montagem por `leituras.py` (fugashi e UniDic), o mesmo analisador que a voz usa: o que se lê é o que se ouve. Número ganha a leitura inteira entre chaves (`4,000円{よんせんえん}`). O `le` escrito à mão vale para a voz e só chega à tela quando a leitura automática está errada.

O dicionário do japonês sai do JMdict e do KANJIDIC2 (`jmdict.py`, `completarJapones`), com o português revisto à mão. As letras latinas em cima da palavra não estão no pacote: o app as calcula da leitura (`romaji.ts`) e as mostra só nas letras que a pessoa ainda não firmou.

### Do lado do app (`ui/src/lib/lingua`)

| Arquivo | O que faz |
|---|---|
| `linguas.ts` | a ficha de cada língua: marca do HTML, vozes do sistema, reconhecimento de fala, letras que o teclado brasileiro não tem |
| `atual.svelte.ts` | a língua em estudo agora (`lingua.id`, `ficha`, `tag`, `nome`, `trocar`) |
| `pacotes.ts` | baixar, conferir, continuar, trocar de versão, abrir e remover |
| `som.ts` | tira a fala do lote |
| `tocador.ts` | `ouvirFala(chave, texto)`: toca a gravação; sem ela, a voz do sistema |
| `conteudo.ts` | textos, prática, dicionário, frases e leituras, com os tipos deste formato |
| `texto.ts` | corta um texto em palavras; no japonês, com a leitura |
| `contexto.ts` | nome ou verbo? A palavra de antes diz ("la talla", "él talla"); o montador usa as mesmas listas |
| `comparar.ts` | compara o que a pessoa escreveu com a resposta e diz se faltou acento, se foi grafia ou se é outra palavra; no japonês vale em kana ou em kanji |
| `adivinhar.ts` | sugere a língua de um baralho pelos cartões que ele já tem |
| `ime.ts` | o Enter que confirma os kanji não envia a resposta |
| `Leitura.svelte`, `CampoLingua.svelte` | a palavra com a leitura em cima; o campo de escrever, com as letras da língua |

Provas: `node src/lib/lingua/lingua.teste.mjs`, `node src/lib/lingua/pacotes.teste.mjs` e `node tools/teste-lingua.mjs`, na pasta `ui`.

## Áudio

- A chave de uma fala são 10 dígitos do SHA-256 de `voz|texto|velocidade|leitura`. O montador a escreve em cada item (campo `a`; `am` no modelo das perguntas; terceiro lugar da frase nos textos) e o app só a procura no índice. O texto mudou, a chave muda, e a montagem acusa a fala sem gravação.
- A1 toca a 0,9 da velocidade e A2 a 0,95: gravado assim, e não esticado no aparelho.
- Lotes `.bin` de até 2 MB, com MP3 inteiros colados, e um índice `{ chave: [lote, início, tamanho, ms] }`. O Cloudflare não atende pedido de trecho em arquivo estático; por isso o lote é pequeno e o trecho se corta no aparelho.
- O que se usa junto (um texto, um diálogo) fica no mesmo lote.
- Sem o pacote de áudio baixado, o app busca o lote na hora e o guarda. Sem rede e sem lote, usa a voz do sistema da mesma língua; sem ela, avisa.
- Toda fala passa por um reconhecedor (Whisper), que transcreve e compara. Acima de 12% de diferença, a fala é refeita ou entra numa lista para revisão. No japonês quem confere é um reconhecedor de sons, e a frase é refeita acima de 6%: gente falando fica em 2,5%, e o Whisper, que escreve kanji, não acusa a leitura trocada. Palavra solta não dá contexto a ele ("ajo" virava "Nacho"): ela é ouvida também depois de uma frase da mesma voz ("La palabra es… ajo"), e vale a melhor das duas escutas.
- Voz: o nome de um timbre do Kokoro (`ef_dora`), uma mistura (`ef_dora+if_sara*2`, com peso) uma do Piper (`piper:<modelo>`, com `#n` para escolher o falante), do Pocket (`pocket:german_24l#anna`) ou da Irodori (`irodori:haruka#1`, desenhada de uma descrição, sem copiar ninguém).
- Uma leva com gravação pior que a anterior leva um `ignorar.json`, com as chaves que não valem dela.

## A prova de uma língua

`node conteudo/ferramentas/amostra.mjs LINGUA SEMENTE` sorteia 100 itens de todos os tipos, sempre os mesmos para a mesma semente. Uma banca lê sem saber de onde vieram, e cada apontamento é conferido. A língua só entra no app com até 2 erros de língua e nenhum de sentido; se não passar, conserta-se a classe do erro e sorteia-se de novo.

## O que é da pessoa, não do pacote

- Cartões, palavras guardadas, erros, gravações e histórico nunca ficam dentro do pacote.
- `ritfer-pratica` (IndexedDB) continua como está e é o inglês. Cada outra língua tem o seu banco, com o mesmo desenho: `ritfer-pratica-es`, `ritfer-pratica-fr`, `ritfer-pratica-de`, `ritfer-pratica-ja`. Assim uma versão antiga do app ainda abre o que é dela, e nenhum registro precisa ganhar um campo novo.
- O que cada baralho é (uma língua ou outra matéria) fica na chave `ritfer:linguas` da coleção, que sincroniza com o resto.
