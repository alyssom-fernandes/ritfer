# Inventário de reaproveitamento (fase 0.1)

Lido em 14/12/2026 direto no código, a partir de clones rasos. **Nenhum app foi instalado nem executado.**
Nada foi copiado para o Ritfer ainda. Cada linha diz o que será reaproveitado, de onde vem e para onde vai.
Quando um trecho for copiado de fato, ele ganha:

- um comentário no arquivo de destino com projeto, commit e caminho de origem;
- uma entrada no `THIRD_PARTY_NOTICES.md`.

## Projetos e commits lidos

| Projeto | Commit lido (data do commit) | Licença | Copyright | Anki que ele usa |
|---|---|---|---|---|
| [ankitects/anki](https://github.com/ankitects/anki) | `3bd448040c3d` = tag **26.11** (submódulo `anki-upstream/` deste repositório) | AGPL-3.0-or-later; partes BSD-3 de colaboradores; exceções listadas no `LICENSE` (MathJax Apache-2, jQuery MIT, protobuf.js BSD-3 etc.) | Ankitects Pty Ltd e colaboradores | — |
| [krmanik/kioku](https://github.com/krmanik/kioku) | `04607797cd04` (13/12/2026) | AGPL-3.0-or-later (`LICENSE` + README, seção "License") | Sem linha de copyright no repositório; autor dos commits: Mani (krmanik) | Tag 26.11 (`shared/versions.env`: `ANKI_TAG=26.11`), **com patch** |
| [antigluten/amgi](https://github.com/antigluten/amgi) | `32a4150bc0c0` (14/12/2026) | **AGPL-3.0, sem "or later"** (README) | © 2026 Vladimir Gusev (antigluten); tem CLA que dá ao mantenedor direito de relicenciar contribuições | Submódulo em `e64c6b1` = **tag 26.05** |
| [cardly-anki/cardly](https://github.com/cardly-anki/cardly) | `d91cbf4c5e7b` (26/11/2026) | AGPL-3.0-or-later (`NOTICE`, cabeçalho dos `.rs`) | © 2026 The Cardly Contributors (`NOTICE`) | Submódulo em `030265096e98`: commit do ramo principal de 18/11/2026, **não é tag estável** (7 commits atrás da 26.11), embora o README cite 26.09.4 |
| [ZahakJ/loci-rs](https://github.com/ZahakJ/loci-rs) | `65a54fbc6988` (13/12/2026) | MIT | © 2026 ZahakJ | Não usa o rslib (motor próprio) |

## Trechos

Legenda do campo **Uso**: **copiar** = trazer o código com poucas mudanças; **adaptar** = reescrever partindo do código deles; **referência** = só ler, nada é copiado.

### Amgi (AGPL-3.0 sem "or later")

| # | Trecho | Arquivo (commit `32a4150`) | Uso | Mudança no Ritfer | Destino |
|---|---|---|---|---|---|
| A1 | Ponte C de 4 funções: `anki_open_backend`, `anki_run_method`, `anki_free_response`, `anki_close_backend` | `anki-bridge-rs/src/lib.rs` (146 linhas), `anki-bridge-rs/include/anki_bridge.h` | adaptar | O Ritfer não precisa de C ABI no Windows nem no wasm (Tauri chama Rust direto). Fica a forma: `init_backend` → `run_service_method(serviço, método, bytes)` → `Ok`/`Err(BackendError)`, com código 0/1. Sem `Box` em `i64`: o `Backend` mora num estado do Tauri ou numa global do wasm | `crates/ritfer-core/src/bridge.rs` (`run_method`) |
| A2 | Despachante que intercepta um serviço próprio antes do rslib (serviço 200, JSON, `aux::dispatch`) | `anki-bridge-rs/src/aux.rs` (211 linhas) | adaptar | É exatamente a decisão 4 da seção 16 do escopo. Trocar o número fixo 200 por uma faixa reservada documentada, conferida no teste contra o maior serviço do Anki da tag fixada; erro no mesmo formato `BackendError` | `crates/ritfer-core/src/flash_service.rs` (`FlashService`) |
| A3 | Uso de `Backend::run_db_command_bytes` e `text::strip_html_preserving_media_filenames` como API pública (sem fork) | `anki-bridge-rs/src/aux.rs` | referência | Confirma que dá para fazer recursos novos só com a superfície pública do rslib | Regra no `docs/ARQUITETURA.md` (a escrever) |
| A4 | Perfil de release para tamanho (`opt-level = "s"`, `lto`, `codegen-units = 1`, `panic = "abort"`) e o aviso de `strip` no iOS | `anki-bridge-rs/Cargo.toml` | referência | iOS nativo está fora do escopo; o perfil `s` interessa ao wasm (ver K2) | Experimento 0.5 |
| A5 | Leitor de EPUB com dicionário compatível com Yomitan | `AmgiReader/` (Swift, 24 arquivos) | referência | Código Swift não serve à interface Svelte. Ler o formato dos dicionários e o fluxo; os dados de dicionário têm licença própria (escopo 17.12) | Fase P2 (dicionário) |
| A6 | Documentação da ponte e dos fluxos | `Documentation/RUST_BRIDGE.md`, `DATA_FLOWS.md`, `ARCHITECTURE.md` | referência | — | `docs/ARQUITETURA.md` (a escrever) |

**Atenção de licença:** o Amgi é AGPL-3.0 **sem** "or later". Código copiado dele continua só na 3.0. Como o Ritfer é AGPL-3.0-or-later, o arquivo que receber código do Amgi precisa dizer "AGPL-3.0-only" no cabeçalho. Para evitar isso, A1 e A2 entram como **adaptação escrita do zero** a partir do padrão, que é curto e quase todo ditado pela API do rslib.

### Cardly (AGPL-3.0-or-later)

| # | Trecho | Arquivo (commit `d91cbf4`) | Uso | Mudança no Ritfer | Destino |
|---|---|---|---|---|---|
| C1 | Tabela de métodos gerada dos descritores (`RpcRegistry::build`, com `anki_proto_gen::get_services` sobre `anki_descriptors.bin`), pulando o `BackendAnkidroidService` | `server/src/rpc.rs` linhas 46 e 95–136 | copiar | Nome em camelCase → (serviço, método). No Ritfer serve à camada de compatibilidade (telas do Anki em iframe) e ao plano B | `crates/ritfer-core/src/registry.rs` |
| C2 | Execução do rslib em thread separada (`spawn_blocking`) e conversão do `BackendError` | `server/src/rpc.rs` linhas 161–198 | copiar | Só para o servidor do plano B e para o Tauri (comando assíncrono) | `crates/ritfer-core/src/bridge.rs` |
| C3 | Lista de métodos liberados para o iframe do cartão (`REVIEWER_WHITELIST`) e de métodos bloqueados por aceitarem caminho de arquivo (`BLOCKED_DIRECT_METHODS`) | `server/src/rpc.rs` linhas 71–92 | copiar | Ponto de partida das regras da seção 17.10. **No Ritfer o iframe do cartão não fala com a ponte**; a lista liberada vale só para as telas oficiais | `crates/ritfer-core/src/compat.rs` + teste |
| C4 | Interceptador do `FrontendService` e do `bridgeCommand` para as telas `ts/` do Anki em iframe | `web/src/lib/bridge.ts` (407 linhas; `installUpstreamBridge` na linha 115) | adaptar | O Cardly acessa `iframe.contentDocument` (mesma origem, sem `sandbox`). No Ritfer: `postMessage` com origem conferida e lista de métodos (17.4 e 17.10) | `ui/src/lib/compat/` (fase 0.7) |
| C5 | Componente do iframe das telas oficiais com tema claro/escuro | `web/src/components/UpstreamFrame.svelte` (75 linhas, Svelte 5) | adaptar | Mesma ressalva do C4: o tema vai por mensagem, não por acesso ao DOM | `ui/src/lib/compat/UpstreamFrame.svelte` |
| C6 | Montagem do HTML do cartão a partir de `RenderedTemplateNode[]` (`nodesToHtml`) e documento `srcdoc` do cartão | `web/src/lib/renderCard.ts` (69 linhas) | adaptar | O `onclick` inline do botão de som não passa na CSP do iframe do cartão (seção 8). Trocar por mensagem ao app | `ui/src/lib/card/render.ts` |
| C7 | Servidor de sincronização embutido: `impl SyncProtocol` e `impl MediaSyncProtocol` sobre `anki::sync::*` | `server/src/sync_server.rs` (389 linhas) | referência | Só no plano B (processo único, escopo 17.3). Confirmado: **não há snapshot automático antes de sincronizar** no servidor; o backup é manual (`files.rs`, `create_backup_handler`, linha 504) | Plano B, se o 0.5 falhar |
| C8 | Backup pelo `createBackup` do rslib, listagem, poda (`prune_old_backups`, mantém 50) e restauração | `server/src/files.rs` linhas 421–636 | adaptar | Somar a mídia (o backup do rslib não leva mídia) e ligar ao snapshot antes da sincronização completa | `crates/ritfer-core/src/backup.rs` |
| C9 | Mapa de calor e sequência (plugin) | `plugins/review-heatmap/index.js`, `manifest.json` | referência | O plugin depende do sistema de plugins do Cardly. Reescrever como componente Svelte, sem punição na sequência (escopo 6) | `ui/src/lib/stats/Heatmap.svelte` |
| C10 | Processo para atualizar o Anki | `docs/UPGRADING_ANKI.md` (68 linhas) | adaptar | Somar o oráculo como portão (escopo 17.13) | `docs/ATUALIZAR-ANKI.md` |
| C11 | Workflow que avisa de versão nova do Anki | `.github/workflows/check-anki-release.yml` (67 linhas) | copiar | Abrir issue em vez de PR; o CI só entra quando houver repositório no GitHub | `.github/workflows/` |
| C12 | Caddy com TLS automático e cabeçalhos de segurança | `deploy/Caddyfile` (23 linhas) | adaptar | Somar COOP/COEP (escopo 16, decisão 9), o sync ouvindo só em `localhost` e a origem separada da mídia | `deploy/Caddyfile` |
| C13 | Script de VM na Oracle | `scripts/setup-oracle-vm.sh` (296 linhas) | referência | Decisão 9: VPS pequena como padrão, Oracle opcional | — |
| C14 | Aviso de licença e de marca (`NOTICE`) | `NOTICE` | adaptar | Modelo para o `NOTICE` e o `THIRD_PARTY_NOTICES.md` do Ritfer, incluindo o aviso de que não é afiliado ao Anki | `NOTICE`, `THIRD_PARTY_NOTICES.md` |

### Kioku (AGPL-3.0-or-later)

| # | Trecho | Arquivo (commit `0460779`) | Uso | Mudança no Ritfer | Destino |
|---|---|---|---|---|---|
| K1 | Receita Rust → `wasm32-unknown-emscripten`: nightly com `-Zbuild-std=std,panic_abort`, `RUSTFLAGS` com `+atomics,+bulk-memory,+mutable-globals`, `--cfg tokio_unstable`, `--cfg mio_unsupported_force_poll_poll`, `--cfg mio_unsupported_force_waker_pipe`, `panic=abort` | `web/tools/build_rust.sh` | adaptar | O Kioku compila o `rsbridge` (a ponte Python do Anki) como `staticlib`. O Ritfer compila o **nosso crate** (rslib + camada própria), sem Python nem Qt | `tools/build-wasm.sh` (experimento 0.5) |
| K2 | `opt-level = "s"` no release do wasm. Motivo registrado por eles: em `opt-level 3` o despacho do backend virou uma função wasm de 1,4 MB, e o Safari do iPhone encerrou a aba ao otimizá-la; em `s`, 830 KB | `web/tools/build_rust.sh`, comentário inicial | copiar (a configuração) | — | Perfil de release do wasm |
| K3 | Patches de 5 dependências para o emscripten: mio 1.0.4, tokio 1.47.1, socket2 0.6.0, reqwest 0.12.23, ring 0.17.14 (aplicados em cópias, via `--config patch.crates-io...`) | `web/patches/*.patch` (743 linhas no total) | copiar e adaptar | **Feito no 0.5:** ring e reqwest copiados sem mudança; mio, tokio e socket2 adaptados às versões do `Cargo.lock` da 26.11 (a 26.11 exige tokio ^1.51.6, e o tokio 1.54 passou a proibir `net` e `signal` no emscripten). O patch do PyQt6 não interessa | `experimentos/wasm/patches/` (ver o README de lá) |
| K4 | **Patch no próprio Anki** (`rsbridge` e `rslib/src/sync/http_server/`) | `shared/patches/anki-syncserver.patch` (226 linhas) | referência | O Ritfer **não modifica o rslib** (escopo 3.1). Se o 0.5 só funcionar com algo assim, é critério de abandono do plano A | — |
| K5 | Persistência no IndexedDB por lotes, com **ordem de gravação** que protege a mídia: pastas, depois arquivos de mídia, depois o `collection.media.db2`, depois o resto; SQLite e `-wal`/`-shm` na mesma transação; se a carga falhar, nada é salvo. Motivo: o banco de mídia salvo antes do arquivo faz o Anki tratá-lo como apagado e a próxima sincronização apagá-lo em todo lugar (issue #10 deles) | `web/shell/storage.js` (257 linhas) | adaptar | Escrito para o MEMFS do Qt/Python. A regra de ordem vale para qualquer armazenamento do Ritfer no navegador (IndexedDB ou OPFS) | `ui/src/lib/storage/` (0.5) e `docs/SYNC.md` |
| K6 | Service worker que serve as telas do Anki sem socket e lida com COEP no WebKit | `web/shell/sw.js` (75 linhas) | referência | É ponte de iframe com COEP, não service worker de PWA offline (o escopo já registra) | 0.5 e 0.7 |
| K7 | Regras para carregar patches entre versões (código novo em arquivos novos, mudança só por linhas âncora) e o relatório de deriva a cada versão | `shared/patches/README.md` | referência | O Ritfer não aplica patch no Anki; a regra serve aos patches de dependências (K3) | `docs/ATUALIZAR-ANKI.md` |

### Loci (MIT)

| # | Trecho | Arquivo (commit `65a54fb`) | Uso | Mudança no Ritfer | Destino |
|---|---|---|---|---|---|
| L1 | Pacotes quebrados para teste: zip inválido, sem coleção, não-SQLite, versão nova demais, truncado | `fixtures/broken-*.apkg` (5 arquivos, até 900 KB) | copiar | Entram no conjunto de "baralhos hostis" do CI (escopo 17.13). MIT: manter o aviso de copyright | `tests/fixtures/hostis/` |
| L2 | Coleção de exemplo em três layouts (`palace-latest.apkg`, `palace-legacy1/2.apkg`, `palace.colpkg`) com o resultado esperado (`palace.expected.json`) | `fixtures/` | copiar | Conferir a origem do conteúdo do baralho antes de copiar | `tests/fixtures/` |
| L3 | Garantias de dados (transação por mudança, verificação de integridade ao abrir, backups automáticos) e o que fazer quando algo dá errado | `docs/DATA-SAFETY.md` | referência | Motor próprio; as ideias entram no `docs/SYNC.md` e no `docs/SEGURANCA.md` | Documentos da fase 1 |
| L4 | Notas sobre o formato do Anki e o FSRS | `research/anki-format.md`, `research/fsrs-spec.md` | referência | O Ritfer usa o rslib, então isso só ajuda a ler o banco nos testes | Testes do oráculo |

## O que mudou em relação ao escopo (seção 15.2)

- **Cardly:** o submódulo do Anki está num commit do ramo principal (`0302650`, 18/11/2026), não numa tag estável, ao contrário do que o próprio `UPGRADING_ANKI.md` deles recomenda. O README fala em 26.09.4.
- **Amgi:** usa a tag 26.05, não a 26.11. O código da ponte depende pouco da versão, mas os números de serviço mudam entre versões (escopo 3.1).
- **Cardly, iframe:** o `UpstreamFrame.svelte` e o `bridge.ts` acessam o documento do iframe diretamente (mesma origem, sem `sandbox`). O Ritfer não pode copiar isso como está: as telas oficiais vão por `postMessage` com origem conferida (17.10).
- **Kioku:** confirma os 5 patches de dependências e o patch próprio no Anki. Acrescenta dois aprendizados que não estavam no escopo: o motivo do `opt-level "s"` (K2) e a ordem de gravação da mídia no navegador (K5).
- **Loci:** além de referência de leitura, os pacotes quebrados (L1) servem aos testes de baralhos hostis.
