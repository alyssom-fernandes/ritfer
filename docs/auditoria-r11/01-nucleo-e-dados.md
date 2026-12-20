# Auditoria r11, agente 01: núcleo e segurança dos dados

19/12/2026. Lido: `crates/ritfer-core/src/*`, `experimentos/wasm/src/main.rs` e `.cargo/config.toml`, `ui/src/lib/wasm.ts`, `ui/src/lib/nucleo.ts`, `docs/SYNC.md`, `docs/ARQUITETURA.md`, o `libidbfs.js` do emsdk 4.0.7 usado no build e as partes do rslib citadas. Cinco experimentos no PWA local (`http://127.0.0.1:8788`, build de produção) com perfis próprios do Chromium headless e a coleção de teste.

## Resumo

1. A gravação do PWA no IndexedDB pode guardar o banco SQLite e o WAL de momentos diferentes. Reproduzi isso: o IndexedDB ficou com 1 revisão e 28 cartões a menos que a memória, e a interface continuou normal.
2. Toda falha de gravação no IndexedDB é engolida. Com a conexão fechada, respondi 2 cartões, a tela não mostrou nada, recarreguei e as 2 revisões sumiram.
3. Se a leitura inicial do IndexedDB falhar uma vez, o app abre como se fosse novo, e "Começar do zero" apaga a coleção **e os backups** do aparelho. Reproduzido.
4. Os backups com mídia ficam dentro do sistema de arquivos em memória: até 30 cópias são carregadas na RAM a cada abertura, e o app não tem como apagar um backup. Restaurar o mais antigo de 30 apaga justamente esse backup (reproduzido).
5. A fila do núcleo não tem cancelamento, progresso nem aviso quando o núcleo aborta. A junção das chaves `ritfer:*` por mtime está correta na sincronização normal, mas não existe na completa.

## Achados

### C1. A gravação no IndexedDB pode guardar o SQLite e o WAL de momentos diferentes

