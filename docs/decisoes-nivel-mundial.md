# Decisões da rodada nível mundial (22 a 24/12/2026)

Decisões tomadas por delegação, no pedido de 22/12/2026: o que ficou, o que foi recusado e por quê. O resumo está em `relatorio-nivel-mundial.md`.

## Estrutura e telas

- Três áreas (Hoje, Matérias, Progresso); matéria = baralho de 1º nível; buscar, criar e Ajustes em toda tela; página da língua com Trilha, Ler, Praticar e Cartões; outra matéria com Cartões e Prova.
- A Virada fica (4 de 4 votos na rodada 2). Quem viu: Virada 8,27, Faixas 7,66, Painel 7,59; com a Perplexity, que só leu: 8,27, 7,55 e 7,45.
- Voltar ao Hoje e ao Progresso mostra na hora o que já se sabia, só se nada mudou na coleção nem na prática. Recusado: mostrar o número velho depois de estudar e trocá-lo na frente da pessoa. A conta guardada vale dez minutos.
- Leituras iguais ao mesmo tempo saem uma vez só do núcleo; cada tela recebe a sua cópia.
- Tela grande: Ler com três colunas a partir de 1800 px e quatro a partir de 2336; Praticar com as quatro áreas lado a lado e "Seu progresso" atravessando; o botão do cartão do alto na ponta direita; busca na linha dos níveis. Recusado: coluna de 1040 px com um terço vazio.
- Trilha: o texto só ganha coluna própria a partir de 2336 px, para o cartão da lição não encolher.
- Hoje no computador em linhas empilhadas (dia, semana, botão), com o cartão da altura das três.
- Exercícios no computador seguem o palco do Estudo: cartão de 720 px que cresce, andamento no alto à direita, respostas curtas lado a lado, botão de 300 px.
- Tabela de cartões com o cartão ao lado; Resposta só a partir de 1700 px (106,25em); Erros só quando há; assuntos na lateral e em fita; "Novo baralho" nas opções; língua com vários baralhos abre folha; cartão com partes de imagem se edita na folha, os outros ao lado.
- Etapa B: o cartão do Hoje usa o `PalcoCartao`; voo com View Transitions; "Volta amanhã" ou "Amanhã voltam N. Um deles:"; tocar no cartão do Hoje abre na pergunta, Espaço já com a resposta; semana com nomes e meta só no computador; dias seguidos a partir de 2; número e monte no lugar do trilho; aba guardada por língua; matéria de língua sem pacote abre nos Cartões; S e @ suspendem; coluna de 620 px no tablet; próximos sete dias só quando há algo.
- Esc volta um nível em toda página com o botão Voltar; num campo, a primeira vez só tira o cursor.
- Mais ações numa folha só, com as teclas do Anki. A bandeira aparece como marca pequena com nome para o leitor de tela e não esconde a suspensão.
- O aviso com Desfazer é preso ao número do passo no Anki: 30 s com botão, 8 s sem; espera com o dedo ou o foco nele; com outra ação por cima, sai; confere o lugar a cada toque, tecla, voltar ou mudança de janela, e só se mexe se passou a tapar o que se toca.
- "Liberar hoje" sobe só por hoje o limite do assunto e dos de cima, num passo só do desfazer.
- Do pacote E3: a Ajuda mora nos Ajustes também no celular; "Começar do zero" continua (saiu depois, na rodada final das IAs); a coleção só nasce depois de baixar o começo da língua; objetivo e meta perguntados em linha no fim do Hoje, depois de 5 respostas ou 5 exercícios; seções dos Ajustes com endereço próprio.
- Matérias prontas também na primeira abertura, numa linha da mesma lista; quem escolhe só uma pronta cai direto no estudo dela; quem escreveu o nome e escolheu a pronta fica com a pronta; os downloads vêm antes de a coleção nascer.
- Tipos de cartão: campos mudam na hora com Desfazer; frente, verso e estilo com "Salvar"; o rascunho espera a pessoa voltar; tipos em uso primeiro; com um tipo aberto em janela de até ~1520 px a lista de seções sai para o cartão ficar ao lado. Recusado: prévia embaixo no notebook. A pergunta sobre sincronização completa só aparece com servidor ligado e uma vez por visita.
- Verificar a coleção num botão só, no lugar dos três menus do Anki, com o achado e a ação lado a lado, na própria tela.
- Excluir só tipo que nenhum cartão usa; copiar tipo.

## Cartão, letra e desenho

- Quadro do cartão: um quadro novo a cada desenho, com o anterior à vista até o novo ficar pronto; desenha uma vez só, já na largura medida.
- O assunto no pé do cartão espera a frente ser medida, em vez de aparecer e sumir.
- Letra em rem, com o `<meta text-scale>` para Android e Windows e a régua `-apple-system-body` no iPhone, entre 0,85 e 2 vezes; o cartão multiplica pelo mesmo fator e pela escolha dos Ajustes. Recusados: `zoom` na raiz; `env(preferred-text-scale)`; deixar só o ajuste próprio do app.
- Barras de navegação e de ações, bandeiras e o gráfico dos sete dias crescem só até onde a tela comporta; com letra bem maior as notas ficam duas a duas, linhas quebram e a palavra parte na sílaba.
- Título grande cresce com a letra do aparelho só até ocupar o que ocupava a 320 px no tamanho normal. Marca "tela apertada" na raiz, em vez de `@media` em `em`, que o iPhone não escala.
- Arranjo medido em letras em todo lugar; recusado: comparar a janela em px. Margem lateral numa variável só (`--beira`). Largura da página medida pelo `clientWidth`.
- Com letra bem maior, o Voltar dos exercícios vira só o ícone, com o nome para o leitor de tela. Na Prova, a data desce para baixo do número quando não cabe ao lado.
- Palavra que não cabe no cartão cede até 20 px, em vez de passar por baixo da dobra; palavra que cabe por menos de um pixel não se parte; medida da letra do cartão sem hífen.
- Tela baixa: o molde da frase guarda o lugar só das peças da resposta, e os respiros encolhem (recusado: reduzir a letra); o nome do botão de gravar fica ao lado dele, e a tradução encolhe um ponto (recusado: esconder a tradução).
- Cartão com partes escondidas: o nome de cada parte vai na propriedade `text` da forma do Anki e aparece grande na resposta; cores do Ritfer no cartão de fábrica e as do Anki no personalizado; prancha inteira à vista e, em cartão estreito, aproximada na parte perguntada; dar nome à parte é opcional. Prancha em pé em cartão deitado: texto de um lado e imagem do outro. Imagem ampliada abre pelo menos 50% maior que no cartão e na parte perguntada.
- Tabela e lista não mostram nome de arquivo de imagem ou som.
- Capa das matérias prontas proporcional ao cartão, com a mesma amostra em qualquer largura; no computador, quatro por fila enchendo a folha; vitrine com o lugar guardado por casas vazias.

