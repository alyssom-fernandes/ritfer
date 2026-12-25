# Relatório da rodada nível mundial (22 a 24/12/2026)

Pedido de 22/12/2026: computador tão bom quanto o celular, cinco línguas, cartões para qualquer matéria, acervo maior e acabamento de estúdio grande. Feito no ramo `nivel-mundial`; publicado no endereço oficial em 25/12/2026, com o ok do dono.

## 1. Antes e depois, por gravidade

Quatro pessoas às cegas e quatro especialistas usaram e leram o app de 22/12. A fila única juntou o que acharam; cada GGG e GG foi reproduzido por mim, conferido no código ou visto por quem usou, antes do conserto.

| Peso | Achados | Consertados | Falso alarme | Decisão do dono |
|---|---|---|---|---|
| GGG (perde dado, engana ou trava) | 26 | 24 | 1 | 1 |
| GG (atrapalha de verdade) | 67 | 67 | 0 | 0 |
| G com número próprio | 6 | 6 | 0 | 0 |

O falso alarme (H5) era da ferramenta que envelhecia a coleção. O que ficou com o dono é o D3, a mídia inteira na memória do navegador (seção 8).

Os que mais pesavam:

- **Respostas perdidas.** Com duas abas abertas, a aba velha gravava por cima: 4.980 respostas voltavam a 4.975. Atualizar o app com a gravação falhando perdia 3. Os dois têm teste permanente.
- **Toque duplo.** "Mostrar resposta" já respondia "Bom" sem a pessoa ver o verso. Vale para o app inteiro.
- **Voltar do sistema** saía do app e jogava fora o cartão que se escrevia.
- **Hoje que se contradizia:** "Feito por hoje" com 36 vencidos, e três números diferentes em três telas para o mesmo dia.
- **Sincronização com relógio atrasado:** uma preferência mudada no aparelho voltava à antiga na segunda passada (`fbc16ff`). Achado durante a rodada, fora da fila.

## 2. O que existe agora

**Computador.** Navegação lateral, tabela de cartões com o cartão ao lado, botão direito, seleção de vários, arrastar para a matéria, ordenar por coluna, teclas em tudo. Ler vai a quatro colunas e Praticar mostra as quatro áreas lado a lado. Em "Mais números", lista à esquerda e um assunto aberto ao lado.

**Cinco línguas.** Cada uma é um pacote que só baixa quando a pessoa escolhe, com lição pronta de uns 5 minutos, Trilha do A1 ao B2 e áudio.

| Régua | Meta | Inglês | Espanhol | Francês | Alemão | Japonês |
|---|---|---|---|---|---|---|
| Textos próprios | 300 | 319 | 300 | 300 | 300 | 300 |
| Contrastes | 30 | 30 | 30 | 30 | 30 | 30 |
| Diálogos | 40 | 40 | 40 | 40 | 40 | 40 |
| Situações | 15 | 15 | 15 | 15 | 15 | 15 |
| Transformar e corrigir | 200 | 200 | 200 | 200 | 200 | 200 |
| Perguntas para falar | 60 | 73 | 60 | 60 | 60 | 60 |
| Ditado | 600 | 600 | 600 | 600 | 600 | 600 |
| Capacidades na Trilha | 45 | 45 | 45 | 45 | 45 | 45 |
| Palavras no dicionário | 15.000 | 21.276 | 18.838 | 18.483 | 19.645 | 21.488 |
| Itens dos exercícios próprios | sem meta | 205 | 189 | 190 | 217 | 515 |
| Frases do Tatoeba | todas as aproveitáveis | 202.383 | 70.348 | 30.125 | 21.404 | 4.406 |
| Textos de fonte livre | sem meta | 615 | 0 | 0 | 0 | 0 |
| Áudio, em minutos | tudo falado | 292 | 278 | 281 | 281 | 351 |

Em 22/12 só havia inglês, com 11 contrastes, 12 diálogos, 4 situações, 65 itens, 22 perguntas, 240 ditados e 15 capacidades. A prova dos pacotes (`conteudo/ferramentas/prova.mjs`) faz 317.964 conferências, todas certas.

