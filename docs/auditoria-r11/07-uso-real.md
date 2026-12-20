# 07 — Uso real de ponta a ponta (agente 07, 19/12/2026)

## Resumo

Usei o app de desenvolvimento (127.0.0.1:5173) com Playwright no celular (390×844, toque, escuro) e no desktop (1440×900, claro e escuro). Percorri a primeira abertura, uma sessão inteira de estudo, Baralhos, Inglês (Ler, 7 exercícios do Praticar, Trilha), Relatórios, as 7 seções de Ajustes e a Ajuda. Também forcei o núcleo lento e o núcleo fora do ar.
O estudo, que é o centro do app, está no nível dos melhores: revela em 124 ms, responde em 131 ms, tem desfazer com aviso e mostra o erro sem perder o cartão.
O que mais o afasta de um app nativo do iPhone fica em volta do estudo:
- rolagens longas: o painel do Praticar tem 5,6 telas, os Relatórios 3,9 e a Ajuda 3,6;
- tela em branco enquanto o núcleo carrega;
- alvos de toque de 24 a 38 px em controles de uso diário;
- números que competem no Hoje;
- retorno e cabeçalho diferentes de exercício para exercício.

Achados: 0 críticos, 3 altos, 10 médios e 9 baixos.

## Medições: altura de cada tela no celular (390×844)

| Tela | Altura (px) | Telas | Palavras |
|---|---|---|---|
| Primeira abertura (diálogo) | 935 num diálogo de 820 | o "Começar" fica fora | 108 |
| Hoje (antes e depois de estudar) | 1.494 / 1.524 | 1,77 / 1,81 | 166 |
| Estudo (frente, verso, fim) | 844 | 1,0 | 12 / 35 / 70 |
| Baralhos / busca com 20 resultados | 847 / 2.366 | 1,0 / 2,8 | 37 / 369 |
| Cartão com imagem (sem / com imagem) | 971 / 1.435 | 1,15 / 1,7 | 22 |
| Ler: biblioteca / um texto | 2.388 / 1.502 | 2,83 / 1,78 | 339 / 131 |
| **Praticar (painel)** | **4.692** | **5,56** | **579** |
| Exercícios (contrastes, sistema, escada, ditado) | 844 a 1.018 | 1,0 a 1,2 | 27 a 97 |
| Sons parecidos (lista de pares) | 1.390 | 1,65 | 230 |
| Trilha | 2.757 | 3,27 | 259 |
| **Relatórios** | **3.298** | **3,91** | 359 |
| Ajustes: lista, Conta, IA, Dados | 844 | 1,0 | 21 a 130 |
| Ajustes: Estudo / Voz e áudio / Objetivo e metas / Privacidade | 1.263 / 2.341 / 1.933 / 977 | 1,5 / 2,77 / 2,29 / 1,16 | até 296 |
| **Ajuda** | **3.011** | **3,57** | 250 |

No desktop (1440×900), o Hoje, os Baralhos e os Ajustes cabem numa tela. O Ler tem 1,24 telas, a Ajuda 1,66 e os Relatórios 2,54 (587 palavras). Nenhuma tela rola para o lado, nem no celular nem no desktop.

## Achados

### 1. O painel do Praticar tem 5,6 telas no celular
- **Gravidade:** alto
- **Onde:** `ui/src/lib/pratica/Praticar.svelte:146-175` (filtros, "Recomendado agora" e os grupos com todos os cartões); catálogo em `ui/src/lib/pratica/catalogo.ts:11-52`.
- **Cenário:**
  1. Abro Inglês › Praticar no celular.
  2. São 27 cartões do mesmo tamanho, cada um com título, descrição e duração: 4.692 px e 579 palavras.
  3. Para chegar a "Nivelamento" ou "Banco de erros", rolo cinco telas.
  - O Duolingo e o AnkiMobile mostram uma escolha por vez ou uma lista compacta.
- **Evidência:**
  - `dados/capturas/r11/07-m-praticar-01-inteira.png`;
  - medição `{"altura":4692,"telas":5.56,"palavras":579}`.
