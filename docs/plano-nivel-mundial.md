# Plano da interface: nível mundial

Decidido em 22/12/2026, depois do uso por quatro perfis, das 97 funções comparadas com oito concorrentes (`docs/paridade.md`), de três protótipos e do voto das IAs (`docs/consulta-ias-nivel-mundial.md`). A Virada fica. O que muda é a estrutura (várias matérias e cinco línguas), o computador e o acabamento.

## 1. O mapa

**Matéria** é o que a pessoa estuda: uma língua ou outro assunto. Um baralho de primeiro nível é uma matéria e os de dentro são os assuntos dela. Todos os baralhos de uma mesma língua formam uma matéria só ("Inglês"), mesmo que a pessoa tenha três.

| Área | O que tem | O que sai de lá |
|---|---|---|
| **Hoje** | O total do dia, um botão que roda tudo, uma linha por matéria, a semana, o que vem depois | Convites para o inglês; a lista de exercícios |
| **Matérias** | A lista. Cada uma abre a página dela | A área "Inglês" e a área "Baralhos" |
| **Progresso** | O que a pessoa lembra, os próximos dias, o que escapa, a prática | |

Sempre à mão, em qualquer tela: buscar (`/` ou Ctrl+K), criar (`N`, já com a matéria de onde a pessoa está), Ajustes. No celular, buscar e Ajustes ficam no alto e criar é o "+" da barra; no computador, tudo na lateral.

**Página da língua:** Trilha, Ler, Praticar, Cartões. Abre na Trilha, no ponto em que a pessoa está.
**Página de outra matéria:** Cartões, Prova. Abre em Cartões.

**Hoje, em sequência.** Um botão estuda matéria por matéria. Entre duas, a pausa: "Direito pronto.", "Faltam Inglês e Espanhol.", Continuar ou Parar por hoje. Tocar numa linha estuda só aquela. Fim: "Dia completo.", com a primeira pergunta de amanhã, sem a resposta.

## 2. O desenho

A única cor é a do cartão (ameixa), e o cartão só existe onde há pergunta ou lição. O resto é neutro. O monte é o que falta.

| Peça | Medida |
|---|---|
| Pergunta | letra de cartaz: do maior tamanho que cabe sem quebrar palavra, 46 a 26 px no celular, 60 a 30 no computador; largura 106 a 90%, peso 620 |
| Resposta | a mesma escala, peso 680; a pergunta repetida em cima com 17 px |
| Cartão | cantos de 16 px, dobra de 14 px em todo lugar (também na tabela); no computador, até 720 px de largura |
| Monte | no máximo 8 traços retos, de 2 px com 4 de respiro; acima de 8, o número ao lado diz quantos; os últimos 8 são contados um a um |
| Notas | 64 px de altura no celular, 56 no computador, mesma largura do cartão; nome 16 px, prazo 13 px |
| Botão principal | 56 px, a 16 px da borda segura |
| Título da tela | 34 a 43 px, largura 112%, peso 740 |
| Linha de matéria | nome 18 px; embaixo, 14 px: "26 cartões, 4 min"; à direita, a prova, se houver |
| Lateral do computador | 236 px; tabela com linhas de 44 px; detalhe de 340 a 400 px |

**Movimento.** Toque 90 ms, troca de estado 140, entrada 220, virar 320, festa 480. Entra (.2,0,0,1), sai (.3,0,1,1), desliza (.32,.72,0,1). O cartão gira com espessura, dá para puxar pela dobra, e um toque no meio desfaz de onde está. Uma folha fecha por onde abriu. "Reduzido" tira o movimento e os atrasos: a informação chega na hora.

**O fim do dia** é uma imagem única: um cartão por resposta, com o giro da nota (De novo mais torto, Fácil reto), em três tons de ameixa. Ninguém tem dois dias iguais, e nada nela julga.

**Não entram:** caderno, papel, serifa, âmbar; violeta sobre azul-marinho; degradê, brilho, vidro; mascote; barra colorida na lateral; vermelho em exercício; culpa e contagem regressiva; letra na vertical; padrão de peças no alto do Hoje; cor por matéria.

## 3. Cada tela

