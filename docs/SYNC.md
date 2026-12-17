# Sincronização

O que o Ritfer faz na sincronização, o que vem do Anki e o que ainda falta. Os números e comportamentos citados foram medidos nos experimentos da fase 0 ([fase-0.md](fase-0.md)) ou lidos no código do rslib 26.11.

## O que vem do Anki

- O protocolo é o do próprio Anki, pelo rslib: `sync_login`, `sync_status` e `sync_collection`. O servidor é o oficial (`anki-sync-server`, ou `python -m anki.syncserver`).
- A sincronização normal junta as revisões pelo núcleo do Anki. No 0.5, 20 respostas feitas no navegador chegaram ao servidor com os mesmos cartões e notas.
- Quando os dois lados divergem demais (ou depois de restaurar um backup), o servidor pede uma **sincronização completa**: um lado substitui o outro inteiro. No 0.3, restaurar um `.colpkg` levou a esse pedido.

## Regras do Ritfer

1. **Sincronização completa sem perda.** O contrato devolve `pede_completa`, `pede_enviar_tudo` ou `pede_receber_tudo`, e a completa tem pedido próprio (`sincronizar_completa`). Quando um lado está vazio (`pede_enviar_tudo`: servidor vazio; `pede_receber_tudo`: aparelho vazio), a interface faz a completa no único sentido possível, sem perguntar. Com os dois lados com dados (`pede_completa`), ela nunca acontece sozinha: Ajustes, Conta mostra os dois lados e pede a escolha.
2. **Snapshot antes de qualquer sincronização completa.** O backup do rslib (`create_backup`) não leva mídia, então o snapshot do Ritfer é um `.colpkg` com mídia, na pasta de backups do aparelho.
3. **O histórico das sincronizações é por aparelho**: hora, tipo, resultado, revisões que subiram e desceram, chaves reaplicadas pela junção e o backup ligado. Fica em `historico-sync.jsonl`; a tela Dados mostra as 8 últimas.
4. **Versões desencontradas:** se o servidor ou outro aparelho estiver noutra versão de esquema ou em outro `SYNC_VERSION_MAX`, o app avisa e não sincroniza, em vez de forçar uma completa (escopo 17.12).

## Estado próprio na tabela `config`: a junção por chave

**O que o Anki faz (lido em `rslib/src/sync/collection/changes.rs` e `storage/config/mod.rs`):** na sincronização normal, a tabela `config` não é juntada por chave. Só o lado com a coleção modificada mais recentemente manda a sua `config`, e manda a tabela inteira. O outro lado apaga a tabela (`delete from config`) e grava a recebida.

**Consequência, medida no 0.4 (`oraculo/chaves_config.py`, conferência 4):** uma mudança de chave feita offline num aparelho se perde se o outro aparelho fizer qualquer mudança depois (até responder um cartão) e sincronizar antes.

**A regra do Ritfer (escopo 17.13), testada na conferência 5:**

1. antes de sincronizar, guardar todas as chaves `ritfer:*` (cada valor tem `mtime`, gravado pelo `config_gravar`);
2. sincronizar;
3. para cada chave guardada, se o valor local tiver `mtime` maior que o que veio do servidor (ou se a chave sumiu), gravar o local de novo;
4. se algo foi regravado, sincronizar outra vez.

Com isso, a mudança feita offline sobreviveu. **Limite:** uma mudança feita num aparelho que nunca mais roda o Ritfer se perde. A junção está no `ritfer-core` (`sync.rs`) e tem teste com o núcleo em Rust (`oraculo/nucleo_teste.py`, parte C).

## Mídia no navegador

A mídia sincroniza pelo protocolo de mídia do Anki. No PWA, a ordem de gravação no armazenamento do navegador importa. O Kioku registrou que, se o `collection.media.db2` for salvo antes de um arquivo que ele lista e a página fechar no meio, o Anki toma o arquivo por apagado e a próxima sincronização o apaga em todos os aparelhos (issue #10 do Kioku). A regra que o Ritfer adota (inventário, K5) é:

1. gravar as pastas;
2. gravar os arquivos de mídia e as remoções;
3. gravar o banco de mídia;
4. gravar o resto;
5. gravar o SQLite e os seus `-wal`/`-shm` numa mesma transação.

*O teste 0.5 ainda não sincroniza mídia no navegador.*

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

Falta mudar o fuso: o rslib lê o fuso do sistema operacional, e no Windows não dá para mudar só para um processo. Fica para o CI em Linux (variável `TZ`).