- **Correção sugerida:** no celular, cada grupo vira uma linha recolhida com o nome e o número de exercícios (estilo lista de Ajustes do iOS), e as descrições vão para a dica. Também dá para mostrar só o recomendado e "Ver todos". Mudar em `Praticar.svelte`, onde já existem os grupos e a recomendação.
- **Confiança:** confirmado por teste.

### 2. Tela totalmente em branco enquanto o núcleo abre
- **Gravidade:** alto
- **Onde:**
  - `ui/src/App.svelte:46` (`tela = "carregando"`) e `:284-321`: o `<main>` não tem um ramo para "carregando", e `comNavegacao` esconde a barra;
  - `ui/index.html:16` (`<div id="app"></div>` vazio).
- **Cenário:** abri o app com o núcleo atrasado em 4 s (simulei a lentidão interceptando `/ritfer`). Até 3 s depois, a tela era só o fundo em degradê: sem marca, sem barra e sem nenhum sinal de que algo carrega. O texto da página estava vazio. No PWA do iPhone, o WebAssembly e o IndexedDB carregam nesse mesmo intervalo, e o dono já se queixou de lentidão; uma tela vazia parece travamento.
- **Evidência:** `07-m-estado-carregando-1s.png` e `07-m-estado-carregando-3s.png` (só o fundo); a leitura do texto da página aos 3 s deu `""`.
- **Correção sugerida:** mostrar a casca já no estado "carregando": a barra do topo, a de baixo e um esqueleto do Hoje (o `Inicio.svelte:357` já tem um `.carregando`, mas ele só aparece depois que a tela vira "inicio"). Além disso, pôr no `index.html` um esqueleto estático com a marca, para o primeiro quadro antes do JS.
- **Confiança:** confirmado por teste (no servidor de desenvolvimento; no PWA a demora real não foi medida aqui).

### 3. Alvos de toque menores que 44 pt em controles de uso diário
- **Gravidade:** alto
- **Onde:**
  - `ui/src/App.svelte:470` (`.acao-topo { width: 38px }`): Novo cartão, Ajustes e Ajuda em 38×38;
  - `ui/src/lib/Dica.svelte:81-82`: o "?" em 24×24, usado 50 vezes no código;
  - `ui/src/telas/Baralhos.svelte:314-315`: Consultar e Opções em 78×28 e 64×28;
  - `ui/src/telas/Ler.svelte:419-420`: as palavras do texto;
  - `Ler.svelte:466-506`: Ouvir, Fechar e os botões pequenos do painel da palavra, em 30 px;
  - Hoje: "Ligar a sincronização" em 134×20, Calendário e Linha com 26 de altura, Ajustar com 28;
  - busca: a caixa "Lapsos, revisões…" com 20 de altura;
  - oclusão: "Apagar a máscara" em 24×24.
- **Cenário:** no celular (390×844, toque), medi todos os elementos interativos visíveis. Em todas as telas há alvos abaixo de 44 px. No leitor, a palavra "I" tem **7×36 px** e "is" 16×36. Tocar uma palavra curta sem acertar a do lado é difícil. O botão Fechar do painel da palavra tem 30×30.
- **Evidência:**
  - medições do script (por exemplo, `button「I: Aparece nos seus cartões」7×36`, `button「Fechar」30×30`, `button「Consultar Frases…」78×28`);
  - capturas `07-m-hoje-primeira-inteira.png`, `07-m-baralhos-01.png`, `07-m-ler-02-texto.png` e `07-m-ler-03-palavra.png`.
- **Correção sugerida:**
  - em `@media (pointer: coarse)`, dar `min-height/min-width: 44px` aos `.acao-topo`, aos botões de `Dica` (a área de toque pode crescer com padding ou um `::after` invisível, sem mudar o ícone), a `.consultar`, a `.botao.pequeno` e aos segmentados;
  - no leitor, ampliar a área de toque das palavras na horizontal com padding e margem negativa (`padding-inline: 6px; margin-inline: -6px`) e aceitar o toque na palavra mais próxima.
- **Confiança:** confirmado por teste.

