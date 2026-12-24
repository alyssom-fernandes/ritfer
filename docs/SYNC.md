# Sincronização

O que o Ritfer faz na sincronização, o que vem do Anki e o que ainda falta. Os números e comportamentos citados foram medidos nos experimentos da fase 0 ([fase-0.md](fase-0.md)) ou lidos no código do rslib 26.11.

## O que vem do Anki

- O protocolo é o do próprio Anki, pelo rslib: `sync_login`, `sync_status` e `sync_collection`. O servidor é o oficial (`anki-sync-server`, ou `python -m anki.syncserver`).
- A sincronização normal junta as revisões pelo núcleo do Anki. No 0.5, 20 respostas feitas no navegador chegaram ao servidor com os mesmos cartões e notas.
- Quando os dois lados divergem demais (ou depois de restaurar um backup), o servidor pede uma **sincronização completa**: um lado substitui o outro inteiro. No 0.3, restaurar um `.colpkg` levou a esse pedido.

## Regras do Ritfer

1. **Sincronização completa sem perda.** O contrato devolve `pede_completa`, `pede_enviar_tudo` ou `pede_receber_tudo`, e a completa tem pedido próprio (`sincronizar_completa`). Quando um lado está vazio (`pede_enviar_tudo`: servidor vazio; `pede_receber_tudo`: aparelho vazio), a interface faz a completa no único sentido possível, sem perguntar. Com os dois lados com dados (`pede_completa`), ela nunca acontece sozinha: Ajustes, Conta mostra os dois lados e pede a escolha.
2. **Snapshot antes de qualquer sincronização completa.** O backup do rslib (`create_backup`) não leva mídia, então o snapshot do Ritfer é um `.colpkg` com mídia, na pasta de backups do aparelho. Ele entra na mesma lista dos outros backups, com o limite de cada aparelho (ver "Backups", abaixo).
3. **O histórico das sincronizações é por aparelho**: hora, tipo, resultado, revisões que subiram e desceram, chaves reaplicadas pela junção e o backup ligado. Fica em `historico-sync.jsonl`; a tela Dados mostra as 8 últimas. Se a sincronização deu certo e a junção falhou depois, a linha fica com `resultado: "feita"` e `erro_juncao`; se a segunda sincronização (a que leva as chaves regravadas) pedir outra coisa, isso vai em `segunda`. Nos dois casos as chaves regravadas sobem na próxima vez.
4. **Versões desencontradas:** se o servidor ou outro aparelho estiver noutra versão de esquema ou em outro `SYNC_VERSION_MAX`, o app avisa e não sincroniza, em vez de forçar uma completa (escopo 17.12).
5. **O endereço que o AnkiWeb manda usar fica gravado.** Quando a sincronização devolve `new_endpoint`, o núcleo guarda o endereço em `endpoint_atual` no `sincronizacao.json` (como o `set_current_sync_url` do Anki), e as próximas aberturas começam por ele. A tela continua mostrando o que o usuário escreveu ("o AnkiWeb", quando vazio).
6. **Servidor próprio só no app do computador.** No PWA, a conexão passa pelo retransmissor, que só fala com `sync*.ankiweb.net`; por isso o campo "Servidor" não aparece lá.

## Estado próprio na tabela `config`: a junção por chave

**O que o Anki faz (lido em `rslib/src/sync/collection/changes.rs` e `storage/config/mod.rs`):** na sincronização normal, a tabela `config` não é juntada por chave. Só o lado com a coleção modificada mais recentemente manda a sua `config`, e manda a tabela inteira. O outro lado apaga a tabela (`delete from config`) e grava a recebida.

**Consequência, medida no 0.4 (`oraculo/chaves_config.py`, conferência 4):** uma mudança de chave feita offline num aparelho se perde se o outro aparelho fizer qualquer mudança depois (até responder um cartão) e sincronizar antes.

**A regra do Ritfer (escopo 17.13), testada na conferência 5:**

1. antes de sincronizar, guardar todas as chaves `ritfer:*` (cada valor tem `mtime`, gravado pelo `config_gravar`);
2. sincronizar;
3. para cada chave guardada, se o valor local tiver `mtime` maior que o que veio do servidor (ou se a chave sumiu), gravar o local de novo;
   se a data da coleção não passou da que o servidor deixou (relógio deste aparelho atrasado, ou tudo no mesmo milésimo), ela vira a do servidor mais 1 ms: a config vai inteira do lado mais novo, e sem isso a segunda sincronização traria a de lá por cima (`juncao_vale_com_o_relogio_do_aparelho_atrasado`);
4. se algo foi regravado, sincronizar outra vez.

