# Rodada 2, onda 2: relatório do construtor (20/12/2026)

Anotado item a item, na ordem em que terminou. Um item marcado "feito" já está no código sem arquivo quebrado.

## 1. O que fiz

### 1.1 Estudo e cartão (onda 2 do 09, C2)

- **06-5, áudio pelas opções do baralho** (`ui/src/telas/Estudo.svelte`, `ui/src/lib/PalcoCartao.svelte`): com `cartao.audio.tocar_sozinho` falso, nada toca sozinho (frente, verso, leitura automática do app e o vídeo do cartão), como o `autoplay` do Anki, que também cala o `{{tts}}`. `repetir_pergunta` decide o que o R, o "Ouvir de novo" e o gravador tocam no verso: ligado, todo o áudio do verso (sons e falas da pergunta também, como `question_av_tags + answer_av_tags` do Anki); desligado, só o que vem depois da linha da resposta (`<hr id=answer>`), por posição, como o `answer_av_tags`. Sem o campo (núcleo velho), o padrão do Anki: tocar sozinho e repetir a pergunta. Mudança de comportamento: antes o R no verso repetia os sons da pergunta, mas não as falas `{{tts}}` dela; agora repete as duas coisas (com a opção padrão ligada).
- **06-6, classes do body** (`ui/src/lib/cartao.ts`, `PalcoCartao.svelte`): `<body class="card card{ord+1} [nightMode night_mode] [mobile iphone|android]">`, com o conteúdo direto no body, como o Anki. O `nightMode` continua também no `<html>`. O zoom de 1,2 das telas largas foi para um `div.ritfer-zoom` interno: no body, ele somaria ao `min-height: 100vh` e o quadro cresceria a cada medida. As regras de espaço do app passaram para `body.card`, que vence o `.card` do modelo (o visual do app não muda). `mobile` sai quando o ponteiro é de toque (`pointer: coarse`); `iphone`/`android` pelo navegador.
- **Trazer os adiados de volta** (`Estudo.svelte`): no fim do baralho (as duas telas de fim), o app conta `deck:current is:buried`; havendo algum, aparece "Trazer os adiados de volta (n)", que chama `nucleo.desenterrarBaralho(undefined, "todos")` (o mesmo modo da tela de parabéns do Anki) e recarrega a fila.
- **"Salvando…/Salvo" no fim da sessão** (`Estudo.svelte`): só no PWA. Usa `acompanharGravacao` de `wasm.ts`; ao chegar ao fim, pede `persistir()`. A tela de fim mostra "Salvando…" ou "Salvo no aparelho.". O Voltar (botão, Esc, Enter, o "Hoje" do topo) espera a gravação pendente por até 3 s ("Salvando…" no botão) e depois sai; a gravação segue sozinha se passar disso.

### 1.2 Baralhos (D2, 03-2)

- `ui/src/telas/Baralhos.svelte`: cada resultado da busca com estado "suspenso" ou "adiado" ganha um botão "Reativar" ao lado (só quando a busca é por cartão; no modo de notas, os ids são de nota). Com a busca `is:suspended` (o atalho Suspensos) ou `is:buried`, aparece "Reativar todos" junto da contagem; ele busca de novo com o total, para reativar também o que passou dos 100 mostrados. Os dois chamam `nucleo.reativar` (`restore_buried_and_suspended_cards`), refazem a busca e atualizam a contagem de Suspensos. A navegação por setas passou a usar só os itens (`.item`), não os botões "Reativar".

### 1.3 Pedidos cruzados dos relatórios R2-*