### 4. O Hoje mostra três números diferentes para a mesma pergunta ("quanto falta?")
- **Gravidade:** médio
- **Onde:** `ui/src/telas/Inicio.svelte:239-245` (o subtítulo "N revisões esperam (cerca de X min)" e a "volta"); `ui/src/lib/Plano.svelte` (a Sessão de hoje e a linha do atraso).
- **Cenário:** com a coleção de teste, a tela mostra quatro coisas até o botão de estudar:
  1. o topo diz "153 revisões esperam (cerca de 21 min) em 806 cartões";
  2. a frase seguinte, "Hoje vale começar pela meta mínima (10 cartões)";
  3. o cartão da sessão, "11 revisões, cerca de 2 min";
  4. logo abaixo, "153 revisões atrasadas: em dia por volta de 1 de janeiro".

  Com 153, 10 e 11 na mesma tela, não fica claro quanto estudar hoje. O AnkiMobile mostra um número por baralho; os apps da Apple mostram um número principal.
- **Evidência:** `07-m-hoje-primeira-inteira.png` e `07-d-claro-inicio.png` (no desktop, o 149 aparece duas vezes: no topo e na linha do atraso).
- **Correção sugerida:** deixar o número da Sessão de hoje como o único em destaque. O topo passa a dizer só o estado ("Você está em dia", "Há atraso: o plano reparte até 1 de jan."), sem o total de vencidos, que fica na linha do atraso. A frase da meta mínima só aparece quando a sessão é maior que ela.
- **Confiança:** confirmado por teste.

### 5. Primeira abertura: o "Começar" fica fora da tela e duas opções parecem marcadas
- **Gravidade:** médio
- **Onde:**
  - `ui/src/lib/PrimeiraAbertura.svelte:14` (`showModal()` põe o foco no primeiro rádio, "Ler");
  - `ui/src/lib/ObjetivoForm.svelte:11` (o padrão é "tudo");
  - `ObjetivoForm.svelte:59` (`.opcao:has(input:focus-visible)`);
  - `ObjetivoForm.svelte:64` (selects sem estilo).
- **Cenário:** abro o app num perfil novo (sem `localStorage`, no celular).
  1. O diálogo tem 935 px de conteúdo em 820 visíveis: "Começar" e "Agora não" só aparecem depois de rolar dentro do diálogo.
  2. "Ler" aparece com o contorno de foco e "Um pouco de tudo" com o contorno de selecionada, os dois com a mesma cor de borda: parecem duas respostas marcadas. O estado real é `ler:false … tudo:true`, com o foco em "ler".
  3. Os dois `<select>` aparecem com o fundo cinza padrão e cantos retos, ao lado de um campo de texto arredondado.
- **Evidência:** `07-m-primeira-01.png` (as duas bordas) e `07-m-primeira-02-fim.png` (o botão só depois de rolar).
- **Correção sugerida:**
  - no celular, botões fixos no pé do diálogo (`position: sticky; bottom: 0`);
  - foco inicial no título (`autofocus` num `h2 tabindex=-1`) ou no rádio marcado;
  - o anel de foco com outra forma que não a borda da seleção (por exemplo, `outline-offset: 4px` tracejado);
  - os selects com o mesmo estilo do campo de texto.
- **Confiança:** confirmado por teste.

### 6. Os exercícios não têm a mesma cara nem o mesmo retorno
- **Gravidade:** médio
- **Onde:**
  - `ui/src/lib/pratica/Escada.svelte:148` (o veredito é só um `<p>` de texto colorido);
  - o componente `Retorno.svelte` é usado em 11 dos 39 componentes da pasta `pratica/`;
  - o cabeçalho vem de `ui/src/telas/Ingles.svelte` mais o `Exercicio.svelte`.
- **Cenário:**
  - Nos Contrastes, o acerto vira um quadro verde com ícone, explicação e "Próxima" na largura toda (`07-m-ex-contrastes-certo.png`).
  - Na Escada, o erro é uma linha de texto vermelho e um "Próxima" pequeno à esquerda (`07-m-ex-escada-errado.png`). Os rótulos Escolher, Montar e Digitar parecem abas clicáveis, mas só indicam o degrau.
  - No Ditado e no Do português de volta, o retorno é outro ainda.
  - Em todos, o cabeçalho da área (título "Inglês", abas Ler/Praticar/Trilha, "‹ voltar", título do exercício) ocupa cerca de 290 de 844 px (34 %) antes da pergunta.
  - O Duolingo usa uma tela imersiva e o mesmo rodapé de retorno em todos os tipos.