**Sorteio de 100 itens por língua**, com semente fixa, julgado pelas IAs sem saber a origem e conferido no dicionário (até 2 erros de língua e nenhum de sentido): as cinco passaram. Espanhol passou no terceiro sorteio; francês, inglês e japonês, no segundo; alemão, no primeiro. Dois passaram com ressalva: no francês havia um sentido fraco e, no japonês, dois sentidos a mais no dicionário. Os três foram corrigidos. Quem reprovou teve as palavras mais comuns relidas à mão, 10.000 no francês, 8.000 no espanhol e 5.000 no inglês (no alemão também, sem ter reprovado), e um sorteio novo.

**Áudio.** Cada fala foi conferida por um reconhecedor e regravada quando divergia. No japonês a conferência é som a som contra a leitura em kana. Nos pares de sons parecidos, a gravação que não separa o som sai do par. Contando par por voz, saíram 7 de 570 no inglês, 8 de 140 no espanhol, 15 de 168 no francês, 1 de 140 no alemão e nenhuma no japonês. Todo par ficou com pelo menos duas vozes.

**Qualquer matéria.** Texto, lista, tabela, foto e PDF viram cartões, com prévia e por regras. O cartão aceita fórmula, código, imagem com partes escondidas, áudio, resposta digitada e lacuna em texto longo. A prova com data organiza a revisão até o dia sem mudar nenhuma data do Anki. Doze matérias prontas somam 2.536 cartões, só de fonte livre; a amostra de 100 passou pelas IAs e pela conferência na lei.

**Anki.** MathJax, tipos de cartão com campos, modelos e CSS, cartões vazios, verificar banco e mídia, cronômetro, avanço automático, exportar um baralho, desfazer em qualquer tela.

**Movimento, conferido em vídeo, quadro a quadro.** O cartão escolhido na primeira abertura cresce até o lugar dele no estudo. O cartão respondido sai na hora do toque, no estudo e nos exercícios. O último fica na mesa até o fim estar pronto e sai sobre o dia já montado. No fim da lição, uma peça por resposta se enche e o cartão vira para o que a pessoa já consegue dizer. O título novo da sequência chega num cartão que vira do antigo para o novo. O toque seguinte interrompe qualquer uma, e quem pede menos movimento vê a tela trocar direto.

**App do Windows** recompilado. Usá-lo de verdade mostrou um defeito que o navegador esconde: a regra de segurança do Tauri bloqueava os estilos, e o cartão saía em Times preto. Os pacotes ficam na pasta `acervo`, ao lado do programa.

## 3. As dez tarefas

Segundos pelo modelo KLM (toques, teclas, letras e a espera do app), contados na tela. "Antes" é de 22/12, dos diários; "agora", de 24/12. As coleções e o ponto de partida não são os mesmos: a comparação é aproximada. Das medidas de agora, só guardei a saída da ferramenta nas tarefas 1 e 7.

| Tarefa | Celular, antes | Celular, agora | Computador, antes | Computador, agora |
|---|---|---|---|---|
| 1. Fazer a primeira sessão (6 cartões) | 47 e 81 s | 47 s, 16 toques | 84 s | 35 s, 4 toques e 12 teclas |
| 2. Criar 10 cartões de um texto | 71 s (3 cartões) | 25 s | 189 a 262 s | 20 s |
| 3. Importar um `.apkg` | 10 s | 10 s | 6 s | 7 s pela busca; ou soltar o arquivo na janela e Enter |
| 4. Achar um cartão e corrigir | 19 s | 17 s | 20 a 43 s | 16 s |
| 5. Mudar 20 cartões de baralho | 43 a 68 s | 19 s | 45 a 69 s | 13 s |
| 6. Ouvir as revisões | 6 s | 4 s | 9 s | 7 s |
| 7. Um exercício até o fim (10 frases) | 216 s | 205 s | 202 s | 150 s, 4 toques e 76 teclas |
| 8. Ler um texto e guardar 3 palavras | 36 s | 23 s | 28 s | 23 s |
| 9. Quanto falta hoje | sem toque | sem toque | 3 s | sem toque |
| 10. Desfazer uma resposta | 3 s | 3 s | 2 s | 2 s |

A tarefa 7 depende do tamanho das frases sorteadas.

Na tarefa 1, duas pessoas mediram o app antigo no celular, em 47 e 81 s: contra a mais rápida, não há ganho. "Antes" eram 6 cartões de exemplo do inglês; "agora" são 6 cartões de uma matéria pronta, do app recém-aberto até a sexta resposta. Quem escolhe uma língua cai na lição pronta, que é outra coisa: 14 passos, 145 s no celular (com um ditado de 14 palavras, já encurtado) e 103 s no computador.

