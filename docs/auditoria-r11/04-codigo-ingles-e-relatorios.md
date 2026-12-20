# 04: código do Inglês e dos Relatórios (rodada 11, 19/12/2026)

## Resumo

As gravações da prática nunca são salvas: `guardarGravacao` usa uma transação do IndexedDB que já fechou. Por isso o shadowing não grava o evento nem mostra as tentativas. Isso foi confirmado no navegador.
O revisor de escrita (`regras.ts`) marca como **erro** frases corretas e muito comuns ("I have 5 years of experience", "Have a nice day!", "I work for a big company", "since last year") e manda essas marcas para o banco de erros. Também sugere "seing".
As perguntas de lacuna quebram em palavras com hífen (340 dos 1.186 textos têm hífen). O resto são problemas menores de contagem, de datas e da importação.
Conferi o conteúdo dos contrastes, de Transformar e corrigir, das situações e da trilha, e os áudios de todos os itens: nada errado.

Achados: 0 críticos, 1 alto, 3 médios, 9 baixos.

## Achados

### 1. As gravações da prática nunca são salvas (TransactionInactiveError)
- **Gravidade:** alto
- **Onde:** `ui/src/lib/pratica/armazem.ts:217-228`
- **Cenário:** no Shadowing, gravar e depois parar a gravação. `guardarGravacao` abre a transação de escrita (`loja("gravacoes","readwrite")`) e, antes de usá-la, espera `gravacoes(chave)`, que faz outro pedido numa transação nova. Quando volta, a primeira transação já terminou sem pedidos e o `l.add(nova)` lança erro. Com IndexedDB (o PWA e o navegador), nenhuma gravação é guardada.
  - **ShadowingFrase.svelte:48-53:** a exceção interrompe a função antes de `registrar({tipo:"shadowing"})` e de `tentativas = await gravacoes(chave)`. O shadowing nunca entra no "Falar" do domínio por habilidade, a lista de tentativas fica vazia e "Comparar com a última" não faz nada. A promessa rejeitada fica sem tratamento.
  - **Dialogos.svelte:96** e **FalaLivre.svelte:78:** a mesma exceção sem tratamento. A gravação ainda toca porque fica na memória (`minha`), mas "a primeira e as duas últimas por frase" (docs/idioma.md:129) nunca existem.
- **Evidência:** no app de desenvolvimento (Chromium sem interface, perfil temporário), `await (await import('/src/lib/pratica/armazem.ts')).guardarGravacao({chave:'teste:x',tipo:'shadowing',blob:new Blob(['abc'])})` deu `TransactionInactiveError: Failed to execute 'add' on 'IDBObjectStore': The transaction has finished.`, e `gravacoes('teste:x')` voltou 0. O docs/idioma.md:193 registra que a gravação "não foi testada com um microfone de verdade".
- **Correção sugerida:** em `armazem.ts`, chamar `const ja = await gravacoes(g.chave)` **antes** de `loja("gravacoes","readwrite")`, ou fazer a leitura pelo índice `chave` dentro da mesma transação. Nos três componentes, pôr `try/catch` em volta de `guardarGravacao` para que o `registrar` saia mesmo quando a gravação falhar.
- **Confiança:** confirmado por teste.

### 2. O revisor de escrita marca frases corretas como erro e as grava no banco de erros
- **Gravidade:** médio
- **Onde:** `ui/src/lib/pratica/regras.ts:228, 231, 232, 235, 245, 248, 249, 251`. As marcas são gravadas em `ConversaIa.svelte:49` e `Escrita.svelte:80`, e baixam a nota em `Roleplay.svelte:69`.
- **Cenário:** escrever na Escrita, na Conversa com IA ou numa resposta livre das situações. Todas as marcas abaixo saem com grau "erro":

| Frase (correta) | Marca e sugestão |
|---|---|
| I have 5 years of experience in software. | "I have 5 years" → "I am 5 years old" |
| Have a nice day! / Have some water. | "Have a" → "There is a" / "There are some" |
| I work for a big company. / I know for sure… | "I work for" → "I have worked for" / "I have known for" |
| I have lived here since last year. | → "(passado simples)" |
| I have grown a lot in the last year. | "in the last year" → "last year" |
| The money is on the table. | → "Money is" |
| It is a more long-term plan. | "more long" → "longer" |
| I am looking forward to see you. (erro de verdade) | sugere "looking forward to **seing**" (o certo é "seeing") |

