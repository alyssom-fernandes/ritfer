# Revisão de design

Como a interface foi avaliada e corrigida, em rodadas. Cada rodada: capturas de todas as telas e estados (`ui/tools/capturas.mjs`, com a coleção de demonstração inventada de `oraculo/colecao_demo.py`, restaurada antes de cada formato), cartões difíceis (`ui/tools/estresse.mjs`, com o baralho de `oraculo/colecao_estresse.py`: texto longo, imagem alta, cloze, resposta digitada), estados ruins (`ui/tools/estados.mjs`), pranchas (`ui/tools/montagem.mjs`) e avaliação por outras IAs (Grok, DeepSeek, Muse, Gemini; ChatGPT e Perplexity na primeira). Nada da coleção real foi enviado: só a demonstração.

## Notas dadas pelas IAs (0 a 10, nota geral)

| Rodada | Grok | DeepSeek | Muse | Gemini | ChatGPT |
|---|---|---|---|---|---|
| 1 | 8,3 | ~7,6 (média das dimensões) | 7,4 | ~7,0 (média das dimensões) | 8,2 |
| 2 | 8,9 | 8,6 | 8,0 | 7,6 | — |
| 3 | 9,2 | 8,8 | 8,3 | 8,1 | — |
| 4 | 9,4 | 9,0 | 8,6 | 8,4 | — |
| 5 | 9,5 | 8,8 | — | — | — |

A rodada 5 (15/12/2026) foi só com o Grok e o DeepSeek, nas mesmas conversas, com seis pranchas da coleção de demonstração (`dados/capturas/pranchas-r10`): computador, Baralhos e edição, estados ruins, acessibilidade, iPhone e estresse no tema claro. O Grok não viu regressão. O DeepSeek baixou a nota por "números que não fecham" e por textos que não existem no app (abaixo).

As respostas completas, e o que cada rodada mudou, estão nas notas de validação do projeto (`Flashcards/validacao/design-rodada-*.md`).

## O que as rodadas mudaram, em resumo

- Números que fecham: tempo da sessão é a soma do tempo em cada cartão; estimativa do plano arredondada para cima; o plano diz quantas revisões e em quantos dias, contando as de hoje.
- Estudo: cartão com o topo parado ao revelar, ampliado 20% em telas largas (o cartão mantém o CSS do modelo do Anki); verso longo com a pergunta recolhida em duas linhas no topo e a resposta logo abaixo; degradês só quando há mais conteúdo; imagem limitada a 40% da tela.
- Movimento com orçamento: batida 260 ms, cartão 240/110 ms, resposta 260 ms; nada segura a próxima carta; "reduzir movimento" desliga tudo.
- Compasso: altura da batida por nota (a cor não é o único código), vaga atual em contorno, texto para leitor de tela, barra dupla de partitura no fim da sessão.
- Ações de emergência: Adiar (-) e Suspender (S), na mesma pilha do desfazer.
- Celular: na tela Hoje, o plano vem antes do histórico; no estudo, os botões ficam na zona do polegar; o fim da sessão tem a ação embaixo; as dicas de tecla somem em tela de toque.
- Dados: painel de estado (coleção, sincronização, último backup) antes dos formulários; restaurar diz o que será trocado.
- Foco de teclado visível em todo elemento interativo (captura `03b-hoje-foco`).
- Depois da rodada 4: o fim da sessão não repete os números, o tipo do cartão saiu da tela de foco (fica para o leitor de tela), o aviso de "há mais" virou etiqueta no canto em vez de degradê sobre o texto, e a linha do ritmo voltou à altura anterior no computador.

- Rodada 5 (pedidos antigos atendidos): resposta digitada com a comparação do Anki; editar a nota no estudo (E), no desfazer do Anki; tela Baralhos com a árvore e a busca na sintaxe do Anki (/ ou Ctrl+K); estados ruins com fato, consequência e saída (sincronizando, servidor fora, sem internet, backup que falhou, restaurando, coleção vazia, baralho sem nada para hoje); som opcional na batida (Dados > Preferências, só no aparelho); acessibilidade com prova; ícone derivado da linha do ritmo.
- Depois da rodada 5: o intervalo lidera o botão da nota e o nome acompanha (Grok, pedido desde a rodada 2); marca do topo maior; o erro técnico (em inglês, da biblioteca de rede) fica num "Detalhe técnico" fechado; as contagens do Hoje ganham rótulo ("20 novos", "134 revisar"); o tempo por cartão abaixo de 1 s tem duas casas (5 respostas em 1,8 s são 0,36 s, não 0,4); o foco vai para "Cancelar" ao confirmar uma restauração; as pranchas dizem de que baralho é cada sessão e mostram a árvore aberta.

