# R2-C: estudo e cartão (rodada 2, 19/12/2026)

Arquivos alterados: `ui/src/telas/Estudo.svelte`, `ui/src/lib/cartao.ts`, `ui/src/lib/PalcoCartao.svelte`, `ui/src/lib/voz.ts`. Nenhum outro.

## 1. O que foi feito, por achado

| Id | O que mudou | Onde |
|---|---|---|
| 03-1 (P0) | `decod()` com `try/catch` no lugar das quatro chamadas a `decodeURIComponent`: um nome cru ("50% off.jpg") fica como está. `<svelte:boundary>` em volta do `PalcoCartao`: se o palco quebrar, aparece "Este cartão não abriu." com Editar e Adiar para amanhã, e os botões de baixo continuam valendo. Depois de editar a nota, o palco tenta de novo (`reset` do boundary, chamado em `redesenhar`). | `cartao.ts`, `Estudo.svelte` |
| 06-1 e 05-5 | O palco trata os cliques no documento do quadro (o app tem acesso por `allow-same-origin`): `a.hint` esconde o link e mostra a `div` da dica (o id sai do `onclick` que o rslib gera; senão, o irmão seguinte), sem trocar o cartão; `a[href]` com `#` só rola até a âncora; `http(s)` abre fora (`abrir_link` no Tauri, `window.open(..., "noopener,noreferrer")` no navegador e no PWA); o resto não faz nada. CSP do cartão com `base-uri 'none'` e `form-action 'none'`. Escolhi tratar o clique (a outra opção do 06) em vez do `<details>`: o CSS dos modelos que estilizam `.hint` continua valendo. | `PalcoCartao.svelte`, `cartao.ts` |
| 03-3 | `metaFeita` só vale para o plano. No baralho a sessão vai até a fila esvaziar, como no Anki. O "x de y" do baralho passa a ser respondidas + o que a fila ainda tem (cresce quando um "De novo" devolve o cartão; não aparece mais "12 de 6"). | `Estudo.svelte` |
| 03-4 | Tela de fim com "Desfazer a última resposta" (ou "Desfazer", se a última ação foi outra) quando há o que desfazer. | `Estudo.svelte` |
| 03-5 | No campo de digitar vazio, Ctrl+Z (ou Cmd+Z) desfaz a resposta anterior. Com texto no campo, o Ctrl+Z continua sendo do texto. | `Estudo.svelte` |
| 03-8 | `tempos` com `$state`. | `Estudo.svelte` |
| 03-11 | `desfazer` com `else` ("Não há mais o que desfazer.", zera `feitos`) e `catch` ("O desfazer não deu: …"). | `Estudo.svelte` |
| 03-13 | O áudio que falha (`onerror` ou `play()` rejeitado por outro motivo) é pulado; com `NotAllowedError` (iPhone sem toque recente) a sequência para. | `Estudo.svelte` (`tocarSom`) |
| 03-14 | `abrindoMic` impede o segundo microfone; se a tela fechou durante a espera, a gravação é parada na hora; ao parar, o modelo tocado é o do cartão em que a gravação começou. Em `voz.ts`, se o `MediaRecorder` não nasce, as trilhas do microfone são paradas antes de lançar o erro. | `Estudo.svelte`, `voz.ts` |
| 03-16 | `ondeInstalarVoz()` escolhe o caminho pelo sistema (iPhone e iPad, Android, Mac, Windows, outro). | `voz.ts`, `Estudo.svelte` |
| 06-7 | `url(...)` relativo (com aspas, sem aspas, com parênteses no nome) e `@import "_x.css"` no CSS do modelo, nos `<style>` e nos `style="..."` do campo apontam para a mídia. `style-src` da CSP aceita a origem da mídia (para o `@import`). Imagens remotas continuam bloqueadas (ver seção 3). | `cartao.ts` |
| 06-13 | `[sound:x.mp4|webm|mov|m4v|ogv]` vira `<video controls playsinline>` no cartão (fora da lista de sons do estudo) e toca sozinho ao abrir o lado; no verso, só o vídeo que não veio da pergunta. A Escuta não mudou (`sons()` continua devolvendo os vídeos, e ela toca o som). | `cartao.ts`, `PalcoCartao.svelte` |
| 06-16 | Atalhos do Anki: `@` suspende (S continua), `Ctrl+1` a `Ctrl+7` põem bandeira (a mesma de novo tira; o app só sabe a bandeira que pôs nesta sessão), `*` marca ou desmarca a nota (etiqueta `marked`). Os dois entram no Desfazer. `!` e `=` ficaram de fora (sem pedido no núcleo). Mostrar o verso depois de desfazer foi mantido (decisão, segundo o 09). | `Estudo.svelte` |
| 06-17 | `sequenciaDeAudio()` devolve sons e falas `{{tts}}` na ordem do HTML; o estudo toca nessa ordem (antes: todos os sons e depois as falas). O botão ▶ por som não foi feito. | `cartao.ts`, `Estudo.svelte` |
| 07-18 | No celular, os botões do fim ficam um por linha, o principal em cima e na largura toda; "Continuar estudando" logo abaixo dele; Desfazer como botão leve no fim. | `Estudo.svelte` |
| 07-19 | No celular, o aviso fica logo acima dos botões (altura medida dos controles, ou das ações da tela de fim), não sobre o nome do baralho. No computador continua no alto. | `Estudo.svelte` |
| Trilha: tocar para revelar | Um toque no cartão (fora de `a, button, input, textarea, select, label, summary, details, audio, video, [contenteditable], [tabindex]`, e sem texto selecionado) revela a resposta quando ela ainda não apareceu. Sem preferência nova, sem deslizar. Não vale em cartão de digitar (o toque mandaria a resposta vazia). O documento ganha `cursor:pointer` na pergunta, porque o Safari do iPhone só entrega o toque a elemento "clicável". As teclas apertadas com o foco dentro do quadro (depois de clicar no cartão) são repassadas ao app, então Espaço e 1 a 4 continuam valendo. | `PalcoCartao.svelte`, `cartao.ts`, `Estudo.svelte` |