| Tela | Celular | Computador (a partir de 1100 px) |
|---|---|---|
| Hoje | título com o total e os minutos; cartão com a primeira pergunta; linhas das matérias; Começar fixo embaixo; rolando: semana e próximos dias | duas colunas: à esquerda total, Começar (Enter), matérias e semana; à direita o cartão, que já vira ali com Espaço |
| Estudo | cabeçalho de 48 px com a matéria e quanto falta; cartão na altura toda; notas embaixo | cartão no centro, até 720 px; à esquerda o assunto e as voltas; à direita o que vem depois; teclas à vista |
| Pausa | título, montes das matérias, Continuar | igual, com os montes maiores |
| Língua, Trilha | capacidades em lista; a de agora é o cartão, com os quatro passos e Começar | trilha à esquerda; à direita o texto do dia e as frentes de prática |
| Exercício | a tarefa no alto; a pergunta no cartão; as peças embaixo; Conferir fixo | o mesmo, centrado, com teclas 1 a 9, Backspace e Enter |
| Matéria, Cartões | Estudar, assuntos em fita, lista de 64 px por linha | assuntos na lateral, tabela com ordem, seleção com Shift e Ctrl, menu do botão direito, detalhe que edita ao lado |
| Prova | data, o que já está firme, quanto falta por dia | o mesmo, em duas colunas |
| Criar | folha com matéria, tipo, campos; colar lista, foto, texto | janela larga, campos lado a lado com a prévia do cartão |
| Progresso | frase grande ("Você lembra de 88 em cada 100"), estante, próximos dias, os que escapam | duas colunas |
| Ajustes | lista de seções | lista à esquerda, seção à direita |
| Primeira abertura | "O que você quer estudar?", uma ou mais; "Já uso o Anki" | igual, com o cartão ao lado |

Tudo em 320, 375, 390, 800, 1280, 1536×864, 1920 e 2560 px, nos dois temas, com letra do sistema grande, menos movimento, teclado e sem internet. Nada passa de 1.440 px de largura útil; acima disso, o cartão e a tabela crescem até o limite deles e o resto é margem.

## 4. Etapas

| Etapa | O quê | Quem | Prova |
|---|---|---|---|
| A | Base ligada no app: um banco de prática por língua, exercícios e leitor lendo o formato do pacote, o inglês convertido, nota de idioma por língua, o que cada baralho é | eu | ida e volta dos dados numa cópia; bateria toda; app antigo abre os dados |
| B | Casca nova (três áreas, lateral, busca e criar em toda tela), peças comuns, Estudo e Hoje | eu | fotos em oito larguras e dois temas; tarefas 1, 2, 6 e 9 cronometradas |
| C | As outras telas: (1) Matérias, tabela, prova e criar; (2) línguas, trilha, lição e exercícios; (3) Progresso, Ajustes, primeira abertura e ajuda | três agentes, com as peças da etapa B | o mesmo, por área |
| D | Segunda passada em cada tela: voltar e deixar mais bonita; movimento quadro a quadro | eu | fita de quadros; nota das IAs até o platô |
| E | Verificação independente e consertos | um agente | dez tarefas refeitas, contra a linha de base |

## 5. Decisões

| Decisão | Alternativas | Por quê |
|---|---|---|
| A Virada fica | Faixas; Painel | 4 votos de 4; ganhou no uso medido; é a única que ensina o cartão sem explicação |
| Três áreas | quatro ou cinco; "Criar" na barra | duas listas de cartões dão duas casas para a mesma coisa; criar já sabe a matéria se o botão está em toda tela |
| Todos os baralhos de uma língua são uma matéria | uma matéria por baralho | quem tem "Frases", "Vocabulário" e "Phrasal verbs" estuda inglês, e não três assuntos |
| Monte com até 8 traços | um traço por cartão, sempre | com 56 vira textura; duas IAs leram como texto ilegível |
| As notas continuam com as quatro cores | uma cor só | quem vem do Anki as conhece, e são as de hoje |
| Fim do dia desenhado com os cartões do dia | painel de peças; só o texto | é a recompensa que as quatro IAs pediram, sem trazer um segundo objeto |
| "Material" não vira aba agora | aba com PDFs e textos | criar a partir de texto, foto e PDF mora no Criar; aba vazia é promessa |

## 6. Referências

Vistas em 22/12/2026, para comparar soluções e não para copiar: Duolingo, abas do app (blog.duolingo.com/core-tabs-redesign); CapWords, Apple Design Award de 2025 (developer.apple.com/articles/capwords); Linear, redesenho da interface (linear.app/now/how-we-redesigned-the-linear-ui); Things 3 (culturedcode.com/things/features); RemNote, tela inicial dos cartões (help.remnote.com); LingQ 7 (lingq.com/blog/lingq-7).
