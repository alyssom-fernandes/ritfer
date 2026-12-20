# Rodada 2: correções e melhorias (regras dos construtores, 20/12/2026)

O dono do Ritfer (Alyssom) pediu e aprovou esta rodada. Ela aplica o plano do verificador: `docs/auditoria-r11/09-verificacao.md`, seção 4 (os pacotes) e seção 2 (a tabela com a prioridade de cada achado). Os achados vêm dos relatórios `01` a `08` da mesma pasta; leia neles o detalhe de cada id que o seu pacote cobre. O contexto do app, o mapa do código e o ambiente estão em `CONTEXTO.md` (leia, mas a regra 1 de lá não vale nesta rodada: agora você altera código, só nos arquivos do seu pacote).

## Regras

1. **Só altere os arquivos do seu pacote** (tabela abaixo). Outros construtores estão mexendo nos outros arquivos ao mesmo tempo. Se precisar de mudança num arquivo alheio, não faça: escreva o pedido na seção "Pedidos a outros pacotes" do seu relatório.
2. **Git:** só leitura (`git diff`, `git status`, `git log`, `git show`). Nada de `add`, `commit`, `checkout`, `stash`, `reset` ou `push`. A sessão principal revisa e faz os commits.
3. Não publique nada (nada de wrangler), não instale pacotes, não acrescente dependências ao projeto.
4. Nunca encerre processos pelo nome. Só o que você abriu, pelo PID ou fechando o navegador que lançou. Não pare os servidores que já estão no ar.
5. Compilação do Rust: só o pacote A roda `cargo test -p ritfer-core` (e `cargo check`). Ninguém recompila o WebAssembly: a sessão principal faz isso no fim da onda.
6. `npx svelte-check --threshold warning` (na pasta `ui`) pesa ~1 GB de RAM e a máquina tem 5,9 GB: rode só quando terminar um bloco grande e no fim, não a cada edição. Use o navegador por pouco tempo e feche-o logo.
7. Ao terminar, apague a sua pasta temporária (`C:/Users/alyss/AppData/Local/Temp/claude/s/203269188280/scratchpad/r2-<pacote>/`) e os perfis de navegador que criou.
8. Estilo: siga o código em volta (Svelte 5 com runes, TypeScript, nomes e comentários em português). Comente o porquê, não o quê. Textos da interface em português do Brasil, curtos: o dono reclama de texto demais e quer jeito de app nativo de iPhone.
9. Não mude comportamento fora do que o seu pacote pede. Na dúvida sobre uma decisão de produto, escolha a opção mais conservadora e registre no relatório.

## Donos dos arquivos

| Pacote | Arquivos |
|---|---|
| A: núcleo e backups | `crates/ritfer-core/src/*` (e testes novos em `crates/ritfer-core`), `crates/ritfer-core/examples/servidor_dev.rs`, `experimentos/wasm/src/main.rs`, `ui/src/lib/nucleo.ts`, `ui/src/telas/Dados.svelte`, `docs/SYNC.md` |
| B: casca do PWA | `ui/src/lib/wasm.ts`, `ui/src/main.ts`, `ui/src/App.svelte`, `ui/public/sw.js`, `ui/tools/publicar-pwa.mjs`, `casca/cloudflare/pages/_headers`, `ui/index.html`, `ui/src/telas/Ingles.svelte`, `docs/SEGURANCA.md` |
| C: estudo e cartão | `ui/src/telas/Estudo.svelte`, `ui/src/lib/cartao.ts`, `ui/src/lib/PalcoCartao.svelte`, `ui/src/lib/voz.ts` |
| D: Hoje, Baralhos e comuns | `ui/src/telas/Inicio.svelte`, `ui/src/telas/Baralhos.svelte`, `ui/src/telas/Ajuda.svelte`, `ui/src/lib/{Plano,Consultar,Habito,NovoCartao,Oclusao,NomeVazado,Dica,PrimeiraAbertura,ObjetivoForm}.svelte`, `ui/src/lib/habito.ts`, `ui/src/tokens.css`, novo `ui/src/lib/emblema.ts` |
| E: Inglês e Relatórios | `ui/src/lib/pratica/*`, `ui/src/lib/idioma/*`, `ui/src/telas/Ler.svelte`, `ui/src/telas/Relatorios.svelte` |
| G: testes de regressão | `ui/tools/*` exceto `publicar-pwa.mjs` (novo `ui/tools/regressao.mjs`) |

