# Auditoria r11, agente 02: o app instalado no iPhone (PWA) e o desempenho

Medições no build de produção local (`http://127.0.0.1:8788`, o mesmo publicado: `VERSAO = "ritfer-pwa-48771e5be108"` nos dois), com Playwright (Chromium headless), perfis próprios com a coleção de teste e a CPU reduzida pelo CDP (`Emulation.setCPUThrottlingRate` 4 e 6). Para o fluxo de atualização, montei um servidor meu (porta 8790) que serve `ui/dist-pwa` sem alterar nada. Ele imita o Cloudflare em duas publicações: o que falta volta como `index.html` com 200, e `/index.html` volta 307. Os tempos variam ±30% entre rodadas, porque outros agentes usavam a máquina.

Durante a auditoria entrou o commit 7eef309 (ligado ao relatório 01): a interface monta antes do núcleo, e as falhas de leitura e gravação passaram a ser tratadas. Os números abaixo valem para o build publicado, anterior a esse commit. Os números de linha são os do 7eef309.

## Resumo

1. Depois de cada publicação, a 1ª abertura junta interface nova com núcleo velho e baixa o precache inteiro (179 arquivos, 54,5 MB sem compressão). Só a 2ª abertura fica certa. Com o app suspenso durante a publicação, Praticar e Trilha ficam em branco. Confirmado por teste.
2. Como o service worker vai à rede primeiro, uma rede lenta trava a abertura mesmo com tudo em cache: com 3 s de atraso, os números do Hoje saem em 9,1 s; com 10 s, em 22 s.
3. O IDBFS carrega `/dados` inteiro na RAM a cada abertura. Com mídia sintética, a leitura passa de 71 ms para 2,2 s (60 MB) e 4,0 s (120 MB) com a CPU x4, e a memória cresce no mesmo tamanho.
4. O wasm tem 25,9 MB, dos quais 17,5 MB são dados: na maior parte, as traduções do Anki em ~70 línguas. O app usa só pt-BR. Podar as traduções reduz o arquivo para ~12 MB (exige recompilar).
5. Se o sistema matar o app até ~0,4 s depois de uma resposta (CPU x4), a resposta se perde; com 0,8–1,2 s, ela fica.

## Partida medida (build publicado, coleção de teste sem mídia, viewport 390×844)

| Etapa (ms desde a navegação) | x1 frio | x1 quente | x4 frio | x4 quente | x6 frio | x6 quente |
|---|---|---|---|---|---|---|
| Primeira pintura (só o fundo) | 180 | 114 | 294 | 208 | 354 | 271 |
| Wasm: início → fim do `instantiateStreaming` (ler 26 MB do cache do SW + compilar + instanciar) | 242→444 | 146→325 | 547→1215 | 242→832 | 963→1998 | 371→1358 |
| `syncfs(true)` (IndexedDB → memória) | 44 | 19 | 71 | 44 | 93 | 80 |
| Módulo pronto | 491 | 345 | 1299 | 883 | 2101 | 1449 |
| `abrir` a coleção (fila do núcleo) | 60 | 57 | 103 | 109 | 148 | 152 |
| Primeira pintura com conteúdo (a interface só montava depois do núcleo) | 671 | 423 | 2049 | 1105 | 2721 | 1779 |
| **Números do Hoje na tela** | **887** | **535** | **3391** | **1995** | **5189** | **3318** |

"Frio" é um processo novo do navegador, com o cache de código do Chrome apagado (o Safari não guarda wasm compilado entre aberturas). "Quente" é recarregar no mesmo processo. Ler os 26 MB do Cache Storage custa 120 ms (x1) a 460 ms (x6). Entre o núcleo pronto e os números do Hoje (x4: 1.299 → 3.391 ms), o tempo vai assim: 300 ms numa disposição (layout) forçada da casca, 280 ms no `liberar_irmaos`, que roda sozinho antes das leituras, ~180 ms nas quatro leituras e 630 ms noutra disposição forçada, a do Hoje (achado M2).