- **Evidência:** as capturas citadas e `07-m-ex-reversa-2.png`.
- **Correção sugerida:**
  - um rodapé de retorno único (o `Retorno.svelte`, fixo embaixo, com ícone, cor de fundo e o botão "Próxima" grande) em todos os exercícios;
  - no celular, esconder o título "Inglês" e as abas enquanto um exercício está aberto (o "‹ voltar" basta), com a barra de progresso no lugar.
- **Confiança:** confirmado por teste (4 exercícios lado a lado) e lido no código (contagem do uso do `Retorno`).

### 7. A prática do dia recomenda exercícios que exigem um arquivo da pessoa
- **Gravidade:** médio
- **Onde:** `ui/src/lib/pratica/catalogo.ts:77-80` (`nunca[dia % nunca.length]`); os itens `legendas` e `licao` em `catalogo.ts:45-46`.
- **Cenário:** com o foco "Ler", o Hoje e o "Recomendado agora" do Praticar sugerem "Vídeo com legenda — cerca de 15 min". Esse exercício pede que a pessoa abra um vídeo e uma legenda dela, coisa que quase nunca existe no iPhone. A recomendação é sorteada pelo dia, entre os exercícios nunca feitos, sem olhar a duração nem a necessidade de material próprio.
- **Evidência:** `07-d-claro-inicio.png` ("Depois das revisões: Vídeo com legenda, cerca de 15 min") e `07-m-praticar-01.png`.
- **Correção sugerida:** tirar da recomendação os exercícios que dependem de material próprio (`legendas`, `licao`) e preferir os de duração até os minutos do objetivo. Por exemplo, um campo `material: true` no `Cartao`, filtrado em `recomendar`.
- **Confiança:** confirmado por teste e lido no código.

### 8. Erro ao abrir a coleção: mensagem técnica e nenhuma saída
- **Gravidade:** médio
- **Onde:** `ui/src/telas/Inicio.svelte:218-222` (o bloco `{#if erro}`).
- **Cenário:** com o núcleo fora do ar (simulei 502), o Hoje mostra só "A coleção não abriu." e "núcleo respondeu 502": sem "Tentar de novo", sem caminho para os backups e sem explicação. No estudo, uma resposta que falha mostra "A resposta não foi gravada: núcleo respondeu 500". É bom que o cartão continue na tela, mas a palavra "núcleo" é jargão.
- **Evidência:** `07-m-estado-erro-abrir.png` e `07-m-estado-erro-responder.png`.
- **Correção sugerida:** no Hoje, um botão "Tentar de novo" e um link "Restaurar um backup" (para Ajustes › Dados), com o detalhe técnico recolhido. As mensagens passam a falar com a pessoa ("Não deu para gravar a resposta. Toque nela de novo.").
- **Confiança:** confirmado por teste.

### 9. Cartão com imagem no celular: a imagem ocupa a tela e trava a rolagem
- **Gravidade:** médio
- **Onde:** `ui/src/lib/Oclusao.svelte:139` e `:249` (`.caixa { touch-action: none }`); as ferramentas vêm depois da imagem.
- **Cenário:**
  1. Escolho uma imagem em pé (uma captura do celular). Ela ocupa 280×604 px.
  2. Como a caixa tem `touch-action: none`, deslizar o dedo sobre ela desenha em vez de rolar. Para chegar às ferramentas (Retângulo, Elipse, Polígono), que ficam abaixo da imagem, preciso rolar pela margem de 16 px.
  3. A ferramenta precisa ser escolhida antes de desenhar, mas está embaixo.