## Estudo, plano e prova

- Olhar um cartão não grava nada nele: o que o Anki escreveria é desfeito na hora, numa transação. A "lembrança" só aparece em cartão já revisto.
- Sessão do plano diz a matéria do cartão à vista, e cada resposta conta na matéria dela no fim do dia. Matéria com plano: "O plano de hoje pede N cartões, somando as matérias." e "Estudar os N daqui". Escuta explica os novos que ficam fora.
- Conta do plano: o Hoje já diz o número de depois de montado, por previsão exata do núcleo, sem mexer na coleção. Recusadas: montar o plano ao abrir o app e segurar os novos enquanto o plano dura (decisão do dono).
- Prova com data: revisão final em baralho filtrado sem reagendar, que só existe durante a sessão; reta final de 1 a 7 dias, um quarto do tempo que havia; o que vence hoje fica por último; limite de novos só no baralho, reposto ao tirar a data; datas em `ritfer:provas`; "Plano por data" dos Ajustes vira a prova da matéria; faixa dos dias como fileira de montes; a parte do dia entra na sequência do Hoje com o nome da matéria; escolher o dia já mostra a faixa; assuntos do mais fraco ao mais firme; depois da prova a ação é marcar outra; de madrugada a conta segue o dia do núcleo.
- Desfazer do estudo alcança a resposta de antes de sair.
- A sincronização completa guarda antes a revisão final.
- Empate entre os cartões que mais escapam se resolve pelo cartão mais antigo, para a lista não trocar de ordem a cada visita.

## Línguas e lição

- Trilha e lição: o cartão da lição toma o lugar da capacidade na lista; partes Ouvir, Montar, Completar, Falar; níveis com os nomes do Ler; lição no Hoje e no alto do Praticar; quem abre pelo Hoje volta ao Hoje; até três lições por capacidade, nunca mais de duas seguidas; terceira frase vira ditado do B1 em diante; cada resposta grava no exercício de origem; tempo como "cerca de", depois a mediana medida; frases guardadas viram destaques, sem FSRS.
- Responder na lição tem tela própria; o fim só promete "Consigo" com 80% ou mais.
- Sem som, o ditado vira memória e não conta como escuta. O aviso de "sem som" sai inteiro uma vez por exercício; depois, uma linha (recusado: repetir a instrução a cada passo). Sem som, "ouça e repita" vira "leia em voz alta", sem botões que não fazem nada.
- Hoje só recomenda exercício de língua a quem tem língua.
- Nível de gramática só até onde há perguntas (B1), cinco por nível, do fácil ao difícil. Com quatro, o acaso chegava a B1 em 5,6% das vezes: aumentei as perguntas em vez de afrouxar o teste.
- Regras do Escrever: só marca o que tem alarme falso medido (teto de 1 em 5.000 frases do Tatoeba; 17 de 202.383 marcadas).
- Japonês: resposta livre comparada sem espaços; leituras do dia a dia; 方 lido かた, salvo lado ou comparação; letra nova apresentada antes de ser perguntada; "Que som é este?" em letras latinas; sem ヂ e ヅ no katakana; só reconhecer conta, escrever é treino, nunca trava e dá para pular. Leitura decidida pelo lugar na frase quando a palavra tem duas (開く, 通う e 通る, 行く e 行う, 間, 後).
- Alemão: papel antes do artigo; "Também vale" com no máximo duas ordens; só o segundo lugar marcado nos verbos separáveis. ß devolvido à lista de frequência; grafia anterior à reforma não volta.
- Homófonos do francês contam é aberto e fechado como iguais, como no ensino francês.
- Palpite de língua: código com número não é palavra, e uma palavra repetida não basta como prova.
- Frases de uma palavra: procurar no texto do pacote com todas as grafias; recusados: índice pronto dentro do pacote e um Worker; o japonês segue pelo corte que já vem no pacote. Palavras do dia mostra a palavra antes da frase.
- Cobertura dos textos calculada em fatias, só para quem o app já conhece, e a biblioteca só aparece na ordem definitiva (recusado: mostrar e reordenar na frente da pessoa).
- Japonês, letras na lição: até 4 novas por lição (3 com revisão, 2 se forem kanji), hiragana inteiro primeiro; uma pergunta só, antes da primeira lição ("Você já lê as letras do japonês?"). O hiragana fica completo na lição 35. Recusado: módulo separado só de letras, que atrasa a primeira frase. Commit `847b7e6`.
- Japonês, ajuda de leitura: letras latinas em cima da palavra até a pessoa saber o kana dela, depois furigana; muda em Ajustes, Línguas (Latinas, Kana, Nada). Grafia letra por letra ("arigatou"), a mesma da tabela de kana.
- Japonês, resposta digitada: vale em kana, com kanji ou em letras latinas; o kana aparece embaixo do campo. Recusado: converter dentro do campo, porque atrapalha o teclado do Android.
- A frase certa é dita depois da resposta em "Transformar e corrigir" e "Contrastes".
- Frase digitada errada por inteiro (menos de 40% das palavras certas, em frase de mais de 2): a tela mostra a frase certa e a da pessoa, uma embaixo da outra. Recusado: marcar palavra por palavra, que virava uma frase riscada e ilegível (`53eabaa`).
- Folha da palavra: nome de gente e de lugar sai como "Nome próprio", e criar o cartão vira botão de contorno; antes dizia "Palavra nova para você" para Kenta (`53eabaa`).
- Palavra composta do alemão leva ponto de quebra (`<wbr>`) entre as partes, para partir no lugar certo na tela estreita.