Com mídia sintética em `/dados/colecao/collection.media`, CPU x4, partida a frio:

| Mídia | `syncfs(true)` | 1ª gravação da abertura | Números do Hoje | Memória do processo da página |
|---|---|---|---|---|
| nenhuma | 71–78 ms | 98–108 ms | 3,4–4,6 s | 215–282 MB |
| 300 × 200 KB (59,5 MB) | 2.285 ms | 1.722 ms | 6,2 s | — |
| 602 × 200 KB (118 MB) | 4.032 ms | 1.717 ms | 7,4 s | 346–363 MB |

Com a CPU x1 e 60 MB, a leitura levou 488 ms. O custo cresce em linha com o tamanho da mídia.

## Achados

### A1. Depois de uma publicação, a 1ª abertura mistura versões e só a 2ª fica certa

- **Gravidade:** alto
- **Onde:** `ui/public/sw.js:119-127` (núcleo servido do cache da versão antiga), `:129-133` (o resto vai à rede primeiro), `:76-82` (a instalação baixa a lista inteira); `ui/src/main.ts:16-18` (o registro só depois do núcleo); `ui/tools/publicar-pwa.mjs:13-14` e `:22-26` (o núcleo mantém o mesmo nome em toda publicação)
- **Cenário:** publicar com o app fechado (no iPhone, depois de o sistema matar o app) e abrir:
  1. A navegação passa pelo service worker antigo. `index.html` e `assets/*` vêm da rede, então a interface já é a nova. `ritfer_wasm.js` e `.wasm` vêm do cache antigo, então o núcleo é o velho.
  2. Depois do núcleo, `register()` acha o `sw.js` novo, que baixa os 179 arquivos do precache (54,5 MB sem compressão, perto de 17 MB pela rede), toma o controle e apaga o cache antigo.
  3. Só na 2ª abertura o núcleo é o novo. Se o app for fechado antes de o download terminar, a instalação se perde e a história recomeça.
  4. No iPhone, tocar no ícone quase sempre retoma a página suspensa. Não há navegação nem `register()`, e o app não procura versão nova (nenhum `registration.update()`). A versão nova só aparece quando o sistema mata o app. Daí o "abrir duas vezes".
- **Evidência:** `atualizar2.cjs`, com a v2 instalada, o app fechado e a v1 publicada:
  - abertura 1: `{"ui":"v1","nucleo":"v2", caches:["ritfer-pwa-v2teste"]}`; 179 pedidos ao servidor nos 20 s seguintes;
  - abertura 2: `{"ui":"v1","nucleo":"v1"}`, com 6 pedidos.

  Interface e núcleo de versões diferentes dão erro em todo método que um tem e o outro não.
- **Correção sugerida:**
  - (a) Em `publicar-pwa.mjs`, pôr o resumo no nome do núcleo (`ritfer_wasm.<hash>.js/.wasm`) e gravar esse nome no `index.html`, numa `<meta>` ou num `<script>` lido por `wasm.ts:106`. O `.js` do emscripten acha o `.wasm` por `locateFile`, que vai nas opções do `RitferNucleo`. Com nome imutável, "cache primeiro" nunca serve o núcleo errado.
  - (b) Em `sw.js`, tratar o app como casca: na navegação, servir `index.html` do cache da versão ativa e atualizar em segundo plano. Assim interface e núcleo saem sempre do mesmo `VERSAO`.
  - (c) Em `main.ts`, registrar o service worker já no início e chamar `reg.update()` no `visibilitychange` para `visible`: é o que pega a retomada do iPhone. Quando um worker novo estiver instalado, mostrar "Versão nova pronta. Tocar para atualizar", ou recarregar sozinho no Hoje, fora do estudo, pelo `controllerchange`.
  - (d) Precache incremental: o `precache.json` passa a levar o resumo de cada arquivo, e o `install` copia do cache antigo o que não mudou. Hoje cada publicação baixa 54,5 MB, mesmo quando só a interface mudou.