- **Evidência:** `07-m-oclusao-03-inteira.png` (a página com 1.435 px; a imagem ocupa a primeira tela inteira).
- **Correção sugerida:** no celular, a barra de ferramentas fica acima da imagem, fixa ao rolar, e a imagem fica limitada a cerca de 60 % da altura visível (`max-height: 60dvh; object-fit: contain`). Um botão "Desenhar / Mover" alterna o `touch-action`.
- **Confiança:** confirmado por teste (o desenho com o mouse funcionou; o arrasto por toque não dá para simular no Playwright, e a consequência de `touch-action: none` foi lida no CSS).

### 10. O editor de nota mostra o HTML cru
- **Gravidade:** médio
- **Onde:** `ui/src/lib/EditarNota.svelte:99` (um `<textarea>` por campo) e a dica "O texto é o HTML do Anki: negrito é `<b>`…".
- **Cenário:** no estudo, toco em Editar. O campo mostra `The <b>ladder</b> was older than me.` No iPhone, escrever `<b>` e `</b>` no teclado é lento e dá margem a erro. O AnkiMobile tem editor com negrito, itálico e cor. A r10 já apontou o editor simples, e ele segue assim.
- **Evidência:** `07-m-estudo-05-editar.png` e `07-m-baralhos-05-editar.png`.
- **Correção sugerida:** um campo `contenteditable` com uma barra mínima (B, I, U, limpar) que grava o mesmo HTML, com o modo HTML atrás de um botão "HTML".
- **Confiança:** confirmado por teste.

### 11. No leitor, o VoiceOver lê o estado depois de cada palavra, e o painel cobre a frase
- **Gravidade:** médio
- **Onde:** `ui/src/telas/Ler.svelte:419-420` (`aria-label="{tk.t}: {ROTULO[e]}"` em cada palavra) e o painel da palavra (`Ler.svelte:460-545`).
- **Cenário:**
  - **Leitor de tela:** cada palavra do texto é um botão com o rótulo "ball: Palavra nova para você" ou "My: Aparece nos seus cartões". Lido em sequência, um texto de 72 palavras vira 72 pares "palavra: estado", e não dá para ouvir o texto corrido.
  - **Painel:** no celular, o painel da palavra sobe de baixo e cobre justamente a linha tocada ("Ball." fica atrás da borda do painel, em y = 720). Depois de criar o cartão, o painel cresce e cobre o texto até o subtítulo.
- **Evidência:** a medição listou 72 botões `palavra` com esses rótulos; capturas `07-m-ler-03-palavra.png` e `07-m-ler-04-cartao-criado.png`.
- **Correção sugerida:**
  - **Rótulo:** usar só o texto da palavra e pôr o estado em `aria-describedby` (lido só quando a palavra recebe o foco), ou marcar o parágrafo como texto e as palavras com `role="button"` só ao tocar.
  - **Painel:** rolar a página até a palavra tocada ficar acima dele (`scrollIntoView({ block: "center" })` descontando a altura do painel) e limitar a altura dele a cerca de 55 % da tela, com rolagem interna.
- **Confiança:** confirmado por teste (rótulos e posição); o efeito no VoiceOver foi deduzido do rótulo, não ouvido.

### 12. Baralhos no celular: a tabela espremida não parece nativa
- **Gravidade:** médio
- **Onde:** `ui/src/telas/Baralhos.svelte:289-326` (uma `<table>` com cinco colunas) e `:492` (`@media (max-width: 40em)`).
- **Cenário:** no celular, cada baralho ocupa duas linhas:
  1. a primeira com o nome, "Consultar" e "Opções" (28 px);
  2. a segunda com "6 novos / 0 aprendendo / 0 revisar".

  Embaixo de cada número sobra um traço de borda solto. O botão "Cartão com imagem" ocupa metade da largura e quebra em duas linhas. O AnkiMobile usa uma linha por baralho, com os números à direita e as ações num toque longo ou num "…".
- **Evidência:** `07-m-baralhos-01.png` (os traços em y ≈ 815, 999 e 1.183 da captura).
- **Correção sugerida:** no celular, uma lista (não uma tabela) com uma linha por baralho: o nome à esquerda, só os números diferentes de zero à direita e um botão "…" de 44 px com Consultar e Opções. "Cartão com imagem" vai para o menu "+" do topo, ao lado de Novo cartão.
- **Confiança:** confirmado por teste.