## 2. Como testei

- `npx svelte-check --threshold warning`: 0 erros, 0 avisos (193 arquivos).
- Playwright (Chromium headless, 390×844 com toque, e 1280×860), no app de desenvolvimento (5173), com notas novas nos baralhos `R2-C`, `R2-C Sessao`, `R2-C Mesa` e `R2-C Quebra` da coleção de teste. O script ficou na pasta temporária e foi apagado.

| Pronto quando | Resultado |
|---|---|
| Cartão com `<img src="50% off.png">` abre | Abriu: palco presente, sem erro de página, `src="/midia/50%25%20off.png"` (`R2-C-imagem-por-cento.png`). A imagem em si deu 404, como qualquer mídia nova no servidor de dev agora (ver seção 5); o que se mediu é que o cartão abre. |
| `{{hint:}}` abre sem trocar o cartão; link https abre fora | Dica (o HTML exato que o rslib gera): o texto ficou visível, o cartão continuou no quadro e não revelou (`R2-C-dica-aberta.png`). Link: o pedido a `https://exemplo.org/x` saiu numa janela nova, o cartão continuou no quadro e não revelou. |
| Sessão de baralho só termina sem aprendizado | Baralho com 10 cartões ("0 de 10"); 3 "De novo" e depois Fácil: os 3 voltaram, o placar foi a "13 de 13" e a tela de fim apareceu com a fila em `aprendizado 0, novos 0, revisao 0`. |
| Desfazer na tela de fim | O botão aparece; num teste ele desfez ("Resposta desfeita. Responda de novo.", placar 14 de 15, `R2-C-fim-desfazer.png` e `R2-C-aviso-embaixo.png`); noutro, a pilha do Anki já tinha sido limpa por outro cliente do núcleo e apareceu "Não há mais o que desfazer." (o 03-11 em ação). |
| Tempo do resumo muda depois de "Continuar" | Plano ("Estudar mais um pouco"): fim com 14 respostas, Tempo 6,2 s, 0,44 s por cartão; depois de "Continuar estudando" e de respostas com 2,5 s de pausa: 15 respostas, Tempo 10 s, 0,67 s (`R2-C-fim-celular.png`). |
| Tocar no cartão revela | Nos dois cartões do R2-C, um toque no palco revelou (`R2-C-toque-revelou.png`). No computador, um clique revelou e a tecla 1 apertada em seguida (foco dentro do quadro) respondeu. |

Também conferido:
- Boundary: com o `DOMParser` forçado a lançar erro para um cartão, apareceu "Este cartão não abriu." com Editar e Adiar; Adiar levou ao fim do baralho com "Cartão adiado para amanhã." (`R2-C-cartao-falhou.png`).
- `documento()` no navegador: CSP `default-src 'none'; style-src 'unsafe-inline' <origem>; img-src <origem> data:; media-src <origem>; font-src <origem> data:; base-uri 'none'; form-action 'none'`; `url('_b (1).png')` num `style=""` virou `url('/midia/_b%20%281%29.png')`; `@import "_x.css"` virou `@import url("/midia/_x.css")`; `url(data:…)` e `url(https://…)` ficaram iguais; o texto "url(nao)" fora de CSS ficou intacto; `[sound:v.mp4]` virou `<video>`; a sequência `tts um, a.mp3, v.mp4, tts dois, b.mp3` ficou `um, a.mp3, dois, b.mp3`.
- Computador: o aviso continua no alto (y = 24 px, `R2-C-mesa-aviso.png`).

