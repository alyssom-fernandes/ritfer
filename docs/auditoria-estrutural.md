# Auditoria estrutural das telas (15/12/2026)

Pedido do autor: aproveitar a largura inteira do computador, acabar com a rolagem do Hoje numa tela de notebook, deixar o uso óbvio para quem nunca viu o app, tirar o texto miúdo explicativo (o que precisa de explicação ganha um "?"), trocar a navegação por uma barra no topo e manter o logotipo e a paleta.

## Como foi medido

- Roteiro `ui/tools/medir.mjs` (Playwright, Chromium sem janela), coleção de demonstração inventada (`dados/demo`, numa cópia), tema escuro.
- Quatro janelas: 1366×768, 1280×800, 1920×1080 e celular 390×844 (toque).
- Para cada tela:
  - **rolagem**: quanto o documento (ou um painel com rolagem própria) passa da altura da janela, em px;
  - **largura usada**: do texto ou controle mais à esquerda ao mais à direita dentro de `main`, em % da janela;
  - **linha mais longa**: maior largura de linha de um parágrafo com mais de 60 caracteres, em caracteres. Na medição "depois", a linha é medida pelos retângulos reais de cada linha do texto. Na "antes", pela caixa do parágrafo, o que dá o teto da linha, não a linha real.
- As capturas ficam no rascunho da sessão; as pranchas enviadas às outras IAs, em `dados/capturas/pranchas-estrutura-r1`.
- Contraste: `ui/tools/capturas.mjs ... a11y` mede cada texto visível nos dois temas, agora também em Ler, leitor, Relatórios, Escuta, cartão com imagem, Novo cartão, uma dica aberta e a visita guiada.

## O que estava errado (antes, commit `da6537b`)

### Estrutura e espaço

| Tela | Rolagem em 1366×768 | Largura usada em 1366 | O que se via |
|---|---|---|---|
| Hoje | 37 px | 76% | Grade de 1120 px no centro; o fim da lista de baralhos e os links ficavam abaixo da dobra |
| Ler, biblioteca | 745 px | 65% | Coluna de 920 px; quatro botões de ferramenta sem explicação no topo |
| Leitor | 185 px | 65% | A palavra tocada abria num balão flutuante por cima do texto |
| Baralhos | 0 | 59% | Coluna de 860 px; "Criar oclusão de imagem" solto acima da busca |
| Relatórios | 3.153 px | 64% | Uma seção embaixo da outra, numa coluna de 900 px |
| Dados | 2.267 px | 52% | Coluna de 760 px; 30 backups listados de uma vez |
| Escuta | 0 | 48% | Coluna de 680 px |

Em 1920×1080 a largura usada caía para 27% a 54%: o conteúdo ocupava a faixa do meio e as laterais ficavam vazias.

### Celular

A barra de abas do topo tinha cinco botões e a marca numa linha só; em 390 px ela transbordava. "Relatórios" e "Dados" ficavam fora da tela, e o roteiro não conseguiu tocar neles (tempo esgotado em Escuta, Ler, Relatórios e Dados). O Hoje também transbordava para a direita (o plano cortado na borda).

### Para quem nunca viu o app

- **Criar um cartão simples era impossível.** O único caminho era a fábrica de idioma: Ler → texto → palavra → "Criar cartão" → "Criar os cartões" → escolher frase → "Criar o cartão" (7 cliques), e só para vocabulário em inglês.
- **A primeira abertura só oferecia importar um backup do Anki.** Quem não usa o Anki não tinha por onde começar.
- **Rótulos de sistema:**
  - "Dados", para sincronizar e fazer backup;
  - "filtrado", ao lado do baralho Recuperação;
  - "Retomar o ritmo", "Por prazo" e "Por tempo diário", antes do botão de estudar;
  - "Monta o baralho filtrado Recuperação...";
  - as contagens do estudo sem rótulo ("0 0 9").
- **Texto miúdo explicando cada coisa:**
  - subtítulos de duas linhas em todas as telas;
  - parágrafos de "como funciona" em Relatórios, Ler, Escuta e Oclusão;
  - legendas sob cada preferência.
- **Linhas longas demais:** caixas de parágrafo com largura de até 143 caracteres (leitor) e 117 (Dados), na medida antiga.

### Cliques

