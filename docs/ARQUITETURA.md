# Arquitetura

Como o Ritfer é montado. Vale para o código em 14/12/2026 (fim da fase 0). Se o código mudar, este documento muda junto.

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
| Navegador e iPhone (PWA, plano A) | `experimentos/wasm/` | fila: `ritfer_enviar(id, json)` e `ritfer_receber(id)`; o núcleo roda numa pthread do emscripten |
| Desenvolvimento da interface | `crates/ritfer-core/examples/servidor_dev.rs` | `POST /ritfer`, só em 127.0.0.1 |
| Oráculo (testes) | `crates/ritfer-oraculo/` | usa a `Ponte` direto |

## A ponte única

`Ponte::chamar(serviço, método, mensagem)` monta a mensagem protobuf, chama `run_service_method` e decodifica a resposta. Os números de serviço e de método saem dos descritores do protobuf da versão fixada (`anki_descriptors.bin`, gravado pelo build do `anki_proto` no caminho de `DESCRIPTORS_BIN`). Não há número fixo no código, como faz o Cardly (`server/src/rpc.rs`).

`Ponte::consultar(sql, args)` faz consultas só de leitura pelo comando de banco público do rslib (`run_db_command_bytes`, como o Amgi). Hoje serve ao histórico do mapa de calor e ao resumo do planejador.

O protobuf do Anki não é API pública e pode mudar entre versões. Por isso a interface nunca o vê: quando o Anki mudar, só `crates/ritfer-core/src/lib.rs` muda.

## O contrato JSON

Todo pedido tem `m` (o método). Toda resposta é um objeto com `ms` (o tempo gasto no núcleo). Um erro vem como `{"erro": "mensagem"}` e nunca derruba o núcleo.

| `m` | Campos | Resposta | No rslib |
|---|---|---|---|
| `abrir` | `caminho` | `dia_do_anki` | `open_collection`, `sched_timing_today` |
| `fechar` | — | `ok` | `close_collection` |
| `baralhos` | — | `atual`, `baralhos[]` (árvore com contagens) | `deck_tree`, `get_current_deck` |
| `escolher_baralho` | `deck_id` | `ok` | `set_current_deck` |
| `fila` | — | `cartao` (id, fila, frente, verso, css, rótulos dos botões) e `contagens` | `get_queued_cards`, `render_existing_card`, `describe_next_states` |
| `responder` | `card_id`, `nota` (1–4), `tempo_ms`, `agora_ms` opcional | `ok` | `get_scheduling_states`, `answer_card` |
| `desfazer` | — | `ok`, `desfeito` | `get_undo_status`, `undo` |
| `historico` | `dias` | revisões e tempo por dia (0 = hoje) | consulta ao `revlog` |
| `resumo` | — | `vencidos`, `dias_sem_estudar`, `media_ms_resposta`, `cartoes` | `search_cards("is:due …")` e consultas ao `revlog` |
| `config_ler` | `chave` (só `ritfer:*`) | `valor` | `get_config_json` |
| `config_gravar` | `chave` (só `ritfer:*`), `valor` | `valor` com `mtime` | `set_config_json_no_undo` |
| `entrar` | `usuario`, `senha`, `endpoint` | `ok` | `sync_login` |
| `estado_sync` | — | `em_dia`, `normal` ou `completa` | `sync_status` |
| `sincronizar` | — | `feita` ou o pedido de sincronização completa | `sync_collection` |

Os rótulos dos botões ("<10 min", "1,8 mês", "1,9 ano") vêm do `describe_next_states` do Anki em pt-BR e são reescritos na forma natural por `rotulo_curto` (há teste).

## Estado próprio do app

Fica na tabela `config` da coleção, em chaves `ritfer:*` (escopo 17.9). Hoje existe `ritfer:plano` (modo, dias, minutos). Cada valor gravado leva `mtime`, para a junção por chave na sincronização (ver [SYNC.md](SYNC.md)).

## Interface

- `ui/src/tokens.css`: cor, tipo (Mona Sans variável), espaço, raio e movimento. O tema escuro segue o sistema.
- `ui/src/telas/Inicio.svelte`: a linha do ritmo (um ano de revisões), o plano de retomada e os baralhos.
- `ui/src/telas/Estudo.svelte`: cartão, compasso da sessão, botões com intervalo e tecla, desfazer e áudio.
- `ui/src/lib/cartao.ts` e `PalcoCartao.svelte`: o cartão no iframe isolado (ver [SEGURANCA.md](SEGURANCA.md)).

## Compilação

| O quê | Comando | Observação |
|---|---|---|
| Núcleo, oráculo e casca | `cargo build -p ritfer-desktop` (na raiz) | Rust 1.99.0; `anki-upstream` e `experimentos` ficam fora do workspace |
| Interface | `npm run build` (em `ui/`) | gera `ui/dist`, embutido pela casca |
| Wasm | ver `docs/fase-0.md`, 0.5 | workspace separado, Rust nightly e emsdk 4.0.7 |

A máquina de desenvolvimento tem 5,9 GB de RAM. Por isso, `jobs = 2` em `.cargo/config.toml` e o perfil `dev` sem dados de depuração.
