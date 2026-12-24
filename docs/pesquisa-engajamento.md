# Pesquisa: o que faz abrir o app todo dia e manter sequências longas (21/12/2026)

Pedido do Alyssom: entender o "puxão" do Duolingo, a vontade de abrir todo dia e de chegar a 100 ou 365 dias, e
propor o que trazer ao Ritfer sem perder o "hábito sem culpa" decidido nas rodadas 9 e 10
(`docs/pesquisa-rodada-9.md`, `docs/pesquisa-rodada-10.md`). Implementado no mesmo dia, a pedido dele (seção
"O que foi feito"); publicar espera o ok dele.

Como foi feita:
- Fontes primárias do Duolingo (blog, cartas a acionistas, artigo científico, entrevistas e podcasts de quem cuida da
  retenção), estudos acadêmicos, ajuda oficial de outros apps, Hacker News, avaliações da App Store do Brasil e as
  seis IAs pela skill `seis-ias`, com o mesmo pedido. Responderam ChatGPT, Gemini, DeepSeek, Perplexity e Muse; o Grok
  ficou fora (limite do plano grátis, duas tentativas). Pedido, notas por IA e conversas:
  `Flashcards/validacao/briefing-engajamento.md`, `engajamento-notas.md` e `conversas.md` (fora do repositório).
- **Conferido** quer dizer que abri a fonte primária. O resto está marcado como "segundo a IA" ou "não conferido".
- O Reddit bloqueia a leitura automática (busca e navegador do app): os posts citados pelas IAs não foram abertos.
  Algumas páginas de ajuda (Busuu, Drops, Babbel, LingQ) devolveram 403.

## O que foi feito (21/12/2026, à noite)

O dono respondeu à proposta: "Faça tudo que você e as IAs recomendarem". Foi feito na sessão principal, sem
agentes, no ramo `virada`. Publicar (o app e o Worker do lembrete) espera o ok dele.

Como cada decisão em aberto foi resolvida:

| Decisão | Ficou assim | Por quê |
|---|---|---|
| 1. Caminho | B + E: a sequência diária pequena no Hoje, com recorde e total que nunca zeram, a volta e dias de descanso planejados | a recomendação do documento; as cinco IAs pediram a sequência no Hoje com perdão e passado guardado |
| 2. O que faz o dia contar | qualquer estudo: uma resposta de cartão ou um exercício de inglês, como a semana já contava | quatro IAs falaram em "meta mínima ou prática", mas exigir a meta reescreveria o passado quando a pessoa sobe a meta (um dia com 15 cartões deixaria de contar ao passar a meta para 20). A barra baixa é o achado do Duolingo (1 lição: D14 +3,3%). A meta mínima continua como o pouco que já vale a pena |
| 2b. A prática nos outros aparelhos | o número de cada dia com prática vai na coleção (`ritfer:dias-pratica`), que sincroniza; nada do que foi praticado | sem isso, o iPhone e o PC mostrariam sequências diferentes |
| 3. A volta | estudar no próximo dia guarda o dia que faltou; uma vez a cada 30 dias; faltar de novo antes recomeça | a Muse ("voltar e fazer a meta mínima restaura uma vez por mês"), o reparo de Silverman e Barasch (68,66% → 85,20%) e o bônus por voltar do megaestudo |
| 4. Folgas e descanso | folgas como estavam (1 a cada 7 dias de estudo, até 2); dias de descanso por dia da semana, valendo de hoje em diante; opção de pôr esses dias como "mínimo" nos dias leves do FSRS, em todas as predefinições | reserva de emergência (Sharif e Shu); Apple, Todoist; os dias leves evitam que as revisões se acumulem no dia de folga |
| 5. Número no ícone | em Ajustes, Objetivo e metas (o convite no Hoje saiu: o dono achou mal posicionado) | ponto no ícone: DAU +6% no Duolingo |
| 6. Push no iPhone | feito: Worker à parte, `ritfer-lembrete` | a recomendação do documento e de DeepSeek e Muse; o ChatGPT avisou para não fazer só para imitar: aqui ele só avisa nos dias sem estudo e para no sétimo dia |
| 7. Marcos | sequência: 3, 7, 14, 30, 100, 180, 365, 500 e 1.000 dias; total: 100, 365 e 1.000 dias estudados | Duolingo (+1,7% no 7º dia com a animação de marcos); a Muse pediu marcos cedo (3, 7, 14) |
| 8. Compromisso | "Quero chegar a" em Ajustes; com meta, o Progresso mostra "182 dias seguidos, rumo a 365" (o Hoje mostra só os dias seguidos: "de 100" se lia como fração na revisão com as IAs) | "Comprometer-me com a meta" no Duolingo |

O que entrou, tela por tela:
- **Hoje** (`Inicio.svelte`): a semana passou a usar o dia do Anki (estudar à meia-noite e meia conta para o dia anterior, como as revisões) e mostra o dia coberto por folga ou pela volta como peça cheia só na metade de baixo e o descanso, inclusive o que ainda vai chegar, como traço curto. Os dias seguidos entram na própria linha da semana, depois de um fio, como uma oitava coluna: o número na altura das peças e "seguidos" na altura dos nomes dos dias. Sem frase solta, sem "?" e sem convite: a primeira versão tinha uma linha cinza embaixo da semana e uma caixa de convite no meio da tela, e o dono achou mal posicionado e com cara de IA. Na espera da volta, a frase da semana ganha "Estude hoje e ontem não quebra a sequência.". Com a sequência em zero, nada aparece; o recorde fica em Progresso.
- **Fim da sessão** (`Estudo.svelte`): quando a sessão faz o dia contar, o parágrafo que já existia ganha "182 dias seguidos." (e "Ontem não quebrou a sequência." quando foi a volta). No dia de marco, o título vira "30 dias seguidos." no lugar de "A cota de hoje está feita.", com o som de marco se os sons estiverem ligados.
- **Progresso** (`AnoDeEstudo.svelte`, `Relatorios.svelte`): sequência (com a meta, "rumo a 365"), recorde, dias estudados (no total e no mês, na mesma linha) e folgas, em duas colunas; os marcos da sequência e do total entram na lista de Marcos com a data em que cada um foi alcançado pela primeira vez (calculada da história).
- **Ajustes, Objetivo e metas** (`Habito.svelte`): mostrar a sequência no Hoje, "Quero chegar a", dias de descanso (os sete dias numa linha, nas fichas de Praticar) com a opção de menos revisões nesses dias (os dias leves), e o lembrete à noite por push (no app instalado; fora dele, como instalar). Ligar e desligar usa a chave dos outros Ajustes.
- **Privacidade e Ajuda** (`Dados.svelte`, `Ajuda.svelte`): o que o lembrete guarda no servidor; que os dias de prática vão com a coleção; três perguntas novas (sequência, descanso, lembrete).
- **Lembrete do Windows** (`habito.ts`): conta também a prática, cita a sequência ("47 dias seguidos. Hoje, um cartão já conta.") e se cala depois de 7 dias seguidos sem estudo.
- **Regra** (`lib/sequencia.ts`) e **dias de estudo** (`lib/dias.ts`): sem o teto de 365 dias (a história inteira, até 3.650 dias, que é o teto do núcleo).
- **Núcleo** (`opcoes.rs`, `dias_leves`): marca dias da semana como "mínimo" nos dias leves de todas as predefinições, sem trocar a predefinição de nenhum baralho; usa o baralho padrão como alvo, porque o atual pode ser o filtrado do plano.
- **Lembrete por push**: `lib/lembrete.ts` (ligar com o toque da pessoa, avisar o servidor quando o dia conta, o texto do aviso), `public/sw.js` (mostra o aviso e abre o app no toque) e `casca/cloudflare/lembrete/` (Worker, configuração, gerador de chaves e testes). Detalhes de segurança em `docs/SEGURANCA.md`.