- **`onbackups` do `<Inicio>`** (`ui/src/App.svelte`): `onbackups={() => abrirAjustes("dados")}`; o "Restaurar um backup" da tela de erro do Hoje abre Ajustes > Dados e backups.
- **07-15, botões principais** (`ui/src/telas/Dados.svelte`, `ui/src/lib/EditarNota.svelte`): o "Entrar" da Conta virou `.botao.principal`; no editar nota, Salvar é `.botao.principal` e Cancelar é `.botao`. As regras locais de `button` em Dados passaram a `button:not(.botao)` (senão a regra com escopo, mais específica, apagava o fundo do `.botao.principal`). Os outros `.primario` de Dados (Sincronizar, Levar para o Anki, Fazer backup) ficaram como estavam: o pedido era o Entrar.
- **Atalhos do estudo no `?`** (`ui/src/lib/Atalhos.svelte`): "S ou @", "*" (marcar a nota), "Ctrl 1 a Ctrl 7" (bandeira) e "Toque no cartão" (mostrar a resposta).
- **Tipo MIME do blob da mídia** (`ui/src/lib/wasm.ts`, `urlMidiaWasm`): o `Blob` sai com o tipo pela extensão (`text/css`, fontes, imagens, áudio e vídeo comuns); extensão desconhecida fica sem tipo, como antes.
- **Plano pelo id** (`ui/src/telas/Inicio.svelte`): o filtrado do plano sai da lista "para hoje" pelo id guardado em `ritfer:recuperacao` (lido com `nucleo.lerConfig`) ou pelo `deck_id` que `planoAplicar` devolve; sem a chave (coleção antiga), pelo nome, como o núcleo faz. "Recuperação+" agora sai da lista.
- **Ferramentas sem `Content-Type`** (`ui/tools/{capturas,estados,estresse,medir,testar-oclusao}.mjs`): os `fetch("/ritfer")` mandam `Content-Type: application/json`.
- **404 do `/midia` para mídia nova** (`crates/ritfer-core/examples/servidor_dev.rs`): a causa é a pasta. O servidor da 27800 foi aberto com `scratchpad/col/midia` como pasta de mídia, mas o rslib grava a mídia em `scratchpad/col/collection.media` (ao lado da coleção). Reproduzi: `midia_adicionar("r2o2.mp3")` gravou em `collection.media`, e `GET /midia/r2o2.mp3` deu 404 na 27800 e na 5173. Agora o servidor procura primeiro em `COLECAO.media` (a do rslib) e depois na pasta do argumento (que tem `retrato.png`, só lá). `cargo check -p ritfer-core --example servidor_dev` passou. **Não reiniciei o servidor** (pedido do coordenador): a correção vale quando a sessão principal o reiniciar.
- **09-N1 (A → B):** o B já fez as duas coisas. Na coleção que não abre, o `abrir` já foi mandado (o caminho fica guardado) e a restauração funciona; na falha de leitura, o B decidiu não oferecer "Restaurar" (o sistema de arquivos pode estar pela metade). Depois de uma `backup_restaurar` sem erro e com `aberta` diferente de `false`, `wasm.ts:277` tira o `somenteLeitura`. Não mexi.

### 1.4 `formas.json` com lemas errados (achado do E)

- **Origem:** o gerador `conteudo/ferramentas/pacote.mjs` (etapa `dicionario`). Ele guardava o primeiro "form of" de cada palavra no Kaikki (que junta todas as classes numa entrada: "is" é também o plural da letra "i") e aceitava as formas listadas noutras entradas mesmo para palavras com verbete próprio ("they" na entrada de "it", "book" como passado dialetal de "bake", "come" de "cum").
- **Correção:** `conteudo/ferramentas/formas.mjs` (novo), com `corrigirFormas(formas, dic, freq)`:
  - palavras gramaticais (pronomes, determinantes, preposições, conjunções, modais e algumas outras) são o próprio lema;
  - lemas certos fixos para os auxiliares e irregulares mais comuns (`is/am/are/was/were/been/being → be`, `has/had → have`, `does/did/done/doing → do`, `came → come`, `felt → feel`, `went/gone → go`, `better/best → good`, `worse/worst → bad`);
  - cai o lema que não é palavra (`at → @`), o reflexivo como lema (`he → himself`), o lema que é flexão da própria forma (`feel → feels`, `old → olds`);
  - numa forma com verbete próprio, cai o lema que não tem parentesco de grafia (3 primeiras letras) e é mais de 3 vezes mais raro que a forma (`book → bake`, `his → hi`, `red → rede`, `bad → bid`), ou que nem está na lista de frequência (`during → dure`); mais 5 exceções à mão (`pen`, `low`, `shore`, `spice`, `thou`).
  - O `pacote.mjs` chama a função antes de gravar; `node conteudo/ferramentas/formas.mjs` corrige o arquivo atual sem baixar o Kaikki, e `--conferir` lista as 200 mais frequentes.