## Dicionário e textos

- Ordem das respostas: formas da lista; depois abreviatura, grafia antiga e erro comum; depois a escrita sem acento; e a palavra de origem rara só para quem não tem outra saída. Letra solta fora do dicionário e fora da conta da prova. A palavra comum vence a sigla de mesma grafia. Forma com verbete responde por si, não passa adiante até a origem da origem.
- Tradução proposta por IA só entra com prova independente ou lida por mim: aparecer no português das frases do Tatoeba com a palavra, ou sair da glosa inglesa do Wiktionary pelo dicionário do inglês; uma provada em cada classe garante o sentido. Recusados: aceitar tudo; ler as 3.500 linhas.
- Nome de gente não se traduz; cidade fica como nome próprio; sigla que existe em português fica.
- Português das traduções limpo na montagem, por regra e para todas as línguas, com detector na prova dos pacotes.
- Palavra alemã que também é plural de outra mais comum mostra as duas coisas.
- Textos livres: os livros da editora (StoryWeaver até o nº 145) têm erro isolado, que se corrige; os enviados pela comunidade saem quando o inglês é ruim. Saem 250 de 682, com motivo por texto; ficam versões de níveis diferentes da mesma história, e só uma de cada par igual; corrente da internet, cópia da Wikipédia ou poema de outro autor sai por falta de origem. VOA só com o que é produção dela. Crédito "Digitação corrigida aqui." nos textos mexidos.
- Título, saudação e assinatura em linha própria, por regra no montador.
- Corretor gramatical (LanguageTool) no GitHub sobre todo o acervo, como lista para ler.
- Japonês: as 15.000 mais comuns contadas na forma de dicionário (JMdict), e não nos pedaços do wordfreq (終わっ, 進ん). Traduções pelas IAs a partir dos sentidos do JMdict, revisão por outra IA e conferência minha.
- Japonês: palavra só em kana, curta, comum e sem marca de prioridade no JMdict sai, porque o verbete achado costuma ser outro (スマ virava um peixe); 231 boas ficaram por escolha à mão. Vocabulário de sexo, que o wordfreq traz da internet, também sai.
- Japonês: 買える leva a 買う, お城 a 城, e nome de gente ou lugar vira verbete com as letras latinas (健太さん: Kenta).
- Japonês: as 7.297 palavras que já tinham português do Wikcionário foram traduzidas de novo pelo JMdict, e valem as novas. Comparação: 5.275 têm tradução em comum com a antiga, 2.021 não; nas 40 sorteadas entre estas, a nova era melhor em quase todas (代理 estava como "laranja"). As palavras escritas só em kana foram lidas por mim, porque ali o verbete achado costuma ser outro (だれ virou "molho"): cerca de 370 linhas à mão. Recusado: juntar as duas listas (`21f1b9b`).
- "Por exemplo" vale como tradução quando abre a lista; no meio dela é sobra de corte (`21f1b9b`).

## Voz

- Tabela `voz.json` por língua mais regras, com o texto da tela intacto; composta alemã com hífen só para a voz; ano, data e hora por extenso; marca de língua fora dos fonemas; conferência pelas pronúncias do Wiktionary e pelo som.
- Segunda gravação só do que falhou, com reconhecedor maior e mais tentativas; a regravação só vence onde ficou melhor.
- Par de sons não se julga por transcrição: prova por escolha forçada; voz de reserva só em palavra solta.
- Vozes escolhidas por medida, não por ouvido: as mesmas 48 frases em cada voz livre, com o erro do reconhecedor, a naturalidade prevista e a certeza da língua, e gente de verdade (FLEURS) como régua. Recusado: insistir em regravar vozes "low" do Piper sem olhar alternativa.
- Voz com exemplo de licença não comercial ou de origem duvidosa fica fora (cosette, jean, pocket-tts-ja; kikiri só em último caso). Trocar voz sempre no mesmo lugar da lista, para não regravar as outras.
- Número escrito em algarismo pelo reconhecedor conta como a fala por extenso, com as leituras possíveis comparadas (recusado: afrouxar o limite).
- Alemão: Thorsten, Paul, Anna e Alba. Nas 48 falas curtas, erro do reconhecedor 0,006 / 0,023 / 0,000 / 0,008 e 1 / 3 / 0 / 1 mal entendidas; saíram Karlsson (8), Kerstin (3) e Ramona (7). As três novas são do Pocket TTS, CC BY 4.0. Fora: juergen (sem licença declarada), kikiri, cosette e jean. Commits `4b84680`, `b4291bd`.
- Francês fica com as quatro de antes: as do Pocket têm sotaque (17% a 39% dos sons errados, contra 9% a 15%).
- Frase curta do Piper sai com uma frase de apoio, cortada depois: Jessica foi de 13 mal entendidas para 4 em 48; Kerstin, de 0,235 de erro para 0,022. A mesma ideia vale para a palavra curta da Irodori (`0ae3946`).
- A voz que lê a palavra escrita (Pocket) recebe só número, data, ano, hora e telefone por extenso; as leituras feitas para o espeak não valem para ela.
- Interjeição e palavra de uma sílaba do inglês e do espanhol não se regravam: o reconhecedor não as distingue, e a gravação está boa.
- Japonês: o Kokoro foi reprovado (21% a 30% dos sons errados, contra 2,5% de gente lendo). Entra a Irodori-TTS v5 (MIT), com vozes criadas por descrição, sem copiar ninguém: nas frases inteiras, 0,3% a 2,6%. Recusados: irodori-cpu (script de terceiro), Qwen3-TTS (uns 3 vezes mais lento que o tempo real), Style-Bert-VITS2 (AGPL), pocket-tts-ja (não comercial).
- Japonês: um reconhecedor de sons confere cada fala contra a leitura em kana, porque o Whisper completa pelo sentido; se a voz lê o kanji errado, a palavra vai em kana na tentativa seguinte; áudio de mais de 8 s é conferido em pedaços, nas pausas.
- Japonês: a leitura da voz é calculada por nós; a escrita à mão só vale onde diz outra coisa. A letra sozinha sai sempre na mesma voz.
- Vozes desenhadas passam por uma peneira: oito amostras, e só as duas mais limpas vão à banca, porque a voz fala tão limpo quanto a amostra dela.
- Cache dos modelos de voz tirado do GitHub (o limite é 10 GB por repositório); instalação por tipo de voz em `motores-voz.sh`.
- Pares de sons julgados por duas opiniões (reconhecedor de sons e Whisper escolhendo entre as duas palavras), cada uma sem o próprio viés: compara-se a gravação com as do outro lado do par, não com zero (`c41f320`).
- Gravação refeita que saiu pior não vence: `ignorar.json` na pasta da leva manda usar a primeira. Foram 216 de 784 (`c41f320`).
- Vozes recusadas por licença: `juergen` do Pocket (origem sem licença) e a Kikiri.