- **Confiança:** confirmado por teste (Chromium). A retomada sem `update()` foi lida no código; não testei no iPhone.

### A2. "Rede primeiro" em tudo: com sinal ruim, o app demora a abrir mesmo com tudo em cache

- **Gravidade:** alto (atrapalha o uso diário no celular)
- **Onde:** `ui/public/sw.js:129-133` (`fetch` sem tempo-limite; o cache só entra quando a rede falha)
- **Cenário:** no metrô, com 4G fraco, o `fetch` de `index.html` e depois o de `assets/index-*.js` e do CSS esperam a rede. Sem internet nenhuma, a falha é imediata e o app abre rápido. O pior caso é ter um pouco de rede.
- **Evidência:** `lento.cjs`, com o servidor atrasando todas as respostas e o service worker já instalado. Números do Hoje: 2,9 s sem atraso, 9,1 s com 3 s de atraso e 22,2 s com 10 s.
- **Correção sugerida:** cache primeiro, com atualização em segundo plano, para a casca e para `assets/*`, que têm nome com resumo e são imutáveis. Isso vem junto com A1(b). Se for manter rede primeiro em algo, usar uma corrida com tempo-limite de ~1,5 s e cair no cache.
- **Confiança:** confirmado por teste.

### A3. Toda a pasta `/dados` (coleção e mídia) vai para a RAM a cada abertura, e a gravação reescreve arquivos inteiros

