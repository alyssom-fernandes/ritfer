# Rodada 2, pacote B: casca do PWA (20/12/2026)

Construtor do pacote B. Arquivos alterados: `ui/src/lib/wasm.ts`, `ui/src/main.ts`, `ui/src/App.svelte`, `ui/public/sw.js`, `ui/tools/publicar-pwa.mjs`, `casca/cloudflare/pages/_headers`, `ui/index.html`, `ui/src/telas/Ingles.svelte`, `docs/SEGURANCA.md`. Nenhum outro arquivo foi tocado. `npx svelte-check --threshold warning`: 0 erros e 0 avisos em 193 arquivos (com o trabalho dos outros pacotes no estado de agora).

## 1. O que foi feito

### 02-A1: interface e núcleo sempre da mesma publicação
- `publicar-pwa.mjs`: o núcleo sai como `ritfer_wasm.<resumo>.js/.wasm` (sha256 dos dois arquivos, 12 dígitos). O nome vai para o `index.html` numa `<meta name="ritfer-nucleo">`. O script apaga `ritfer_wasm*.js/.wasm` antigos da pasta. Sem argumentos continua preparando `ui/dist-pwa`; com `node tools/publicar-pwa.mjs <pasta>`, prepara outra pasta (só usei assim). O resumo da versão do cache passou a usar o caminho relativo: a mesma publicação dá a mesma versão em qualquer pasta.
- `wasm.ts`: carrega o `.js` pelo nome da `<meta>` e passa ao emscripten `locateFile` (o `.wasm` desta versão) e `mainScriptUrlOrBlob` (o `.js` que as pthreads carregam). Sem a `<meta>` (o servidor local de `casca/pwa/iniciar.sh`), vale o nome fixo antigo.
- `sw.js`: o app virou um pacote de versão.
  - A navegação recebe o `/` guardado da versão instalada; `assets`, núcleo e pacotes também saem do cache primeiro.
  - A instalação baixa a casca, lê nela o nome do núcleo e exige o núcleo e todos os `/assets/*`. Se faltar algum, a instalação falha e a versão anterior continua.
  - Uma atualização **espera**: entra quando a interface pede (mensagem `ativar`) ou quando o app é fechado. Só a primeira instalação assume na hora.
- `wasm.ts` (`registrarServiceWorker`, `acompanharVersaoNova`, `aplicarVersaoNova`):
  - ao voltar ao app (`visibilitychange` visível), chama `reg.update()`, no máximo uma vez por minuto;
  - versão nova instalada com a página controlada → aviso.
- `App.svelte`: aviso "Versão nova pronta. **Atualizar**", embaixo, fora do estudo e da tela de falha. Tocar grava, ativa e recarrega. Escondido o app no Hoje, a troca é feita sozinha (é a sugestão "recarregar sozinho no Hoje, fora do estudo" do 02).
- **Precache incremental** (A1-d): o `precache.json` virou `{ caminho: resumo }`. Na instalação, o que tem nome imutável ou o mesmo resumo é copiado da versão guardada, sem baixar.

### 02-A2, 02-M3, 02-B2 e 02-B3
- Cache primeiro para tudo o que é da versão (casca, assets, `anki-web`, pacotes, núcleo). A página do Anki (`/graphs`, `/deck-options`) também. Os pedidos `/_app/…` das telas do Anki procuram `/anki-web/_app/…` no precache.
- `guardavel()`: nunca guarda HTML no lugar de um arquivo com outra extensão. Se a rede devolve HTML para um `.js`, o service worker responde 404.
- `main.ts`: `vite:preloadError` → `recarregarParaAtualizar()` (`wasm.ts`).
  - Grava antes de recarregar.
  - Se já houver versão nova esperando, é ela que entra.
  - Trava de 20 s, para não cair em laço de recarga.