## Outras matérias

- Acervo (24/12, o dono deixou por minha avaliação, com as línguas na frente): nenhuma matéria nova antes de as cinco línguas estarem no app; depois, conferir as 12 prontas com as IAs e só então ver se vale fazer outras. Recusado: tirar as 12, que já estão prontas e testadas.
- Baralhos prontos em JSON sob demanda, com notas nos tipos da própria pessoa e guid estável, em vez de `.apkg`; 12 matérias; crédito CC BY dentro do `<img>`; quem já tem o cartão fica com o dele; valor de multa e o que muda com o tempo ficam fora.
- Ficam na folha "Nova matéria", ao lado de criar a própria e da língua, com a busca pelo nome digitado; prévia de 6 cartões num arquivo pequeno, e o baralho só se baixa ao adicionar; ritmo de 5, 10, 20 ou 30 novos por dia, 10 de padrão, só no baralho que nasce; ordem por uma predefinição própria, "Baralhos prontos"; fora do cache do service worker.
- Vitrine: ordem que mistura desenho e texto; capa com o desenho solto, só de prancha em domínio público; a prévia começa pela prancha com partes escondidas; assuntos com a conta de cada um, abertos só na janela larga.
- Licença das imagens conferida por programa no Commons, com detector permanente. Fontes e licenças é uma seção dos Ajustes, lida dos manifestos.
- Lei com a ortografia de hoje (sem trema), sem mudar as chaves; cartão de lei sempre com o sujeito; amostra do Código de Trânsito com pergunta curta e típica da prova.
- Fórmulas na notação brasileira (sen, tg, cossec, cotg). Anatomia com os nomes em uso (tuba auditiva, meato acústico externo, nervo coclear).

## Núcleo, ferramentas e bateria

- Telas do Anki pelo pacote oficial `aqt` 26.11, aqui e no GitHub. Consulta SQL com `with` vai dentro de um `select` na ponte.
- pdf.js e Tesseract servidos pelo próprio app, só sob demanda.
- Dado grande que só se troca inteiro fica fora da vigilância profunda do Svelte.
- iPhone da bateria em máquina Intel, porque as arm64 faltaram três vezes.
- Detector de tela travada com limite folgado (1,5 s). Teste que não abre uma tela diz o que ficou no ar.
- A regressão de Progresso, Ajustes e abertura entra na bateria do GitHub.
- **Sincronização, conserto (`fbc16ff`):** com o relógio do aparelho atrasado, a chave juntada voltava à do servidor na segunda passada. A data da coleção passa a 1 ms depois da do servidor. É conserto da regra já aprovada (vence a mudança mais nova), e não mudança de protocolo; o dono precisa saber antes de publicar no oficial. Prova: o teste novo em Rust falha sem o conserto, e o oráculo com o Anki 26.11 passa 8 de 8 com ele e 7 de 8 sem.
- O dia do Anki (vira às 4 h) vale em todo nome de dia e data somada (`diaDoAnki.ts`), com teste que proíbe a conta à mão.
- O roteiro do oráculo afasta a virada do dia (`b551088`): a comparação caía quando o dia do Anki virava no meio.
- Instalação do navegador na bateria com limite de 5 min e 3 tentativas: um job ficou parado nela até os 45 min.

## Motivos dos testes mudados