### 13. Outras rolagens longas no celular: Relatórios, Ajuda, Trilha e Voz e áudio
- **Gravidade:** médio
- **Onde:** `ui/src/telas/Relatorios.svelte`, `ui/src/telas/Ajuda.svelte:80-81`, `ui/src/lib/pratica/Trilha.svelte` e `ui/src/telas/Dados.svelte:641-694`.
- **Cenário:**
  - **Relatórios (3,9 telas):** 6 números, vocabulário, carga com o "Espalhar um pico" já aberto, cartões-problema, marcos, acerto por hora, botões, tempo, prática e gráficos, um embaixo do outro.
  - **Ajuda (3,6 telas):** traz no fim a lista inteira de **atalhos de teclado**, inútil no iPhone. Ajustes › Objetivo e metas também tem "Atalhos de teclado".
  - **Trilha (3,3 telas):** o título de cada capacidade fica espremido pela linha "A1 · 0 de 4 passos · 0%" e quebra em 3 linhas.
  - **Voz e áudio (2,8 telas):** sete botões "Baixar" de pacotes.
- **Evidência:** `07-m-relatorios-01-inteira.png`, `07-m-ajuda-01-inteira.png`, `07-m-trilha-01.png` e `07-m-ajustes-3-inteira.png`.
- **Correção sugerida:**
  - **Relatórios:** no celular, só os 6 números e a carga; o resto em seções recolhidas e o "Espalhar um pico" fechado por padrão.
  - **Atalhos:** esconder os de teclado em `(hover: none) and (pointer: coarse)`.
  - **Trilha:** a linha de progresso vai para baixo do título.
  - **Voz e áudio:** os pacotes de áudio numa subpágina.
- **Confiança:** confirmado por teste.

### 14. Novo cartão: o erro "Escreva a frente" fica na tela depois que a frente foi escrita
- **Gravidade:** baixo
- **Onde:** `ui/src/lib/NovoCartao.svelte:59` (`erro` só é limpo dentro de `criar`).
- **Cenário:**
  1. Toco "Criar cartão" com tudo vazio e aparece "Escreva a frente: é a pergunta que aparece primeiro." em vermelho.
  2. Escrevo a frente e o verso.
  3. O aviso vermelho continua até o próximo toque em Criar, junto com os avisos laranja de qualidade.
- **Evidência:** `07-m-novo-03-avisos.png`.
- **Correção sugerida:** `$effect(() => { if (frente.trim()) erro = ""; })`, ou limpar no `oninput` do campo.
- **Confiança:** confirmado por teste.

### 15. Dois estilos de botão principal
- **Gravidade:** baixo
- **Onde:**
  - claro/tinta: `ui/src/lib/EditarNota.svelte:176` (`.primario { background: var(--tinta) }`), o "Mostrar resposta" (`Estudo.svelte`) e o "Entrar" (`Dados.svelte`);
  - azul: `NovoCartao.svelte:182`, `tokens.css:279` (`.botao.principal`) e `Estudo.svelte:911`.
- **Cenário:** "Salvar" (editar nota), "Entrar" (conta) e "Mostrar resposta" são brancos no escuro; "Criar cartão", "Começar", "Estudar agora", "Próxima" e "Voltar para Hoje" são azuis. "Cancelar" é um botão com borda num diálogo e só texto no outro.
- **Evidência:** `07-m-novo-01.png` × `07-m-estudo-05-editar.png`; `07-m-ajustes-1.png`.
- **Correção sugerida:** um só `.botao.principal` (azul) para a ação principal de cada tela ou diálogo, e um só `.botao` para Cancelar. O "Mostrar resposta" pode continuar neutro, se for de propósito (o estudo tem paleta própria), mas os diálogos devem seguir o mesmo padrão.
- **Confiança:** confirmado por teste e lido no código.