- **Resultado:** `ui/public/pacotes/en/formas.json` de 27.867 para 27.090 formas (784 mudanças). Conferência: das 200 palavras mais frequentes, 34 têm lema, e todas estão certas (`is → be`, `did → do`, `had → have`, `came → come`, `saw → see`, `left → leave`…); `his`, `they`, `as`, `come`, `book`, `red`, `bad`, `pen` ficam com o próprio verbete. Formas regulares e irregulares seguem (`built → build`, `children → child`, `fell → fall`, `stolen → steal`, `books → book`).
- **Perda conhecida:** particípios que têm verbete de adjetivo (`excited`, `depressed`, `terrified`) e plurais latinos (`data`, `bacteria`) passaram a ser o próprio lema. É o lado conservador: o verbete mostrado é o da palavra tocada.

### 1.5 `varrer-erros.mjs`, Escrever com 2 marcas em vez de 3

- **Decisão: regressão do revisor, não roteiro velho.** A frase do roteiro ("I have 30 years and I live here since 5 years. She don't like it.") tem três erros reais de brasileiro. A regra de idade nova (E, 04-2) exigia fim de oração logo depois de "years", e "I have 30 years and…" deixou de ser marcado. As outras duas marcas ("I live here since" e "She don't") continuam; "since 5 years" se sobrepõe à marca do present perfect, como antes.
- **Correção** (`ui/src/lib/pratica/regras.ts`): o fim aceito depois de "years" inclui `and` e `but`. Continua sem marca: "I have 30 years of experience", "I have 30 years to pay the house", "We have two years and a lot of work" (sem "old", só I, he e she).
- **Teste** (`ui/src/lib/pratica/regras.teste.mjs`): +2 corretas e +2 erradas; `node src/lib/pratica/regras.teste.mjs` → "46 corretas, 23 com erro: tudo certo". A frase do roteiro sai com as 3 marcas (conferido com `revisar()` direto), e `node tools/varrer-erros.mjs http://127.0.0.1:5173/` terminou com "nenhum erro".

### 1.6 `docs/COMPATIBILIDADE.md` (06-21)

- Reescrito com o estado de 20/12, depois da rodada 2, e uma coluna "Difere do Anki" que cita o achado do 06 quando há lacuna. Entraram o que já existia e o documento negava (digitar, `{{tts}}`, adicionar e editar, busca, opções embutidas, oclusão, árvore de subbaralhos, gráficos) e as lacunas reais (cronômetro e avanço automático, agendamento em JS, `!` e `=`, botão ▶ por som, imagens remotas, MathJax, cloze e invertido ao criar, ações do navegador, `.apkg`/CSV, ferramentas de manutenção), além do que esta rodada fez (reativar, desenterrar, áudio do baralho, classes do body, plano pelo id, limite de backups, exportar para o Anki, endereço novo do AnkiWeb).

## 2. Como testei

Playwright (chromium headless) no app de desenvolvimento (5173, núcleo novo da 27800 com `ord`, `audio` e `reativar`), scripts na pasta temporária:
- **Reativar:** Baralhos > atalho Suspensos: 3 cartões, 3 botões "Reativar" e um "Reativar todos". "Reativar" no primeiro: `is:suspended` foi de 3 para 2. Suspendi o cartão de novo pela API para deixar a coleção como estava. Captura `dados/capturas/r11/R2-onda2-reativar.png`.
- **Trazer os adiados:** baralho "R2-C Quebra" (um cartão, adiado): a tela "não tem nada para hoje" mostra "Trazer os adiados de volta (1)"; o toque traz o cartão e o aviso "Os adiados voltaram para hoje.". Adiei o cartão de novo no fim. Capturas `R2-onda2-adiados.png` e `R2-onda2-cartao.png` (o zoom de 1,2 continua valendo).
- **Classes do body:** no PC escuro, `card card1 nightMode night_mode` (e `nightMode night_mode revelar-toque` no `<html>`); com o perfil de iPhone (390×844, toque, Safari), `card card1 mobile iphone`. Captura `R2-onda2-celular.png`.
- **Áudio:** criei a nota "R2O2 som [sound:r2o2.mp3]" / "resposta [sound:r2o2.mp3]" no baralho novo `R2-onda2` e contei as chamadas a `play()`, mudando o `audio` da `fila` na rota. Com `tocar_sozinho` e `repetir_pergunta` ligados: 1 na frente, nenhuma a mais ao revelar (o mesmo som da pergunta não repete), 2 no R (tudo). Com os dois desligados: 0 na frente, 0 ao revelar, 1 no R (só o som da resposta).
- **Atalhos e botões:** o `?` mostra "S ou @" e "Ctrl 1 a Ctrl 7"; no editar nota, Cancelar é `.botao` e Salvar `.botao.principal` (fundo na cor da marca). Nenhum erro de console ou de página nas duas rodadas.
- **"Salvando…/Salvo":** só existe no PWA (`emPwa`); não montei um build PWA próprio para ver na tela (ver seção 3).
- **Fim:** `npx svelte-check --threshold warning` → 193 arquivos, 0 erros, 0 avisos. `RITFER_SO=ui node tools/regressao.mjs http://127.0.0.1:8788 http://127.0.0.1:5173` → 18 de 18 itens ok. Ajustes > Conta: o "Entrar" sai como `.botao.principal` (captura `R2-onda2-entrar.png`); o Hoje não lista o filtrado do plano.