## 4. Desempenho e medidas

Medido no app de produção, com a coleção criada na hora e 20 cartões estudados. "Celular lento" é a tela de 390×844 com o processador do computador 4 vezes mais devagar: serve de comparação, não substitui o iPhone. Os números de 19/12 são de ferramenta e coleção diferentes.

| O que | 19/12, computador | Computador | Computador, 5 línguas | Celular lento | Celular lento, 5 línguas |
|---|---|---|---|---|---|
| Abrir o estudo | 0,4 s | 146 a 209 ms | 162 ms | 302 ms | 265 ms |
| Revelar, até a resposta na tela (75% das vezes) | 124 ms | 17 ms | 18 ms | 25 ms | 22 ms |
| Responder, até o cartão seguinte na tela (75%) | 131 ms | 68 a 74 ms | 76 ms | 166 ms | 119 ms |
| Resposta ao toque, INP de 55 toques (75%) | não medido | 24 ms | 40 ms | 40 ms | 32 ms |

A meta era até 200 ms em 75% das vezes. Onde há dois valores, foram duas medições com a máquina livre; com uma publicação subindo ao mesmo tempo, abrir levou 395 ms.

## 5. Testes e detectores

- A bateria tem 84 trabalhos no GitHub, no Chromium e no WebKit, e o app aberto no simulador do iPhone.
- `ui/tools/verificar-visual.mjs` passou a medir 320, 375, 390, 800, 1280, 1536, 1920 e 2560 px, nos dois temas, e a letra do sistema em 130% e 200%.