## 3. O que ficou de fora e por quê

- **06-7, imagens remotas** (`<img src="https://…">`): continuam bloqueadas. O 06 sugere uma escolha "Mostrar imagens da internet", mas a tela de preferências (`Dados.svelte`) é do pacote A e a regra desta rodada é não criar preferência nova. Fica para quando houver o lugar.
- **06-7, `@import` no PWA:** a URL vira o `blob:` de `urlMidiaWasm`, criado sem tipo. O Chromium pode recusar folha de estilo sem `text/css` (não testei no PWA). Ver pedido a B.
- **06-16:** `!` (suspender a nota) e `=` (enterrar a nota) precisam de pedidos no núcleo. A lista do `?` (`lib/Atalhos.svelte`) não é de nenhum pacote, então os atalhos novos não aparecem nela.
- **06-16, bandeira:** a `fila` não traz a bandeira atual; Ctrl+N de novo só tira a bandeira posta nesta sessão.
- **06-17:** botão ▶ por som dentro do cartão.
- **06-13:** toca sozinho só o primeiro vídeo do lado; não entra na fila dos sons.
- Os itens da onda 2 (C2: `autoplay` e `replayq`, classes `card{ord}` no body, "Trazer os adiados de volta") esperam a API do pacote A.

## 4. Pedidos a outros pacotes

- **Nenhum dono (sessão principal):** em `ui/src/lib/Atalhos.svelte`, grupo "Estudo", acrescentar `["@", "Suspender (como no Anki)"]`, `["Ctrl 1 a Ctrl 7", "Bandeira"]`, `["*", "Marcar a nota"]`, e talvez uma linha "Tocar no cartão: mostrar a resposta".
- **A (núcleo):** pedidos `suspender_nota` e `enterrar_nota` (para `!` e `=`) e a `bandeira` do cartão na resposta da `fila` (para Ctrl+N alternar como no Anki).
- **A (servidor_dev.rs):** no servidor de desenvolvimento que está rodando, `/midia/<nome>` devolve 404 até para um arquivo recém-gravado por `midia_adicionar` ("r2c.png", que existe em `scratchpad/col/collection.media/`). Pode ser a pasta passada ao servidor ou o `canonicalize` comparado com uma pasta não canônica (`c.starts_with(pasta)`). Isso não é do pacote C, mas impede ver imagem e som no 5173.
- **B (wasm.ts):** em `urlMidiaWasm`, criar o `Blob` com o tipo pela extensão (`text/css`, `font/ttf`, `image/png`…), para o `@import` e as fontes do modelo valerem no PWA.

## 5. Riscos para a revisão olhar

- **Ambiente compartilhado:** o núcleo do 5173 atende todos os construtores. Num dos testes, depois da primeira resposta, o baralho atual virou "Recuperação" (outro cliente chamou `escolher_baralho` ou `plano_aplicar`), e um Ctrl+Z devolveu o erro do Anki "card modified without updating queue". A rodada limpa do teste da sessão (13 cartões, todos do R2-C Sessao) é a que vale. Convém repetir os testes num núcleo isolado (PWA na porta 8791) depois que o wasm for recompilado.
- **Tocar para revelar:** o toque vale em toda a área do cartão que não for controle. Um toque para rolar um cartão longo é rolagem, não clique, e não revela. Mas um toque leve sem querer na pergunta revela. Não houve teste no Safari do iPhone; o `cursor:pointer` no documento é a proteção conhecida para o clique chegar.
- **Teclas repassadas do quadro:** cada `keydown` dentro do cartão vira uma cópia no `window` do app (fora de campos). Antes, um clique no cartão deixava as teclas presas no quadro.
- **Sessão de baralho:** sem a meta como fim, quem abre um baralho grande estuda até a fila do dia acabar, como no Anki. A saída continua sendo o "Hoje" do topo ou Esc. O placar do baralho mostra o total da fila, que cresce com os "De novo".
- **`style-src` com a origem da mídia:** no dev e no PWA, essa origem é a do app. Com isso, o cartão pode carregar qualquer CSS da própria origem do app. CSS não roda script, e o sandbox continua sem `allow-scripts`.
- **Áudio:** `tocar` ficou assíncrono e fala item por item (uma chamada a `falar` por `{{tts}}`). A interrupção usa um contador (`vez`) e `pararSom`. Vale ouvir no iPhone um cartão com dois sons e uma fala.
- **Notas de teste:** ficaram na coleção de teste os baralhos `R2-C`, `R2-C Sessao` (com ~20 notas de várias rodadas), `R2-C Mesa` e `R2-C Quebra`, e as mídias `50% off.png` e `r2c.png`. A Recuperação do plano foi esvaziada pelo teste do "Continuar".