## Prova de acessibilidade (rodada 5)

`node ui/tools/capturas.mjs PASTA URL a11y` grava as capturas e o relatório:

- Contraste: medido no navegador em cada texto visível de seis telas (Hoje, Baralhos, busca, edição, Dados, estudo na frente e no verso), nos dois temas, contra o fundo composto de todas as camadas, com a opacidade dos ancestrais. Na primeira medição, 16 textos do tema claro ficaram abaixo de 4,5:1 (as cores das notas e das contagens usadas como texto, e duas opacidades sobre o grafite) e 1 do escuro. Com as cores de texto próprias das notas (`--nota-N-texto`) e sem as opacidades, nenhum ficou abaixo: o menor é 4,89:1 no claro e 5,22:1 no escuro (cerca de 530 textos por tema; os números exatos ficam em `contraste-*.json`).
- Zoom de 200% (janela de 640 x 410 em pixels CSS) e fonte do navegador em 24 px (150%): o plano, os botões das notas e as ações aparecem inteiros, com a página rolando; o botão da nota esconde a tecla quando fica estreito.
- Teclado na linha do ritmo: foco por Tab, setas (um dia), Page Up/Down (30 dias), Home/End; o dia é anunciado numa região `aria-live` ("Nenhuma revisão em 13 de dez. de 2026").
- Leitor de tela: ao revelar, ouve "Resposta: ..." (e se a resposta digitada bateu); ao responder, a nota e a data em que o cartão volta, lida do próprio cartão pelo núcleo ("Bom. Volta em 4 dias, sábado, 19 de dezembro.").

## Leituras erradas na rodada 5 (conferidas no código)

O DeepSeek citou "Sincronização Desligado", "o chave", "Importar ou sincronizar um Deck", "Estudar o pai", "Nada muda", "Sincronizado com..." e uma frase cortada no estado sem internet. Nenhum desses textos existe na interface (busca no código de `ui/src`). Os textos reais são "Desligada", "a chave de sessão", "Importar ou sincronizar em Dados", "Escolher outro baralho", "Nada mudou" e "Sincroniza com".

## Pedidos que ficaram para as fases seguintes do escopo

Captura rápida de frase; telas do próprio Anki embutidas (fase 0.7, parada antes de compilar, veja `docs/fase-0.md`); a linha do ritmo como "narrativa de silêncio" e textura no papel do tema claro (Grok; pedidos de gosto, que contrariam a Muse na rodada 4).

## Achados de funcionamento durante as rodadas

- Importar na primeira abertura falhava ("CollectionNotOpen"): a mensagem do Anki vem em português e o filtro antigo não a reconhecia. Corrigido; teste E do `nucleo_teste.py`.
- Rodada 5: a pilha do desfazer no estudo não era reativa, então o botão Desfazer ficava apagado depois de adiar ou suspender (o Ctrl+Z funcionava). Corrigido junto com a edição da nota.
- Rodada 5: a cópia original do `nucleo_teste.py` grava `lastUnburied` ao abrir a fila num dia novo (o agendador do Anki faz o mesmo); o teste A passou a aceitar essa chave.
- PWA: recarregar a página travava ao abrir a coleção salva (a abertura esperava a própria inicialização). Corrigido; testado importar, estudar e recarregar com o progresso preservado.

## Menos texto nas telas (22/12/2026)

O dono achou que várias telas tinham "uma poluição muito grande de textos", ao contrário de apps nativos como o
Duolingo, e mandou três exemplos: a folha dos atrasados, o fim da sessão e o ano de estudo. Antes de perguntar às
seis IAs, um roteiro contou o texto de cada tela no celular (390 px): palavras visíveis, frases, blocos de 15
palavras ou mais e dicas "?". Além das três, as piores eram Objetivo e metas, Privacidade, o Progresso inteiro,
Ajustes > Estudo e a frase embaixo da semana no Hoje. As seis receberam as telas, com quatro de referência já
limpas, e depois o antes e o depois.