Na Conversa com IA e na Escrita, cada marca vira um registro no banco de erros: aumenta "vezes" e zera "acertosDepois", e o padrão volta para a fila de reparo. Nas situações, a marca conta como resposta que não é boa e pode impedir que o passo da Trilha fique "feito". Para quem trabalha com tecnologia, "I have N years of experience" e "I work for…" são frases do dia a dia.
- **Evidência:** `revisar()` foi rodado no app de desenvolvimento com as frases da tabela, e as saídas são as da coluna da direita. O "seing" vem de `m[1].replace(/e$/, "")` aplicado a "see".
- **Correção sugerida:** em `regras.ts`:
  - idade: exigir que não venha "of" depois de "years" (`years\b(?!\s+of)`);
  - "there is": tirar o início de frase com Have/Has, que é imperativo ou pergunta; no mínimo, rebaixar para "dica";
  - pp-past "since/for": exigir depois de for um número ou uma duração (`for (\d+|a|one|two|…) (years?|months?|…)`) e excluir "work for";
  - pp-past "momento terminado": não marcar quando "since" vem antes de "last" ou "ago";
  - "in the last/next year": rebaixar para "dica";
  - "the em sentido geral": rebaixar para "dica";
  - comparativo: `more (tall|…)\b(?!-)`;
  - -ing: usar um mapa (see→seeing, have→having, make→making).
  Vale ter um teste com frases corretas que não podem gerar marca.
- **Confiança:** confirmado por teste.

### 3. A lacuna das perguntas do texto quebra em palavras com hífen ou travessão
- **Gravidade:** médio
- **Onde:** `ui/src/lib/pratica/leitura.ts:314-321` (e 310, nos distratores)
- **Cenário:** abrir as perguntas de um texto com "well-known", "twenty-five" e palavras parecidas. A palavra é limpa com `replace(/[^A-Za-z']/g,"")`, que transforma "well-known" em "wellknown". Esse resultado passa em `PALAVRA_DE_CONTEUDO`, e `original.indexOf("wellknown")` devolve −1. Aparecem `antes: "This is a well-know"` e `depois: "wn place downtown."`, e as opções trazem "wellknown" (a resposta "certa") e "Twentyfive", que não existem em inglês. 340 dos 1.186 textos têm hífen entre letras.
- **Evidência:** `perguntasDoTexto` rodado no app de desenvolvimento deu `{"antes":"This is a well-know","depois":"wn place downtown.","certa":"wellknown","opcoes":["wellknown","yesterday","museum","enjoyed"]}`.
- **Correção sugerida:** em `leitura.ts`, só aceitar candidatos em que `ws[k]` sem a pontuação das pontas seja exatamente a palavra (`/^[^A-Za-z]*([A-Za-z]{4,})[^A-Za-z]*$/`), e descartar tokens com hífen ou travessão no meio. Aplicar o mesmo filtro em `todasPalavras`.
- **Confiança:** confirmado por teste.

### 4. O tempo de leitura e de escuta se perde quando o iPhone encerra o app em segundo plano
- **Gravidade:** médio
- **Onde:** `ui/src/lib/pratica/armazem.ts:289-302` (`cronometro`); uso em `ui/src/telas/Ler.svelte:189-204`
- **Cenário:** ler 20 minutos e voltar à tela inicial do iPhone sem sair do leitor. O cronômetro só acumula na memória e só grava (`somarTempo`) quando o leitor fecha. O iOS costuma encerrar um PWA que está em segundo plano sem rodar a limpeza do Svelte, e os 20 minutos nunca entram nas "Horas de inglês" dos Relatórios nem na Retrospectiva.
- **Evidência:** em `mudou()`, ao esconder, só se faz `acumulado += …`; não há gravação em `visibilitychange→hidden` nem em `pagehide`.
- **Correção sugerida:** no `cronometro`, chamar `somarTempo(tipo, acumulado)` e zerar `acumulado` sempre que a tela ficar escondida e no `pagehide`.
- **Confiança:** lido no código; o comportamento do iOS não foi reproduzido aqui.

### 5. O ditado e os exercícios de escrever recusam uma resposta certa com 's ou 'd por extenso, e números acima de 12
- **Gravidade:** baixo
- **Onde:** `ui/src/lib/pratica/comparar.ts:17-18, 29`
- **Cenário:** `'d` sempre vira "would" e `he's` sempre vira "he is". Com a frase do ditado d3-50, "I knew I'd seen you somewhere before.", quem escreve "I had seen" erra (e o erro conta como "escuta"). "He's been there" × "He has been there" também dá erro. Na d3-09, "4th floor" × "fourth floor" dá erro, assim como "13" × "thirteen".
- **Evidência:** no app de desenvolvimento, `comparar("He's been there.","He has been there.")`, `comparar("I'd gone home.","I had gone home.")` e `comparar("I have 13 cats.","I have thirteen cats.")` deram `certo: false`.
- **Correção sugerida:** em `comparar.ts`:
  - tratar `'s` e `'d` como coringas: no alinhamento, aceitar is/has e would/had;
  - estender `NUMEROS` até 100 e incluir os ordinais (4th = fourth).