## 3. O que ficou de fora e por quê

- **"Salvando…/Salvo" visto no PWA:** o código usa a API do B e o svelte-check passa, mas não montei um build PWA com o núcleo novo para ver o texto na tela nem medir a espera do Voltar. Vale olhar no 8788 depois da publicação.
- **O `/midia` corrigido no ar:** precisa reiniciar o servidor da 27800, o que a sessão principal pediu para não fazer.
- **Os outros `.primario` de Dados** (Sincronizar, Levar para o Anki, Fazer backup, Salvar o arquivo): continuam na cor da tinta. O pedido do D e do 07-15 citava o "Entrar"; trocar todos é decisão de desenho.
- **`!` e `=` no estudo e a bandeira atual na `fila`:** pedidos do C ao núcleo, fora desta onda.
- **`formas.json` regerado do zero:** a correção roda sobre o arquivo atual; a próxima geração (`pacote.mjs ... dicionario`) aplica a mesma função, mas não baixei o Kaikki (534 MB) para conferir.

## 4. Pedidos

- **Sessão principal:** reiniciar o `servidor_dev` da 27800 com o binário novo (`cargo build --release -p ritfer-core --example servidor_dev`) para valer a correção do `/midia`.
- **Sessão principal:** publicar o PWA com esta onda e olhar no iPhone o "Salvo no aparelho." no fim de uma sessão e um cartão com `.mobile` no CSS do modelo.

## 5. Riscos que a revisão deve olhar

- **`body.card`:** o CSS do modelo agora cai no `<body>`, como no Anki. Um modelo com `.card { padding/margin/display }` muda o leiaute do body (o espaço do app vence só no `padding`, `display`, `min-height` e `margin`, por `body.card`). Com `.card { background-color }` o tema continua vencendo (`!important`). Conferido só com o modelo Básico da coleção de teste.
- **`autoplay` desligado cala também a leitura automática do app** (Ajustes > Voz). É o comportamento do Anki para o `{{tts}}`, mas quem desligou o áudio do baralho e ligou a leitura no app pode estranhar.
- **R no verso com "repetir a pergunta" ligado** (o padrão) agora repete também as falas `{{tts}}` da pergunta; antes repetia só os sons.
- **O Voltar espera até 3 s** quando há gravação pendente no PWA, com "Salvando…" no botão. Uma gravação lenta no iPhone pode tornar a saída perceptível.
- **"Reativar todos"** pede a busca com `limite = total`; com milhares de suspensos, é uma busca grande de uma vez.
- **`formas.json`:** 784 formas mudaram. Particípios com verbete próprio (`excited`, `depressed`) e plurais latinos (`data`) deixaram de apontar para o verbo ou o singular. As contas de "palavras conhecidas" mudam um pouco para quem já tem marcas.
- **Coleção de teste:** ficaram o baralho `R2-onda2` (1 nota) e a mídia `r2o2.mp3` em `scratchpad/col/collection.media`. O cartão suspenso e o adiado que usei voltaram ao estado de antes.