- `regressao-progresso`: as listas de seções e buscas ganharam "Tipos de cartão" e "Fontes e licenças", que são telas novas; "prova" na busca leva à Ajuda e "Marcar uma data" saiu das Metas porque a data mora na aba Prova da matéria; a tabela do leitor de tela está dentro de uma `<div>`, porque tabela escondida alargava a página.
- `regressao-estudo`: o "Desfazer" da lição é procurado dentro da tela do exercício, porque o nome de um baralho na lateral também casava; o item "imagem com partes" cobra mais.
- `prova.mjs`: letra solta saiu do dicionário de propósito ("m: frade"), então não conta entre as palavras comuns sem verbete; o limite desceu de 45 para 32.
- `naMesa` conta a largura em letras no Chromium, porque o app troca de arranjo em `em`.
- `verificar-visual`: diz quem alarga a página; o detector de trava conta desde a tela anterior; tela que não abre registra onde estava e o que ficou no ar; `innerWidth` trocado por `clientWidth` (o detector de página larga era cego no celular emulado); a estante que encaixa cartão a cartão rola de propósito; a tela "ritmo" toca só no botão do plano, porque o mesmo seletor pega "Liberar hoje".
- `regressao-cartoes` começa com `verificar_banco`, porque a coleção de demonstração nasce com 799 cartões com histórico escrito por SQL e sem o horário da última revisão.
- `regressao-criacao`: lista colada abre "Vários", marcadores no "+" da frente no celular, cada item começa sem o rascunho do anterior, a medida espera o quadro pintado, "Esc volta um nível" toca em `main [data-secao]:visible` no celular, o item do Hoje olha o baralho do plano e não a chave guardada, e o item do aviso cobra mais lugares.
- `regressao-leitura` espera 450 ms ao abrir uma seção dos Ajustes, e `varredura-exercicios` também, por causa do filtro de toque duplo.
- `regressao-prova` não mede de lado o que está na fita que rola por desenho.
- "abertura: sem internet" agora bloqueia também `/baralhos/indice.json`.
- Os itens das telas do Anki deixaram de ser "pulados".
- Pela navegação e pelo desenho novos: rótulo "Mais um cartão por texto"; navegação de três áreas; trilho trocado por número e monte; virada de 420 para 320 ms; som em lotes; níveis até B2; acervo novo; recomendação lida pela função do Hoje; Alt+4 abre os Ajustes; "Acento dos cognatos" se responde lendo; Ajuda dentro dos Ajustes; entrar no estudo pelo botão Começar; lista virou tabela; assuntos em fita e lateral; perfil em disco no WebKit; importar a planilha parte de Matérias; trecho da 3ª lição; matéria de prova criada pelo próprio teste visual; ordem nova das áreas no iPhone; esperas por condição; Trilha nova; "Agora não" sumiu da abertura; "Objetivo e metas" virou "Metas e sequência".
- Trilha: altura medida na hora do clique; língua nova começa por "Nova matéria"; a "conversa inteira" sai da lição antes; "treinar verbos" espera o filtro de toque duplo; o campo da oclusão se chama "Matéria".
- `licao.teste.mjs`: com letras, a lição tem 2 perguntas, 2 frases a montar e 2 de notar, para caber no mesmo tempo; sem letras, nada muda.
- `regressao-licao.mjs`, fala comprida: no japonês conta a palavra pelo corte do pacote e lê a frase sem a leitura que vai em cima.
- `iphone.mjs`: até 5 tentativas no toque depois de mudar a letra do sistema, porque o simulador recusa enquanto refaz a página.
- `verificar-visual` (exercícios): abre as gavetas do Praticar uma por vez, como o dedo faz; abrir as cinco no mesmo instante fazia umas fecharem as outras e o teste não achava a tela.

## Detectores novos (com a prova de cada um)

Provados (falham sem o conserto): palavra que passa da dobra ou se parte no cartão (`palavrasDoCartao`); largura e margem escritas à mão (`larguraNaMao`); capa das prontas que corta o texto; tela travada; texto por cima de texto e Hoje apertado (12 → 0); aviso que tapa o que se toca; textos livres com sobra de página (183 → 0); verificação que sai da tela; banco que pede conserto depois de uso comum; estado limpo antes de ser lido.

Também permanentes: pedidos presos quando uma tela não abre; fala mais comprida da lição, com e sem som; português malfeito nos pacotes; números na prova da voz; quem alarga a página; folha das prontas cheia no computador; sugestão atrás do botão; busca de frases igual ao corte inteiro; título sem teto de largura; letra em px; letra do sistema no simulador do iPhone; `RITFER_LETRA` em qualquer teste; painel que rola de lado; tabela escondida; voltar lento; palpite de língua; fonemas; leitura da voz; aviso de uma ação; liberar hoje com assuntos; regras do Escrever com alarme falso medido; novos previstos com o plano; Hoje com plano; a completa não leva a revisão final; ordem e ritmo do baralho pronto; matérias prontas; todo pacote com crédito; licença de cada imagem no Commons; o que vai ao ar é o que está em `conteudo/materias`; nome da parte; prancha inteira; sair e voltar não apaga o desfazer; Esc volta um nível; nada do que a tela lê apaga o desfazer; gramática do acervo; bandeira não esconde a suspensão; ações em lote com desfazer; teclas do Anki; olhar um cartão não muda o cartão; tipos de cartão pela tela; nível da gramática com o acaso medido; leituras do japonês pela frase inteira; ordem fixa dos que mais escapam.
- Hoje aparece inteiro, e a conta chega sem empurrar: falham no app de antes a 390 e a 1280. Foco no título ao chegar a uma tela: não foi rodado no app de antes.
- Volta rápida ao Hoje e ao Progresso, com limite de 500 ms (a meta do app é 200 ms): no app de antes, 604 ms no Progresso.
- "Mais natural" não mostra chave de gravação no lugar da opção: trava no montador e teste na tela.
- Letras latinas do japonês contra a leitura conferida da voz: 7.022 de 7.022 em 6.585 frases. Achou seis erros de verdade (800円, 買う, ぶり, 302号室, 開く, さっか), já consertados.
- `irodori.teste.py`: corte depois da pausa e áudio comprido partido nas pausas, 18 casos.
- `montar-lingua.teste.mjs`: leva nova × antiga, `ignorar.json`, leitura, formas e nomes do japonês, 9 casos; roda na bateria.

## Para o dono decidir (recomendação no relatório)

- Mídia em banco próprio, em vez de na memória (medir num iPhone antes).
- Não sincronizar a prática pelo AnkiWeb agora.
- App do Windows: `'wasm-unsafe-eval'` na regra de segurança, para o leitor de foto funcionar.
- Cartões que já têm "última revisão em 1970" gravada (pelo Anki ou por versão anterior do app): não consertei sozinho, porque agendamento é dele; "Verificar a coleção" conserta, mas pede uma sincronização completa, como no Anki.

## Pacotes instalados

pip em 22/12: fugashi, unidic-lite, jaconv, wordfreq, mecab-python3, ipadic, pillow, num2words; em 23/12: piper-tts 1.9.2 e onnx; aqt 26.11 só baixado. npm em 23/12: pdfjs-dist 6.5.438 (Apache-2.0), tesseract.js 7.0.0 (Apache-2.0), @tesseract.js-data/por 1.0.0 (MIT). Só nas máquinas do GitHub: LanguageTool e Java; torch, torchaudio, pocket-tts, kokoro, misaki[en], UTMOS e faster-whisper.

pip em 24/12: pyopenjtalk-plus 0.4.1.post11, pydantic 2.14.4 (com annotated-types e typing-inspection), sudachipy 0.7.0, sudachidict_core 20261015.

## 24/12: sorteios, dicionários, áudio e acabamento