- **Gravidade:** alto (coleções reais têm mídia, e o iPhone mata a página por memória)
- **Onde:** `ui/src/lib/wasm.ts:117-123` (`IDBFS` montado em `/dados` e `syncfs(true)`); `ui/src/lib/wasm.ts:250-263` (`urlMidiaWasm` copia o arquivo de novo para um `Blob`); `experimentos/wasm/.cargo/config.toml:26-27` (`FORCE_FILESYSTEM`, `-lidbfs.js`)
- **Cenário:** um usuário com 100 a 500 MB de mídia, comum em baralhos com áudio e imagem, abre o app. Toda a mídia é lida do IndexedDB e fica na memória JS antes de o núcleo abrir a coleção. No iPhone, isso significa partida lenta e, acima de algumas centenas de MB, a aba encerrada. Cada `syncfs(false)` também percorre todos os arquivos e todas as chaves do IndexedDB, e regrava inteiro cada arquivo mudado. Depois de cada resposta, isso dá o WAL inteiro: 230–272 KB na coleção de teste, até ~4 MB antes do checkpoint. No checkpoint, vai o banco inteiro. Os backups no mesmo ponto estão no C4 do relatório 01.
- **Evidência:** a tabela de mídia acima (60 MB: +2,2 s; 118 MB: +4,0 s com a CPU x4; memória do processo +80 a +130 MB). Gravações depois de responder 1 cartão (x4): `{"ms":539,"bytes":230752}` e `{"ms":338,"bytes":271952}`.
- **Correção sugerida:**
  - Curto prazo, sem recompilar: em `urlMidiaWasm`, revogar as URLs `blob:` que saem da tela e invalidar a entrada quando o arquivo muda. Não carregar a mídia sob demanda montando outro IDBFS em `collection.media` sem antes ler tudo: a varredura de mídia do rslib tomaria os arquivos ausentes por apagados e apagaria a mídia no AnkiWeb (issue #10 do Kioku, `docs/inventario-reaproveitamento.md` K5).
  - Médio prazo, recompilando: trocar o IDBFS pelo WasmFS com o backend OPFS (`-sWASMFS`, `wasmfs_create_opfs_backend`), que lê e grava arquivo por arquivo, página por página, direto no disco. O núcleo já roda numa pthread, onde o OPFS síncrono funciona (Safari 17+). Ganhos estimados:
    - `syncfs(true)` some da partida (de 71 ms a 4 s, conforme a mídia, com a CPU x4);
    - a RAM deixa de crescer com a coleção e a mídia;
    - cada resposta grava só as páginas do SQLite (KB), e fica gravada na hora, o que fecha o A6.

    Custos: migrar uma vez do IndexedDB para o OPFS, testar no iPhone, perder o `FS.syncfs` e adaptar `importarArquivo`, `lerBackupWasm` e o teste de persistência.
- **Confiança:** a medição com mídia foi confirmada por teste. O comportamento do OPFS no iPhone é suspeita: não testei.

### M1. O wasm carrega as traduções de ~70 línguas: 17,5 MB dos 25,9 MB

- **Gravidade:** médio (custa download a cada publicação, memória e tempo de partida)
- **Onde:** `anki-upstream/rslib/i18n/gather.rs:18-42` (junta `ftl/core-repo/core/*` e `ftl/qt-repo/desktop/*`); `crates/ritfer-core/src/lib.rs:86` (`preferred_langs: pt-BR`); `experimentos/wasm/.cargo/config.toml`
- **Cenário:** a cada partida, o navegador lê do cache, valida e copia para a memória do wasm 17,5 MB de segmentos de dados. O que o app usa é pt-BR (~207 KB), mais os modelos em inglês (~200 KB). Cada publicação que muda o núcleo baixa tudo de novo.
- **Evidência:** seções do `ritfer_wasm.wasm`: `code` 7,12 MB e `data` 17,53 MB. O prefixo `deck-config-` aparece 19.238 vezes no binário. `ftl/core-repo/core` ocupa 11 MB (71 pastas de língua); `ftl/qt-repo/desktop`, 1,8 MB. Compressão do arquivo inteiro: o Cloudflare entrega 7,81 MB em br (medido com curl); localmente, br 11 dá 5,33 MB e zstd 19 dá 4,28 MB.
- **Correção sugerida (exige recompilar):** no build do wasm, compilar o `anki_i18n` contra uma cópia podada de `ftl`, só com `core`, `qt`, os `templates` e `pt-BR`. Sem mexer no rslib, dá para apontar `EXTRA_FTL_ROOT` para uma pasta com só `pt-BR`, o que já tira as traduções do Qt (~1,8 MB). As do core estão num caminho fixo (`../../ftl`), e podar essas exige uma cópia de `anki-upstream/rslib` no `experimentos/wasm/dependencias`, como já se faz com mio, tokio e os outros. Ganho estimado:
  - wasm de 25,9 MB para ~12 MB;
  - download de 7,8 MB para ~4 MB;
  - −16 MB de memória linear;
  - leitura do cache na partida 2 a 2,5 vezes mais rápida (120–460 ms medidos hoje).

  A compilação do código (7,1 MB) não muda.
- **Confiança:** tamanhos medidos; o ganho é estimativa.

### M2. Caminho até os números do Hoje: disposições forçadas, uma chamada em série e gravações em toda abertura

- **Gravidade:** médio
- **Onde:**
  - `ui/src/main.ts` (no build publicado, a montagem esperava o núcleo; o 7eef309 já monta antes);
  - `ui/src/lib/NomeVazado.svelte:18` (`getComputedTextLength()` na montagem; função `a` no bundle);
  - `ui/src/App.svelte:148-154` (`medirRealce`, `offsetLeft`/`offsetWidth` na montagem);
  - `ui/src/telas/Inicio.svelte:127` (`await nucleo.liberarIrmaos()` antes das leituras);
  - `ui/src/lib/wasm.ts:26-29` e `:181-182` (`buscar`, `comparar`, `nota_ler`, `calibracao` e outros fora de `SO_LEITURA` gravam o IndexedDB)
- **Cenário:** a cada abertura, com a CPU x4:
  - a disposição forçada da casca custa 302 ms e a do Hoje (no `NomeVazado`), 633 ms (101 ms com a CPU x1). A página tem só 421 nós, e a fonte não é a causa: bloqueando o woff2, o custo foi igual;
  - `liberar_irmaos` (277 ms) atrasa as quatro leituras;
  - três `syncfs(false)` saem só de pedidos de leitura (`liberar_irmaos` sem nada liberado e dois `buscar`). Com 118 MB de mídia, a primeira leva 1,7 s e as outras 136–181 ms, todas na thread principal.
- **Evidência:** perfil de CPU (`Profiler`, x4): a função `a` do `NomeVazado` gasta 745 ms e `S`, `medirRealce`, 297 ms. Métricas: `LayoutDuration` 886–930 ms com a CPU x4. Linha do tempo dos pedidos (x4): `liberar_irmaos:1781→2058`, `resumo:2063→2196`, `baralhos:2064→2242`.
- **Correção sugerida:**
  - `NomeVazado`: medir com `ResizeObserver`, ou largura por CSS (`width: max-content` no SVG), sem `getComputedTextLength` na montagem;
  - `App.svelte`: fazer o realce com `ResizeObserver` em vez de ler `offsetLeft` no `$effect`;
  - `Inicio.svelte`: disparar `liberarIrmaos()` junto com as leituras e recarregar o resumo só se `liberados > 0`;
  - `wasm.ts`: pôr `buscar`, `comparar`, `nota_ler`, `calibracao`, `tts_tipos` e `tts_candidatos` em `SO_LEITURA`, e não gravar depois de `liberar_irmaos` com `liberados === 0`.

  Ganho estimado com a CPU x4: −0,6 a −1,0 s até os números do Hoje, e com mídia até −2 s de thread principal ocupada logo depois de abrir.
- **Confiança:** medido por teste. O ganho é estimativa.

### M3. Praticar e Trilha ficam em branco quando o app atravessa uma publicação aberto, e o service worker guarda HTML no lugar de JS

- **Gravidade:** médio
- **Onde:** `ui/public/sw.js:129-133` (guarda qualquer 200, inclusive o `index.html` que o Cloudflare devolve para um arquivo que não existe mais); `ui/src/telas/Ingles.svelte:66` e `:69` (`{#await carregarPraticar() then m}` sem `{:catch}`); `casca/cloudflare/app/wrangler.jsonc:6` (`single-page-application`)
- **Cenário:** o app fica suspenso no iPhone, sai uma publicação e o usuário volta e toca em Inglês > Praticar, sem ter aberto essa aba antes. O nome antigo `Praticar-<hash>.js` não existe mais. O Cloudflare devolve o `index.html` com 200, o service worker prefere a rede à cópia boa do precache e ainda grava o HTML no cache com o nome do `.js`. A importação falha e a aba fica vazia, sem mensagem.
- **Evidência:**
  - `curl -H "Sec-Fetch-Mode: cors" https://ritfer.retransmissor.workers.dev/assets/Praticar-ANTIGO.js` → `200 text/html`;
  - no teste (`atualizar.cjs`): `Failed to load module script: … MIME type of "text/html"` e `TypeError: Failed to fetch dynamically imported module …/Praticar-DTRAmkmq.js`;
  - a aba mostra só "Inglês Ler Praticar Trilha" (captura `dados/capturas/r11/02-praticar-depois-de-publicar.png`).
- **Correção sugerida:**
  - `sw.js`: `assets/*` e `anki-web/_app/immutable/*` com cache primeiro, e nunca guardar resposta cujo `Content-Type` não combine com a extensão;
  - `main.ts`: ouvir `vite:preloadError` e recarregar a página;
  - `Ingles.svelte`: `{:catch}` com "Atualizando o app…" e recarga.
- **Confiança:** confirmado por teste.

### M4. Resposta perdida se o sistema matar o app logo depois de responder

- **Gravidade:** médio
- **Onde:** `ui/src/lib/wasm.ts:175-184` (desde 17/12, a resposta volta antes da gravação); `:214-230`
- **Cenário:** o usuário responde o último cartão e fecha o app arrastando para cima. O iPhone pode matar a página antes de a transação do IndexedDB terminar. Não há corrupção, porque a transação é atômica, mas a última resposta some e o cartão volta.
- **Evidência:** `matar.cjs`, CPU x4, contando as revisões de hoje pelo `historico`. Com o navegador morto (pelo PID que eu abri) 2 ms e 400 ms depois do "Bom", a resposta se perdeu (3 → 3). Com 807 ms, 1.204 ms, 1.210 ms e 2.502 ms, ela ficou. A gravação depois de responder levou 338–539 ms (x4).
- **Correção sugerida:** a solução de fundo é o OPFS do A3, em que a escrita fica no disco na hora. Até lá: gravar também no `pagehide`, e mostrar o "salvo" só depois do `persistir()`, por exemplo um ponto discreto no fim da sessão ("Salvando…" → "Salvo"). Na tela de fim de sessão, esperar a gravação antes de liberar o "Voltar".
- **Confiança:** confirmado por teste (Chromium; o tempo no iPhone é outro).

### B1. O `setInterval(buscar, 4)` roda o tempo todo

- **Gravidade:** baixo (bateria; o relatório 01, A2, já propõe a correção)
- **Onde:** `ui/src/lib/wasm.ts:127`
- **Evidência:** com o Hoje parado por 10 s, o tempo de tarefas na thread principal foi de 250 ms com o intervalo contra 1 ms sem ele (CPU x4), e de 95 contra 22 ms (x1). São ~250 despertares por segundo.
- **Correção sugerida:**
  - sem recompilar: ligar o intervalo só enquanto `pendentes.size > 0`, ou usar `Atomics.waitAsync` num inteiro compartilhado (Safari 16.4+);
  - recompilando: na `main.rs`, depois de `RESPOSTAS.insert`, avisar a thread principal com `emscripten_async_run_in_main_runtime_thread` ou `MAIN_THREAD_ASYNC_EM_ASM`, que chama um `Module.ritferPronto(id)`, e acabar com o polling.

  Ganho: ~2,5% de CPU da thread principal com a CPU x4 e nenhum despertar com o app parado.
- **Confiança:** medido.

### B2. O `/index.html` vai ao cache como redirecionamento, e offline um caminho desconhecido dá erro de rede

- **Gravidade:** baixo
- **Onde:** `ui/public/sw.js:71` (`BASE` inclui `/index.html`, que o Cloudflare responde com 307 para `/`) e `:133` (`caches.match("/index.html")` como reserva da navegação)
- **Evidência:** `curl -I …/index.html` → `307`. No teste offline: `/?n=…` abre normalmente do cache, mas `/ajuda-qualquer` dá `net::ERR_FAILED`, porque uma resposta redirecionada não serve para uma navegação.
- **Correção sugerida:** tirar `/index.html` de `BASE` e usar `caches.match("/")` como reserva.
- **Confiança:** confirmado por teste no meu servidor, que imita o Cloudflare.

### B3. Cabeçalhos e compressão do site publicado

- **Gravidade:** baixo
- **Onde:** `casca/cloudflare/pages/_headers` (copiado por `publicar-pwa.mjs:15`)
- **Evidência:** tudo sai com `Cache-Control: public, max-age=0, must-revalidate`, inclusive `assets/*` com resumo no nome; o wasm sai em br com 7,81 MB (br 11 daria 5,33 MB; zstd 19, 4,28 MB). COOP/COEP/CORP estão certos. `/index.html` tem `no-cache`, mas o app é servido em `/`.
- **Correção sugerida:**
  - `_headers`: `/assets/*` e `/anki-web/_app/immutable/*` com `Cache-Control: public, max-age=31536000, immutable`;
  - o wasm pré-comprimido em br 11, servido por um Worker com `Content-Encoding: br` (o static assets não aceita variantes pré-comprimidas). Ganho: −2,5 MB por publicação do núcleo, menos depois do M1.
- **Confiança:** medido com curl.

### B4. URLs `blob:` da mídia nunca liberadas e presas ao nome

- **Gravidade:** baixo
- **Onde:** `ui/src/lib/wasm.ts:250-263`
- **Cenário:** cada mídia exibida fica duas vezes na RAM (no MEMFS e no `Blob`) até a página fechar. Se a sincronização trocar o arquivo com o mesmo nome, o app mostra o antigo até reabrir.
- **Correção sugerida:** cache com limite (LRU) e `URL.revokeObjectURL`; invalidar tudo depois de uma sincronização ou importação.
- **Confiança:** lido no código.

### B5. Seis pthreads pré-criadas

- **Gravidade:** baixo
- **Onde:** `experimentos/wasm/.cargo/config.toml:22` (`PTHREAD_POOL_SIZE=6`)
- **Cenário:** cada worker carrega o `ritfer_wasm.js` (vi 6 pedidos a mais a cada partida) e cria o próprio ambiente JS. No iPhone, isso pesa na memória.
- **Correção sugerida (exige recompilar):** medir quantas threads a sincronização usa de fato (o tokio do rslib) e baixar para o mínimo seguro com `PTHREAD_POOL_SIZE_STRICT=2`, que falha alto em vez de travar.
- **Confiança:** suspeita.

## Leitura de outros pedidos

- **Compilar em streaming:** já acontece. O `ritfer_wasm.js` usa `WebAssembly.instantiateStreaming`, e o service worker devolve `application/wasm`.
- **Cachear a compilação:** o Chrome faz sozinho (o quente x4 compila em ~590 ms contra ~670 ms no frio). O Safari não guarda wasm compilado, e guardar `WebAssembly.Module` no IndexedDB não funciona mais nos navegadores. O ganho possível está em reduzir o arquivo (M1) e o código. O `opt-level = "s"` existe por causa do Safari: em `3`, a aba era encerrada. Não mexer sem testar no aparelho.
- **Exigem recompilar o núcleo:** M1 (traduções), A3 (WasmFS/OPFS), B1 na versão com aviso pela pthread e B5. Não exigem: A1, A2, M2, M3, M4 (parte de curto prazo), B1 só com JS, B2, B3 e B4.

## O que está bom

- COOP/COEP/CORP corretos no publicado e no service worker (as respostas guardadas mantêm os cabeçalhos; `crossOriginIsolated` funciona offline).
- O núcleo vem do cache do service worker, sem baixar 26 MB a cada abertura. O app abre offline (testado: recarregar sem rede mostra o Hoje).
- O áudio offline com `Range`/206 está bem feito, e o cache de áudio sobrevive à troca de versão.
- A instalação do SW espera o núcleo, como diz o comentário: evita a disputa de rede na primeira visita.
- O commit 7eef309 já monta a interface antes do núcleo e trata as falhas de leitura e gravação. Confirmei por teste, no build publicado, que uma leitura inicial que falha seguida de esconder o app apagava a coleção do IndexedDB (`02-idb-falhou-*.png`). É o C3 do relatório 01, e a correção está em `wasm.ts:120-134`, mas o publicado continua vulnerável até a próxima publicação.

## O que não consegui verificar

- Nada foi medido num iPhone: o JavaScriptCore compila wasm de outro jeito (BBQ/OMG), não guarda compilação e tem outro limite de memória. A redução de CPU do Chrome atinge a thread principal, mas as threads de compilação do V8 talvez não. Os números x4/x6 são uma aproximação.
- O comportamento real de retomada e morte do PWA no iOS, e se o Safari procura versão nova do service worker ao retomar.
- O estilo da barra de status no app instalado: falta `apple-mobile-web-app-status-bar-style` no `ui/index.html` e não há tela de abertura (`apple-touch-startup-image`). Isso precisa ser visto no aparelho.
- O tamanho da coleção real do dono: não usei os dados dele. A 4 MB de WAL por checkpoint, o custo de gravação cresce com o banco.
- Não compilei nada: os ganhos de M1, A3 e B5 são estimativas.
