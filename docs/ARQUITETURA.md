# Arquitetura

Como o Ritfer é montado. Vale para o código em 24/12/2026 (ramo `nivel-mundial`). Se o código mudar, este documento muda junto.

## Camadas

```
ui/                    interface Svelte 5 + TypeScript (a mesma em todas as cascas)
   │  JSON: {"m": "fila"} → {"cartao": …, "contagens": …}
   ▼
ui/src/lib/nucleo.ts   o único arquivo da interface que fala com o núcleo
   │  transporte: comando Tauri · fila do wasm · POST /ritfer (desenvolvimento)
   ▼
crates/ritfer-core     contrato de aplicação (Nucleo) + ponte única (Ponte)
   │  Backend::run_service_method(serviço, método, bytes protobuf)
   ▼
anki-upstream/rslib    núcleo do Anki, tag 26.11 (3bd4480), sem modificação
```

As cascas só transportam o JSON:

| Casca | Onde | Transporte |
|---|---|---|
| Windows (e Android, na fase 3) | `casca/tauri/` | comando `ritfer(pedido)`, executado fora da thread da janela |
| Navegador e iPhone (PWA) | `experimentos/wasm/` | fila: `ritfer_enviar(id, json)` e `ritfer_receber(id)`; o núcleo roda numa pthread do emscripten |
| Desenvolvimento da interface | `crates/ritfer-core/examples/servidor_dev.rs` | `POST /ritfer`, só em 127.0.0.1 |
| Oráculo (testes) | `crates/ritfer-oraculo/` | usa a `Ponte` direto |

## A ponte única

`Ponte::chamar(serviço, método, mensagem)` monta a mensagem protobuf, chama `run_service_method` e decodifica a resposta. Os números de serviço e de método saem dos descritores do protobuf da versão fixada (`anki_descriptors.bin`, gravado pelo build do `anki_proto` no caminho de `DESCRIPTORS_BIN`). Não há número fixo no código, como faz o Cardly (`server/src/rpc.rs`).

`Ponte::consultar(sql, args)` faz consultas só de leitura pelo comando de banco público do rslib (`run_db_command_bytes`, como o Amgi). Hoje serve ao histórico do mapa de calor e ao resumo do planejador.

O protobuf do Anki não é API pública e pode mudar entre versões. Por isso a interface nunca o vê: quando o Anki mudar, só `crates/ritfer-core/src/lib.rs` muda.

## O contrato JSON

Todo pedido tem `m` (o método). Toda resposta é um objeto com `ms` (o tempo gasto no núcleo). Um erro vem como `{"erro": "mensagem"}` e nunca derruba o núcleo.

A tabela traz os pedidos que contam a história do estudo, da sincronização e do plano. A lista inteira, com os tipos de cada resposta, está em `ui/src/lib/nucleo.ts`; no núcleo, cada assunto tem o seu arquivo (`gestao.rs` os baralhos, `tabela.rs` a busca e as ações em lote, `tipos.rs` os tipos de nota, `importar.rs` e `planilha.rs` a entrada, `prontos.rs` as matérias prontas, `prova.rs` a prova com data, `manutencao.rs` a verificação).