- **Gravidade:** crítico (perda silenciosa de revisões; o mesmo mecanismo pode apagar mídia em todos os aparelhos)
- **Onde:** `ui/src/lib/wasm.ts:114` e `:127` (gravação sem esperar, enquanto o núcleo segue atendendo); `.ferramentas/emsdk/upstream/emscripten/src/lib/libidbfs.js:103-116`, `:165-195` e `:312-375`
- **Cenário:** o `syncfs(false)` do IDBFS faz três passos. (1) `getLocalSet` anota o mtime de cada arquivo, na hora. (2) `getRemoteSet` percorre todas as chaves do IndexedDB, de forma assíncrona. (3) `reconcile` lê o conteúdo e grava só os arquivos que já estavam diferentes no passo 1. Desde 17/12, a resposta não espera a gravação, então o núcleo atende o pedido seguinte durante o passo 2. Se esse pedido fecha e reabre a coleção, o checkpoint leva o WAL para o banco e o WAL recomeça. O arquivo do banco mudou depois do passo 1 e não é gravado; o WAL novo é. Resultado no IndexedDB: banco velho mais WAL da geração seguinte, e tudo o que estava no WAL anterior se perde. Pedidos que fecham e reabrem a coleção: `backup_criar` ("Levar para o Anki", "Criar backup agora", importar), `sincronizar_completa` e `backup_restaurar`. O checkpoint automático do SQLite (a cada ~1000 páginas de WAL) também muda o banco no meio do estudo comum. O pior caso real é `sincronizar` seguido na hora de `sincronizarCompleta` (`App.svelte:87`, `Dados.svelte:179`). A gravação seguinte (`deNovo`) conserta o estado, mas só se terminar: se o app for fechado ou morto antes, ou se a gravação seguinte falhar (ver C2; com cota cheia, ela sempre falha), o estado errado fica. Com mídia é pior: um arquivo baixado pela sincronização de mídia (que roda em segundo plano, `rslib/src/backend/sync.rs:386-389`) depois do passo 1 não é gravado, mas o banco de mídia que o lista é. Ao reabrir, o Anki toma o arquivo por apagado, e a sincronização de mídia o apaga no AnkiWeb e nos outros aparelhos (é o issue #10 do Kioku, que o SYNC.md cita). O rslib não tem nenhuma proteção contra apagamento em massa na mídia.
- **Evidência (exp. 1, `exp1-corrida.cjs`):** segurei a resposta do `getRemoteSet`, gravei `ritfer:exp` v1, comecei a gravação, mandei `backup_criar` e gravei v2, e só então soltei. Linha do tempo: `db_mem` 1797729636254 → 1797729643702 e `wal_mem` → 1797729643928. Depois da gravação, o IndexedDB tinha `db_idb` 1797729636254 (o velho) e `wal_idb` 1797729643928 (o novo). Abrindo os dois pares no `node:sqlite`: memória com 4.975 revisões e IndexedDB com 4.974; a revisão `1797355711868` e 28 cartões com `mod` diferente sumiram. `col.mod` é igual nos dois (o banco parece "em dia"). O `integrity_check` das tabelas cards, notes, revlog, config, col e graves deu `ok`: aqui foi perda silenciosa, não um banco ilegível.
- **Correção sugerida:** em `wasm.ts`, logo depois de criar o módulo, trocar a ordem do IDBFS para que a lista local e a leitura dos arquivos aconteçam na mesma tarefa, depois da lista remota. Enquanto isso, o núcleo fica parado (as chamadas de arquivo da pthread passam pela thread principal), e o instantâneo fica consistente como uma queda de energia, que o SQLite tolera:
  ```ts
  M.IDBFS.syncfs = (mount, populate, cb) =>
    M.IDBFS.getRemoteSet(mount, (e, remoto) => e ? cb(e) :
      M.IDBFS.getLocalSet(mount, (e2, local) => e2 ? cb(e2) :
        M.IDBFS.reconcile(populate ? remoto : local, populate ? local : remoto, cb)));
  ```
  (o objeto `IDBFS` já é exportado: `EXPORTED_RUNTIME_METHODS` em `experimentos/wasm/.cargo/config.toml:31`). Depois, atualizar `docs/SYNC.md`: a regra K5 só vale se o instantâneo for de um único momento.
- **Confiança:** confirmado por teste (coleção). O caso da mídia foi lido no código, pelo mesmo mecanismo.

### C2. Falha de gravação no IndexedDB não aparece, e a conexão quebrada nunca é refeita

- **Gravidade:** crítico
- **Onde:** `ui/src/lib/wasm.ts:127` (`M.FS.syncfs(false, () => ok())` descarta o erro); `libidbfs.js:121-126` (a conexão fica em cache em `IDBFS.dbs` para sempre); `wasm.ts:78` (resultado de `persist()` ignorado)
- **Cenário:** (a) O Safari às vezes fecha a conexão do IndexedDB quando o app volta do segundo plano ("Connection to Indexed Database server lost"). O IDBFS continua usando a conexão morta em cache, e toda gravação falha até a página ser recarregada. O usuário estuda normalmente e perde tudo ao fechar o app. (b) Com cota cheia, a transação inteira é abortada (`QuotaExceededError`). Como cada gravação seguinte inclui o mesmo arquivo grande ainda não gravado (um backup novo, por exemplo), **todas** as próximas também falham. (c) Se a transação nunca terminar (nem `oncomplete` nem `onabort`), `gravando` nunca se resolve, e `persistir()` fica encadeado nela para sempre (`wasm.ts:130`). Em nenhum dos três casos o usuário vê qualquer aviso.
- **Evidência (exp. 2, `exp2-conexao.cjs`):** fechei `M.IDBFS.dbs['/dados']`, abri Frases e respondi "Bom" 2 vezes pela interface. Revisões de hoje: 0 antes, 2 na memória e 0 depois de recarregar. A tela mostrou "Bom. Volta em 6 dias…", sem erro algum (captura `dados/capturas/r11/01-exp2-depois-de-responder.png`). Um `syncfs` direto devolve `InvalidStateError: … The database connection is closing.`, erro que o `wasm.ts` descarta.
- **Correção sugerida:** em `wasm.ts`, `persistir()` deve rejeitar quando o `syncfs` der erro. Em caso de erro: fechar e apagar `M.IDBFS.dbs['/dados']`, tentar de novo uma vez e, se falhar outra vez, publicar um estado (store) "não está salvando". `App.svelte` mostra uma faixa fixa: "As respostas não estão sendo salvas neste aparelho. Recarregue o app" (para cota: "Sem espaço: apague backups"). Pôr um tempo-limite (por exemplo 20 s) na gravação. Em Ajustes, mostrar `navigator.storage.persisted()` e `estimate()`.
- **Confiança:** confirmado por teste (conexão fechada). Cota e transação pendurada foram lidas no código.

### C3. Erro na leitura inicial vira "app novo", e "Começar do zero" apaga a coleção e os backups

- **Gravidade:** crítico
- **Onde:** `ui/src/lib/wasm.ts:68` (`syncfs(true, () => removeRunDependency(...))` ignora o erro); `:74-77` (resultado de `abrir` ignorado); `libidbfs.js:326-331` (o que não está na memória é apagado do IndexedDB); `ui/src/telas/BoasVindas.svelte:37`
- **Cenário:** a leitura do IndexedDB na abertura falha (erro passageiro do Safari, falta de memória ou uma entrada ilegível). O app sobe com o sistema de arquivos vazio ou pela metade, `estado.aberta` dá `false` e aparece a tela de boas-vindas: "Sou novo aqui / Começar do zero". Se o usuário toca em "Começar do zero" ou em "Entrar com o AnkiWeb", o núcleo cria uma coleção vazia e a gravação seguinte faz o IndexedDB espelhar a memória. A coleção é sobrescrita e os backups, o login e a mídia são **apagados** do IndexedDB. Se a leitura falha só em parte (a coleção vem, a mídia não), a varredura de mídia do Anki marca os arquivos ausentes como apagados, e a sincronização de mídia apaga esses arquivos no AnkiWeb. O mesmo vale para uma coleção que não abre (corrompida): também aparece como app novo, e "Trazer do Anki" importa por cima sem backup, porque `Dados.svelte:230` só faz backup se `estado.aberta`.
- **Evidência (exp. 3, `exp3-carga.cjs`):** IndexedDB antes: `backups/ritfer-…-manual.colpkg (249524)`, `collection.anki2 (679936)` e `collection.anki2-wal`. Fiz a primeira abertura do banco `/dados` falhar uma vez e recarreguei: apareceu "Lembre do que estuda… Sou novo aqui" (captura `01-exp3-abertura-sem-colecao.png`). Toquei em "Começar do zero". IndexedDB depois: só `collection.anki2 (4096)` e o WAL. Reabri normalmente: 0 cartões e 0 backups.
- **Correção sugerida:** em `wasm.ts`, se o `syncfs(true)` der erro, guardar `carregouBem = false`, nunca gravar (`persistir()` vira no-op) e devolver ao `App.svelte` um estado "não consegui ler os dados deste aparelho", com o botão "Tentar de novo" (recarregar). Também em `wasm.ts`: se `abrir` devolver erro, guardar a mensagem e mostrar "A coleção deste aparelho não abriu", com as opções de restaurar um backup ou baixar o arquivo bruto, e não as boas-vindas. Antes de criar uma coleção nova, conferir se o IndexedDB já tem chaves em `/dados/colecao` e recusar se tiver. Guardar em `localStorage` uma marca "já teve coleção", para distinguir o primeiro uso de um armazenamento apagado pelo Safari (ver C4).
- **Confiança:** confirmado por teste.

### C4. Backups com mídia dentro do IndexedDB do app: todos na RAM a cada abertura, até 30, e sem como apagar

- **Gravidade:** crítico (em coleção com mídia, pode impedir o app de abrir e não deixa saída pela interface)
- **Onde:** `crates/ritfer-core/src/dados.rs:27` (`MANTER = 30`) e `:46-65`; `experimentos/wasm/src/main.rs:59` (`com_pasta_dados("/dados/app")`, dentro do ponto montado com IDBFS); `ui/src/telas/Dados.svelte:196` ("Levar para o Anki" cria um backup novo a cada uso); `crates/ritfer-core/src/sync.rs:195`; `libidbfs.js:363-368` (a abertura carrega tudo para a memória)
- **Cenário:** o IDBFS é um sistema de arquivos em memória com cópia no IndexedDB. Na abertura, **todo** arquivo de `/dados` é lido para a RAM da página, inclusive cada backup `.colpkg` com mídia. Cada "Levar para o Anki", "Criar backup agora", importação, restauração ou sincronização completa soma mais uma cópia inteira, até 30, e o contrato não tem como apagar um backup. Exemplo de conta: uma coleção com 150 MB de áudio e imagens (comprimidos, o zip quase não reduz) chega a ~1,5 GB de RAM com 10 backups, além da coleção e da mídia. O Safari do iPhone encerra a aba bem antes disso, e o app passa a fechar ao abrir, sem chegar à tela de Ajustes onde seria possível fazer algo. O espaço também conta: cada gravação de um backup novo põe o arquivo inteiro numa transação só (pico de memória da cópia), e uma cota cheia cai no C2. Além disso, `navigator.storage.persist()` não é conferido: se o Safari apagar os dados do site, o usuário vê as boas-vindas sem nenhuma explicação (ver C3).
- **Evidência (exp. 4, `exp4-memoria.cjs`):** depois de reabrir, o percurso do sistema de arquivos mostra `/dados/app/backups/ritfer-…-manual.colpkg 249525` residente na memória, junto com a coleção (929.495 bytes no total). A coleção de teste não tem mídia, então não medi o limite do iPhone.
- **Correção sugerida:** (1) No PWA, tirar os backups do ponto `/dados`: gravar o `.colpkg` num store próprio do IndexedDB como `Blob` (gravação direta, fora do `syncfs`, nunca carregado na abertura) e ler só ao baixar ou restaurar. Ou montar `/dados/app/backups` como MEMFS comum e mover os bytes para esse store ao terminar. (2) Mudar `dados.rs` para aceitar um limite por casca (por exemplo 5 no PWA) e um teto de bytes. (3) "Levar para o Anki" não deve guardar backup: exportar para `/tmp` (fora do IDBFS), entregar o arquivo e apagar. (4) Pôr `backup_apagar` no contrato e um botão em Ajustes, com o total ocupado. (5) Ao abrir, se a soma das chaves passar de um teto, carregar só a coleção e oferecer limpar os backups.
- **Confiança:** que os backups ficam na memória foi confirmado por teste; o limite do iPhone é suspeita, porque não medi no aparelho.

### A1. Restaurar o backup mais antigo, com 30 na lista, apaga esse backup e falha

- **Gravidade:** alto (perde exatamente o backup que o usuário quis usar)
- **Onde:** `crates/ritfer-core/src/dados.rs:121-122` (`criar_backup("antes-de-restaurar")`, depois importar) e `:62` e `:67-73` (a poda roda dentro de `criar_backup`)
- **Cenário:** com 30 backups, o usuário escolhe o mais antigo ("voltar para antes do problema"). O backup "antes-de-restaurar" vira o 31º, a poda apaga o mais antigo (o escolhido) e a importação falha com "No such file". Com "Levar para o Anki" criando backups, chegar a 30 é questão de meses.
- **Evidência (exp. 5, `exp5-poda.cjs`):** 30 backups e `backup_restaurar` do mais antigo: `{"erro":"Failed to open '/dados/app/backups/ritfer-20261220-012535-manual.colpkg': No such file or directory (os error 44)"}`, `aindaExiste: false`. A mensagem que chega ao usuário é crua, em inglês.
- **Correção sugerida:** em `dados.rs`, `podar_backups` recebe uma lista de nomes protegidos (o `origem` da restauração), ou a poda roda só depois da importação. Teste unitário com pasta temporária.
- **Confiança:** confirmado por teste.

### A2. A fila do núcleo não tem cancelamento, progresso nem aviso de núcleo parado

- **Gravidade:** alto
- **Onde:** `experimentos/wasm/src/main.rs:66-79` (um pedido por vez, sem prazo); `experimentos/wasm/.cargo/config.toml:13` (`panic=abort`); `ui/src/lib/wasm.ts:72` e `:98-106` (sem `onAbort`, promessas sem prazo); `ui/src/lib/nucleo.ts:130`
- **Cenário:** pedidos que demoram: `sincronizar` (rede; o rslib tem prazo de 30 s **sem atividade**, `rslib/src/sync/http_client/mod.rs:40`, mas uma transferência lenta e contínua não tem limite), `sincronizar_completa` (backup com mídia mais o envio ou o recebimento da coleção inteira), `backup_criar` com mídia, `backup_restaurar`, `importar` de um `.colpkg` grande, `calibracao` e `tela_anki` (otimizar o FSRS). Durante qualquer um deles, toda a interface espera, sem progresso: o progresso do rslib (`latest_progress`) não pode ser lido, porque a pergunta entraria na mesma fila. Também não há como cancelar: um `abort_sync` também esperaria na fila. Pior, um pânico em qualquer thread do rslib, ou falta de memória ao crescer o heap (importação ou completa grandes no iPhone), aborta o módulo inteiro (`panic=abort`). Nenhuma promessa se resolve, o `setInterval(buscar, 4)` passa a lançar erro a cada 4 ms, e a tela fica com o "Preparando…" para sempre. O `setInterval(buscar, 4)` também roda sem parar com a fila vazia, ~250 despertares por segundo enquanto o app está aberto (bateria no iPhone).
- **Evidência:** código citado. O `pedir` de `nucleo.ts:130` não tem prazo nem `AbortSignal`, e não há `onAbort` nas opções do `RitferNucleo` (`wasm.ts:57-71`).
- **Correção sugerida:** (1) Em `experimentos/wasm/src/main.rs`, exportar `ritfer_abortar()` e `ritfer_progresso()` que usam o `Backend` direto (ele é `Clone` e seguro entre threads; `set_wants_abort`, `abort_sync` e `latest_progress`), fora da fila. Isso exige guardar um clone do `Backend` num `static`, com `Ponte` expondo o backend. (2) Em `wasm.ts`, passar `onAbort` ao módulo: marcar o núcleo como parado, rejeitar todas as pendentes, não gravar mais nada e mostrar "O app precisa recarregar". (3) Ligar o `setInterval` só quando `pendentes.size > 0`. (4) Na interface, mostrar o progresso e um "Cancelar" na sincronização, na completa e na importação.
- **Confiança:** lido no código.

### M1. Sincronização de mídia ligada no PWA, sem retorno ao usuário e com o documento dizendo o contrário

- **Gravidade:** médio
- **Onde:** `crates/ritfer-core/src/sync.rs:133` (`sync_media: true`); `estado_midia` existe (`sync.rs:214`), mas a interface nunca o chama (só aparece em `wasm.ts:18`); `docs/SYNC.md`: "O teste 0.5 ainda não sincroniza mídia no navegador"
- **Cenário:** depois de cada sincronização normal, o rslib baixa e sobe mídia em segundo plano. Se der erro (rede, cota, um arquivo grande demais), ninguém fica sabendo: o erro só aparece em `media_sync_status`, que nunca é chamado. Somada ao C1, é a rota de apagar mídia em todos os aparelhos.
- **Correção sugerida:** chamar `estado_midia` depois da sincronização e mostrar "Mídia: sincronizando / em dia / erro" em Ajustes; atualizar o SYNC.md; até o C1 estar corrigido, considerar desligar a mídia no PWA (`sync_media: false` quando a casca for wasm).
- **Confiança:** lido no código.

### M2. Na sincronização completa, as chaves `ritfer:*` do lado que perde somem

- **Gravidade:** médio
- **Onde:** `crates/ritfer-core/src/sync.rs:162` (a junção só roda quando o resultado é `"feita"`) e `:188-212`
- **Cenário:** "Receber do AnkiWeb" substitui a coleção, e com ela o plano, os botões e o hábito (`ritfer:plano`, `ritfer:botoes`, `ritfer:habito`) deste aparelho, mesmo quando são mais novos. "Enviar" faz o mesmo no outro sentido, no servidor. Há backup antes, mas recuperar uma chave de um backup não é algo que o usuário saiba fazer. Na sincronização normal a junção está certa: o `set_config_json_no_undo` passa por `transact_no_undo`, que sempre marca a coleção como modificada (`rslib/src/collection/transact.rs:21-25`), então a segunda sincronização manda a config local.
- **Correção sugerida:** em `sincronizar_completa`, guardar `chaves_ritfer()` antes e, depois de receber, regravar as que tiverem mtime maior e fazer uma sincronização normal. Também em `sync.rs:172`: tratar o resultado da segunda sincronização (hoje um `pede_completa` ali é ignorado) e anotar no histórico quando a junção falhar depois de uma sincronização bem-feita (hoje o `?` sai sem `anotar`).
- **Confiança:** lido no código.

### M3. Gravar as opções do baralho (tela do Anki) não dispara a gravação no IndexedDB

- **Gravidade:** médio
- **Onde:** `ui/src/lib/wasm.ts:113`: só `setGraphPreferences` conta como escrita entre os `tela_anki`; `updateDeckConfigs` (salvar as opções e os parâmetros do FSRS) é tratado como leitura
- **Cenário:** o usuário ajusta as opções ou otimiza o FSRS e salva. Nada vai para o IndexedDB até a próxima escrita ou até o app ser escondido. Se a página morrer antes (o Safari encerrando a aba por memória, ou o C2), as opções voltam.
- **Correção sugerida:** inverter a lista em `wasm.ts`: tratar como leitura só os métodos sabidamente de leitura (`i18nResources`, `graphs`, `getGraphPreferences`, `getDeckConfigsForUpdate`, `getDeck`, `getDeckNames`, `getNotetype`, `getNotetypeNames`, `getIgnoredBeforeCount`, `latestProgress`, os de simular e calcular) e gravar depois de qualquer outro.
- **Confiança:** lido no código.

### M4. As marcas (`_ritfer-<aparelho>.jsonl`) crescem por acréscimo, e o Anki não percebe a mudança

- **Gravidade:** médio (dicas e palavras conhecidas não chegam aos outros aparelhos)
- **Onde:** `crates/ritfer-core/src/idioma.rs:352-364` (acrescenta ao arquivo); `rslib/src/sync/media/database/client/changetracker.rs:58-69` (o Anki só relê a pasta de mídia se o mtime **da pasta** mudou)
- **Cenário:** acrescentar linhas a um arquivo que já existe não muda o mtime da pasta. A sincronização de mídia pula a verificação e não sobe a versão nova. No app Windows (NTFS), isso vale sempre depois da primeira linha. No PWA, só sobe por acaso: a cada abertura, o IDBFS recria os arquivos e a pasta ganha mtime novo.
- **Evidência (exp. 4):** mtime da pasta 1797729811777 antes e depois de acrescentar uma linha; o do arquivo passou de 1797729811778 para 1797729811803. Depois de reabrir, a pasta estava com 1797729812795 (a hora da abertura).
- **Correção sugerida:** em `marcas_gravar`, escrever num arquivo temporário e renomear por cima (a renomeação muda o mtime da pasta), ou tocar o mtime da pasta depois de gravar.
- **Confiança:** confirmado por teste no PWA (mtime da pasta); no Windows, lido no código.

### M5. Importar ou restaurar um `.colpkg` grande no PWA põe o arquivo inteiro na memória duas ou três vezes, sem aviso de tamanho

- **Gravidade:** médio
- **Onde:** `ui/src/lib/wasm.ts:137-138` (`arquivo.arrayBuffer()` mais `FS.writeFile` em `/dados/importar.colpkg`, que fica dentro do IDBFS); `crates/ritfer-core/src/dados.rs:129-152`
- **Cenário:** um `.colpkg` de 400 MB ocupa o `ArrayBuffer`, a cópia no MEMFS, a coleção extraída e a mídia extraída, mais o backup que `Dados.svelte:230` faz antes. Se uma gravação disparar no meio (o app escondido), o `.colpkg` temporário e arquivos `.tmp…` da extração vão para o IndexedDB. Se a página morrer, eles ficam órfãos para sempre: não terminam em `.colpkg`, então nem aparecem na lista nem entram na poda.
- **Correção sugerida:** gravar o temporário fora do IDBFS (`/tmp`, MEMFS), soltar o `ArrayBuffer` logo, avisar o tamanho antes ("este arquivo tem 400 MB; o iPhone pode não aguentar") e, ao abrir, apagar `/dados/**/.tmp*` e `/dados/importar.colpkg` que tiverem sobrado.
- **Confiança:** suspeita (não medi a memória no iPhone).

### M6. Cada escrita varre o sistema de arquivos inteiro e todas as chaves do IndexedDB

- **Gravidade:** médio (desempenho e bateria; aumenta a janela do C1)
- **Onde:** `libidbfs.js:175-191` (`getLocalSet` faz `FS.stat` de todos os arquivos) e `:212-222` (cursor sobre todas as chaves); `wasm.ts:16-19` (`buscar`, `comparar`, `nota_ler`, `historico`, `calibracao`, `tts_tipos` e `tts_candidatos` não estão na lista de leitura e disparam gravação)
- **Cenário:** com milhares de arquivos de mídia, cada resposta de cartão percorre milhares de entradas na thread principal e no IndexedDB. No desktop, com 4 arquivos, a gravação sem mudança levou 2 ms (exp. 4); no iPhone, com mídia, não medi.
- **Correção sugerida:** pôr essas leituras em `SO_LEITURA` e, a médio prazo, guardar os caminhos sujos (envolvendo `write`/`close` do MEMFS, como faz o `autoPersist` do próprio IDBFS, `libidbfs.js:59-99`) e gravar só esses. A longo prazo, avaliar o WasmFS com OPFS (Safari 17+), que grava direto no disco, sem a cópia inteira em memória nem o instantâneo.
- **Confiança:** lido no código; medido só no desktop.

### M7. Coleção que não abre aparece como primeira abertura

- **Gravidade:** médio
- **Onde:** `ui/src/lib/wasm.ts:74-77`; `ui/src/App.svelte:161`
- **Cenário:** um banco corrompido (o que o C1 pode produzir) ou um erro do rslib ao abrir faz o app mostrar as boas-vindas, sem a mensagem de erro. Ver a correção no C3.
- **Confiança:** lido no código.

### B1. Dois backups no mesmo segundo com o mesmo motivo: o segundo sobrescreve o primeiro

- **Gravidade:** baixo
- **Onde:** `crates/ritfer-core/src/dados.rs:48` e `:161-183` (carimbo em segundos)
- **Evidência (exp. 4):** 3 `backup_criar` seguidos devolveram o mesmo nome, `ritfer-20261220-012331-manual.colpkg`, e ficou 1 arquivo.
- **Correção sugerida:** milissegundos no nome, ou um sufixo `-2`, `-3` quando o nome já existe.
- **Confiança:** confirmado por teste.

### B2. `plano_aplicar` e `plano_encerrar` acham o baralho "Recuperação" pelo nome

- **Gravidade:** baixo
- **Onde:** `crates/ritfer-core/src/plano.rs:29`, `:33-41` e `:79-87`
- **Cenário:** um usuário com um baralho comum chamado "Recuperação" (palavra comum em português) recebe erro ao aplicar o plano. Se esse baralho estiver vazio e não houver atraso, `plano_encerrar` o remove (com subbaralhos).
- **Correção sugerida:** guardar o id do filtrado em `ritfer:plano` e conferir `filtered` antes de remover.
- **Confiança:** lido no código.

### B3. Arquivos temporários de exportação podem ficar órfãos

- **Gravidade:** baixo
- **Onde:** `rslib/src/import_export/package/colpkg/export.rs:54` (temporário em `/dados/app/backups`); `wasm.ts:80` (a gravação ao esconder pode pegar o meio)
- **Correção sugerida:** a mesma limpeza de `.tmp*` do M5, na abertura.
- **Confiança:** suspeita.

### B4. `docs/SYNC.md` desatualizado

- **Gravidade:** baixo
- **Onde:** `docs/SYNC.md` ("ainda não sincroniza mídia no navegador"; a regra K5 dá a entender que basta gravar na mesma transação)
- **Correção sugerida:** atualizar junto com a correção do C1 e do M1.
- **Confiança:** lido no código.

## Respostas diretas

- **Caminhos que perdem ou corrompem dados:** C1 (gravação concorrente), C2 (falha calada), C3 (abertura com erro e "Começar do zero"), C4 e A1 (backups), M2 (completa), M3 (opções), M4 (marcas). A junção `ritfer:*` na sincronização normal está correta. Exportar para o Anki (`.colpkg` novo, `legacy: false`) usa temporário e renomeação atômica. A importação do rslib confere a integridade antes de trocar o arquivo. `fechar` antes de importar evita WAL velho.
- **Gravação em fila no PWA:** o app fechado no meio de uma gravação é seguro, porque a transação do IndexedDB é atômica: vale a anterior inteira, e as últimas respostas podem se perder. O problema é a gravação acontecer enquanto o núcleo escreve (C1). Com cota cheia, as gravações falham caladas e em cascata (C2). Se o Safari apagar os dados, o usuário vê as boas-vindas, como se nunca tivesse usado o app (C3/C4).
- **Pedidos longos:** ver A2. O único prazo é o de 30 s sem atividade do rslib na rede. Abortar o núcleo trava a interface para sempre.
- **Erros engolidos que escondem falha de gravação:** `wasm.ts:68` e `:127` (os dois `syncfs`), `wasm.ts:76` (abrir), `wasm.ts:78` (`persist()`), `Inicio.svelte:165` (`gravarPlano(p).catch(() => {})`: o plano mudado some sem aviso), `Escuta.svelte:152` e `:156` (`bandeira(...).catch(() => {})`), `dados.rs:71` (falha ao apagar na poda), `sync.rs:224-230` (histórico de sincronização que não grava).

## O que mais merece teste automático (por risco)

1. **PWA, Playwright:** a gravação concorrente (o exp. 1 como teste). Segurar o `getRemoteSet`, mandar `backup_criar` e uma escrita, soltar, e conferir que o par banco e WAL do IndexedDB abre com o mesmo revlog que a memória. Hoje falha.
2. **PWA:** gravação que falha (conexão fechada e `QuotaExceededError` simulado no `put`) tem de mostrar o aviso e tentar de novo; recarregar não pode perder respostas.
3. **PWA:** leitura inicial que falha tem de dar a tela de erro e nunca apagar o IndexedDB (o exp. 3 invertido).
4. **Rust (`dados.rs`):** restaurar o mais antigo com 30 backups; nomes únicos no mesmo segundo; a poda nunca apaga o backup que está sendo restaurado.
5. **Oráculo:** a sincronização de mídia no PWA com a página fechada no meio do download (regra K5, issue #10 do Kioku); nenhum arquivo pode ser marcado como apagado.
6. **Oráculo:** a junção `ritfer:*` também na completa ("receber" mantém a chave local mais nova) e o resultado da segunda sincronização.
7. **PWA:** núcleo abortado (forçar `abort()` no módulo) mostra a tela de recarregar.
8. **PWA:** `updateDeckConfigs` pela tela do Anki persiste.
9. **Rust:** `marcas_gravar` faz a sincronização de mídia subir a versão nova.
10. **PWA:** importar um `.colpkg` de 200 a 400 MB (memória e tempo) numa máquina com pouca RAM.

## O que está bom

- O contrato JSON nunca derruba o núcleo; erros viram `{"erro"}`.
- A sincronização completa nunca acontece sozinha com os dois lados cheios, e sempre há backup com mídia antes.
- O backup e a exportação usam temporário e renomeação atômica (rslib). A importação confere a integridade antes de trocar a coleção e reabre a anterior se falhar.
- A junção `ritfer:*` na sincronização normal está certa (`transact_no_undo` marca a coleção como modificada) e tem teste no oráculo.
- Os caminhos vindos da interface são validados: nome de backup, nome de mídia e aparelho das marcas.
- A transação única do IDBFS faz o fechamento do app no meio de uma gravação valer pela gravação anterior inteira.

## O que não consegui verificar

- O limite de memória e de cota no iPhone (Safari instalado na tela inicial) com a coleção real: não usei dados do dono. Os números do C4 e do M5 são contas, não medições.
- A duração do `getRemoteSet` no iPhone com milhares de arquivos de mídia (a largura da janela do C1).
- A sincronização real com o AnkiWeb pelo retransmissor (não enviei dados a serviços externos). O comportamento da rede com o app suspenso foi lido no rslib, não medido.
- Se o Safari concede `persist()` ao PWA instalado.
- Um pânico real do rslib em wasm (não forcei).

## Experimentos (pasta temporária `r11-01`, já apagada)

| # | O que fiz | Resultado |
|---|---|---|
| 1 | Segurei o `getRemoteSet`; escrita, `backup_criar` e escrita; soltei; abri o par do IndexedDB e o da memória no `node:sqlite` | IndexedDB com o banco velho e o WAL novo: 1 revisão e 28 cartões a menos (C1) |
| 2 | Fechei a conexão em cache do IDBFS, respondi 2 cartões pela interface e recarreguei | Tela normal, 2 revisões perdidas (C2) |
| 3 | Fiz a primeira abertura do IndexedDB falhar, toquei em "Começar do zero" e reabri | Boas-vindas; coleção e backup apagados (C3) |
| 4 | 3 backups, marcas e reabertura; percorri a memória | Backups residentes na RAM; nomes iguais no mesmo segundo; mtime da pasta de mídia (C4, B1, M4) |
| 5 | 30 backups e restaurar o mais antigo | Backup apagado e erro "No such file" (A1) |

Capturas: `dados/capturas/r11/01-exp2-depois-de-responder.png` e `dados/capturas/r11/01-exp3-abertura-sem-colecao.png`.
