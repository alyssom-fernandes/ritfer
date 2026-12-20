# R2-A: núcleo e backups (rodada 2, 20/12/2026)

Construtor do pacote A. O dono (Alyssom) pediu e aprovou a tarefa. Mexi só nos arquivos do pacote: `crates/ritfer-core/src/{lib,dados,sync,plano,idioma}.rs`, o novo `crates/ritfer-core/tests/rodada2.rs`, `crates/ritfer-core/examples/servidor_dev.rs`, `experimentos/wasm/src/main.rs`, `ui/src/lib/nucleo.ts`, `ui/src/telas/Dados.svelte` e `docs/SYNC.md`. Não recompilei o WebAssembly e não fiz commit.

## 1. O que fiz, por achado

| Id | O que mudou | Onde |
|---|---|---|
| **01-C4** | Limite de backups por casca: `Nucleo::com_limite_backups(quantos, teto_bytes)`. O PWA guarda **5, até 256 MB somados**; o app do computador continua com **30**, sem teto. O mais novo fica sempre, mesmo acima do teto. Pedido novo `backup_apagar {nome}` (o nome passa pela mesma validação da restauração). `backups` devolve também `total_bytes`, `limite` e `teto_bytes`. Em Ajustes, Dados e backups: "Apagar" em cada backup, com confirmação ("Apagar mesmo", com o tamanho que sai e o aviso de que não dá para desfazer), a linha "N backups ocupam X MB neste aparelho" e a dica com o limite deste aparelho. | `dados.rs`, `lib.rs`, `experimentos/wasm/src/main.rs`, `nucleo.ts`, `Dados.svelte` |
| **Levar para o Anki sem backup** | Pedido novo `exportar_anki`: grava o `.colpkg` com mídia em `std::env::temp_dir()` (`/tmp` no WebAssembly, fora do IndexedDB) e devolve `{caminho, nome, bytes}`. Em `nucleo.ts`, `exportarParaAnki()` chama o pedido e já tira os bytes com `tirarTemporarioWasm` (o arquivo some de `/tmp` na hora); `Dados.svelte` guarda os bytes fora do `$state` até o toque em "Salvar o arquivo" (o iPhone só abre a folha de compartilhar dentro de um toque) e os solta depois de entregue ou em "Cancelar". `baixarBackup` e o novo `entregarArquivo` dividem o mesmo código de entrega. No Windows nada mudou: a seção "Levar para o Anki" só aparece no PWA (`podeBaixarBackup`). | `dados.rs`, `lib.rs`, `nucleo.ts`, `Dados.svelte` |
| **01-A1** | A poda recebe os caminhos protegidos: a origem da restauração e o backup recém-criado nunca saem. A lista pode ficar com um a mais até a próxima poda. | `dados.rs` (`podar_backups`, `criar_backup_protegendo`) |
| **01-B1** | Nome livre: quando `ritfer-<carimbo>-<motivo>.colpkg` já existe, vira `ritfer-<carimbo>-2-<motivo>.colpkg`, `-3`… O motivo continua no fim (o `motivo()` de `Dados.svelte` lê dali). A ordem da lista desempata pelo carimbo e pelo contador quando o mtime empata. | `dados.rs` (`nome_livre`, `ordem_do_nome`) |
| **09-N1 (parte A)** | `backup_restaurar` funciona sem coleção aberta. O núcleo guarda o caminho do último `abrir`, mesmo que ele tenha falhado (`colecao_esperada`). Sem coleção aberta, não dá para exportar o "antes de restaurar": o banco, o `-wal`, o `-shm` e o `-journal` ganham o sufixo `.nao-abriu-<carimbo>` na mesma pasta, e o backup é importado e aberto. Se a importação falhar, os arquivos voltam ao nome de antes. Resposta: `{ok, restaurado, backup_anterior: null, aberta, guardada}`. `backups` já funcionava sem coleção (só precisa da pasta de dados). | `dados.rs`, `lib.rs` |
| **01-M2** | Completa "receber": as chaves `ritfer:*` são guardadas antes e passam pela mesma junção da normal depois (a do aparelho fica quando tem `mtime` maior ou sumiu do servidor); se algo foi regravado, sai uma sincronização normal. Também na normal: a junção que falha depois de uma sincronização bem-feita não sai mais com `?` sem anotar; a linha do histórico fica com `erro_juncao`, e o resultado da segunda sincronização, se não for "feita", vai em `segunda`. Ajustes avisa "Os ajustes do app sobem na próxima sincronização". "Enviar" não tem como juntar (as chaves do servidor não são lidas antes); está no SYNC.md. | `sync.rs` (`juntar_chaves`), `nucleo.ts` (`ItemSync`), `Dados.svelte` |
| **01-M4** | `marcas_gravar` monta o arquivo inteiro em `<pasta da coleção>/ritfer-tmp/` e o renomeia para dentro da pasta de mídia: a renomeação muda o mtime da pasta, que é o que o Anki olha. Conferi que o MEMFS do emscripten também atualiza o mtime da pasta na renomeação (`libmemfs.js:210`). | `idioma.rs` |
| **01-B2** | O filtrado do plano é achado pelo id guardado em `ritfer:recuperacao` (`{did, mtime}`), e só vale se ainda for filtrado; nas coleções de antes, pelo nome, também só se for filtrado. Um baralho comum chamado "Recuperação" nunca é reconstruído nem apagado; se o nome estiver ocupado, o Anki cria "Recuperação+". As contagens passaram a usar `did:<id>`, e `nome` na resposta é o nome real do baralho. | `plano.rs` |
| **Onda 2: `fila`** | O cartão traz `ord` (`template_idx`) e `audio: {tocar_sozinho, repetir_pergunta}`, lidos da predefinição do baralho do cartão (num filtrado, a do baralho de origem, como o Anki). Se a leitura falhar, vale o padrão do Anki (os dois ligados) e o estudo segue. | `lib.rs` (`audio_do_baralho`), `nucleo.ts` (`Cartao`) |
| **Onda 2: `reativar` e `desenterrar_baralho`** | `reativar {card_ids}` (`restore_buried_and_suspended_cards`, entra no desfazer) e `desenterrar_baralho {deck_id?, modo?: "todos"\|"usuario"\|"agendador"}` (`unbury_deck`; sem `deck_id`, o baralho atual). Clientes: `nucleo.reativar(ids)` e `nucleo.desenterrarBaralho(deckId?, modo)`. | `lib.rs`, `nucleo.ts` |
| **06-18** | O `new_endpoint` do AnkiWeb fica gravado em `endpoint_atual` no `sincronizacao.json` e vale nas próximas aberturas; a tela continua mostrando o que o usuário escreveu. No PWA, o campo "Servidor" não aparece mais no login (o retransmissor só fala com o AnkiWeb). | `sync.rs`, `Dados.svelte` |
| **05-8** | `oclusao_criar` recusa `:` no nome. | `idioma.rs` |
| **01-M1** | `estado_midia` devolve `estado` ("sincronizando", "em_dia", "erro" ou "parada"), `ativa` e, se houver, `erro` e `erro_ms`. O rslib entrega o erro da mídia uma vez só, então o núcleo o guarda até a próxima sincronização. Em Ajustes, Conta: a linha "Mídia: sincronizando… / em dia / a última sincronização falhou", com o detalhe técnico, atualizada a cada 2 s enquanto a mídia corre. No PWA, `nucleo.estadoMidia()` grava o IndexedDB quando vê a mídia terminar (a mídia baixada em segundo plano só ia para o disco na próxima escrita). | `sync.rs`, `nucleo.ts`, `Dados.svelte` |
| **07-16** | No celular, com uma seção aberta, o título grande passa a ser o da seção (ex.: "Dados e backups") e o voltar é o mesmo das outras telas (`Icone nome="voltar"`, classe global `.voltar-pagina`), acima do título, como no iOS. O h2 "Conta e sincronização", que repetia o título, some no celular. No computador nada mudou. | `Dados.svelte` |
| **07-13 (Voz e áudio)** | "Voz do Google" e "Áudio sem internet" (este só no PWA) viraram linhas com "›" que abrem uma subpágina; o voltar leva a "Voz e áudio". Medido no celular: Voz e áudio caiu de 2,8 telas (relatório 07) para 1,16 tela. | `Dados.svelte` |
| **05-1** | O servidor de desenvolvimento só atende Host `127.0.0.1` ou `localhost` na porta dele ou na do Vite (5173, que encaminha sem trocar o Host). Um Origin, se vier, tem de ser um desses endereços em `http://`. `POST /ritfer` exige `application/json`, e `POST /_anki/*`, `application/binary` (o que as telas do Anki mandam). Recusa com 403 e o motivo em texto. A porta pode mudar com `RITFER_PORTA` (padrão 27800). `nucleo.ts` passou a mandar `Content-Type: application/json`. | `servidor_dev.rs`, `nucleo.ts` |
| **01-B4 e SYNC.md** | Atualizado: as regras 5 e 6 (endereço novo, servidor próprio só no app), a junção na completa, a mídia no PWA (que já sincroniza), a gravação de um momento só do commit 7eef309, a linha de mídia em Ajustes, as marcas, uma seção "Backups" e os testes novos. | `docs/SYNC.md` |