### 16. Ajustes no celular: "Ajustes" repetido e um "voltar" diferente dos outros
- **Gravidade:** baixo
- **Onde:** `ui/src/telas/Dados.svelte:331` (`‹ Ajustes` com o caractere "‹"). Também `Escuta.svelte:180` e `idioma/Fabrica.svelte:162`, `Ordenar.svelte:59`, `Producao.svelte:99` e `Semente.svelte:63`, contra o `Icone nome="voltar"` em `Baralhos.svelte:195`, `Ler.svelte:347` e `Oclusao.svelte:129`.
- **Cenário:** numa seção de Ajustes aparecem o título "Ajustes", o link "‹ Ajustes" e, dentro do cartão, "Conta e sincronização": três níveis para dizer onde estou. No iOS, a barra tem "‹ Ajustes" à esquerda e o título da seção. O "‹" de texto também é mais fino e menor que o ícone de voltar das outras telas.
- **Evidência:** `07-m-ajustes-1.png` × `07-m-ler-02-texto.png`.
- **Correção sugerida:** com uma seção aberta no celular, o `h1` passa a ser o nome da seção e o voltar usa o `Icone nome="voltar"`, como nas outras telas.
- **Confiança:** confirmado por teste.

### 17. Mensagem de erro da busca com crases literais
- **Gravidade:** baixo
- **Onde:** `ui/src/telas/Baralhos.svelte:248` (mostra `erroBusca` como texto).
- **Cenário:** busco `"deck:` e aparece "uma aspa dupla de abertura `" `foi encontrada… coloque uma barra invertida no início: `\"`." As crases do Markdown do Anki aparecem como estão, e a frase fica ilegível.
- **Evidência:** `07-m-baralhos-04-busca-erro.png`.
- **Correção sugerida:** trocar os trechos entre crases por `<code>` (ou só tirar as crases) antes de mostrar.
- **Confiança:** confirmado por teste.

### 18. Fim da sessão no celular: três botões lado a lado, com texto quebrado
- **Gravidade:** baixo
- **Onde:** `ui/src/telas/Estudo.svelte:557-563` e `:898` (`.acoes { display: flex; flex-wrap: wrap }`).
- **Cenário:** "Voltar para Hoje", "Ouvir os cartões de hoje" e "Continuar estudando" dividem 390 px; cada um quebra em 2 ou 3 linhas.
- **Evidência:** `07-m-estudo-08-fim.png`.
- **Correção sugerida:** no celular, empilhar os botões (`flex-direction: column`), com o principal em cima e na largura toda.
- **Confiança:** confirmado por teste.

### 19. Os avisos de desfazer e de erro cobrem o nome do baralho no estudo
- **Gravidade:** baixo
- **Onde:** o aviso flutuante do estudo (`Estudo.svelte`, a variável `aviso`).
- **Cenário:** "Resposta desfeita. Responda de novo." aparece sobre o nome "Recuperação" e a barra de progresso, no alto da tela. No iOS, avisos assim aparecem embaixo, perto do polegar, sem cobrir o contexto.
- **Evidência:** `07-m-estudo-04-desfeito.png` e `07-m-estado-erro-responder.png`.
- **Correção sugerida:** no celular, pôr o aviso logo acima dos botões de resposta.
- **Confiança:** confirmado por teste.

### 20. Escada: "desce um degrau" no primeiro degrau
- **Gravidade:** baixo
- **Onde:** `ui/src/lib/pratica/Escada.svelte:148`.
- **Cenário:** erro uma frase no degrau 1 (Escolher). O texto diz "Ainda não: desce um degrau", mas não há degrau abaixo.
- **Evidência:** `07-m-ex-escada-errado.png` ("1 de 8 · degrau 1: Escolher" e "Ainda não: desce um degrau.").
- **Correção sugerida:** com `atual.degrau === 0`, escrever "Ainda não: a frase volta depois."
- **Confiança:** confirmado por teste e lido no código.

### 21. O painel da palavra traz um sentido inesperado em segundo lugar
- **Gravidade:** baixo
- **Onde:** a tradução curta no painel da palavra (`Ler.svelte`, `verbete.sentidos`).
- **Cenário:** num conto infantil ("My red ball"), tocar "ball" mostra em destaque "bola / testículo / baile / bala". O segundo sentido é gíria e não serve ao contexto.
- **Evidência:** `07-m-ler-03-palavra.png`.
- **Correção sugerida:** na linha curta, mostrar só o primeiro sentido (ou os sentidos marcados como comuns) e levar os demais para "Outros sentidos".
- **Confiança:** confirmado por teste (a origem dos dados do dicionário não foi conferida).