| `m` | Campos | Resposta | No rslib |
|---|---|---|---|
| `estado` | — | `aberta`, `servidor` (endereço e usuário, se houver) | `sched_timing_today` |
| `abrir` | `caminho` (só se a casca permitir; o app usa o método Rust `Nucleo::abrir`) | `dia_do_anki` | `open_collection`, `sched_timing_today` |
| `fechar` | — | `ok` | `close_collection` |
| `baralhos` | — | `atual`, `baralhos[]` (árvore com contagens) | `deck_tree`, `get_current_deck` |
| `escolher_baralho` | `deck_id` | `ok` | `set_current_deck` |
| `fila` | — | `cartao` (id, baralho, fila, frente, verso, css, rótulos dos botões, bandeira, áudio, cronômetro e avanço automático da predefinição) e `contagens` | `get_queued_cards`, `render_existing_card`, `describe_next_states` |
| `responder` | `card_id`, `nota` (1–4), `tempo_ms`, `agora_ms` opcional | `ok` e o `proximo` cartão, para não gastar outra ida | `get_scheduling_states`, `answer_card`, `get_queued_cards` |
| `adiar`, `suspender` | `card_id`, ou `note_id` para a nota inteira | `cartoes` (quantos saíram) | `bury_or_suspend_cards` |
| `desfazer` | — | `ok`, `desfeito` | `get_undo_status`, `undo` |
| `historico` | `dias` | revisões e tempo por dia (0 = hoje) | consulta ao `revlog` |
| `resumo` | — | `vencidos`, `dias_sem_estudar`, `media_ms_resposta`, `cartoes` | `search_cards("is:due …")` e consultas ao `revlog` |
| `config_ler` | `chave` (só `ritfer:*`) | `valor` | `get_config_json` |
| `config_gravar` | `chave` (só `ritfer:*`), `valor` | `valor` com `mtime` | `set_config_json_no_undo` |
| `entrar` | `usuario`, `senha`, `endpoint` | `ok`; grava endereço, usuário e a chave de sessão (nunca a senha) | `sync_login` |
| `sair` | — | esquece o servidor neste aparelho | — |
| `estado_sync` | — | `em_dia`, `normal` ou `completa` | `sync_status` |
| `sincronizar` | — | `feita` (com `subiram`, `desceram` e as chaves reaplicadas pela junção) ou o pedido de sincronização completa | `sync_collection` |
| `sincronizar_completa` | `sentido` (`enviar` ou `receber`) | backup com mídia antes, depois a completa | `export_collection_package`, `full_upload_or_download` |
| `historico_sync` | — | as últimas 50 sincronizações deste aparelho | arquivo local |
| `backup_criar` | — | `nome`, `bytes` (.colpkg com mídia; guarda os 30 mais recentes) | `export_collection_package` |
| `backups` | — | lista de backups | pasta local |
| `backup_restaurar` | `nome` (só nome, nunca caminho) | faz backup da atual e restaura | `import_collection_package` |
| `plano_aplicar` | `cota` | monta ou reconstrói o baralho filtrado "Recuperação" e o torna atual | `get_or_create_filtered_deck`, `add_or_update_filtered_deck`, `set_current_deck` |
| `plano_encerrar` | — | remove o "Recuperação" (os cartões voltam) | `remove_decks` |
| `saude` | — | uso do "Difícil" e se a revisão seguinte passa, com `aviso` | consulta ao `revlog` |

A importação de um `.colpkg` na primeira abertura não está no contrato JSON: a casca Tauri abre a janela de arquivo no lado Rust (`importar_colecao`) e chama `Nucleo::importar_colpkg_em`. Assim a interface nunca passa caminho de arquivo.

O núcleo tem uma pasta de dados por aparelho (`Nucleo::com_pasta_dados`): `backups/`, `historico-sync.jsonl` e `sincronizacao.json` (login sem senha).

Os rótulos dos botões ("<10 min", "1,8 mês", "1,9 ano") vêm do `describe_next_states` do Anki em pt-BR e são reescritos na forma natural por `rotulo_curto` (há teste).

## Estado próprio do app

Fica na tabela `config` da coleção, em chaves `ritfer:*` (escopo 17.9). As principais: `ritfer:plano` (o plano do atraso), `ritfer:recuperacao` (o id do filtrado dele), `ritfer:provas` (as datas de prova) e `ritfer:linguas` (a língua de cada baralho, quando a pessoa disse). Cada valor gravado leva `mtime`, para a junção por chave na sincronização (ver [SYNC.md](SYNC.md)).

A prática das línguas (respostas dos exercícios, palavras guardadas, erros, lições) não cabe no formato do Anki: fica no aparelho, em bancos IndexedDB, `ritfer-pratica` para o inglês e `ritfer-pratica-<língua>` para as outras (`ui/src/lib/pratica/armazem.ts`). O backup do app leva esses bancos junto.

## Línguas e acervo