Também em `Dados.svelte`: o aviso de uma seção não passa mais para a outra (aparecia "Backup apagado" ao abrir Voz e áudio).

## 2. Como testei

- **`cargo test -p ritfer-core`: 21 testes passam** (10 unitários e 11 de `tests/rodada2.rs`). Os novos:
  - `restaurar_o_mais_antigo_com_30_backups` (01-A1, o cenário do exp. 5 do relatório 01);
  - `dois_backups_no_mesmo_segundo_ficam_os_dois` (01-B1);
  - `a_poda_respeita_o_limite_e_nao_apaga_a_origem` (limite 3, restaurar o mais antigo, a origem fica, e sai na poda seguinte);
  - `o_teto_de_bytes_guarda_so_o_mais_novo`;
  - `apagar_um_backup` (inclusive `../` e nome que não existe);
  - `exportar_para_o_anki_nao_cria_backup` (3 exportações, a lista continua vazia e a coleção volta aberta);
  - `restaurar_sem_colecao_aberta_guarda_a_que_nao_abre` (coleção trocada por lixo, `abrir` falha, `backups` lista, a restauração abre, o lixo e o `-wal` ficam de lado);
  - `marcas_mudam_o_mtime_da_pasta_de_midia` (e nenhuma sobra na pasta de mídia);
  - `o_plano_nao_apaga_um_baralho_comum_chamado_recuperacao`;
  - `fila_traz_ord_e_audio_e_reativar_devolve_o_suspenso` (também `adiar` com `desenterrar_baralho`);
  - `oclusao_recusa_dois_pontos_no_nome`;
  - em `sync.rs`: `juncao_depois_de_receber_mantem_a_chave_local_mais_nova` (sem servidor: a troca da config é imitada) e `endereco_novo_do_servidor_fica_gravado`.