O diagnóstico que se repetiu: não era a estética, era cada bloco explicar o sistema inteiro, no mesmo cinza, ao lado
do número que a pessoa veio ver. A regra que ficou:

- Um bloco de texto tem até 12 palavras e uma ideia.
- Nota embaixo de um controle só quando a consequência não é óbvia, em até seis palavras.
- Cada fato aparece uma vez por tela; o que é quantidade vira número com o rótulo curto, sem segunda frase.
- Cálculo, regra e "como funciona" ficam na Ajuda ou numa dica, não na tela de uso.
- No fim da sessão e embaixo da semana, no máximo uma linha a mais.

O que mudou, em resumo:

- Fim da sessão: o parágrafo virou uma fileira de números com o rótulo embaixo (respostas, tempo de estudo, cartões
  que voltam amanhã e os dias seguidos com o foguinho), no padrão dos dias seguidos do Hoje. No máximo uma linha a
  mais (o título novo ou a frase que hoje saiu de primeira). O desfazer passou ao ícone do topo, o mesmo do estudo.
- Folha dos atrasados: "170 atrasados.", as opções e o resultado com a data; a conta (tempo médio por resposta,
  tempo contado como no Anki) foi para a Ajuda.
- Hoje: embaixo da semana, uma linha: "Estudar hoje mantém a sequência." quando a sequência depende de hoje, ou a
  meta da semana ("Meta da semana: 1 de 4 dias."). O motivo da prática recomendada cabe numa linha curta.
- Progresso e ano de estudo: o número e o período, sem a aula; a régua do "perto de 90" só quando o número está
  longe dela; valores curtos (Sequência "182 dias", Recorde "200 dias", Título "Farol", Folgas "1 de 2"); o próximo
  título e a regra das folgas nas dicas; os nove títulos na Ajuda.
- Objetivo e metas, Estudo, Voz, Aparência e Privacidade: notas de uma linha ou nenhuma; na Privacidade, uma frase
  curta por destino.

Contagem no app, antes e depois (palavras visíveis): Hoje 99 → 76; folha dos atrasados 72 → 37; fim da sessão
39 → 29; Progresso 232 → 164; ano de estudo 61 → 42; Objetivo e metas 257 → 168; Ajustes > Estudo 112 → 61;
Privacidade 278 → 157. Nas notas de "limpeza do texto" que cinco das IAs deram ao antes e ao depois, na mesma
conversa (não independentes), a média foi de 4,2 para 7,0. Recusado: notação de painel ("13/dia · ~2 min", "1/4"), tirar o "por volta de" da data (é
estimativa) e esconder a Privacidade atrás de toques. Decisões do dono (22/12/2026): o título do fim e do Hoje
depois da cota virou "Feito por hoje." ("cota" soava a obrigação para três das cinco IAs da rodada 11), e o desfazer
do fim fica só no ícone do topo, por enquanto.

Depois do corte de texto, uma rodada nova, com quatro critérios e conversas novas, mostrou que o texto já era o
critério mais bem avaliado (média de 8,4) e que o que faltava era organização e estrutura (7,8). As seis pediram
as mesmas mudanças, e o dono mandou aplicar estas cinco:

- Fim da sessão: o corpo encosta nas ações, sem o vão no meio; "Voltar para Hoje" é a única ação cheia, e as
  outras viraram elos.
- Hoje sem a seção Baralhos, que repetia a aba.
- Progresso: a barra de hoje usa a cota do plano, a mesma conta do Hoje (antes, 157 no Progresso e "13 cartões"
  no Hoje); as porcentagens são inteiras; "Mais números" virou uma página própria.
- Ajustes: "Objetivo e metas", uma página longa com Salvar só numa parte, virou três seções curtas (Objetivo,
  Metas e sequência, Lembretes), cada uma com o estado real na lista, e tudo vale na hora. Os atalhos de teclado
  ficaram só na Ajuda.

O 10 não foi a meta: o pedido pôs o 9 no nível do Duolingo e dos apps da Apple, a mesma IA varia até 0,6 ponto
com o mesmo pedido, e elas mesmas disseram que não vale perseguir 10 em telas de consulta rara.