- `cd6274a` "Sons parecidos": a voz é sorteada por par, só entre as que separam o som; `conteudo/<l>/pares-fora.json` tira uma voz de uma palavra. Alternativa recusada: esconder o grupo inteiro.
- `6e4f749` a chave do áudio nasce do texto já com as aspas e os espaços da língua (`textoDaVoz`), igual na lista e no pacote.
- `8408060` kanji solto do dicionário mostra a leitura do sentido ensinado (`conteudo/ja/leitura-verbete.json`).
- Sorteio, semente 1: francês, japonês e inglês reprovados por mim no dicionário (sentidos frouxos em palavras comuns); alemão aprovado. Em vez de remendar os itens sorteados, reli à mão as mais comuns: 10.000 do francês, 5.000 do alemão e 5.000 do inglês (638 linhas em `conteudo/en/revisao.txt`), e sorteio de novo com outra semente.
- Não fazer outra rodada de revisão do dicionário japonês pelas IAs: o sorteio confere.
- Alemão só com a grafia da Alemanha (ß): 9 frases vinham com a suíça; detector em `conferir.mjs`.
- `regressao-proprios.mjs`, rodadas: o teste esperava a fala, não o par; numa máquina lenta respondia pelo par anterior. Agora espera os dois.

| Decisão | O que ficou | Recusado | Por quê | Commit |
|---|---|---|---|---|
| Vozes do japonês | haruka#1 e yui#1 (f), kenji#1 e ren#8 (m), da Irodori | aoi#1, mio#3, naomi#3, ren#5, Kokoro | melhor nota com menos frases mal entendidas (yui 2 de 48, ren#8 1 de 48); o Kokoro errava 21% a 30% dos sons | 071b262 |
| Limite de erro do japonês | 6% nos sons em frase, 12% em palavra curta | 12% em tudo | gente do FLEURS fica em 2,5%; 12% de uma frase deixava passar um kanji lido errado | 071b262 |
| Voz que não separa um par de sons | sai só daquele par | regravar tudo ou tirar o par | as outras vozes separam; no espanhol, 6 de 140 | pares-fora.json |
| Definição no lugar de tradução | não entra no dicionário (detector em `pt.mjs`) | deixar | "fazer algo ficar azul" não serve de resposta num cartão | 8db00b5 |
| Reconhecedor calado na 1ª frase | partir o áudio em toda pausa de 0,5 s ou mais | aceitar a fala sem conferir | o som estava lá (medido nas pausas de 4 falas); ele é que perdia o que vinha antes de ~0,9 s de silêncio | 1bf2888 |
| Hoje de quem só estuda língua | lição do dia no cartão grande | "Criar cartão" | H4 da fila: quem disse que quer inglês não quer criar cartão | 4efe179 |
| Progresso sem respostas | uma frase, o que há para hoje e um botão | seções vazias | tela larga ficava solta | e38847e, 449f4c6 |
| Prontas nas Matérias do computador | aparecem embaixo com até 6 matérias, vazadas | só na folha "Nova matéria" | metade da janela vazia; some para quem já tem muitas | 28c98c2 |
| Pares de sons fracos | regravar em 4 jeitos e ficar com o que a medida separa | tirar o par | alemão: 1 de 140 gravações fora (eram 23 de 140); francês: 6 de 168, nenhum par com menos de duas vozes (eram 8) | 30c34d1, f116991 |
| Fala toda em maiúsculas | a voz lê a versão em frase | mudar o texto | aviso colado na porta é escrito assim mesmo; a voz soletrava | 30c34d1 |
| Japonês, primeira frase engolida | do 3º sorteio em diante, frase por frase, com 0,3 s de pausa | trocar a voz do personagem | o personagem não pode mudar de voz no meio da conversa | f116991 |
| Perguntas do inglês que davam gênero a quem narra | reescritas (12) | deixar | a leitura às cegas mostrou que "ele" não estava no texto | 70d6292 |
| Lacuna de lista (Constituição, Trânsito) | mostrar os outros itens na ordem da lei e "…" no trecho cortado | uma lacuna por item, sem contexto | três cartões do sorteio 1 aceitavam mais de uma resposta | 9ac6672, ea0db29 |
| Matérias prontas, sorteio 2 | aprovadas: 100 lidos por mim e por Gemini, DeepSeek e Muse, nenhum erro confirmado | — | os apontamentos comparavam com a lei antiga (repouso de 2 dias é da EC 141/2026; art. 214 I e II é gravíssima, IV e V é grave) | ea0db29 |
| "Mais números" no computador | lista à esquerda, um assunto aberto ao lado | gavetas em duas colunas | gavetas fechadas deixavam a janela vazia e abrir uma empurrava a outra | 93dc8da |
| Prática sem dado | a seção só aparece com o que mostrar | tabelas de zeros | seção de zeros não ajuda ninguém | 93dc8da |
| FLEURS (gente de verdade no ditado) | depois do acabamento, se couber | agora | pede tela nova; a voz das lições já passa na conferência | — |
| "Lição em japonês" na bateria | entra junto do pacote | já | sem o pacote no app o teste não tem o que abrir | 33fcfe8 |
| Cartão com mais de 150 letras | letra de leitura (peso 500, largura normal, até 30 px), igual na frente e no verso; última linha da lacuna em letra miúda | manter o cartaz e só diminuir | um artigo de lei em negrito estreito cansava, e a fonte da lei saía do tamanho da pergunta | 094370d |
| Letra da frase em japonês nos exercícios | kanji e kana contam 1,9 letra | contar como letra latina | a frase passava da altura no iPhone | 3f6ccaf |
| Forma conjugada na prova do dicionário japonês | aceitar o pedaço (思っ) quando a palavra inteira (思う) está no dicionário; letras latinas fora da conta | pôr os pedaços como verbetes | o corte de palavras parte a conjugação, e pedaço não é palavra | 071b262 |
| 19 falas japonesas de uma sílaba acima do limite | ficam | tirar o som | o reconhecedor não entende sílaba solta nem quando ela está certa; a gravação melhor de três foi escolhida | 071b262 |
| Letra que não se ouve (sem som) | pula a pergunta de ouvido; se o som falhar no meio, as opções novas ignoram o toque dos primeiros 500 ms | avisar que não há som | a pergunta trocava debaixo do dedo e quem acertava levava erro (9 de 11) | ac87861 |
| App do Windows e os 437 MB de pacotes | pasta `acervo` ao lado do programa, por protocolo próprio | embutir; ou baixar do endereço oficial | embutir não cabe na memória desta máquina; do oficial, só depois de publicado, e pede internet | 70039c5 |
| Letras latinas dentro do japonês | sempre Mona Sans | a do sistema | a do sistema muda de largura entre aparelhos e a frase passava da tela | 8547c08 |
| Regra de estilos do app do Windows | desligar só o código de uso único que o Tauri põe em `style-src`; a regra de scripts segue inteira | recalcular o código para cada cartão | o cartão mora num quadro à parte, que herda a regra e perdia todos os estilos | 70039c5 |
| Frase japonesa que passa da tela | cede até 20 px e depois aproxima as linhas | rolar a página | exercício não rola; a leitura em cima continua legível | 8547c08 |
| Peça de montar em japonês | usa o corte e a leitura da frase de origem | cortar a peça sozinha | a mesma palavra aparecia com duas leituras | 8547c08 |
| Barras de rolagem no Windows | finas, na cor do app, com lugar guardado | as do sistema; ou escondidas | as do sistema eram brancas e largas; escondidas, quem usa só o mouse não vê que a tela rola | 0425023 |
| Algarismos tabulares | nunca | só nas tabelas | na Mona Sans o 1 e o 0 trocam de desenho e parecem de outra letra | 0425023 |
| Foto no cartão | cede altura até 120 px para a pergunta aparecer | rolar sempre | a bandeira quadrada escondia a pergunta | 0425023 |
| Aviso com Desfazer no computador | ao lado da lateral, sobre as listas | centro da janela | no centro ele batia no painel do cartão e subia para cima dele | 0425023 |
| Tradução da palavra tocada | a do sentido que ela tem na frase: decide a tradução da própria frase, depois a palavra de antes; só muda a ordem do dicionário | a primeira do dicionário | "a cough" dizia "tossir"; nos textos, a tradução à vista aparece na frase em 72,8% (inglês), 84,6% (espanhol), 68,9% (francês) e 65,8% (alemão) das palavras de conteúdo, contra 60,5, 77,6, 61,9 e 54,5 | a7f60fb |
| Língua do baralho | amostra dos novos, do meio e dos velhos, com um voto por cartão | os 60 mais novos somados | 8 cartões de Direito criados num baralho de inglês com 800 o tiravam do Inglês | e02db0b |
| Leitura no teclado | setas andam pelas palavras, Enter guarda | só Tab | 54 palavras no Tab não é caminho | a7f60fb |
| Ouvir no computador | cartão, e ao lado a fila e "Como tocar" recolhido | os ajustes abertos em cima | abertos, espremiam a fila em duas linhas | 1cd50ef |
| Ler no computador | tipo e ordem ao lado da busca | atrás do botão Filtrar, como no celular | há largura, e o botão escondia o que estava ligado | ef76542 |
| Letra do sistema a 200% no computador | menu e índice em rem, sem partir palavra | largura fixa | "Ma-té-rias" saía em três pedaços | d11d4a9 |
| Ditado do fim da lição | no A1, a frase mais curta | a que a pessoa errou, ou a mais comprida | a primeira lição da vida fechava com 14 palavras de ouvido | 25d4c49 |
| Quem erra a frase inteira | "A frase era esta" | "14 palavras passaram despercebidas" | contar tudo como distração soa a deboche | 25d4c49 |
| Hoje depois da lição | "1 lição feita hoje" e "Fazer mais uma lição" | o mesmo cartão de antes | parecia que a lição não tinha contado | 25d4c49 |
| Exercícios de falar no teclado | Espaço grava e para, Enter segue, à vista no computador | só no mouse | a lição travava no teclado no passo de repetir | 25d4c49 |
| Hífen com letra grande | só em palavra de 15 letras ou mais, e nunca em título nem menu | em qualquer palavra | saía "Consti-tucional" com lugar para a palavra inteira | faeb2ee |
| Link dentro de texto | cor do texto com o traço da marca | azul do navegador | o azul não é do app e some no escuro | faeb2ee |
| Primeira abertura no celular | as línguas em duas colunas, "Matérias prontas" numa linha inteira, e o cartão de exemplo cede altura | lista em fila | a 390×844 "Matérias prontas" e "Outra matéria" ficavam atrás do botão, sem sinal de que a lista seguia | 02470d8 |
| "Já existe pronta" ao escrever o nome | palavra ampla (direito, história, química) só vale se o resto também combinar | qualquer palavra igual | "Direito Civil" sugeria a Constituição Federal | 02470d8 |
| Data da prova ainda por marcar, no computador | a linha dos dias aparece vazia, no lugar em que os montes vão cair | só a pergunta, com meia tela vazia | a pessoa vê o que a data vai preencher | 9c37b04 |
| Nível dos textos no Ler | o nome do nível ("iniciante") fica no filtro, e a linha diz só "A1, 42 palavras" | repetir "A1 (iniciante)" em cada linha | cada fato uma vez por tela; no celular o filtro só tem lugar para a sigla, e o nome fica na linha | 54df24e |
| Voltar das opções de um baralho | diz para onde leva ("Cartões" ou o nome da matéria) | sempre "Matérias" | na página da língua havia dois "Matérias" que levavam a lugares diferentes | 54df24e |
| Pergunta do objetivo | espera o Hoje estar na tela | aparecer assim que a tela abre | por um quadro ela ficava sozinha e depois era empurrada | 54df24e |
| Da primeira abertura para o estudo | o cartão escolhido voa e cresce até o lugar dele | tela vazia e cartão entrando de novo | cinco quadros quase vazios em 25 por segundo | 807db13 |
| Continuar nos exercícios | o cartão respondido sai pela esquerda e o próximo sobe, como no estudo | troca seca | o mesmo gesto em todo o app; quem sai é uma cópia, então o toque seguinte já vale | 368c053 |
| Último cartão da sessão | fica na mesa até a conta do fim chegar e sai como os outros | mesa vazia enquanto a conta é feita | com a conta atrasada de propósito eram 33 quadros vazios | 368c053 |
| Título novo da sequência | um cartão com o título de antes, que vira para o novo | uma linha de texto | é raro, e o pedido dá capricho dobrado a este momento; nesse dia ele toma o lugar da pergunta que volta amanhã | 368c053 |
| Arquivo solto na janela | vira cartões em qualquer tela | só na tela de criar | o navegador abria o arquivo e tirava a pessoa do app | 4796f62 |
| Cronômetro do Anki | aparece junto dos botões do alto quando a opção do baralho pede, e para no teto dela | sempre à vista, ou só nas informações do cartão | é o que a predefinição da pessoa já diz; de fábrica vem desligado | 9ca2c3d |
| Avanço automático | Shift+A ou "Mais ações", com os segundos e as ações das opções do baralho; uma janela por cima para a conta | tela própria de ajustes no Ritfer | as opções já existem no Anki e valem nos dois; no celular a linha só aparece se houver segundos marcados | 9ca2c3d |
| Nota inteira | `=` adia e `!` suspende a nota, como no Anki | só o cartão | quem vem do Anki usa os quatro atalhos | 9ca2c3d |
| Bandeira do cartão | vem com o cartão da fila | guardada só na tela | a bandeira posta no Anki não aparecia no estudo | 9ca2c3d |
| Matéria sem cartões | um cartão vazado que abre direto a criação em "Vários" | a busca e os botões de sempre, sem nada a mostrar | o primeiro passo é colar um texto | 3651e38 |
| Língua sem o pacote | a porta diz o que vem e fica na tela até a Trilha ter o que mostrar | trocar para a Trilha ao fim do download | eram até 21 quadros só com o título, num aparelho lento | 3651e38 |
| Progresso de quem ainda não estudou | a semana em peças vazadas, de hoje em diante | gráficos zerados | mostra o que o estudo vai preencher | c263786 |
| Primeira abertura (rodada final das IAs) | seis linhas só com o nome; o tamanho uma vez, embaixo do botão; as prontas dentro de "Outra matéria" | tamanho em cada linha, "Matérias prontas" e "Começar do zero" à vista | as seis IAs apontaram escolhas demais; "Outra matéria" sem nome já é começar do zero | 2b52e96 |
| Fim de uma matéria | cartões com o número dentro, cheio o que foi e vazado o que falta; "Estudar Espanhol" | montes de riscos e "Continuar" | quatro das seis acharam frio; a peça é a mesma da semana e da lição | 2b52e96 |
| As quatro notas, para quem começou aqui | nas oito primeiras respostas, o botão diz o que a nota significa | tela de explicação; texto a mais | ensina no lugar em que se decide, sem acrescentar palavra | 2b52e96 |
| Texto nos cartões dos exercícios | no alto, como no estudo; no meio só o que se toca, a letra e o botão de ouvir | sempre centrado | o estudo e os exercícios pareciam dois apps; e a pergunta deixa de andar ao virar | 82e63ad |
| Pedidos de áudio (`conteudo/audio`, 5,5 MB) | ficam no repositório | apagar no fechamento | é com eles que o áudio se gera de novo, frase por frase | já estavam |
| Matéria pronta na primeira abertura | "Começar" direto na folha dela; "Escolher mais" volta à lista | sempre voltar à lista e tocar em Continuar | a tarefa 1 no celular estava 3 s acima da melhor medida do app antigo | `c1ccca0` |
| Semana do Hoje no celular | a letra do dia embaixo de cada peça | sem rótulo | sem ela, a peça de hoje não dizia que dia era | 2b52e96 |