O que ficou de fora, e por quê:
- Sequência com amigos (DeepSeek): precisaria de servidor e de contas; é social, recusado na rodada 9.
- "O peso da fila de amanhã" no Hoje (Gemini): vira cobrança, perto da contagem regressiva recusada. O Hoje já mostra a carga do dia em minutos e, no computador, os próximos sete dias.
- Título do .ics com o número do dia (Muse): o arquivo baixado é fixo; só funcionaria com uma assinatura de calendário servida por um servidor. O push resolve o mesmo problema.
- Atalhos do iPhone (Gemini): frágil e trabalhoso de montar; o push cobre.
- Um "Streak Revival" de uma vez (Perplexity): a volta faz isso caso a caso.

Conferido:
- `node ui/tools/testar-sequencia.ts`: 16 de 16 (folgas, volta, descanso, recomeço, marcos, mais de 365 dias).
- `node casca/cloudflare/lembrete/testar.mjs`: 22 de 22 (origem, endereço de push, hora, fuso e virada do dia, assinatura VAPID conferida com a chave pública, um aviso por dia, nada em dia com estudo, para no sétimo dia, endereço sumido apagado, cancelar).
- `cargo test -p ritfer-core --test rodada2 dias_leves`: duas predefinições mudam e nenhum baralho troca de predefinição, com o baralho atual sendo um filtrado. Foi esse teste que pegou o erro "deck not normal" visto na tela.
- No app, com uma cópia da coleção de demonstração e 381 dias de estudo montados (`dados/engajamento`): a espera da volta no Hoje; uma sessão que fez o dia contar ("O dia que faltou ficou guardado. O dia contou: 182 dias seguidos."); a folga ganha no 182º dia; o convite de meta (365, 500, 1.000); Progresso com recorde 200 e os marcos com data; domingo como descanso e os dias leves gravados ([1, 1, 1, 1, 1, 1, 0] na predefinição).
- Não dá para conferir aqui: o push chegando de verdade (precisa do Worker publicado e do iPhone).

Revisão com as IAs, para manter o padrão do resto do app (21 e 22/12/2026, à noite, pela skill `seis-ias`): as
telas novas foram ao lado de telas já aprovadas (Hoje antes da sequência, estudo, fim de rodada, Progresso, Ajustes
de Aparência e de Estudo, Baralhos), com os textos novos ao lado de textos de referência. Gemini, DeepSeek e Muse
viram as pranchas; ChatGPT e Perplexity receberam as telas descritas; o Grok ficou fora (limite do plano grátis).
Registro completo, com as notas, o que foi recusado e os links das conversas, em `docs/pesquisa-visual-r12.md`,
rodada 11 (fora do git). O que mudou:
- Ajustes: ligar e desligar com a chave dos outros Ajustes; os dias de descanso nas fichas de Praticar, sem
  contorno; "Testar" ao lado da hora; a nota do FSRS saiu dos Ajustes e ficou na Ajuda.
- Progresso: de nove para quatro linhas (sequência com "rumo a 365", recorde, dias estudados no total e no mês,
  folgas); "176 dias com estudo nos últimos 6 meses" embaixo do calendário; marcos sem o de 100 repetido e com
  "7 marcos alcançados" no resumo.
- Semana do Hoje: o dia coberto é cheio só na metade de baixo, hoje feito fica sem o anel claro, o descanso é um
  traço curto, o número é menor (22 px) e o Hoje mostra sempre "seguidos" ("de 365" se lia como fração). Em
  320 px, peças e nomes menores: o vão entre "sáb" e "dom" foi de 3 para 7 px.
- Textos sem "guardado" nem "volta", que não se explicavam: "Estude hoje e ontem não quebra a sequência.", "Ontem
  não quebrou a sequência." e, na Ajuda, "estudar no dia seguinte mantém a sequência".
- Uma regra só: com a sequência à vista, o aviso da noite diz "Hoje, um cartão já conta."; o recado da volta e a
  dica das metas deixaram de dizer que 10 cartões fazem o dia contar.
- Média da nota geral de quem viu imagem: 6,3 antes e 6,9 depois (na mesma conversa, então não é independente).
- Conferido: `svelte-check` sem erro nem aviso; `testar-sequencia.ts` 16 de 16; `verificar-visual.mjs` 510 telas
  sem problema; `RITFER_SO=ui regressao.mjs` 18 de 18.
- Fica com o dono: "A cota de hoje está feita", que três das cinco leram como obrigação, e se o número no ícone e o
  lembrete no calendário continuam ao lado do lembrete à noite.
- Decidido pelo dono em 22/12/2026: o título virou "Feito por hoje."; o número no ícone e o lembrete no calendário
  ficam até ele testar o lembrete à noite no iPhone.