- `Ingles.svelte`: `{:catch}` em Praticar e Trilha. Mostra "Atualizando o app…"; se já recarregou há pouco, mostra "Não deu para abrir esta aba." com "Tentar de novo", que aplica a versão nova ou recarrega.
- 02-B2: saiu `/index.html` da lista. A reserva de navegação é o `/`, e qualquer caminho sem extensão abre o app, também offline.
- 02-B3 (`_headers`):
  - `/assets/*`, `/anki-web/_app/immutable/*` e `/ritfer_wasm.*` com `public, max-age=31536000, immutable`;
  - `/` com `no-cache`.
  - O br pré-comprimido do wasm ficou de fora (seção 3).

### 01-A2 (parte em JS) e 02-B1
- `onAbort` nas opções do módulo, que o emscripten repassa também das pthreads. Num abort, `pararNucleo()`:
  - rejeita todas as promessas pendentes, e os pedidos novos falham na hora;
  - para de gravar;
  - publica a falha `tipo: "parado"`.
- Na interface: faixa "O app parou de responder. Recarregue para continuar…" com "Recarregar". Se acontecer na abertura, a tela de falha diz "O app parou ao abrir.".
- Um erro ao chamar o wasm depois do abort também cai em `pararNucleo`.
- O `setInterval(buscar, 4)` só liga com pedido pendente e desliga quando a fila esvazia.

### 01-M5 e 01-B3
- `importarArquivo` grava o temporário em `/tmp/importar.colpkg` (MEMFS, fora do IndexedDB).
- Ao abrir uma coleção que abre, `limparTemporarios()` apaga `/dados/**/.tmp*` e o `/dados/importar.colpkg` que tiverem sobrado. A pasta de mídia fica de fora. Se apagou algo, grava.
- O aviso de tamanho antes de importar ("este arquivo tem 400 MB") é interface do `Dados.svelte`: pedido ao A (seção 4).

### 01-M6 e 02-M2 (parte do B)
- `SO_LEITURA` ganhou `buscar`, `comparar`, `nota_ler`, `calibracao`, `tts_tipos` e `tts_candidatos`. Conferi no Rust: só leem. A exceção é o `buscar`, que regrava `set_active_browser_columns` sempre com o mesmo valor; está comentado no código.
- `liberar_irmaos` com `liberados` e `completas` iguais a 0 não grava. As notas `completas` também escrevem: tiram a etiqueta.
- `medirRealce`: as medidas saem de um `ResizeObserver`, que roda com o layout pronto. Trocar de área só lê o que já foi medido. Testei no Vite (1280 e 900 px): o realce segue a área.

