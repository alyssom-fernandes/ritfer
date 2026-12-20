# Patches de dependências para o emscripten

Os patches partem do Kioku ([krmanik/kioku](https://github.com/krmanik/kioku), commit `04607797cd04`, pasta `web/patches/`), licença AGPL-3.0-or-later (inventário, item K3).

| Arquivo | Origem | O que faz |
|---|---|---|
| `ring-0.17.14.patch` | copiado do Kioku sem mudança | `getrandom` no emscripten |
| `reqwest-0.12.23.patch` | copiado do Kioku sem mudança | o emscripten usa o cliente nativo (hyper sobre sockets), não o `fetch` do wasm |
| `mio-1.2.4.patch` | **adaptado** do `mio-1.0.4.patch` do Kioku | põe o emscripten nas listas de sistemas que usam `poll`, `pipe` e socket não bloqueante; tira o `compile_error!` do wasm |
| `tokio-1.54.1.patch` | **adaptado** do `tokio-1.47.1.patch` do Kioku | `io-util` no padrão; driver de sinal com `pipe` (o emscripten não tem `socketpair`); `ucred` sem processo; e, por causa da 1.54, **libera `net` e `signal` no emscripten**, que essa versão passou a proibir com `compile_error!` e com exclusões nas macros `cfg_signal*` |
| `socket2-0.6.5.patch` | **adaptado** do `socket2-0.6.0.patch` do Kioku | `IovLen = c_int` no emscripten |

**Por que adaptar:** o Anki 26.11 exige tokio `^1.51.6`. Por isso as versões do Kioku (tokio 1.47.1, mio 1.0.4, socket2 0.6.0) não entram, e os patches foram levados às versões que o `Cargo.lock` da 26.11 trava. O reqwest fica na 0.12.23 do Kioku, que o Anki aceita.

`tools/preparar_dependencias.sh` baixa as versões do crates.io, confere o hash com o índice oficial e aplica os patches. **O rslib do Anki não é modificado.**

## Traduções do Anki só em pt-BR e inglês (rodada 3 da auditoria r11, 02-M1)

O `gather.rs` do `anki_i18n` junta as traduções de todas as ~70 línguas de `../../ftl` (um caminho fixo a partir do crate) e as põe no binário. No wasm, isso eram 18 MB de dados, e o app só usa o pt-BR, com o inglês por trás.

- `tools/preparar_i18n.sh` copia o crate `anki-upstream/rslib/i18n` para `dependencias/anki/rslib/i18n` e, ao lado, uma pasta `dependencias/anki/ftl` podada: os modelos em inglês (`core` e `qt`) e só `pt-BR` em `core-repo` e `qt-repo`. O código do Anki vai sem mudança: o mesmo `gather.rs` só acha o que está na pasta.
- `anki_i18n.Cargo.toml` substitui o `Cargo.toml` da cópia, que herdava versões do workspace do Anki. As versões e as features são as de `anki-upstream/Cargo.toml`, e o `Cargo.lock` não muda.
- O `[patch."file:///C:/dev/ritfer/anki-upstream/rslib/i18n"]` do `Cargo.toml` põe a cópia no lugar do original, só no build do wasm. O app do computador continua com todas as línguas.
- Ao atualizar o `anki-upstream`, rode `bash tools/preparar_i18n.sh` de novo (e confira as versões em `anki_i18n.Cargo.toml`).