A bateria de `293f772` terminou com 79 certos e 5 falhas. Três foram a instalação do navegador na máquina do GitHub, que parou. As outras duas eram defeitos do app no Safari, consertados na hora: o voltar que se perdia e a linha de marcar que selecionava o texto. A seguinte, de `ad5e160`, passou inteira: 84 de 84 ([execução 51686516153](https://github.com/alyssom-fernandes/ritfer/actions/runs/51686516153)). Depois dela, a matéria pronta passou a começar direto da folha (`c1ccca0`), que é a versão no endereço de teste: 84 de 84 na terceira tentativa ([execução 51693482544](https://github.com/alyssom-fernandes/ritfer/actions/runs/51693482544)). Na primeira, dois trabalhos caíram sem testar nada: o simulador não abriu o Safari e a instalação do navegador parou. Na segunda, caiu a ligação com o simulador no último item do iPhone. O código não mudou entre as tentativas.

| Detector | O que pega | Prova de que pega |
|---|---|---|
| Palavra que passa da dobra ou se parte (`palavrasDoCartao`) | texto cortado no cartão | falha sem o conserto |
| Largura e margem escritas à mão (`larguraNaMao`) | arranjo que ignora a letra do sistema | falha sem o conserto |
| Tela travada | tela que não aceita toque por mais de 1,5 s | falha sem o conserto |
| Texto por cima de texto | Hoje apertado | 12 casos antes, 0 depois |
| Hoje inteiro de uma vez | número que muda na frente da pessoa | falha no app de antes, a 390 e a 1280 |
| Volta rápida ao Progresso | tela relida à toa | 604 ms no app de antes; o limite é 500 |
| Trecho de lei com lacuna | cartaz em texto comprido | falha no app de antes |
| Lição sem som | pergunta que troca debaixo do dedo | com o código antigo, "9 de 11" para quem acertou tudo |
| Fala mais comprida da lição | tela que rola no exercício | com a letra larga dos celulares, 942 px em 844 |
| Último cartão da sessão | mesa vazia antes do fim | 33 quadros vazios antes, 0 depois |
| Cartão que voa entre telas | entrar duas vezes | falha sem o conserto |
| Pergunta parada ao virar, nos exercícios | frase que desce enquanto o verso cobre | 57 px antes, 0 depois |
| Pergunta do objetivo | aparecer antes do Hoje e ser empurrada | falha sem o conserto |
| Botão principal fora da tela na lição | conversa comprida com o aviso de áudio em cima | 42 px para fora no WebKit antes, 0 depois |
| Frente do cartão que não estica no Safari | pergunta que cai ao virar | 74 px antes, 0 depois |
| Língua sem o pacote | tela só com o título entre Baixar e a Trilha | até 21 quadros vazios antes, 0 depois |
| Matéria sem cartões | busca sem nada a buscar | falha no app de antes |
| Linha de marcar que seleciona o texto | no iPhone, segurar "Outra matéria" selecionava as palavras em vez de marcar | 6 linhas acusadas sem o conserto, nenhuma com ele |
| Voltar que se perde | o Safari junta num só o voltar da pessoa e o de uma folha que se fecha | 13 de 15 com o código antigo, 15 de 15 agora |
| Primeiras respostas | nota sem explicação para quem nunca usou o Anki | falha sem o conserto |
| Avanço automático | a conta seguir com uma janela aberta por cima | falha sem o conserto |
| Junção com relógio atrasado (Rust e oráculo) | preferência que volta sozinha | oráculo com o Anki 26.11: 8 de 8 com o conserto, 7 de 8 sem |
| Textos livres com sobra de página | lixo de digitalização | 183 antes, 0 depois |
| Leitura em letras latinas | furigana errada | 7.022 de 7.022 aqui, contra a leitura da voz; na bateria do GitHub rodam 437 casos. Achou seis erros, já consertados |
| Tela do Anki dentro do app do Windows | os gráficos sem a letra do app, porque a fonte era de outra origem | a varredura acusou 3 erros |
| Arrastar no app do Windows | soltar um arquivo na janela, ou levar cartões a outro baralho, não chegava à página | teste da configuração; sem ela, o Tauri fica com o arrastar |
| Pasta do acervo no Windows | arquivo fora da pasta | nove tentativas de sair, todas recusadas |

Testes só mudaram quando o que eles mediam mudou. Os motivos, um a um, estão em [decisoes-nivel-mundial.md](decisoes-nivel-mundial.md).

## 6. Decisões por delegação

As de maior peso. A lista completa, com o que foi recusado e o porquê, está em [decisoes-nivel-mundial.md](decisoes-nivel-mundial.md).

| Decisão | Alternativas | Por quê | Commit |
|---|---|---|---|
| A Virada fica | Faixas, Painel | 4 de 4 votos na segunda rodada | `05e50a1` |
| Três áreas: Hoje, Matérias, Progresso | manter a aba "Inglês" e a "Baralhos" | língua e matéria viram a mesma coisa para quem estuda | `322d559` |
| Cada língua é um pacote baixado por escolha | embutir as cinco | a primeira abertura baixava 25 MB só de inglês | `392438f` |
| Prova com data em baralho filtrado sem reagendar | mudar os intervalos | agendamento é do dono | `cf207f1` |
| Baralhos prontos em JSON, com notas nos tipos da pessoa | `.apkg` | guid estável: atualizar não duplica cartão | `62fa08c` |
| Letra em rem com a do sistema | `zoom`, ou só o ajuste do app | é o que Android, Windows e iPhone respeitam | `89d6bad` |
| Letras do japonês dentro da lição, no máximo 4 por vez | módulo só de letras | a primeira frase não espera o alfabeto | `847b7e6` |
| Japonês com a Irodori-TTS | Kokoro e outras quatro | o Kokoro errava 21% a 30% dos sons | `ae27fae` |
| Tradução proposta por IA só entra com prova | aceitar tudo | cartão com sentido errado ensina errado | `76c3b44` |
| 12 matérias prontas, nenhuma nova | fazer outras | orientação do dono em 24/12: línguas primeiro | `99aa6da` |
| Acervo ao lado do app do Windows | embutir, ou baixar do oficial | mais de 400 MB não cabem na memória ao compilar; o oficial ainda não tem as línguas | (ver a lista) |

### A rodada final das seis IAs

Vinte telas do produto inteiro, seis notas de 0 a 10. Quatro IAs viram as imagens; ChatGPT e Perplexity só leram a descrição.

| | Fácil | Completa | Voltar | Moderna | Celular | Computador | Média |
|---|---|---|---|---|---|---|---|
| Quem viu (Gemini, Grok, DeepSeek, Muse) | 7,2 | 7,3 | 7,2 | 8,3 | 7,4 | 7,7 | 7,5 |
| Quem só leu (ChatGPT, Perplexity) | 7,4 | 7,4 | 8,0 | 8,1 | 8,0 | 7,9 | 7,8 |

"Você lançaria?": ChatGPT e DeepSeek disseram sim; Gemini, Grok, Muse e Perplexity, ainda não. O que elas pediram e entrou depois das notas: primeira tela com menos escolhas, fim de matéria com cartões e o próximo passo no botão, as quatro notas explicadas nas primeiras respostas, a letra do dia na semana do celular, a lição com o título no alto. As notas são de antes disso e não foram refeitas. A lista inteira, com o que recusei, está em [consulta-ias-nivel-mundial.md](consulta-ias-nivel-mundial.md).

## 7. Consumo

Dos 60 agentes aprovados foram usados 57.

| Onda | Estimado (tokens) | Real |
|---|---|---|
| 1. Usar e olhar (8 agentes) | 1,4 a 2,6 M | 2,03 M |
| 2. Consertar | 0,8 a 1,4 M | 0,97 M |
| 3. Protótipos | 0,75 a 1,5 M | 0,96 M |
| 4. Telas (2 agentes em vez de 3) | 0,9 a 1,8 M | 0,49 M |
| 5. Espanhol | 1,4 a 2,6 M | 2,18 M |
| 6. Francês (2,20), alemão (2,47), japonês (2,30) e baralhos (0,55) | 4,8 a 8,8 M | 7,52 M |
| 7. Verificadores (2 em vez de 3) | 0,6 a 1,1 M | 0,48 M |

Limite semanal, com a sessão principal junto: de 50% a 90% entre 22/12 à tarde e 23/12 às 7h; depois da virada, de 4% (23/12, 10h37) a 57% (24/12, 22h). A estimativa, só dos agentes, era de 10 a 49 pontos.

Limite de 5 horas, por janela, do primeiro ao último valor que anotei: em 22/12, 41% a 60% e 2% a 78%; na madrugada de 23/12, até 86%; depois 25% a 83%, 2% a 65%, 0% a 70%, 2% a 59%, 2% a 49% e 6% a 24%. A estimativa, só dos agentes, era de 100 a 240 pontos. Não dá para separar o que foi dos agentes, porque a sessão principal trabalhou o tempo todo ao lado deles.

## 8. Pendências e decisões que são do dono

| Assunto | Recomendação |
|---|---|
| Publicar no endereço oficial | feito em 25/12/2026, com o ok do dono. O [roteiro](roteiro-nivel-mundial.md) no iPhone continua valendo: é o que falta provar. A volta está em `docs/plano-virada.md` |
| Conserto da sincronização (`fbc16ff`) | aceitar: é conserto da regra já aprovada (vence a mudança mais nova), sem mudar o protocolo |
| Mídia em banco próprio (D3) | fazer em outra rodada, medindo antes num iPhone: 60 MB de imagens viram 63,8 MB de memória |
| Leitor de foto no app do Windows | liberar `'wasm-unsafe-eval'` na regra de segurança. Sem isso, abrir foto não reconhece o texto só ali |
| Cartões com "última revisão em 1970" já gravada | rodar "Verificar a coleção" quando puder fazer uma sincronização completa |
| Prática das línguas entre aparelhos | não sincronizar pelo AnkiWeb agora |
| Carta inversa no mesmo dia da direta | adiar a inversa para outro dia só nas matérias prontas ("enterrar novos irmãos", opção do próprio Anki). Hoje "Brasília" aparece cinco cartões depois de "Brasil" |
| Worker de teste | manter até a publicação |
| Teste com pessoas de verdade | pôr de cinco a doze iniciantes para usar antes de divulgar. ChatGPT e Muse deram isso como condição, e concordo |

### O que não foi provado aqui

O layout e o toque passaram no WebKit do Playwright. No simulador do iPhone o app abre, troca de tela, acompanha a letra do sistema e mantém o campo à vista com o teclado, mas nenhum toque virou clique sozinho: o simulador do GitHub é lento e o toque dura como um "segurar", então o teste clica por código. Só o aparelho prova o toque de verdade, microfone, lembrete, escuta com a tela bloqueada, teclado de verdade, VoiceOver e o app instalado: estão no [roteiro](roteiro-nivel-mundial.md). Leitura de foto e de PDF foi testada com arquivos de exemplo, não com foto de caderno. Ninguém além das quatro pessoas simuladas usou o app: a opinião das IAs e o modelo KLM não substituem gente de verdade estudando por semanas.