Para publicar (cada passo pede o ok do dono):
1. O Worker do lembrete, em `casca/cloudflare/lembrete`: `wrangler kv namespace create LEMBRETES` (pôr o id no `wrangler.toml`), `node gerar-chaves.mjs` (a pública vai para `VAPID_PUBLICA`), `wrangler secret put VAPID_PRIVADA` (a privada, que não fica em arquivo) e `wrangler deploy`.
2. O app com o endereço do lembrete no build: `VITE_RITFER_LEMBRETE=https://ritfer-lembrete.retransmissor.workers.dev`, junto do `VITE_RITFER_RELAY` de sempre (roteiro em `docs/plano-virada.md`). Sem essa variável, o lembrete por push não aparece e o resto funciona.
3. No iPhone: abrir o app instalado, Ajustes, Lembretes, Lembrete à noite, Testar.

## O que faltou na primeira pesquisa (22/12/2026)

O dono achou a busca fraca: faltavam coisas que fazem o Duolingo segurar a sequência, a começar pelo foguinho e por
títulos que sobem com ela, "como se subisse de ranking". Desta vez, posts do próprio Duolingo e análises de terceiros,
marcados como tal.

Conferido no blog do Duolingo:
- A animação de marco virou uma fênix em chamas ("Fire Duo"): a chama sozinha não se entendia em todas as culturas, e
  os marcos passaram a ser tratados como "power-ups" de jogo, com um cartão para compartilhar. Sem número publicado;
  as "early metrics" mostraram mais gente mantendo a sequência (Kurt Hartfelder, 21/01/2022).
- Conquistas novas, com níveis de dificuldade e recordes pessoais, entre eles "Longest Streak"; sem números
  (Jackson Shuttleworth, 11/12/2023).

Segundo análises de terceiros (não conferido com o Duolingo):
- O foguinho tem estados: laranja quando a sequência avança no dia; com halo amarelo na "Perfect Streak" (dias
  seguidos sem congelamento); dias salvos por congelamento com floco de neve no calendário; a "Perfect Week" vira uma
  barra contínua (Deconstructor of Fun).
- A conquista "Wildfire" sobe em 10 níveis pela sequência: 3, 7, 14, 30, 60, 90, 120, 180, 270 e 365 dias (guias
  lingoly e duolingoguides, que divergem em parte).
- A Streak Society tem níveis desde 7 dias, com baús; aos 365, o número da sequência aparece embaixo do nome na liga
  (lingoly, Deconstructor of Fun). No primeiro uso, a pessoa escolhe uma meta de 7, 14 ou 30 dias.
- Sequência com amigos em níveis de 7, 14, 30 e 50 dias, até cinco, que só avança quando os dois estudam no mesmo
  dia; ligas semanais por pontos (Deconstructor of Fun; blog do Duolingo sobre a Friend Streak, já citado acima).

O que entrou (22/12/2026):
- **O foguinho** ao lado do número, no Hoje e no fim da sessão: apagado (só o contorno, cinza) enquanto hoje não teve
  estudo, aceso (cheio, no acento da paleta) depois. É a regra das peças: vazada falta, cheia está feita.
- **Nove títulos**, um em cada marco: Faísca (3 dias seguidos), Chama (7), Labareda (14), Fogueira (30), Forja (100),
  Farol (180), Sol (365), Estrela (500) e Constelação (1.000). Saem do recorde, então não caem quando a sequência
  recomeça (o passado nunca some). Aparecem em Progresso ("Título: Farol; o próximo, Sol, aos 365 dias seguidos"),
  na lista de Marcos e no fim da sessão em que um título novo chega (desde 24/12, um cartão com o título de antes, que
  vira para o novo).

O que fica como opção, para o dono decidir:
- O halo da "sequência perfeita" no foguinho (dias seguidos sem folga nem volta).
- Um cartão para compartilhar o marco.
- Amigos e ligas: pedido do dono para o futuro; precisa de servidor e de contas (`docs/plano-de-produto.md`).