Com isso, a mudança feita offline sobreviveu. **Limite:** uma mudança feita num aparelho que nunca mais roda o Ritfer se perde. A junção está no `ritfer-core` (`sync.rs`) e tem teste com o núcleo em Rust (`oraculo/nucleo_teste.py`, parte C).

**Na sincronização completa (desde a rodada 2 da auditoria r11):** "Receber do servidor" troca a coleção inteira, com a tabela `config` de lá. O núcleo guarda as chaves `ritfer:*` antes, roda a mesma junção depois de receber e, se regravou alguma, faz uma sincronização normal para levá-las. "Enviar" não tem como fazer o mesmo: as chaves do servidor não são lidas antes de ele ser substituído, e as de lá se perdem (há o snapshot deste aparelho, não o do servidor). O teste em Rust `sync::testes::juncao_depois_de_receber_mantem_a_chave_local_mais_nova` confere a junção.

## Mídia no navegador

A mídia sincroniza pelo protocolo de mídia do Anki, também no PWA: a sincronização normal pede `sync_media: true`, e o rslib baixa e sobe a mídia em segundo plano, pelo mesmo retransmissor. No PWA, a ordem de gravação no armazenamento do navegador importa. O Kioku registrou que, se o `collection.media.db2` for salvo antes de um arquivo que ele lista e a página fechar no meio, o Anki toma o arquivo por apagado e a próxima sincronização o apaga em todos os aparelhos (issue #10 do Kioku). A regra que o Ritfer adota (inventário, K5) é:

1. gravar as pastas;
2. gravar os arquivos de mídia e as remoções;
3. gravar o banco de mídia;
4. gravar o resto;
5. gravar o SQLite e os seus `-wal`/`-shm` numa mesma transação.

**Como o PWA cumpre essa regra (commit 7eef309):** o IDBFS grava todos os arquivos que mudaram numa transação só do IndexedDB, então a ordem acima vale por inteiro ou não vale: se a página fechar no meio, fica a gravação anterior inteira. O que faltava era a foto ser de um momento só. O `syncfs` do emscripten lia primeiro os arquivos e só depois, de forma assíncrona, a lista do IndexedDB; nesse intervalo o núcleo podia escrever, e o banco e o `-wal` saíam de momentos diferentes (01-C1: revisões sumiam). Agora `wasm.ts` (`syncfsDeUmMomento`) lê primeiro a lista do IndexedDB e depois, na mesma tarefa, a lista dos arquivos e a cópia deles. Enquanto essa tarefa roda, o núcleo não mexe em arquivo nenhum (as chamadas de arquivo da pthread passam pela thread principal), então a foto é como a de uma queda de energia, que o SQLite aguenta. Gravação que falha tenta de novo com uma conexão nova e, se falhar outra vez, aparece numa faixa; leitura inicial que falha não grava nada por cima.

**O que a tela mostra:** em Ajustes, Conta, a linha "Mídia" diz se ela está sincronizando, em dia ou se a última falhou (pedido `estado_midia`, com o detalhe do erro). O rslib entrega o erro da mídia uma vez só, então o núcleo o guarda até a próxima sincronização. A mídia baixada em segundo plano fica na memória até a próxima gravação; quando a linha vê a mídia terminar, o PWA grava.

**As marcas (`_ritfer-<aparelho>.jsonl`):** o Anki só procura mudanças na pasta de mídia quando o mtime **da pasta** muda, e acrescentar linhas a um arquivo não muda. Por isso `marcas_gravar` monta o arquivo novo fora da pasta e o põe lá por renomeação, o que muda o mtime da pasta (01-M4; teste `marcas_mudam_o_mtime_da_pasta_de_midia`).

## Backups

- No app do computador, ficam na pasta de dados do aparelho (`backups/`), até **30**.
- **No PWA, fora da memória (rodada 3, 01-C4).** Tudo o que fica em `/dados` (o IDBFS) vai inteiro para a memória a cada abertura, então os backups não ficam lá. O núcleo grava o `.colpkg` em `/backups`, uma pasta só da memória (`com_pasta_backups`, em `experimentos/wasm/src/main.rs`). Logo depois do pedido que criou o backup (backup manual, antes da completa, antes de restaurar, antes de importar), `wasm.ts` o grava num banco próprio do IndexedDB, `ritfer-backups`, e o apaga da memória. O banco tem dois stores: `lista` (nome, data e tamanho) e `arquivos` (o `.colpkg` como Blob, na mesma transação). A abertura não lê esse banco. A lista lê só `lista`, e o arquivo é lido só para baixar ou restaurar; para restaurar, ele volta a `/backups` só durante a restauração. Os pedidos `backups` e `backup_apagar` são atendidos por `wasm.ts`, sem passar pelo núcleo.
- **Limite no PWA:** os 5 mais novos, até 256 MB somados, aplicados por `wasm.ts` no banco próprio. O mais novo fica sempre, mesmo acima do teto. Continua valendo por causa da cota do navegador, não mais da memória.
- **Migração dos backups antigos:** as versões anteriores guardavam os backups em `/dados/app/backups`, dentro do IDBFS. Antes de carregar o núcleo, `wasm.ts` lê esses arquivos direto do IndexedDB `/dados`, um por vez, grava cada um no banco novo e só depois o apaga do lugar antigo. Assim eles não passam pela memória do núcleo. Se um não couber (cota), ele fica onde estava, aparece na lista, pode ser baixado e restaurado e muda numa próxima abertura: nenhum se perde.
- **Backup que não coube:** se a gravação no banco próprio falhar, o backup continua na memória até fechar o app, aparece na lista e pode ser baixado. "Criar backup agora" avisa.
- A poda nunca apaga o backup que está sendo restaurado (01-A1). Dois backups no mesmo segundo ganham `-2`, `-3` antes do motivo (01-B1).
- Ajustes, Dados e backups mostra o total ocupado e tem "Apagar" em cada backup (pedido `backup_apagar`).
- "Levar para o Anki" não cria backup: o pedido `exportar_anki` grava o `.colpkg` com mídia na pasta temporária (`/tmp` no PWA, fora do IndexedDB), e a casca entrega e apaga o arquivo.
- Restaurar funciona sem coleção aberta (a tela de falha, 09-N1): a coleção que não abre e os `-wal`/`-shm` dela ganham o sufixo `.nao-abriu-<data>` na mesma pasta (`-2`, `-3` se houver outra no mesmo segundo), nada se apaga, e a restaurada abre. Se a importação falhar, os arquivos voltam ao nome de antes.
- **A coleção guardada de lado não fica para sempre:** Ajustes, Dados e backups lista cada uma ("Coleção que não abriu", com data, hora e tamanho). Cada uma tem "Baixar" (no PWA, um `.zip` com o banco e os arquivos do SQLite dela) e "Apagar", que pede confirmação. Os pedidos do núcleo são `guardadas` e `guardada_apagar` (`dados.rs`), e só apagam nomes com `.nao-abriu-`.
- **Na tela de falha**, a lista dos backups vem do mais novo para o mais antigo, com a hora até os segundos, o motivo ("Criado por você", "Antes da sincronização completa", "Antes de restaurar", "Antes de importar") e a marca "mais recente" no primeiro.
- O "Baixar os dados deste aparelho" da tela de falha leva os arquivos do IDBFS (coleção, mídia, ajustes). Os backups ficam fora dele: cada um pode ser restaurado pela própria lista.

## No navegador (plano A)

Os sockets do emscripten viram WebSocket. Um retransmissor na mesma origem (`experimentos/wasm/web/retransmissor.py`, atrás do Caddy em `/__relay/`) repassa os bytes por TCP **só** ao servidor de sincronização. Ele não é um proxy aberto.

## Testes que existem

| Teste | O que confere |
|---|---|
| `oraculo/backup_restauracao.py` | sincronização completa com mídia (16.396 arquivos, SHA-256), backup `.colpkg`, restauração idêntica |
| `oraculo/chaves_config.py` | chaves `ritfer:*` na sincronização completa e na normal, "Verificar banco de dados", conflito sem e com a junção |
| `oraculo/wasm_teste.py` | respostas do navegador chegando ao servidor por sincronização normal |
| `oraculo/nucleo_teste.py` | o núcleo em Rust: completa só com decisão, snapshot antes, junção das chaves, histórico |
| `oraculo/destrutivos.py` | cliente morto no meio da sincronização (a seguinte termina, revlog igual dos dois lados) |
| `cargo test -p ritfer-core` (`tests/rodada2.rs`, `src/sync.rs` e `src/dados.rs`) | backups (30 e restaurar o mais antigo, mesmo segundo, poda com a origem protegida, teto de bytes, apagar, exportar sem criar backup, restaurar sem coleção aberta), marcas que mudam o mtime da pasta, junção depois da completa "receber", endereço novo gravado, filtrado do plano pelo id, `fila` com `ord` e áudio, `reativar` e `desenterrar_baralho`; os nomes e as datas da coleção guardada de lado (`dados::testes`) |
| `ui/tools/regressao.mjs` e os testes do pacote N da rodada 3 (`docs/auditoria-r11/R3-N-nucleo.md`) | no PWA: os backups no banco próprio, a migração dos antigos, restaurar, baixar e apagar, a tela de falha e a coleção guardada de lado |

Falta mudar o fuso: o rslib lê o fuso do sistema operacional, e no Windows não dá para mudar só para um processo. Fica para o CI em Linux (variável `TZ`).