### 22. O subtítulo do texto aberto fica cortado no celular
- **Gravidade:** baixo
- **Onde:** o cabeçalho do leitor (`Ler.svelte`, perto de `:376-390`).
- **Cenário:** "A2, 72 palavras; você conhece 40,3%; faltam 11 pa…" termina em reticências. A parte que diz quanto falta, que é a mais útil, fica escondida.
- **Evidência:** `07-m-ler-02-texto.png`.
- **Correção sugerida:** deixar a linha quebrar (sem `text-overflow: ellipsis`) ou encurtar o texto ("A2 · 72 palavras · você conhece 40 %").
- **Confiança:** confirmado por teste.

## O que está bom

- **Estudo:**
  - É rápido: abriu em 0,4 s, revelou em 124 ms e respondeu em 131 ms.
  - No celular cabe numa tela, com os quatro botões de resposta (64 px de altura) na zona do polegar.
  - O desfazer avisa "Resposta desfeita", e a resposta que falha deixa o cartão na tela.
  - O fim da sessão é claro, com o tempo, a média por cartão e a distribuição das notas.
- **Teclado no desktop:** Espaço, 1–4, Ctrl+Z, E, Esc (o Esc fecha o editor sem sair do estudo e, depois, sai do estudo), "?", Ctrl+K com a paleta achando "ditado", Alt+1..5, as setas nas abas do Inglês e 1/2 + Enter nos exercícios funcionaram. No Hoje, o Enter começou a sessão ao abrir, depois de sair do estudo e depois de Alt+1.
- **Foco visível:** naveguei com Tab, 25 vezes em cada tela, no Hoje, Ler, Baralhos, Relatórios, Ajustes e Ajuda (claro). Todos os elementos focados tinham contorno ou sombra.
- **Contraste e rótulos:** a verificação automática não achou texto abaixo de AA nas telas medidas, em claro e escuro (ela ignora texto sobre degradê). Não achei botão sem nome acessível fora de seções recolhidas.
- **Retorno ao criar:**
  - o Novo cartão diz "Cartão criado: …", limpa os campos e dá avisos de qualidade (pergunta dupla, resposta em lista);
  - o painel da palavra mostra "Cartão criado ✓" e explica onde a nota foi parar;
  - a porcentagem do texto sobe na hora (40,3 % → 54,2 %).
- **Navegação no celular:** a lista de Ajustes no celular segue o padrão dos Ajustes do iOS. A barra de baixo tem quatro áreas e nenhuma tela rola para o lado.
- **Exercícios:** os Contrastes têm um bom retorno (o porquê de cada resposta), e o ditado separa o erro de escuta do erro de grafia.

## O que não consegui verificar

- iPhone de verdade: Safari, PWA instalado, áreas seguras, VoiceOver, tamanho de texto do sistema, gestos e teclado virtual cobrindo os campos.
- Áudio e voz em inglês: o Chromium headless não tem vozes em inglês, então o Ouvir, o Ditado com som, o Shadowing e o leitor com áudio não foram ouvidos. Exercícios com microfone (Diálogos, 4/3/2, Falar) não foram abertos.
- O build de produção (127.0.0.1:8788, WebAssembly): o tempo real da tela em branco do achado 2 no PWA não foi medido.
- Sincronização com o AnkiWeb, backups e "Levar para o Anki".
- O arrasto por toque na oclusão (o Playwright não simula arrasto com toque; usei o mouse).

## Efeitos colaterais na coleção de teste

- Respondi cerca de 25 cartões do baralho Recuperação: 11 numa sessão e o resto nos testes de teclado.
- Criei um cartão "r11-07: Como se diz “cesta” em inglês? Onde fica? Quando?" no baralho Estresse.
- Criei uma nota da fábrica para "ball", que foi para Ritfer::Fábrica (o próprio app a criou).
- Não criei a nota de oclusão.