- **Um pacote por língua**, em `ui/public/pacotes/<língua>/`: um `manifesto.json` e partes que só baixam quando a pessoa escolhe a língua. O formato está em [pacote-de-lingua.md](pacote-de-lingua.md). `ui/src/lib/lingua/conteudo.ts` abre o pacote; `ui/src/lib/lingua/exercicios/` tem os exercícios próprios de cada língua.
- **Quem monta** os pacotes são os programas de `conteudo/ferramentas/`, a partir de `conteudo/<língua>/`; `prova.mjs` confere o resultado. O áudio é gerado no GitHub Actions (`audio.yml`) e conferido por reconhecimento de fala.
- **Matérias prontas**, em `ui/public/baralhos/`, geradas por `conteudo/materias/*/fazer.*` (ver [baralhos-prontos.md](baralhos-prontos.md)). `crates/ritfer-core/src/prontos.rs` as põe na coleção.
- A tela "Fontes e licenças" sai dos manifestos, e `conferir-licencas.mjs` barra item sem origem.

## Interface

Três áreas: Hoje, Matérias e Progresso. Buscar, criar e Ajustes estão em toda tela. No computador, uma lateral toma o lugar da barra de baixo e as matérias aparecem nela.

- `ui/src/App.svelte`: a navegação, os atalhos e o que pode ficar por cima de qualquer tela.
- `ui/src/telas/`: `Inicio` (Hoje), `Estudo`, `Baralhos` (Matérias, com a tabela e o cartão ao lado), `Ingles` (a página de qualquer língua: Trilha, Ler, Praticar, Cartões), `Ler`, `Relatorios` (Progresso), `Escuta`, `Dados` (Ajustes), `Ajuda` e `BoasVindas`.
- `ui/src/tokens.css` (cor, tipo, espaço e movimento, paleta Ameixa), `controles.css` (as peças comuns, `.v-*`) e `ajustes.css`. A letra é a Mona Sans variável; o japonês usa a do sistema.
- `ui/src/lib/cartao.ts`, `FaceCartao.svelte` e `PalcoCartao.svelte`: cada lado do cartão num iframe isolado (ver [SEGURANCA.md](SEGURANCA.md)). O verso só vira depois de desenhado. A letra do Ritfer entra só no cartão com o visual de fábrica do Anki.
- `ui/src/lib/pratica/Mesa.svelte`: o cartão em que acontecem todos os exercícios e a lição.
- `ui/src/lib/voo.ts` e `movimento.svelte.ts`: o cartão que passa de uma tela para outra e as durações; quem pede menos movimento vê a tela trocar direto.
- `ui/src/lib/mudancas.ts`: diz quais pedidos mudam a coleção, para o Hoje e o Progresso guardarem a última conta.

## Testes

`.github/workflows/testes.yml` roda a bateria no GitHub a cada envio, no Chromium e no WebKit, e abre o app no simulador do iPhone. Os programas são os mesmos daqui: `ui/tools/verificar-visual.mjs` (alvos, contraste, texto que vaza ou se sobrepõe, nas larguras de 320 a 2560 px e nos dois temas), `ui/tools/regressao-*.mjs` (o uso de cada parte), os `*.teste.mjs` ao lado do código e `cargo test` no núcleo. O oráculo compara respostas e agendamento com o Anki.

## Compilação

| O quê | Comando | Observação |
|---|---|---|
| Núcleo, oráculo e casca | `cargo build -p ritfer-desktop` (na raiz) | Rust 1.99.0; `anki-upstream` e `experimentos` ficam fora do workspace |
| Interface | `npm run build` (em `ui/`) | gera `ui/dist` |
| App do Windows | `node casca/tauri/montar.mjs`, `cargo build --release -p ritfer-desktop --features custom-protocol` e `node casca/tauri/montar.mjs --acervo target/release/acervo` | a interface vai dentro do programa (`casca/tauri/app`); os pacotes das línguas e os baralhos prontos, mais de 400 MB, ficam na pasta `acervo` ao lado dele e saem pelo protocolo `acervo` |
| Wasm | ver `docs/fase-0.md`, 0.5 | workspace separado, Rust nightly e emsdk 4.0.7 |

A máquina de desenvolvimento tem 5,9 GB de RAM. Por isso, `jobs = 2` em `.cargo/config.toml` e o perfil `dev` sem dados de depuração.