| Ação | Antes | Depois |
|---|---|---|
| Estudar, abrindo o app | 1 (ou Enter) | 1 (ou Enter) |
| Estudar, estando em outra área | 2 (Hoje, Começar) | 1 ("Estudar agora" no topo) |
| Criar um cartão simples | não existia | 2 (+ e "Criar cartão", ou Ctrl+Enter) |
| Criar cartão de uma palavra lida | 7 | 7, mas o botão de criar fica sempre à vista ao lado do texto |
| Achar um cartão | 2 (Baralhos, campo) ou Ctrl+K | 1 ("Buscar" no topo) ou Ctrl+K |

## O que mudou

### Navegação

- **Barra no topo** (64 px, translúcida, fixa):
  - à esquerda, a marca;
  - ao lado, as cinco áreas numa cápsula com ícone e rótulo, com um realce no acento que corre até a área escolhida;
  - à direita, "Buscar" (Ctrl+K), "+" (Novo cartão), "?" (Como funciona), o ponto da sincronização e, fora do Hoje, "Estudar agora".
- **Áreas renomeadas:** "Ler" virou "Ler em inglês"; "Dados" virou "Ajustes".
- **Tamanhos:** abaixo de 1366 px os rótulos encurtam e a busca vira só a lupa; abaixo de 1024 px saem os ícones da cápsula.
- **Celular** (abaixo de 720 px): as cinco áreas descem para uma barra embaixo, com ícone e rótulo de 13 px; o topo fica com a marca, buscar, "+" e "?".
- A tentativa com barra lateral foi descartada a pedido do autor (lateral é o padrão nos outros projetos dele).

### Esqueleto comum

- **Cabeçalho:** título à esquerda, ações à direita.
- **Corpo de tela inteira** (até 1680 px), com um painel de 280 a 320 px à direita para o que ajuda: vocabulário, palavra tocada, ferramentas.
- **Blocos e botões:** `.bloco` (superfície, raio do palco) e `.botao`/`.botao.principal`, em `ui/src/tokens.css`.
- **Abaixo de 1100 px** o painel desce para baixo do conteúdo.
- **Largura das linhas:** nenhum parágrafo passa de 64ch (cerca de 75 a 80 caracteres).

### Hoje

- **Três colunas:**
  - à esquerda, o estado e o ano de estudo;
  - à direita, a **Sessão de hoje**: quantas revisões e minutos, o progresso, o botão principal e, embaixo, "Pôr em dia as N revisões" (terminar em 7/14/21/30 dias ou estudar N min por dia);
  - embaixo, "Ou escolha um baralho" e "Outras formas de estudar" (ouvir em voz alta, ler um texto, criar um cartão).
- O botão vem antes do ajuste do plano (antes, o plano vinha primeiro).
- **Coleção vazia:** "Criar o primeiro cartão", "Ler um texto em inglês e tirar cartões dele" e "Importar ou sincronizar em Ajustes".

### Ajuda sem poluição