- **Confiança:** confirmado por teste.

### 6. Legendas e Acento não contam em nenhuma habilidade
- **Gravidade:** baixo
- **Onde:** `ui/src/lib/pratica/dominio.ts:153-158`
- **Cenário:** fazer o ditado com legendas (`tipo: "legenda"`, Legendas.svelte:78) ou o treino de sílaba tônica (`tipo: "acento"`, Acento.svelte:39 e 61). Nenhuma das quatro habilidades lista esses tipos, então os acertos não aparecem em "Acerto por habilidade". A Conversa com IA, que é escrita, registra `tipo: "fala"` (ConversaIa.svelte:58) e conta como "Falar".
- **Correção sugerida:** pôr "legenda" e "acento" em "ouvir" (ou criar uma habilidade de pronúncia). Na Conversa com IA, registrar `escrita`, ou separar pelo `detalhe.modo`.
- **Confiança:** lido no código.

### 7. O tempo diário é guardado pelo dia UTC, e "7 dias" soma 8
- **Gravidade:** baixo
- **Onde:** `ui/src/lib/pratica/armazem.ts:259, 276-278`; `RelatorioPratica.svelte:36-37`
- **Cenário:** no Brasil (UTC−3), o que se lê depois das 21h entra no dia seguinte. Uma leitura de 31/12 depois das 21h entra no ano novo da Retrospectiva. `tempoTotal(agora − 7 dias)` compara `chave >= dia(desde)` e inclui 8 chaves de dia (hoje e os 7 anteriores).
- **Correção sugerida:** criar `dia()` com a data local (`toLocaleDateString("sv")`) e somar a partir de `dia(agora − 6 dias)`. Migração: as chaves antigas continuam válidas, só com o deslocamento de algumas horas.
- **Confiança:** lido no código.

### 8. A importação da prática perde o tempo do outro aparelho e não deixa importar o mesmo arquivo de novo
- **Gravidade:** baixo
- **Onde:** `ui/src/lib/pratica/armazem.ts:352-363`; `RelatorioPratica.svelte:76-84`
- **Cenário:**
  - Os valores `tempo:AAAA-MM-DD` só entram "se aqui não existirem". Num dia usado nos dois aparelhos, o tempo do outro é descartado, e esse é justamente o caso de juntar o PC com o iPhone.
  - Em `importarTudo`, `e.currentTarget` já é `null` depois do primeiro `await`, então `(e.currentTarget as HTMLInputElement).value = ""` lança TypeError. O campo não é limpo, e escolher o mesmo arquivo outra vez não dispara `change`.
  - Depois de importar, os números do bloco (tempo, domínio, erros) não são recalculados.
  - As palavras guardadas importadas não respeitam `LIMITE_CANDIDATOS`.
- **Correção sugerida:**
  - somar o tempo por tipo quando a chave começa com `tempo:` (ou guardar o tempo por aparelho);
  - guardar `const campo = e.currentTarget as HTMLInputElement` antes do `await`;
  - recarregar os dados do bloco ao terminar.
- **Confiança:** lido no código; o `currentTarget` nulo depois do despacho do evento é comportamento padrão do DOM.

### 9. Os eventos da prática crescem sem limite e são lidos inteiros várias vezes
- **Gravidade:** baixo
- **Onde:** `ui/src/lib/pratica/armazem.ts:109-116`; `dominio.ts:139`; `Trilha.svelte:38`
- **Cenário:** `eventos({desde})` faz `getAll()` do depósito inteiro e filtra na memória, sem usar o índice `em`. A Trilha chama `estadosDosPassos` 15 vezes em paralelo, e cada chamada lê todos os eventos. Com alguns anos de uso, são dezenas de milhares de objetos lidos 15 vezes ao abrir a aba no iPhone. As palavras guardadas arquivadas também nunca são apagadas.
- **Correção sugerida:** usar `index("em").getAll(IDBKeyRange.lowerBound(desde))` quando houver `desde`. No `dominio.ts`, ler os eventos uma vez e passar a lista para todos os passos.
- **Confiança:** lido no código.