- **`cargo build -p ritfer-core --example servidor_dev`** (debug): sem aviso. Rodei numa porta minha (`RITFER_PORTA=27810`), com uma cópia da `col-base`:
  - 05-1, com `curl`: sem Content-Type, 403; `text/plain`, 403; `application/json`, 200; `Origin: https://evil.example`, 403; `Host: evil.example:27810`, 403; `Origin: null`, 403; Host e Origin do Vite (5173), 200; `GET /midia/…`, 404 (passa da conferência); `/_anki/` sem tipo, 403; com `application/binary`, 200.
  - Contrato: `backup_criar` duas vezes, `backups` com `total_bytes: 499048` e `limite: 30`; `exportar_anki` devolveu o caminho em `%TEMP%`, e a lista continuou com 2 (apaguei o arquivo); `fila` com `ord: 1` e `audio` ligado; `estado_midia` em "parada"; `desenterrar_baralho`, `reativar []`, `backup_apagar` (e recusa de `..\x.colpkg`); `backup_restaurar` guardou o "antes de restaurar"; depois disso, `resumo` mostrou os 806 cartões.
- **Interface:** um Vite meu na 5180, com cache próprio, ligado ao núcleo da 27810, e Playwright a 390×844 e 1280×800. Apagar um backup funcionou ("Backup apagado (0,2 MB liberados)"); o título vira o da seção e o da subpágina; o voltar volta um nível; sem erro de página. Capturas: `dados/capturas/r11/R2-A-ajustes-lista.png`, `R2-A-dados.png`, `R2-A-dados-apagar.png`, `R2-A-voz.png`, `R2-A-voz-google.png` e `R2-A-desktop-voz-google.png`.
- **`npx svelte-check --threshold warning`**: 0 erros e 0 avisos (193 arquivos, com o trabalho dos outros pacotes em andamento).