### 05-4 e 02-B4
- `urlMidiaWasm` devolve `""` para nome vazio, `.`, `..` ou com `/`, `\` ou NUL. Assim um nome de mídia não sai da pasta.
- As URLs `blob:` ficam num cache LRU: até 200 itens e 64 MB. As mais antigas são revogadas; as usadas nos últimos 5 s ficam, porque o cartão na tela ainda carrega.
- Cada chamada confere `mtime` e tamanho: um arquivo trocado com o mesmo nome (sincronização, importação) ganha URL nova, e a velha é revogada.

### 02-M4 e o indicador da onda 2
- `pagehide` → `persistir()`, além do `visibilitychange` que já havia.
- Para a onda 2, `wasm.ts` exporta `acompanharGravacao((pendente: boolean) => …)`, no estilo de `acompanharArmazenamento`. Fica `true` desde a resposta de um pedido que muda dados até terminar a gravação que começou depois dela.
- Para esperar a gravação (antes de liberar o "Voltar"), use `persistir()`: resolve `true` quando está gravado e `false` quando falhou. Ninguém usa ainda: o `Estudo.svelte` é da onda 2.

### 09-N1: a saída da tela de falha
- `wasm.ts`, coleção que não abre (`tipo: "abrir"`):
  - `iniciarWasm` já não rejeita: o núcleo segue atendendo, com `somenteLeitura`;
  - uma `backup_restaurar` sem `erro` (e sem `aberta: false`) devolve a gravação e limpa a falha.
- A leitura do IndexedDB que falha continua rejeitando. O sistema de arquivos pode estar pela metade, e restaurar e gravar ali apagaria entradas do IndexedDB; por isso nesse caso não há "Restaurar".
- `App.svelte`, tela de falha:
  - "Tentar de novo";
  - "Restaurar um backup", só quando a coleção não abriu: lista os backups, mais novos primeiro, com "Restaurar" e depois "Restaurar mesmo"/"Cancelar". Ao restaurar, grava e recarrega;
  - "Baixar os dados deste aparelho", em qualquer falha do PWA: prepara um `.zip` e depois oferece "Salvar o arquivo (x MB)". São dois toques porque o iPhone só abre a folha de compartilhar dentro do toque.
- `prepararDadosBrutos()` lê direto do IndexedDB `/dados` (store `FILE_DATA`), sem o IDBFS. Se nem isso der, lê o que estiver na memória da página. O zip é montado em JS: sem compressão, CRC32, nomes em UTF-8, sem dependência nova.
- A sincronização automática não roda na tela de falha nem com o núcleo parado.

### 07-2 (o que sobrava) e 07-3
- `index.html`: um esqueleto estático com a marca no centro, que aparece depois de 0,25 s. O `main.ts` o tira ao montar.
- Em "carregando", as barras do topo e de baixo já aparecem, com `inert`. O "Abrindo a coleção…" ficou sem a segunda marca: a do topo basta.
- `.acao-topo` com 44 px em `@media (pointer: coarse)`, inclusive na largura de ícone (antes 38 px). A marca e os botões da cápsula também ficam com 44 px de altura no toque.

### docs/SEGURANCA.md (05-6)
- Seção nova "O PWA publicado": `_headers`, service worker, `METODOS_TELAS` e o retransmissor, que confere `Origin` e SNI para `(sync\d*.)?ankiweb.net:443`.
- Os 7 comandos do Tauri, com a capacidade só em `core:default`.
- O servidor de desenvolvimento, com as conferências que o A está pondo no `servidor_dev.rs`.
- A mídia no PWA.
- As chaves da Groq e do Google, que no PWA saem direto do navegador.
- Na tabela "O que falta", saiu a lista de métodos das telas do Anki (já feita) e entraram 05-3 e 05-7.

## 2. Como testei

Montei dois builds com `npx vite build --mode pwa --outDir <scratchpad>/v1|v2` e `node tools/publicar-pwa.mjs <pasta>`. Na v2, mudei também a interface (`VITE_RITFER_RELAY` diferente: `index-*`, `Praticar-*` e `Trilha-*` com outros nomes) e o núcleo (um comentário no `.js` e outro nome), como numa publicação que muda o Rust.

O servidor (porta 8790) imita o Cloudflare:
- arquivo que falta volta como `index.html` com 200, e `*/index.html` volta 307;
- `/graphs` redireciona;
- os cabeçalhos vêm do `_headers`.

Os testes rodaram com Playwright (Chromium headless), viewport 390×844 e a coleção de teste.

| Teste | Resultado |
|---|---|
| 1ª abertura (perfil novo) | O service worker assume. Sem aviso de versão na 1ª instalação. Recarregar: Hoje em 499–917 ms, **0 pedidos à rede** |
| Estudo | 2 respostas: revisões no IndexedDB 4.975 → 4.977. Recarregado: 4.977 |
| Fila parada (02-B1) | Hoje parado por 3 s: **0 chamadas** a `_ritfer_receber` |
| Offline | Hoje em 275 ms. `/ajuda-qualquer` sem rede abre o app (02-B2) |
| HTML no lugar de JS (02-M3) | `/assets/Nao-existe-123.js` → 404, nada guardado no cache |
| **Publicação da v2 com o app fechado (02-A1)** | Abertura 1: interface v1 + núcleo v1 (antes: interface v2 + núcleo v1). A v2 baixa em segundo plano: **9 pedidos, 0 de pacotes**, o núcleo novo (antes: 179 arquivos, 54,5 MB). Aparece o aviso; "Atualizar" → interface v2 + núcleo v2, revisões intactas (4.977) |
| Praticar entre versões (02-M3) | App aberto na v1, v2 publicada: Praticar abre normalmente (`R2-B-praticar-entre-versoes.png`) |
| Esconder o app no Hoje com versão nova esperando | Recarrega sozinho na versão nova (interface e núcleo juntos) |
| Fechar o app sem tocar em Atualizar | Abertura 2 já na versão nova, só o cache dela sobra |
| Transição do publicado hoje (`ui/dist-pwa`, só leitura) para esta versão | Abertura 1 já vem com interface e núcleo novos (o service worker antigo vai à rede). O service worker novo fica esperando e mostra o aviso uma vez, embora a página já seja a nova: tocar só recarrega. Abertura 2: só o cache novo |
| Rede com 3 s de atraso em toda resposta (02-A2) | Hoje em **312–492 ms** (o 02 mediu 9,1 s no publicado) |
| Núcleo abortado (`M.onAbort`) | Faixa "O app parou de responder" com "Recarregar"; Baralhos mostra "O núcleo do app parou. Recarregue o app." e não trava (`R2-B-nucleo-parado.png`) |
| Toque (07-3) | `pointer: coarse` na barra do topo: Novo, Ajustes e Ajuda **44×44**; a marca 87×44 |
| Carregando (07-2) | Núcleo com 3 s de atraso: aos 1,2 s, barras inertes e "Abrindo a coleção…" (`R2-B-abrindo.png`) |
| `testar-dados.cjs` (C1, C2, C3), cópia com a porta 8790 | C1: memória e gravado 4.977/4.977. C2: conexão derrubada grava; cota cheia mostra a faixa, e "Tentar salvar" tira. C3: tela de falha, sem "Começar do zero", IndexedDB intacto (4.975), reabre normal. **Os três passam como antes** |
| 09-N1, leitura que falha | "Baixar os dados deste aparelho" → `ritfer-dados-2026-12-20.zip` com coleção, WAL e backup; a coleção extraída abre no `node:sqlite` com 4.975 revisões e 806 cartões (`R2-B-falha-leitura.png`) |
| 09-N1, coleção que não abre (estraguei a coleção no IndexedDB) | A tela diz "não abriu", "Restaurar um backup" lista o backup, "Restaurar mesmo" → **"Não deu para restaurar: nenhuma coleção aberta"**. É o núcleo atual (não recompilado), que ainda não restaura sem coleção aberta. A parte do A ainda não está no wasm; a interface mostra o erro e não trava (`R2-B-falha-abrir.png`) |
| Teste de unidade de `wasm.ts` (transpilado com o TypeScript do projeto, M falso) | `urlMidiaWasm("../app/x") === ""`, também `..`, `.`, vazio e `\`; nada fora da mídia é lido; cache, URL nova para arquivo trocado e revogação. `limparTemporarios` apaga 3 e deixa a mídia. Zip extraído pelo `tar.exe` do Windows igual ao original, nome com acento. `acompanharGravacao` dá `[false, true, false]` com uma resposta no meio da gravação |
| Vite de desenvolvimento (5173) | Hoje abre sem `pageerror`, sem sobra do esqueleto; o realce da cápsula acompanha a área em 1280 e 900 px |

Capturas: `dados/capturas/r11/R2-B-*.png` (abrindo, aviso-versao, capsula-desktop, falha-abrir, falha-leitura, hoje-v1, nucleo-parado, praticar-entre-versoes, topo-toque).

## 3. O que ficou de fora e por quê

- **Restaurar pela tela de falha, de ponta a ponta:** depende do núcleo do A recompilado (`backup_restaurar` sem coleção aberta). A interface e o `wasm.ts` estão prontos; repetir `testar-falha` depois da recompilação.
- **wasm pré-comprimido em br (02-B3):** exige um Worker na frente dos static assets. Fica para a rodada do núcleo WebAssembly.
- **Aviso de tamanho antes de importar (01-M5):** é interface de `Dados.svelte` (pacote A).
- **"Salvando…/Salvo" na tela:** a API está em `wasm.ts`; o uso é do `Estudo.svelte`, na onda 2.
- **Perda da resposta com o app morto logo depois (02-M4):** o `pagehide` ajuda, mas no Chromium não dá para medir a morte do processo no iPhone. A solução de fundo continua sendo o OPFS (02-A3).
- **Precache incremental na primeira atualização:** o publicado hoje não tem resumos no `precache.json`. A primeira publicação desta versão copia só o que tem nome imutável; os pacotes de texto (25 MB) baixam uma vez. Daí em diante, só o que mudou.

## 4. Pedidos a outros pacotes

- **A (`Dados.svelte`):** antes de importar um `.colpkg`, avisar o tamanho quando passar de ~200 MB (01-M5). O temporário já vai para `/tmp`.
- **A (núcleo):** a resposta de `backup_restaurar` sem coleção aberta precisa vir sem `erro` e com `aberta: true` quando a coleção restaurada abrir. O `wasm.ts` só volta a gravar nesse caso (`aberta: false` mantém o bloqueio).
- **Onda 2 (C2, `Estudo.svelte`):** usar `acompanharGravacao` de `wasm.ts` para o "Salvando…/Salvo" e `await persistir()` antes de liberar o "Voltar" no fim da sessão. Só no PWA (`emPwa`); no Tauri e no desenvolvimento não há gravação pendente.
- **Sessão principal:** depois de recompilar o wasm, publicar com `node tools/publicar-pwa.mjs` (sem argumentos, como sempre). Conferir com `curl -I` que `/ritfer_wasm.<resumo>.wasm` sai com `immutable`: não sei se o `_headers` do Cloudflare aceita o `*` no meio do nome (`/ritfer_wasm.*`). Se não aceitar, nada quebra; só fica sem o cache longo.

## 5. Riscos para a revisão olhar

1. **Atualização que espera:** o service worker novo não assume sozinho; entra pelo "Atualizar", ao esconder o app no Hoje, ou quando o app é fechado. Não sei se o Safari mantém um worker "em espera" depois de o iOS matar o app. Se não mantiver, a cada abertura a versão nova baixa de novo (barato, com a cópia incremental) e o aviso reaparece. A pessoa não fica presa a uma versão velha, mas pode ver o aviso mais de uma vez. Precisa ser visto no iPhone.
2. **Recarga ao esconder o app no Hoje:** o app grava e recarrega em segundo plano. Se o iOS congelar a página no meio, a recarga termina na volta. Fora do Hoje (estudo, leitura), nada recarrega sozinho.
3. **O aviso na primeira publicação desta versão:** a página já é a nova (servida pela rede pelo service worker antigo), mas o aviso aparece uma vez. Tocar só recarrega. É inofensivo, mas pode confundir.
4. **Cache primeiro para os pacotes de texto:** eles mudam só com uma versão nova do service worker. Isso vale enquanto todo arquivo de `dist` estiver no `precache.json`, como hoje (só o áudio fica de fora, e tem cache próprio).
5. **`buscar` em `SO_LEITURA`:** a regravação das colunas da busca fica na memória até a próxima gravação. Como o valor é sempre o mesmo, nada se perde.
6. **O `.zip` dos dados brutos** monta tudo na memória, mídia inclusa. Com centenas de MB de mídia, o iPhone pode derrubar a aba. É uma saída de emergência; o arquivo pequeno (só a coleção) ficou como ideia.
7. **`onAbort` nas pthreads:** testei só chamando `M.onAbort` na thread principal. O repasse das pthreads foi conferido no código do emscripten (`knownHandlers` inclui `onAbort`), não por um pânico de verdade.

A pasta temporária `scratchpad/r2-B` (builds, perfis do navegador, scripts) foi apagada no fim. Encerrei pelo PID só o servidor que abri.