## Combinados entre pacotes (interfaces)

- **Exportar para o Anki sem acumular backup (A):** um pedido novo do núcleo (por exemplo `exportar_anki`) grava o `.colpkg` com mídia em `/tmp` (fora do IndexedDB; no WebAssembly, `std::env::temp_dir()` é `/tmp`) e devolve `{ caminho, nome, bytes }`. No PWA, `Dados.svelte` lê os bytes com `tirarTemporarioWasm(caminho)`, que já existe em `wasm.ts` (lê e apaga o arquivo) e entrega o arquivo como hoje faz com o backup.
- **Saída da tela de falha (A e B, 09-N1):** A garante que `backups` funcione e que `backup_restaurar` funcione **sem coleção aberta**: os arquivos da coleção que não abre são guardados de lado com outro nome (nada se apaga), e a restauração abre a coleção restaurada. B, em `wasm.ts` e `App.svelte`: quando a coleção não abre, o núcleo continua atendendo (sem gravar no IndexedDB até uma restauração dar certo), e a tela de falha oferece "Restaurar um backup" (lista de `nucleo.backups()` e `nucleo.backupRestaurar(nome)`) e "Baixar os dados deste aparelho" (os arquivos brutos; se a leitura do IndexedDB falhou, ler direto pelo `indexedDB`). Enquanto A não termina, B usa os métodos que já existem em `nucleo.ts`.
- **Para a onda 2 (A):** `fila` passa a devolver o `ord` do cartão e as opções de áudio do baralho (tocar sozinho e repetir a pergunta); os pedidos `reativar` (cartões suspensos ou enterrados) e `desenterrar_baralho`, com os clientes em `nucleo.ts`. A só cria a API; quem usa na interface é a onda 2.
- **Indicador "Salvando…/Salvo" no fim da sessão (B e onda 2):** B exporta de `wasm.ts` uma forma de acompanhar se há gravação pendente (no mesmo estilo de `acompanharArmazenamento`). O uso em `Estudo.svelte` fica para a onda 2.
- **Alvos de toque (D e B):** D põe as regras globais de 44 px no celular em `tokens.css` e no `Dica`; B ajusta a barra do topo (`.acao-topo`) no `App.svelte`.

## Ambiente desta rodada

- `http://127.0.0.1:5173`: Vite de desenvolvimento, com o núcleo nativo em `127.0.0.1:27800` e a coleção de teste. Outros construtores editam arquivos ao mesmo tempo: o Vite pode recarregar a página no meio do seu teste; repita. As contagens da coleção mudam com o uso dos outros.
- `http://127.0.0.1:8788`: o build publicado (commit 7eef309). Não escreva em `ui/dist-pwa`.
- Para testar um build PWA seu: `npx vite build --mode pwa --outDir <sua pasta>/dist --emptyOutDir` e depois copie `ui/dist-pwa/ritfer_wasm.js` e `ui/dist-pwa/ritfer_wasm.wasm` para o seu `dist` (o build do Vite não traz o núcleo). Sirva com COOP/COEP numa porta sua (B: 8790, C: 8791, D: 8792, E: 8793, G: 8794); o servidor de exemplo é `C:/Users/alyss/AppData/Local/Temp/claude/s/203269188280/scratchpad/servir.cjs` (troque a porta).
- Testes prontos de dados (C1 a C3, com o controle): `C:/Users/alyss/AppData/Local/Temp/claude/s/203269188280/scratchpad/r11-main/testar-dados.cjs`.

## Relatório de cada construtor

Arquivo `docs/auditoria-r11/R2-<pacote>.md` (por exemplo `R2-A-nucleo.md`), em português:
1. o que fez, por id de achado, com os arquivos;
2. como testou e o resultado (comando, medição, captura em `dados/capturas/r11/R2-<pacote>-*.png`);
3. o que ficou de fora e por quê;
4. pedidos a outros pacotes;
5. riscos que a revisão deve olhar.

Resposta final ao coordenador: no máximo 200 palavras.