### Como a sessão principal testa no PWA depois de recompilar o wasm

1. Recompilar `experimentos/wasm` e publicar localmente como de costume. Sem recompilar, a interface nova chama `exportar_anki` e `backup_apagar`, que o núcleo velho não conhece ("pedido desconhecido").
2. Carregar a coleção de teste num perfil novo (`scratchpad/exportar.cjs`). Em Ajustes, Dados e backups:
   - tocar 3 vezes em "Preparar o arquivo" e "Salvar o arquivo". A lista de backups não muda, e `FS.readdir("/tmp")` não guarda nenhum `ritfer-*-anki.colpkg` depois de cada entrega;
   - criar 6 backups: ficam 5. A linha mostra o total, e a dica diz "5 mais recentes, até 256,0 MB somadas";
   - apagar um backup e conferir que a chave `/dados/app/backups/<nome>` sai do IndexedDB (o pedido não está em `SO_LEITURA`, então grava).
3. **09-N1, junto com o pacote B:** num perfil com backup, trocar `/dados/colecao/collection.anki2` por lixo no IndexedDB e recarregar. Na tela de falha, "Restaurar um backup" deve abrir a coleção, e `/dados/colecao/collection.anki2.nao-abriu-*` deve ficar no IndexedDB.
4. Opcional, com uma conta de teste: sincronizar e ver a linha "Mídia" em Conta.
5. Reiniciar o `servidor_dev` da 27800 com o código novo (`cargo build --release --example servidor_dev`). O que está no ar é o binário antigo, que aceita tudo; `nucleo.ts` já manda o Content-Type que o novo exige.

## 3. O que ficou de fora, e por quê

- **01-C4, item (1) do relatório 01** (backups fora do IDBFS, num store próprio do IndexedDB como Blob) e **item (5)** (abrir sem carregar os backups): mexem em `wasm.ts`, que é do pacote B, e no sistema de arquivos do emscripten. O limite de 5 e de 256 MB reduz o risco, mas os backups continuam indo para a memória a cada abertura.
- **"Enviar" na completa** não junta as chaves do servidor: seria preciso baixar a config dele antes, e o protocolo não dá isso sem uma sincronização. Está no SYNC.md.
- **Progresso da mídia** (`MediaSyncProgress`): o rslib manda textos prontos ("checked/added/removed"), em inglês. A linha mostra só o estado.
- **Apagar a coleção guardada de lado** (`*.nao-abriu-*`): o pedido dizia que nada se apaga, então não há pedido para apagar. Ver riscos.
- Não rodei `cargo check` da casca Tauri (pesada). Ela usa só `abrir`, `importar_colpkg_em`, `com_pasta_dados` e `aberta`, cujas assinaturas não mudaram; o padrão de 30 backups vale para ela sem mudança.

## 4. Pedidos a outros pacotes

- **B (`wasm.ts`, `App.svelte`), 09-N1:**
  - quando a coleção não abre, o núcleo já guardou o caminho (o `abrir` foi chamado). A restauração funciona se o pedido chegar ao núcleo; depois de `backupRestaurar` com `aberta: true`, é preciso tirar o `somenteLeitura` e gravar (`persistir()`);
  - na **falha de leitura** (`tipo: "leitura"`), o `abrir` nunca é chamado, e `backup_restaurar` responde "este aparelho ainda não tem coleção: use Importar". Se B quiser restaurar nesse caso, mande antes `{m: "abrir", caminho: COLECAO}` (ele falha, mas o caminho fica guardado). Com a leitura falhando, os próprios backups podem não ter subido do IndexedDB;
  - a coleção guardada de lado (`/dados/colecao/collection.anki2.nao-abriu-*`) fica no IndexedDB. "Baixar os dados deste aparelho" pode incluí-la.