- **Pesquisa:**
  - [NN/g, tooltips](https://www.nngroup.com/articles/tooltip-guidelines/) e [NN/g, info tips](https://www.nngroup.com/articles/info-tips-bad/): a dica é para o que complementa; o essencial fica escrito.
  - [Material 3](https://m3.material.io/components/tooltips/guidelines): dica curta que não repete o rótulo, ligada por `aria-describedby`.
- **Componente:** `ui/src/lib/Dica.svelte`, um "?" de 16 px. Abre ao passar o mouse (250 ms), no foco do teclado ou num toque, e fecha com Esc ou com um toque fora.
- **O que foi para o "?":**
  - a folga da sequência;
  - como a sessão é montada;
  - como a conta do plano é feita;
  - o que os números de Baralhos dizem;
  - a sintaxe da busca;
  - cartão com imagem;
  - como a leitura funciona;
  - as ferramentas de idioma;
  - a cobertura de texto;
  - de onde vêm os números dos Relatórios e cada relatório;
  - backups;
  - onde vale cada preferência;
  - a voz;
  - o baralho no Novo cartão.
- **Saíram as descrições de cada área** (também na barra lateral provisória). As preferências mantêm uma linha curta, como nos ajustes do iOS e do Android.
- **Botões de resposta do estudo:** ganharam dica nativa ("Não lembrei. Volta em 1 min.").

### Áreas

- **Ler em inglês:**
  - grade de 3 a 4 colunas;
  - painel com "Seu vocabulário" (e o teste de 2 minutos quando o app ainda não sabe de onde a pessoa parte) e "Outras ferramentas", cada uma com "?";
  - no celular, as ferramentas viram uma fileira de atalhos acima dos filtros.
- **Leitor:**
  - a palavra tocada fica no painel ao lado do texto (no celular, numa folha presa embaixo);
  - "Separadas para cartão" fica sempre à vista com o botão de criar (no celular, numa barra fixa acima da navegação).
- **Baralhos:**
  - "Novo cartão" e "Cartão com imagem" no cabeçalho;
  - "Seus baralhos" com um "?" para os números;
  - "filtrado" virou "montado para uma sessão", com explicação;
  - no celular a tabela não transborda.
- **Relatórios:**
  - blocos em grade de duas colunas em 1366 e mais colunas nas telas largas;
  - os cartões-problema mostram 5 e "Mostrar todos";
  - os números com poucas revisões trocaram a opacidade de 55% (2,42:1 de contraste) por borda tracejada e cor de grafite.
- **Ajustes:**
  - resumo no alto;
  - duas colunas: sincronização, backups e coleção à esquerda, preferências e vozes à direita;
  - os backups mostram os 5 mais recentes e "Mostrar todos (N)".
- **Escuta:** o palco grande à esquerda e "Como tocar" à direita.
- **Cartão com imagem:**
  - a imagem grande à esquerda, ampliada até 560 px quando é pequena;
  - à direita, as ferramentas, a lista de máscaras e a nota.
- **Estudo:**
  - continua numa coluna central (modo de foco), um pouco mais larga (860 px);
  - as contagens ganharam rótulo ("2 novos, 1 aprendendo, 0 revisar").

### Novidades que a estrutura pedia

- **Novo cartão** (`ui/src/lib/NovoCartao.svelte`):
  - frente, verso e baralho (lista dos existentes, ou um nome novo, que cria o baralho);
  - "Pedir para digitar a resposta";
  - fica aberto e limpo depois de criar, para o próximo;
  - lembra o último baralho;
  - abre pelo "+" do topo, por Baralhos, pelo Hoje e pela coleção vazia.
- **Primeira abertura:**
  - "Sou novo aqui", com "Começar do zero": uma coleção vazia, pelo comando `criar_colecao` na casca Tauri e por `abrir` no PWA;
  - "Já uso o Anki", com "Importar backup (.colpkg)" e "Baixar do AnkiWeb": cria a coleção vazia e leva a Ajustes para entrar e receber a coleção inteira.
- **Visita guiada** (`ui/src/lib/Guia.svelte`):
  - 6 passos com um anel em volta do alvo: estudar, o ano, Ler em inglês, Baralhos, Novo cartão e Ajustes;
  - abre na primeira vez neste aparelho e pelo "?" do topo;
  - setas e Enter andam, Esc fecha.

## Depois: medições

Rolagem em px (a mesma coleção e o mesmo roteiro):

| Tela | 1366 antes | 1366 depois | 1280 antes | 1280 depois | 1920 antes | 1920 depois |
|---|---|---|---|---|---|---|
| Hoje | 37 | **0** | 5 | **0** | 0 | 0 |
| Ler, biblioteca (com o aviso do teste de vocabulário) | 745 | 466 | 713 | 521 | 433 | 31 |
| Leitor | 185 | 120 | 153 | 88 | 0 | 0 |
| Colar um texto | 61 | **0** | 29 | **0** | 0 | 0 |
| Ordenar os novos | 71 | 27 | 39 | **0** | 0 | 0 |
| Relatórios | 3.153 | 1.259 | 3.121 | 1.227 | 2.841 | 392 |
| Ajustes (Dados) | 2.267 | 965 | 2.323 | 952 | 1.999 | 633 |
| Baralhos, Escuta, cartão com imagem, estudo, boas-vindas | 0 | 0 | 0 | 0 | 0 | 0 |

- **Largura usada em 1366:**
  - antes, 37% a 80% (Hoje 76%, Ler 65%, Dados 52%);
  - depois, 84% a 98% fora do estudo; o estudo, de propósito, fica em 60%.
- **Linha mais longa em 1366, medida pelas linhas reais:**
  - 79 caracteres (Relatórios);
  - 80 (Ajustes);
  - 74 (leitor).
- **Celular (390×844):**
  - todas as áreas ficam ao alcance;
  - nenhuma tela transborda para o lado;
  - o Hoje rola 404 px. Antes rolava 163 px, mas transbordava para a direita e cortava o plano. Agora a sessão de hoje vem logo depois do título, e o ano e as outras formas de estudar ficam embaixo.

### Contraste, teclado e movimento

- **Prova de contraste:**
  - 0 falhas nos dois temas;
  - menor razão: 4,99:1 no claro e 5,78:1 no escuro;
  - mais de 1.030 textos medidos por tema, agora com Ler, leitor, Relatórios, Escuta, cartão com imagem, Novo cartão, dica aberta e visita guiada.
- **Teclado:**
  - as áreas, a dica (foco abre, Esc fecha) e a visita guiada (setas, Enter, Esc) respondem ao teclado;
  - o Novo cartão é um `<dialog>` modal (Esc fecha, Ctrl+Enter cria);
  - no cartão com imagem, R, E e P trocam a ferramenta, Enter fecha o polígono, Esc desiste e Delete apaga a última máscara.
- **Movimento:** o realce da cápsula, a dica e a visita guiada respeitam `prefers-reduced-motion` (os tokens de duração vão a 0, e a rolagem da visita deixa de ser suave).

## O que fica para depois

- **Ler em inglês e Relatórios** ainda rolam em 1366×768: são listas e painéis de dados, e cortar mais esconderia conteúdo.
- **Resultados da busca** rolam (3.372 px com 100 resultados): é uma lista.
- **Hoje no celular:** rola, por ter uma coluna só; o botão de estudar fica na primeira tela.

## Consulta às outras IAs

Seis IAs (ChatGPT, Gemini, Perplexity, DeepSeek, Grok e Muse), nas conversas da validação, com pranchas de antes e depois. Notas, críticas e o que foi aplicado em cada rodada: `Flashcards/validacao/estrutura-notas.md`.

| IA | Rodada 1 | Rodada 2 | Rodada 3 |
|---|---|---|---|
| ChatGPT | 8,7 | 9,1 | 9,4 (só texto nas rodadas 2 e 3) |
| DeepSeek | 8,7 | 8,7 | 9,1 |
| Muse | 8,4 | 8,7 | 8,9 |
| Perplexity (só texto) | 7,5 | 8,3 | 8,7 |
| Gemini | 8,0 | 8,4 | 8,6 |
| Grok | sem resposta (limite do plano grátis) | sem resposta | sem resposta |

Na rodada 3, ChatGPT, Gemini, Perplexity e Muse disseram que não resta defeito estrutural. Para chegar a 10, todas apontam a mesma coisa:
- conteúdo: textos alcançáveis para quem sabe pouco inglês;
- estados de erro mostrados em prancha;
- prova de acessibilidade além do contraste;
- teste com pessoas que nunca viram o app.

### O que as rodadas mudaram

- **O "?" ficou para o que é do Ritfer.** Rótulos que se explicam no lugar de "?" em tudo (Muse, Perplexity): as ferramentas de Ler perderam o "?" e ganharam nomes que dizem o que fazem.
- **Hoje com uma decisão só:**
  - o ajuste do atraso virou uma linha com "Ajustar";
  - os baralhos foram para a coluna da sessão;
  - os números fecham entre si (131 esperam; sessão de 10; 3 feitas; faltam 7);
  - o estudo continua de onde parou ("3 de 10", não "0 de 7").
- **Barra do topo sem ícone mudo:**
  - "Novo cartão" e "Ajuda" escritos até 1024 px;
  - fundo opaco;
  - a sincronização saiu do topo e virou uma linha no Hoje ("Sincronizado há…", sem internet, ou a última falhou).
- **Medição em janelas reais**, pedida pela Perplexity:
  - o Hoje não rola em 1366×688 (app maximizado), 1366×638 (Chrome com abas) e 1280×640;
  - com o zoom do Windows a 125% e 150%, rola um pouco, mas o botão de estudar fica na primeira tela.
- **Baralhos como tela de trabalho:** "Atalhos da coleção", com vencem hoje, errados 4 vezes ou mais, marcados para revisar e suspensos (os que estão em zero não aparecem).
- **Ler sem desânimo:**
  - faixas de cobertura da literatura: 98% "confortável", 95% "dá para ler", 90% "com consultas";
  - quando nenhum texto passa de 90%, um aviso leva ao teste de vocabulário, e dá para dispensar;
  - no leitor, as palavras mais comuns do inglês não são sublinhadas.
- **Os seis cartões de exemplo só a pedido** (ChatGPT): na coleção vazia, um botão os cria e abre a sessão.