Fontes: [animação de marco](https://blog.duolingo.com/streak-milestone-design-animation) ·
[conquistas](https://blog.duolingo.com/achievement-badges) ·
[Deconstructor of Fun, sequência](https://duolingo.deconstructoroffun.com/mechanics/streaks) ·
[lingoly, conquistas](https://lingoly.io/duolingo-achievements/) ·
[lingoly, Streak Society](https://lingoly.io/duolingo-streak-society/)

## A resposta curta

1. O puxão do Duolingo não é uma peça só. São cinco juntas: **uma barra mínima que conta** (uma lição), **o número à
   vista onde a pessoa decide** (tela inicial, widget, ponto no ícone), **um lembrete na hora certa e só quando falta**,
   **perdão combinado antes da falta** (congelamento) e **uma saída depois da falta** (reparo, "Earn Back", o
   "Streak Revival" de 2026). O medo de perder existe e o Duolingo diz que o usa, mas os ganhos que ele publicou desde
   2020 vieram de baixar a barra, perdoar e lembrar melhor, não de punir mais.
2. O Ritfer já tem a barra mínima (10 cartões, e na prática qualquer resposta conta) e o perdão combinado (folgas: 1 a
   cada 7 dias, até 2). Tem a sequência, mas escondida em Progresso, em letra pequena. Não tem lembrete no iPhone (o PWA
   não agenda notificação; push precisa de um servidor que envie) e não tem saída depois da falta: sem folga, zera.
3. O estudo mais direto sobre o risco: num experimento sobre aprender idioma, com o registro à vista, **92% dos que viam
   a sequência intacta escolheram continuar, contra 45% dos que a viam quebrada; sem o registro, 65% e 61%** (Silverman
   e Barasch, 2023, conferido). Mostrar a sequência amplia os dois lados: puxa enquanto está inteira e derruba quando
   quebra, abaixo de não mostrar nada. O desenho precisa tornar a quebra rara e branda.
4. Num app de repetição espaçada, o mínimo para "manter o dia" (10 revisões vencidas) é estudo de verdade: recuperação
   espaçada que o FSRS usa. O risco de "manter por manter" é menor que numa lição rasa, mas não some (há relatos de
   gente fazendo revisão só para preencher o dia).
5. Proposta (seção "Proposta"): sequência pequena no Hoje, junto da semana; recorde e total de dias que nunca zeram;
   uma volta que recupera o dia perdido; marcos discretos; o número no ícone ligado por convite. Push no iPhone é uma
   decisão à parte, porque traz um servidor novo.

## O que o Ritfer já tem (lido no código em 21/12/2026)

- **Hoje** (`ui/src/telas/Inicio.svelte`): o cartão do dia ("N cartões para hoje, cerca de M minutos" e um botão); a
  semana de segunda a domingo em 7 peças (cheia = dia com estudo; dia que passou sem estudo = um traço, sem cobrança);
  "Você estudou 3 dos 4 dias da sua meta da semana"; depois de 3 dias ou mais parado, "Bom te ver de volta" e a meta
  mínima; o "por que estou estudando" no alto.
- **Hábito e metas** em Ajustes (`ui/src/lib/Habito.svelte`, `habito.ts`): meta mínima do dia (padrão 10 cartões), meta
  da semana (padrão 4 dias; cartões e prática contam; o que falta não vira dívida), "por quê", plano se-então, plano por
  data, lembrete do Windows (só nos dias sem estudo), o número no ícone (desligado por padrão) e o lembrete no
  calendário (.ics, um evento diário fixo).
- **Sequência com folgas** (`ui/src/lib/sequencia.ts`), mostrada só em Progresso, no "Seu ano de estudo"
  (`AnoDeEstudo.svelte`): a cada 7 dias de estudo guarda 1 folga (até 2); um dia sem estudo gasta uma folga e a
  sequência segue; sem folga, recomeça do zero, sem aviso. Ao lado: "N dias em dezembro" e a meta mínima de hoje.
- **Fim da sessão** (`Estudo.svelte`): as respostas em peças, "N respostas em M min", "X cartões voltam amanhã" e, às
  vezes, "Você já esqueceu esta 4 vezes. Hoje saiu de primeira."
- **Marcos reais** (`marcos.ts`, Progresso): cartões com 21 dias, primeiro texto a 95%, série completa, capacidade
  concluída. Não há marco de sequência nem de total de dias. Há um som de "marco" (`sons.ts`), desligado por padrão.
- **Dias leves do FSRS** (Easy Days do Anki 24.11): existem no núcleo usado (`easy_days_percentages` em
  `anki-upstream/rslib/src/deckconfig`) e aparecem em Baralhos › Opções › "Todas as opções do Anki", a tela do próprio
  Anki embutida (`OpcoesBaralho.svelte`).

Três detalhes do código que pesam na decisão (não corrigidos, porque mexem no que está em decisão):
- **O que conta não é igual nos dois lugares.** A semana do Hoje conta cartões e prática de inglês (a prática só deste
  aparelho, porque fica no IndexedDB e não sincroniza); a sequência conta só cartões (o revlog, que sincroniza). Um dia
  só de prática aparece "estudado" na semana e gasta uma folga na sequência.
- **A sequência não passa de 365.** O cálculo olha uma janela de 365 dias (`calcularSequencia(historico, janela = 365)`
  e `historico(365)`). Quem estudar todos os dias para em 365, justamente o marco pedido.
- **O número no ícone do iPhone só muda quando o app abre.** Sem push, o PWA não roda em segundo plano: depois da sessão
  da noite o ícone fica sem número até a próxima abertura, e não avisa nada na manhã seguinte. O ponto vermelho do
  Duolingo funciona porque o servidor o atualiza.

## A tensão, dita com clareza

| | Hábito sem culpa (decidido em 15 e 16/12) | O puxão do Duolingo (pedido agora) |
|---|---|---|
| Unidade | a semana: "N de 7 dias", que não zera | o dia: "N dias seguidos" |
| Falta | não vira dívida; dia sem estudo é um traço | ameaça o número; é isso que faz voltar |
| Lembrete | só o que a pessoa escolhe; nada de culpa | lembrete diário, "salve a sequência" à noite |
| Longo prazo | marcos reais (palavras, textos) | 100, 365, 1.000 dias |
| Risco | puxa pouco: com 4 de 4 na quinta, sexta a domingo não pedem nada | "escravo da coruja", estudar pelo número, largar tudo quando quebra |

O que os fatos dizem dos dois lados:
- **A favor de mostrar a sequência:** intacta e à vista, ela faz continuar muito mais (92% × 65% no estudo acima). O
  Duolingo chama a sequência de sua maior alavanca de crescimento e a apoia em aversão à perda (blog de 2022; podcast de
  2024).
- **Contra a punição:** a sequência quebrada e à vista derruba a continuação abaixo de não mostrar nada (48% × 55%
  noutro estudo do mesmo artigo), e mais ainda quando a pessoa se culpa (29% × 42% quando a culpa é de fora). Perder um
  dia não estraga a formação do hábito (Lally, 2010). Quem quebrou uma sequência longa sente tristeza e alívio, e em
  geral volta à atividade (Ingalls et al., 2026).
- **O próprio Duolingo foi para o perdão:** barra de uma lição (2020), dois congelamentos (2022), amuleto de fim de
  semana, congelamento automático quando o app cai, "Earn Back" e, em junho de 2026, devolveu a maior sequência de
  15,4 milhões de pessoas, quase 8 milhões delas sem sequência ativa. Ao mesmo tempo, no Brasil, ainda manda "Assim eu
  vou chorar" e mostra contagem regressiva vermelha (teste do Estadão, 01/08/2026): o puxão inteiro inclui a culpa que
  o Ritfer recusou.
- **O conflito real com a meta de 4 dias:** uma sequência diária com 1 folga a cada 7 dias aguenta no máximo uns 6 dias
  por semana. Para quem estuda 4, ela quebraria toda semana, o oposto de "sem culpa". Para quem estuda todo dia (o
  caso do autor), não há conflito.

## O que o Duolingo publicou (conferido)

| Mecanismo | O que fizeram | Efeito publicado | Fonte |
|---|---|---|---|
| Barra mínima | a sequência passou a contar com 1 lição, separada da meta diária | retenção D14 +3,3%; DAU +1%; aprendizes em sequência +10,5% em 20 dias (novatos +19%); 7+ dias +40%; um ano depois, pouco mais da metade do DAU com 7+ dias (antes, um terço). Contrapartida: menos gente batia a meta diária | blog, 19/11/2020 |
| Ponto no ícone | o ponto vermelho no ícone do app | DAU +6% ("seis linhas de código"); a segunda versão, mais 1,6% | Gina Gotthilf, First Round Review, 17/07/2017 |
| Hora do lembrete | 23,5 h depois do primeiro estudo do dia; um por dia, por 7 dias, depois para | texto "Hi, it's Duo": DAU +5% (2017); a regra das 23,5 h "foi a melhor em muitos testes"; depois de 3 ou 4 dias fora, é difícil trazer de volta | Gotthilf, 2017; Jackson Shuttleworth, Sub Club, 06/03/2025 |
| Texto do lembrete | um algoritmo escolhe entre modelos e evita repetir | DAU +0,5%; lições +0,4%; retenção de novatos D1 +2,2% e D7 +2,0%, sobre uma base já otimizada por anos; repetir o mesmo modelo piora | Yancey e Settles, KDD 2020 |
| Salvar a sequência | aviso tarde da noite a quem tem sequência e ainda não estudou | "a primeira grande vitória" (sem número) | Jorge Mazal, Lenny's Newsletter, 28/02/2023 |
| Congelamento | até 2 equipados, em vez de 1 | aprendizes ativos por dia +0,38% | blog, 31/01/2022 |
| Fim de semana | amuleto que protege sábado e domingo | +4% voltam uma semana depois e 5% menos perdem a sequência; o DAU cai 5–10% no fim de semana; "quem estuda em maratona abandona mais" | blog, 10/05/2017; Gotthilf, 2017 (D7 +2,1%, D14 +4%) |
| Marcos | animação nova ao estender e nos dias de marco | novatos ativos no dia 7: +1,7% | blog, 31/01/2022 |
| Compromisso | "Continuar" virou "Comprometer-me com a meta"; a pessoa escolhe a meta de dias | "vitória enorme" (a Mobbin cita +10 mil aberturas por dia) | Lenny's Podcast, 15/12/2024 (resumo) |
| Widget | mostra só a sequência e se ela está em risco | metade de quem usa tem 6 meses ou mais; retenção melhor mesmo descontando quem já era mais comprometido (sem número) | blog, 29/08/2023 |
| Com amigos | sequência compartilhada com até 5 amigos | +22% de chance de fazer a lição do dia (correlação); um terço do DAU tem uma | blog, 20/09/2024; carta do 4º tri de 2024 |
| Falha do app | quando o Duolingo cai, o dia é congelado sozinho | mais de 2 milhões de sequências protegidas | blog, 01/11/2021 |
| Perdão em massa | "Streak Revival", junho de 2026: quem fizesse 3 lições recuperava a maior sequência que já teve | 15,4 milhões reviveram, quase 8 milhões sem sequência ativa; "uma das campanhas mais bem-sucedidas"; CURR recorde de 84% | carta do 2º tri de 2026 |
| Escala | — | nov/2023: mais de 70% do DAU com mais de uma semana e quase 20% com mais de um ano; fim de 2024: mais de 10 milhões com um ano ou mais | cartas do 3º tri de 2023 e do 4º tri de 2024 |

Também conferido: em quatro anos, a parcela do DAU com 7+ dias quase triplicou e o CURR subiu 21%, mas isso é a empresa
inteira, não só a sequência; e aumentar o volume de notificações exige "justificativa forte e aprovação do CEO",
porque quem desliga não volta ("proteja o canal") (Mazal, 2023). A correlação "7 dias de sequência = 3,6 vezes mais
chance de terminar o curso" é do próprio Duolingo e não prova causa.

## O que os estudos dizem

- **Silverman e Barasch (2023), Journal of Consumer Research, 7 estudos (conferido).** Estudo 3, idioma: com o registro
  à vista, 92,47% continuam com a sequência intacta e 45,21% com ela quebrada; sem o registro, 64,94% e 60,90%. Estudo 4,
  idioma: intacta 65,84%, quebrada 47,98%, sem destaque 54,73%. Estudo 6: quebra por culpa própria 28,87%, por motivo de
  fora 42,00%, intacta 53,17%. Estudo 7: intacta 93,14%, quebrada 68,66%, quebrada com chance de reparo 85,20%.
  Recomendações dos autores: não destacar a sequência quebrada (nada de aviso de quebra), definir de forma ampla o que
  conta, considerar contar por semana em vez de por dia (com o risco de diluir o valor), dividir a responsabilidade
  pela quebra e deixar "preencher a falta".
- **Sharif e Shu (2017, Journal of Marketing Research; 2019, OBHDP) (conferido no UCLA Anderson Review).** Meta exigente
  com uma "reserva de emergência" limitada (pular com um custo) ganha das metas fáceis e das rígidas. Num desafio de
  passos de um mês: quem tinha reserva bateu a meta até 40% mais vezes; no dia depois de uma falha, voltaram 55%
  (reserva semanal) e 47% (mensal), contra 44% (fácil) e 37% (rígida). É a base que o Duolingo cita para o congelamento,
  e é o desenho das folgas do Ritfer.
- **Lally et al. (2010), European Journal of Social Psychology.** Mediana de 66 dias até o hábito ficar automático (de
  18 a 254); perder uma oportunidade não afetou de forma relevante a formação do hábito. (A frase foi conferida na
  citação da Mobbin; a página do artigo devolveu 403.)
- **Milkman et al. (2021), Nature, megaestudo com 61.293 frequentadores de academia e 54 intervenções (conferido em
  Penn Today e CMU).** A melhor foi um bônus pequeno por **voltar depois de faltar**: +27% de idas durante o programa.
  Quase todo o efeito sumiu depois que acabou.
- **Ingalls et al. (2026), PLOS ONE (conferido).** 17 corredores que encerraram sequências de 100 dias ou mais: tristeza,
  raiva, decepção e alívio misturados; alguns correram machucados para não quebrar; todos voltaram a correr e a maioria
  começou outra sequência; sem consequência negativa de longo prazo.
- **Renfree et al. (2016), CHI.** Lembretes e sequências ajudam a repetir, mas criam dependência do app: quando o app
  sai, o comportamento pode ir junto.
- **Dai, Milkman e Riis (2014), Management Science** (citado pelas IAs): datas de recomeço (segunda-feira, início do
  mês) aumentam a vontade de recomeçar. A semana que reinicia na segunda já usa isso.
- **"Nunca falhe duas vezes"** (James Clear, não é estudo): faltar uma vez é acidente; duas seguidas começam o hábito
  de não fazer.

## O que os usuários dizem

Conferido:
- **Hacker News** (pela API): 200 dias perdidos com alívio e, depois, 297 dias sentindo-se "escravo da coruja",
  planejando quebrar no 365 (08/01/2024); a esposa largou depois de quase 6 anos ao perceber que mantinha a sequência só
  por manter (26/05/2025); 2.000+ dias, e congelamentos que se ganham de volta ajudam a recomeçar logo (27/07/2022);
  perdeu meses de sequência depois de uma semana fora e pede um modo de hibernar (20/07/2023); 959 dias e a pressão
  tirou o prazer (14/07/2021); 1.000 dias, metade do tempo protegendo a sequência em vez de aprender (14/02/2024);
  2.500 dias e só A2 depois de 5,5 anos (23/04/2024).
- **App Store do Brasil** (as 50 avaliações mais recentes do Duolingo em 19/12/2026): duas falam da ofensiva, e as duas
  reclamam de dinheiro: a energia bloqueia as lições e põe a ofensiva em risco; os bloqueios de ofensiva são caros.
- **Teste do Estadão** (01/08/2026, lido numa reprodução): perfil de criança de 10 anos; notificações por mais de um mês,
  como "Assim eu vou chorar" e "Última chamada: você vai gastar um bloqueio de ofensiva"; contagem regressiva com a
  coruja brava em vermelho e preto.

Citado pelas IAs, não aberto: posts do r/duolingo, r/Anki e r/languagelearning de 2021 a 2026 (culpa até ao usar o
congelamento; lição rasa só para manter; alívio ao perder 563 e 1.480 dias no Anki; fadiga e medo do acúmulo depois
de uma pausa no Anki; um que largou quando o widget sumiu); Reclame Aqui (ofensivas de 300 e 500+ dias perdidas por
erro de sincronização do app, sem suporte); Threads (uma pessoa que apagou o app depois de 3 anos e sente falta da
pressão).

O padrão: a sequência segura até virar obrigação; a quebra por erro do app revolta mais que a quebra escolhida; muitos
sentem alívio ao perder; alguns sentem falta da pressão depois.

## Como outros apps resolveram

| App | Mecanismo | Conferido |
|---|---|---|
| Strava | sequência **semanal**: 1 atividade de 60 s ou mais de segunda a domingo; enviar atrasado recupera; grátis | sim |
| Apple Fitness (watchOS 11, 2024) | pausar os anéis por até 90 dias sem quebrar a sequência; meta diferente por dia da semana | sim |
| Readwise | dia vazio pode ser feito em até 7 dias e a sequência volta (set/2026) | sim |
| Finch | reparar o dia perdido; 1 reparo grátis a cada 3 aventuras, até 2 guardados; modo pausa congela a sequência | sim |
| Todoist | modo férias; dias de folga fixos da semana não quebram a sequência | sim |
| Clozemaster | escolher entre mostrar "sequência" ou "dias jogados" (total); congelamentos em 2026, que segundo um usuário só cobrem um dia se a pessoa praticar no seguinte | em parte |
| Ten Percent Happier | "Mindful Days" (total de dias) e sequência semanal de segunda a domingo | sim (ajuda oficial) |
| Headspace | sequência diária; zerada por erro, o suporte corrige | sim |
| GitHub | tirou o contador de sequência do perfil em maio de 2016; o gráfico de dias ficou | sim |
| Anki | sem sequência nativa; o complemento Review Heatmap mostra o mapa e a sequência atual; o 24.11 trouxe dias leves e balanceamento de carga | sim |
| Busuu, Drops, LingQ, Memrise, Snapchat, 墨墨背单词, 扇贝 | segundo as IAs: escudo só no Premium (Busuu); resgates, até 4 no Premium (Drops); conserto pago com moedas (LingQ); várias atividades contam (Memrise); cartão que restaura a maior sequência (墨墨); dias acumulados, não seguidos (扇贝) | não |

O que se repete nos que lidam bem com a tensão: a graça é combinada antes, o passado não some (recorde ou total ao lado
da sequência atual), dá para recuperar a falta fazendo o que faltou, e a pausa planejada (férias, folga fixa, dia da
semana) não conta como falha.

## O que as IAs disseram

As cinco que responderam concordaram no essencial: levar a sequência ao Hoje, manter as folgas, guardar o recorde,
marcos, reparo por estudo (nunca por compra), nada de culpa, mascote ou congelamento vendido. Divergências:
- **Caminho:** ChatGPT quer a sequência diária com folgas no Hoje mais marcos (7, 30, 100, 180, 365) e a semana; a Muse,
  um híbrido com a sequência pequena ao lado da semana, recorde e total em Progresso e reparo por estudo uma vez por mês;
  o Gemini trouxe a regra "nunca falhe dois dias"; a Perplexity, uma recuperação no estilo do "Streak Revival"; o
  DeepSeek, sequência com amigo opcional (sem servidor, não cabe no Ritfer).
- **Notificação no iPhone:** o DeepSeek diz que falta decisão, não tecnologia (Web Push existe desde o iOS 16.4 e o
  Worker poderia enviar); o ChatGPT evitaria push só para imitar o Duolingo; a Muse o quer só para o lembrete da noite;
  o Gemini diz que o número no ícone faz "80%" do papel do push, sem dado e sem levar em conta que, no PWA, o número só
  muda quando o app abre.
- **A suspeita (d), a fila manda mais que a sequência:** a Muse concorda; o ChatGPT acha que não vale como regra geral.

Filtrado: números do Gemini sem fonte primária (congelamento "−21% de abandono", meta inicial "+2,3% D14", widget "de
2021", quando é de 2022); o "10-K de 2025 com 43 e 15 milhões" do DeepSeek (não conferido); o widget "60% mais
comprometido" (só achei em teardown de terceiros); o "Clozemaster com 5 saves" (não conferido).

## Caminhos para o autor decidir

| Caminho | Ganha | Perde | Risco | Sem notificação no iPhone |
|---|---|---|---|---|
| A. Só a semana (como está) | coerência total com o decidido; nenhuma culpa | o número longo (100, 365); o puxão de sexta a domingo depois de bater a meta | puxar pouco | igual a hoje |
| B. Sequência diária com folgas, pequena no Hoje | o puxão medido de uma sequência à vista; números longos; as folgas já existem | um pouco de pressão diária | quebra à vista derruba; para quem estuda 4 dias, quebra toda semana | funciona ao abrir; o lembrete continua sendo o .ics |
| C. Sequência semanal (semanas seguidas com a meta da semana) | cabe em 4 a 6 dias; recomeço natural na segunda | urgência diária; os números ficam menores (52 por ano) | o domingo vira prazo | pede pouco lembrete |
| D. "Nunca falhe dois dias" (só quebra com 2 dias seguidos sem estudo) | regra de uma linha; mata o "já perdi mesmo" depois de uma falta | "dias seguidos" deixa de ser literal (estudar dia sim, dia não mantém) | diluir o valor | a falta de ontem é o lembrete de hoje |
| E. Total de dias e recorde que nunca zeram | não há o que perder; horizonte longo | pouca urgência | baixo | igual |

E combina com qualquer outro. A recomendação abaixo é B com E, uma volta que recupera (perto de D) e dias de folga
planejados.

## Proposta, em ordem de efeito

Estimativas de esforço são minhas: pequeno = só interface, horas; médio = regra, interface e testes, cerca de um dia;
grande = servidor novo.

1. **Sequência pequena no Hoje, junto da semana.** "47 dias seguidos · 2 folgas guardadas" na linha da semana, sem
   competir com o cartão do dia.
   - Evidência: 92% × 65% com o registro à vista (Silverman e Barasch); widget e ponto no ícone do Duolingo.
   - Esforço: pequeno (o cálculo existe; o Hoje já lê 365 dias de histórico). Corrigir junto o teto de 365 dias e o que
     conta (cartões e prática).
   - Risco: amplia a perda quando quebrar; por isso vem com os itens 2 e 3.
   - Virada: o número no mesmo peso da frase da semana; folgas como peças; nada de chama, laranja ou vermelho.
   - Sem culpa: a semana continua a medida principal; a sequência é informação, não cobrança.
2. **O passado nunca some.** Recorde e total de dias estudados ao lado da sequência, e a quebra nunca aparece sozinha
   ("Recomeça hoje. Seu recorde: 143 dias. Dias estudados: 412.").
   - Evidência: quebrada e à vista < sem destaque (Silverman e Barasch); Clozemaster, Ten Percent Happier, GitHub.
   - Esforço: pequeno. Risco: baixo.
   - Virada: em Progresso, no ano de estudo; no Hoje, só no dia do recomeço.
   - Sem culpa: nada de "você perdeu".
3. **A volta recupera o dia.** Faltou um dia sem folga? Estudar hoje e amanhã guarda o dia de ontem. A regra sai do
   histórico, sem botão nem moeda, e vale igual nos dois aparelhos.
   - Evidência: reparo leva a continuação de 68,66% a 85,20% (Silverman e Barasch, estudo 7); bônus por voltar depois
     de faltar foi a melhor de 54 intervenções (Milkman, +27%); "Earn Back" e "Streak Revival" (15,4 milhões); Readwise
     (7 dias) e Finch.
   - Esforço: pequeno a médio (regra em `sequencia.ts`, com testes, e o texto).
   - Risco: "dias seguidos" fica menos literal; precisa caber numa frase.
   - Virada: texto em grafite, sem cor de alerta. Sem culpa: é a "volta sem culpa" que já existe, agora com efeito.
4. **Folgas à vista e dias de folga planejados.** Mostrar as folgas guardadas e deixar marcar dias fixos de descanso
   (por exemplo, domingo) que não contam nem quebram; opcionalmente, ligar esse dia aos dias leves do FSRS para as
   revisões não se acumularem nele.
   - Evidência: reserva de emergência (Sharif e Shu: até 40% mais dias com a meta batida); dois congelamentos +0,38%;
     amuleto de fim de semana; Apple (meta por dia da semana e pausa); Todoist (dias de folga).
   - Esforço: folgas à vista, pequeno; dias fixos com dias leves, médio.
   - Risco: folga demais esvazia o número (a reserva funciona porque tem custo).
   - Virada: o dia coberto por folga vira uma peça vazada na semana, em vez do traço. Sem culpa: é o "dia de descanso"
     decidido na rodada 9.
5. **Marcos de 7, 30, 100, 365 e 1.000 dias**, da sequência e do total, discretos, no fim da sessão.
   - Evidência: animação de marcos +1,7% de novatos no dia 7 (Duolingo); 7 dias é onde a retenção sobe (correlação).
   - Esforço: pequeno (`marcos.ts` e o som de marco já existem).
   - Risco: baixo. Virada: uma linha acima das peças do registro, com o som de marco se ligado; sem confete.
6. **Número no ícone ligado por convite.** Um convite único no Hoje para ligar.
   - Evidência: ponto vermelho no ícone, DAU +6% (Duolingo, 2017).
   - Esforço: pequeno. Risco: no iPhone pede a permissão de notificação e só atualiza quando o app abre; sozinho, avisa
     pouco. Faz mais sentido junto do item 7.
7. **Lembrete da noite no iPhone, só nos dias sem estudo (decisão à parte).** Push pelo Worker da Cloudflare: o app
   manda "estudei hoje" e o Worker avisa no horário escolhido se não houver estudo; um por dia, texto neutro, para
   depois de 7 dias.
   - Evidência: "salvar a sequência" foi a primeira grande vitória do Duolingo; lembrete otimizado +0,5% DAU e +2% na
     retenção de novatos; um por dia, por 7 dias.
   - Esforço: grande (chaves de push, registro do aparelho, agenda no Worker, permissão no iPhone, testes reais).
   - Risco: um servidor guardando o endereço de push, a hora e a data do último estudo, num app que hoje não guarda nada
     fora do AnkiWeb; cansaço de notificação.
   - Virada e sem culpa: notificação do sistema, sem mascote ("10 cartões já fazem o dia contar").
8. **Compromisso escolhido (opcional).** "Quero chegar a 30 dias" na primeira vez que a sequência aparece.
   - Evidência: "Comprometer-me com a meta" foi uma "vitória enorme" no Duolingo (sem número primário).
   - Esforço: pequeno. Risco: virar pressão; deve ser trocável e opcional.

## O que evitar, mesmo querendo o puxão

- Zerar sem recorde e sem total ao lado; tela ou aviso de "você perdeu".
- Vender folga, reparo ou congelamento; qualquer moeda.
- Mascote, ícone triste, "última chance", contagem regressiva, vermelho.
- Lembrete depois de 7 dias de ausência (o próprio Duolingo para no sétimo dia) e mais de um por dia.
- Subir a meta mínima sozinho quando a pessoa vai bem.
- Contar "abrir o app" como estudo.
- XP, ligas, ranking e feed social (continua recusado).

## O que o autor precisa decidir

1. O caminho: A, B, C ou D, com ou sem E. (Recomendação: B + E, com a volta do item 3.)
2. O que faz o dia contar: qualquer resposta, como hoje, ou a meta mínima; e se a prática de inglês conta (ela não
   sincroniza entre aparelhos, então o iPhone e o PC podem mostrar sequências diferentes).
3. A volta: estudar hoje e amanhã recupera ontem? Em quantos dias, e quantas vezes por mês?
4. As folgas: continuar 1 a cada 7 dias, até 2? Dias de folga fixos? Ligados aos dias leves do FSRS?
5. O número no ícone: convidar a ligar?
6. Push no iPhone pelo Worker: sim ou não, sabendo o que passa a ficar no servidor.
7. Os marcos: quais e com o som.

## Fontes

Duolingo (conferidas):
- [Improving the streak](https://blog.duolingo.com/improving-the-streak/), 19/11/2020
- [The habit-building research behind your Duolingo streak](https://blog.duolingo.com/how-duolingo-streak-builds-habit/), 31/01/2022
- [How streaks keep Duolingo learners committed](https://blog.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals), 10/05/2017
- [Widget](https://blog.duolingo.com/widget-feature/), 29/08/2023
- [5 product lessons from building Friend Streak](https://blog.duolingo.com/product-lessons-friend-streak/), 20/09/2024
- [Protecting streaks from site issues](https://blog.duolingo.com/protecting-streaks-from-site-issues/), 01/11/2021
- [Streak Society](https://blog.duolingo.com/streak-celebration-parties/), 25/01/2024
- [Carta do 3º trimestre de 2023](https://www.sec.gov/Archives/edgar/data/1562088/000156208823000219/q3fy23shareholderletter.htm)
- [Carta do 4º trimestre de 2024](https://investors.duolingo.com/static-files/99006c40-d8cf-41ca-b5b1-c5cb1fa5ba88) (conferida por busca)
- [Carta do 2º trimestre de 2026](https://www.sec.gov/Archives/edgar/data/1562088/000162828026053299/q2fy26duolingo6-30x26share.htm)
- [Yancey e Settles, KDD 2020](https://research.duolingo.com/papers/yancey.kdd20.pdf)
- [Jorge Mazal, How Duolingo reignited user growth](https://www.lennysnewsletter.com/p/how-duolingo-reignited-user-growth), 28/02/2023
- [Gina Gotthilf, First Round Review](https://review.firstround.com/the-tenets-of-a-b-testing-from-duolingos-master-growth-hacker), 17/07/2017
- [Jackson Shuttleworth, Sub Club](https://www.iheart.com/podcast/269-sub-club-by-revenuecat-81796455/episode/how-to-time-reactivation-campaigns-for-maximum-impact-jackson-shuttleworth-duolingo-269605112/), 06/03/2025
- [Lenny's Podcast, Behind the product: Duolingo streaks](https://www.lennysnewsletter.com/p/behind-the-product-duolingo-streaks), 15/12/2024 (só notas e resumos)

Estudos:
- [Silverman e Barasch, On or Off Track (JCR, 2023)](https://academic.oup.com/jcr/article/49/6/1095/6623414)
- [Sharif e Shu, reservas de emergência (UCLA Anderson Review)](https://anderson-review.ucla.edu/emergency-reserves/)
- [Lally et al., How are habits formed (2010)](https://doi.org/10.1002/ejsp.674)
- [Milkman et al., megaestudo (Penn Today)](https://penntoday.upenn.edu/news/wharton-study-best-ways-boost-workout-habits)
- [Ingalls et al., The dark side of streaking (PLOS ONE, 2026)](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0317254)
- [Renfree et al., Don't kick the habit (2016)](https://research-information.bris.ac.uk/en/publications/dont-kick-the-habit-the-role-of-dependency-in-habit-formation-app/)
- [James Clear, avoid the second mistake](https://jamesclear.com/second-mistake)

Outros apps e análises:
- [Strava](https://support.strava.com/hc/en-us/articles/36553427481997-Streaks-on-Strava) ·
  [Apple Fitness](https://support.apple.com/en-bw/guide/watch/apd29b30023c/watchos) ·
  [Readwise](https://wiseup.readwise.io/wiseup-vol-83-learn-to-summon-global-ghostreader-recover-your-streak-and-create-a-morning-reading-brief/) ·
  [Finch](https://help.finchcare.com/hc/en-us/articles/37780736136205-Understanding-Streaks) ·
  [Todoist](https://todoist.com/help/articles/turn-on-or-off-vacation-mode-in-todoist-pAQmRp) ·
  [Clozemaster](https://forum.clozemaster.com/t/exactly-how-do-streakfreezes-work/71949) ·
  [Ten Percent Happier](https://support.tenpercent.com/article/114-mindful-days-statistics-in-your-app-profile) ·
  [Headspace](https://help.headspace.com/hc/en-us/articles/215730567-How-does-the-run-streak-feature-work) ·
  [GitHub, 2016](https://github.blog/news-insights/product-news/more-contributions-on-your-profile/) ·
  [Review Heatmap](https://github.com/glutanimate/review-heatmap) ·
  [Anki 24.11](https://newreleases.io/project/github/ankitects/anki/release/24.11)
- [Mobbin, estudo de 859 desenhos de sequência](https://mobbin.com/blog/streaks-are-about-losing-a-study-of-859-streak-designs), 03/09/2026
- [Smashing Magazine, Designing a streak system](https://www.smashingmagazine.com/2026/02/designing-streak-system-ux-psychology/), 18/02/2026
- [Web Push no iPhone (WebKit)](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) ·
  [Declarative Web Push](https://webkit.org/?p=16535)

Usuários:
- Hacker News: comentários [38919260](https://news.ycombinator.com/item?id=38919260),
  [44100258](https://news.ycombinator.com/item?id=44100258), [32247917](https://news.ycombinator.com/item?id=32247917),
  [36806553](https://news.ycombinator.com/item?id=36806553), [27835123](https://news.ycombinator.com/item?id=27835123),
  [39374326](https://news.ycombinator.com/item?id=39374326), [40131983](https://news.ycombinator.com/item?id=40131983)
- [Avaliações da App Store do Brasil (feed)](https://itunes.apple.com/br/rss/customerreviews/page=1/id=570060128/sortby=mostrecent/json)
- [Teste do Estadão, reproduzido](http://portaldasradios.com.br/noticias/testamos-o-duolingo-como-se-tivessemos-dez-anos-app-descumpre-lei-para-criancas-e-adolescentes-1785575122742-809), 01/08/2026