- **B (`wasm.ts`), opcional:** `exportar_anki` não muda nada em `/dados`, mas, fora de `SO_LEITURA`, dispara uma gravação. Dá para pô-lo na lista. Deixei como está por conservadorismo: a exportação fecha e reabre a coleção.
- **C (onda 2):** use `cartao.ord` (`card{ord+1}` no body) e `cartao.audio.tocar_sozinho` / `cartao.audio.repetir_pergunta`. Os campos são opcionais no tipo, para o núcleo velho não quebrar a tela.
- **D (onda 2):** `nucleo.reativar(ids)` e `nucleo.desenterrarBaralho(deckId?, "usuario")`. Também, em `Inicio.svelte:198`: o filtro `x.b.nome === "Recuperação"` deixa passar "Recuperação+", o nome que o Anki dá quando já existe um baralho comum chamado "Recuperação". Use o `deck_id` que `planoAplicar` devolve.
- **G (`ui/tools`):** `capturas.mjs`, `estados.mjs`, `estresse.mjs`, `medir.mjs` e `testar-oclusao.mjs` fazem `fetch("/ritfer", {method: "POST", body})` sem `Content-Type`. Com o `servidor_dev` novo no ar, eles recebem 403 (e o `.json()` quebra). Falta pôr `headers: {"Content-Type": "application/json"}`.
- **Sessão principal:** recompilar o wasm e reiniciar o `servidor_dev` da 27800 (item 5 acima).

## 5. Riscos que a revisão deve olhar

- **O teto de 256 MB foi escolhido sem medir o iPhone**, só para que 5 backups grandes não somem mais de 1 GB na memória. Com uma coleção de 300 MB, fica só o backup mais novo. É conservador para a memória e menos para o histórico; a decisão está num lugar só (`experimentos/wasm/src/main.rs`).
- **A poda segue o mtime dos arquivos.** No PWA, o IDBFS guarda o `timestamp` de cada arquivo e o devolve ao carregar, então a ordem se mantém entre aberturas, mas não conferi isso no wasm. Quando o mtime empata, o carimbo e o contador do nome desempatam.
- **A coleção guardada de lado fica para sempre** no IndexedDB do PWA (e na memória a cada abertura), até alguém apagá-la. Não há pedido para isso.
- **Um `-wal` inválido some na tentativa de abrir.** No teste, o `abrir` que falha (rslib/SQLite) apagou um `-wal` inválido que estava ao lado do banco estragado. Isso é anterior a esta rodada, mas significa que "nada se apaga" vale a partir do momento da restauração, não da abertura. Por isso o teste põe o `-wal` depois do `abrir`.
- **`exportar_anki` fora do PWA** (Tauri, servidor de desenvolvimento) deixa o arquivo na pasta temporária do sistema, porque nenhuma tela o consome ali. Hoje nenhuma tela o chama fora do PWA.
- **A completa "receber" agora pode fazer uma sincronização normal logo depois** (quando regrava chaves). Se essa normal falhar, a completa já terminou: a linha vai com `erro_juncao`, e a resposta não é erro.
- **`fila` faz duas chamadas a mais por cartão** (`get_deck` e `get_deck_config`), sem cache. Não medi o custo, nem no desktop nem no iPhone.
- **Teste antigo:** `nota_idioma::testes` deixa a pasta `%TEMP%/ritfer-teste-idioma-<pid>` sem apagar (de antes desta rodada). Apaguei as duas que as minhas execuções criaram; as de 16/12 e uma de 19/12 às 22:55 não são minhas e ficaram.
- **O cache compartilhado do Vite.** A primeira tentativa do meu Vite de teste usou o `ui/node_modules/.vite` e começou a reotimizar as dependências por ~9 s antes que eu o parasse. Depois disso, o diretório `deps` não aparece mais no disco. Mesmo assim, a 5173 continuou servindo `deps/svelte.js` (200) e abriu sem erro, conferido com Playwright. O segundo Vite usou um cache próprio. Se a 5173 der erro de dependência otimizada, reiniciá-la resolve.

Pasta temporária `scratchpad/r2-A/` apagada no fim; os processos que abri (servidor na 27810 e Vite na 5180) foram encerrados pelo PID.