### Testes mudados nesta parte, e por quê
- `motor.mjs`, `KANA_INTEIRO`: no Windows os testes medem com Meiryo, de largura cheia, como iPhone e Android; a letra que o Windows escolhia escondia o estouro.
- `motor.mjs`, barras de rolagem à vista: o Playwright as escondia, e um defeito delas só apareceu no app do Windows.
- `regressao.mjs`, "C1 controle": a primeira resposta é gravada por inteiro e só então as gravações ficam presas. Antes, uma gravação do app em curso às vezes salvava a revisão, e o controle passava ou falhava por sorte.
- `regressao-licao.mjs` e `regressao-proprios.mjs`: procuram o cartão virado fora da cópia que sai pela esquerda; por 0,34 s há dois na tela.
- `verificar-visual.mjs`: espera a troca de tema acabar antes de medir contraste; no WebKit com a máquina cheia, media a cor no meio do caminho.
- `regressao-progresso.mjs`: o app instalado passou a buscar as línguas na pasta ao lado; o teste serve essa pasta.
- `varrer-erros.mjs`: percurso refeito para as três áreas e a tela de criar; o que ele acusa não mudou.

- `varredura-exercicios.mjs`: desconta as frases do próprio pacote do detector "fala em inglês" ("O senhor fala inglês?" é frase do alemão).
- `regressao-licao.mjs`: mede depois do quadro pintado; antes media entre o botão nascer e a frase ceder.
- `regressao-criacao.mjs`, `regressao-cartoes.mjs` e `regressao-estudo.mjs`: escolhem o campo de arquivo pela tela; o app ganhou um campo global, que os seletores soltos pegavam primeiro.
- `regressao-licao.mjs`: no teclado, a segunda fala segue com Enter, sem gravar.
- `regressao-progresso.mjs`, abertura: as prontas são procuradas dentro de "Outra matéria", onde passaram a morar, e o teste falha se voltarem à primeira tela. "Mostrar tudo" some sozinho quando a conversa acaba: o toque tem prazo curto e a volta seguinte segue. Detector novo: o botão principal fora da tela (falhava em 42 px no WebKit, com o aviso de áudio).
- `varredura-exercicios.mjs` e `iphone.mjs`: começam por "Outra matéria" e "Continuar", já que "Começar do zero" saiu.
- `regressao.mjs`, "C1 controle": nos dois lados só vale a gravação segurada; antes, outra gravação do app às vezes salvava a revisão e o controle falhava por sorte. A ordem do app passa sozinha, e a antiga perde.