### 10. "Palavras conhecidas": as partes não somam o total
- **Gravidade:** baixo
- **Onde:** `ui/src/lib/pratica/RelatorioPratica.svelte:70-74, 134-140`
- **Cenário:** o total soma aprendida + sei + vista + suposta, mas a lista mostra aprendida, sei, suposta e **estudando**. "Vista" fica de fora, e "em estudo" aparece embora não entre no total. Quem soma as partes não chega ao número grande.
- **Correção sugerida:** trocar "em estudo" por "aparecem nos cartões" (vista), ou mostrar "em estudo" separado do total.
- **Confiança:** lido no código.

### 11. Erros da Groq aparecem crus e em inglês, e uma resposta malformada gera erro técnico
- **Gravidade:** baixo
- **Onde:** `ui/src/lib/idioma/ia.ts:208-213, 228-230`
- **Cenário:**
  - Chave inválida ou limite de uso: a mensagem é `A Groq recusou (401): {"error":{"message":"Invalid API Key"…` com até 200 caracteres de JSON.
  - Sem rede: aparece "Failed to fetch".
  - Na Fábrica, se o `content` não for JSON válido, ou se `frases` não for uma lista, o `JSON.parse` ou o `forEach` lança "Unexpected token…" ou "lista.forEach is not a function".
- **Correção sugerida:** traduzir os códigos (401: "chave inválida, confira em Ajustes"; 429: "limite da Groq por minuto, tente em instantes"; falha de rede: "sem conexão"), validar com `Array.isArray(frases)` e trocar o erro técnico por "a IA respondeu fora do formato".
- **Confiança:** lido no código; a chamada real não foi testada (não há chave e não se enviam dados para fora).

### 12. Espalhar o pico e segurar os novos não tratam erro
- **Gravidade:** baixo
- **Onde:** `ui/src/telas/Relatorios.svelte:104-125`
- **Cenário:** se `nucleo.novosHoje` falhar no meio do laço, alguns baralhos ficam com −9999 novos e o `localStorage` não é gravado. O botão "devolver" não sabe o que devolver: só o dia seguinte desfaz. `espalhar()` também não tem `try/catch`, e o erro some sem aviso. No PWA o núcleo atende um pedido por vez e fica preso durante a sincronização, então a chance de falhar não é desprezível.
- **Correção sugerida:** envolver as duas funções em `try/catch` com aviso, e gravar `CHAVE_SEGURADOS` item a item, conforme cada baralho dá certo.
- **Confiança:** lido no código.

### 13. A resposta livre das situações aceita quase qualquer frase
- **Gravidade:** baixo
- **Onde:** `ui/src/lib/pratica/Roleplay.svelte:66`; `roleplays.json` (rp-entrevista "d": aceita "how", "like", "team", "people")
- **Cenário:** em "Pergunte como é o time", escrever "I like it" passa, porque contém "like". Basta uma palavra-chave como substring: "how" também casa com "show".
- **Correção sugerida:** comparar palavras inteiras (com `palavras()`) e exigir 2 palavras-chave quando a lista tiver palavras genéricas, ou tirar "how" e "like" da lista.
- **Confiança:** lido no código.

## O que está bom

- Contrastes (88 itens), Transformar e corrigir (65): conferi cada resposta e não encontrei nenhuma errada. Os índices estão dentro do intervalo, as opções não se repetem e cada frase tem uma lacuna só.
- As 4 situações (sem nó solto nem inalcançável, todas com fim) e as 15 capacidades da trilha apontam para itens que existem.
- Todos os áudios de diálogos, situações, ditado, fala conectada e falar existem.
- O intervalo de Wilson (`RelatorioPratica.svelte:23-28`) está certo.
- A trava da voz do Google está certa (franquias conferidas na página de preços do Google: Standard e WaveNet 4 M, Neural2 e Chirp 3 HD 1 M; conta em bytes, reserva antes, recusa vozes desconhecidas).
- A cobertura e o "faltam N para 95%/98%" estão consistentes entre si.
- O "não sei" que desfaz o "já sei" não apaga o estado anterior da palavra.

## O que não consegui verificar

- As chamadas reais à Groq e ao Google (não há chave, e não se enviam dados para fora).
- O microfone de verdade e o comportamento do iOS: o encerramento do PWA (achado 4) e o download do JSON ou CSV no PWA instalado.
- Os textos em inglês dos 1.186 textos e das 240 frases do ditado, item por item (só por amostra).
- As regras de `Escada`, `Reconstruir`, `OrdemOuvida`, `Legendas` e `Nivelamento`, que foram lidas só por cima.
