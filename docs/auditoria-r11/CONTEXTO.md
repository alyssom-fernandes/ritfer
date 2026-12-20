# Auditoria do Ritfer, rodada 11: contexto comum (19/12/2026)

O dono do Ritfer (Alyssom) pediu e autorizou esta auditoria completa. Ele usa o app todo dia no iPhone e quer que o Ritfer seja uma das melhores ferramentas do nicho: flashcards compatíveis com o Anki, com prática de inglês para quem fala português. Cada agente cobre uma parte e entrega um relatório; um verificador confere os relatórios depois.

## O que é o Ritfer

- App de flashcards sobre o núcleo do Anki (rslib, tag 26.11), com interface própria em Svelte 5 + Vite + TypeScript.
- Três formas de rodar: PWA (o núcleo compilado para WebAssembly, a coleção no IndexedDB; publicado em https://ritfer.retransmissor.workers.dev, que o dono instalou no iPhone pelo Safari), app Windows (Tauri 2) e servidor de desenvolvimento.
- A coleção é a mesma do Anki e sincroniza pelo AnkiWeb (por um retransmissor WebSocket em Cloudflare Worker). Exporta .colpkg para o Anki.
- Áreas: Hoje, Inglês (abas Ler, Praticar e Trilha), Baralhos, Relatórios, Ajustes e Ajuda. No celular, as quatro primeiras ficam numa barra embaixo.

## Mapa do código

- `ui/src/App.svelte`: a casca (navegação, sincronização automática, barra do topo e de baixo).
- `ui/src/telas/*.svelte`: as telas (Inicio = Hoje, Estudo, Baralhos, Ingles, Ler, Relatorios, Dados = Ajustes, Ajuda).
- `ui/src/lib/`: componentes e lógica. `nucleo.ts` é o único cliente do núcleo (três transportes: Tauri, WebAssembly e POST /ritfer no desenvolvimento); `wasm.ts` carrega o núcleo no PWA e grava o IndexedDB; `pratica/` tem os exercícios de inglês; `idioma/` o leitor e o vocabulário.
- `ui/public/sw.js`: service worker (cache, telas do Anki em iframe, ponte /_anki). `ui/tools/publicar-pwa.mjs` grava a versão do cache.
- `crates/ritfer-core/src/`: o núcleo em Rust (contrato JSON em `lib.rs`, `sync.rs`, `dados.rs` com backups, e outros).
- `experimentos/wasm/src/main.rs`: a fila do núcleo no WebAssembly (uma pthread atende um pedido por vez).
- `casca/`: Tauri e Cloudflare (`casca/cloudflare/app` publica o PWA; há também o retransmissor).
- `docs/`: ARQUITETURA, SYNC, SEGURANCA, COMPATIBILIDADE, plano-de-produto, avaliacao-geral-r10 (a avaliação anterior, de 16/12) e as pesquisas das rodadas 8 a 10. Leia o que for da sua parte para não repetir o que já foi decidido.
- `anki-upstream/`: o código do Anki, só como referência (não altere).

## O que aconteceu nos últimos dias

- 17/12: a resposta do cartão deixou de esperar a gravação no IndexedDB (gravações em fila, uma por vez); a sincronização automática passou a sair 4 s depois da tela carregar e nunca ao esconder o app (antes, no iPhone, a tela Hoje ficava presa atrás de uma sincronização congelada, porque o núcleo atende um pedido por vez e o Anki prende a coleção durante a conversa com o servidor); entrou o "Levar para o Anki".
- Antes disso, o dono reclamou de lentidão, de telas com texto demais, de rolagens longas no celular e de o app não parecer nativo no iPhone. Houve um redesenho (tema escuro, Relatórios, Ajustes, Ajuda).

## Ambiente desta máquina

- Windows 11, 5,9 GB de RAM (vários agentes rodam ao mesmo tempo: use o navegador só quando precisar e feche-o logo), Git Bash, Node 24 (tem `node:sqlite` e `zlib.zstdDecompressSync`), sem Python global.
- Playwright: `ui/node_modules/playwright-core`; navegador headless em `%LOCALAPPDATA%/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-win64/chrome-headless-shell.exe`. Num script fora de `ui/`, importe por caminho absoluto: `require('C:/dev/ritfer/ui/node_modules/playwright-core')`.
- Ferramentas em `ui/tools/` (leia o cabeçalho antes de usar): `olhar.mjs` (captura: `node tools/olhar.mjs <saida.png> <largura> <altura> <claro|dark> [passos: seletor | goto:url | eval:js | esperar:ms]`), `matriz.mjs`, `varrer-erros.mjs`, `estresse.mjs`, `medir.mjs`, `medir-hoje.mjs`, `capturas.mjs`, `estados.mjs`.
- Servidores já no ar. **Não pare nenhum deles**:
  - `http://127.0.0.1:5173`: Vite de desenvolvimento, ligado ao núcleo nativo em `127.0.0.1:27800`, com uma coleção de teste (806 cartões, 4.975 revisões, baralhos Frases e Estresse). O nome na saudação vem de `localStorage["ritfer:objetivo"]` (por exemplo `{"foco":"ler","nome":"Teste","minutos":10,"nivel":"A2"}`); sem ele, aparece o formulário de objetivo.
  - `http://127.0.0.1:8788`: o build de produção do PWA (o mesmo publicado), servido com COOP/COEP. O núcleo roda em WebAssembly e começa sem coleção. Para carregar a coleção de teste num perfil novo, veja `C:/Users/alyss/AppData/Local/Temp/claude/s/203269188280/scratchpad/exportar.cjs` (copie e adapte; ele captura o módulo do núcleo em `window.__M`, grava a coleção em `/dados/colecao/` e define o objetivo).
- Coleção de teste intocada (só leitura; copie antes de usar): `C:/Users/alyss/AppData/Local/Temp/claude/s/203269188280/scratchpad/col-base/`.
- Pasta temporária de cada agente: `C:/Users/alyss/AppData/Local/Temp/claude/s/203269188280/scratchpad/r11-<seu número>/`. Capturas que valem guardar: `C:/dev/ritfer/dados/capturas/r11/<seu número>-*.png` (a pasta `dados/` não vai para o Git).

## Regras (o dono exige)

1. Não altere código do app nem a configuração: o único arquivo que você escreve no repositório é o seu relatório (e capturas em `dados/capturas/r11/`).
2. Não faça commit, push nem publicação (nada de wrangler, nada de git push).
3. Não instale pacotes nem baixe programas.
4. Nunca encerre processos pelo nome. Só pode encerrar o que você mesmo abriu, pelo PID ou fechando o navegador que você lançou.
5. Não rode `cargo build`, `cargo test` nem `cargo check` (o compilador usa muita memória e outros agentes estão rodando); a sessão principal roda os testes depois.
6. Ao terminar, apague a sua pasta temporária e os perfis de navegador que criou.
7. Não use dados reais do dono; só a coleção de teste. Não envie dados a serviços externos (ler páginas públicas na web é permitido a quem tem essa tarefa).

## Formato do relatório

Arquivo `docs/auditoria-r11/<nn>-<tema>.md`, em português do Brasil, direto e sem enfeite:

1. Resumo em até 5 linhas.
2. Achados em ordem de gravidade. Para cada um:
   - **Título** curto.
   - **Gravidade:** crítico (perda ou corrupção de dados, travamento, falha de segurança), alto (atrapalha o uso diário), médio, baixo.
   - **Onde:** `arquivo:linha`.
   - **Cenário:** passos concretos e o que acontece.
   - **Evidência:** trecho de código, medição ou captura.
   - **Correção sugerida:** o que mudar, com o arquivo.
   - **Confiança:** confirmado por teste, lido no código ou suspeita.
3. "O que está bom" (curto) e "O que não consegui verificar".

Resposta final ao coordenador: no máximo 200 palavras, com o número de achados por gravidade e os 5 mais graves em uma linha cada. O detalhe fica no arquivo.
