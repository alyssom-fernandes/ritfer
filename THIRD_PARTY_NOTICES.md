# Avisos de terceiros

O Ritfer é distribuído sob a GNU AGPL-3.0-or-later (arquivo `LICENSE`). Ele usa e adapta código de outros projetos, listados abaixo com a licença e o que foi usado. O detalhe por trecho, com commit e destino, está em [`docs/inventario-reaproveitamento.md`](docs/inventario-reaproveitamento.md).

Ritfer não é afiliado, endossado nem patrocinado pela Ankitects Pty Ltd, pela Anki Software, LLC ou pelos desenvolvedores do Anki, do AnkiDroid ou do AnkiMobile. "Anki" é marca dos seus donos.

## Anki

- Projeto: https://github.com/ankitects/anki, tag 26.11 (commit `3bd448040c3d`), no submódulo `anki-upstream/`, sem modificação.
- Licença: GNU AGPL-3.0-or-later, com partes de colaboradores sob BSD-3-Clause (ver `anki-upstream/CONTRIBUTORS`) e as exceções listadas em `anki-upstream/LICENSE`.
- Copyright: Ankitects Pty Ltd e colaboradores.
- Uso: o núcleo (rslib) é compilado junto com o Ritfer. As traduções do Anki (submódulos `ftl/`) geram os rótulos em pt-BR.

## Kioku

- Projeto: https://github.com/krmanik/kioku, commit `04607797cd04`.
- Licença: GNU AGPL-3.0-or-later.
- Autor: Mani (krmanik).
- Uso: patches de dependências para o emscripten (`experimentos/wasm/patches/`). Os de ring e reqwest foram copiados; os de mio, tokio e socket2 foram adaptados (ver o README da pasta). Também a receita de compilação para `wasm32-unknown-emscripten` (opções de compilação e de link) e as ideias de persistência no navegador (ver `docs/SYNC.md`).

## Cardly

- Projeto: https://github.com/cardly-anki/cardly, commit `d91cbf4c5e7b`.
- Licença: GNU AGPL-3.0-or-later.
- Copyright: The Cardly Contributors.
- Uso: o padrão de montar a tabela de serviços e métodos a partir dos descritores do protobuf (`server/src/rpc.rs`), adaptado em `crates/ritfer-core/src/lib.rs`, e a montagem do HTML do cartão a partir dos nós renderizados (`web/src/lib/renderCard.ts`).

## Amgi

- Projeto: https://github.com/antigluten/amgi, commit `32a4150bc0c0`.
- Licença: GNU AGPL-3.0 (sem "or later").
- Copyright: Vladimir Gusev (antigluten).
- Uso: só como referência de desenho (a ponte por poucas funções, um serviço próprio em JSON ao lado dos do Anki, consultas pelo comando de banco do rslib). Nenhum código do Amgi foi copiado; por isso nada no Ritfer fica preso à AGPL-3.0 sem "or later".

## Loci

- Projeto: https://github.com/ZahakJ/loci-rs, commit `65a54fbc6988`.
- Licença: MIT. Copyright (c) 2026 ZahakJ.
- Uso: nenhum código copiado ainda. Os pacotes de teste quebrados (`fixtures/broken-*.apkg`) estão previstos para os testes de baralhos hostis.

## Fonte

- Mona Sans, via `@fontsource-variable/mona-sans` 5.3.1.
- Licença: SIL Open Font License 1.1.
- Copyright 2022 The Mona Sans Project Authors (https://github.com/github/mona-sans), com o nome de fonte reservado "Mona".

## Bibliotecas JavaScript (interface)

| Pacote | Licença |
|---|---|
| mathjax-full | Apache-2.0 |
| pdfjs-dist | Apache-2.0 |
| tesseract.js | Apache-2.0 |
| @tesseract.js-data/por | MIT |
| svelte | MIT |
| vite | MIT |
| @sveltejs/vite-plugin-svelte | MIT |
| @tauri-apps/api, @tauri-apps/cli | Apache-2.0 ou MIT |
| svelte-check, typescript | MIT, Apache-2.0 |

## Bibliotecas Rust

As do núcleo vêm do `Cargo.lock` do Anki 26.11. As da casca (Tauri 2 e dependências) estão no `Cargo.lock` da raiz. Licenças comuns: MIT, Apache-2.0, BSD e ISC. A lista completa, gerada por ferramenta a partir do `Cargo.lock`, entra antes da primeira distribuição.

## Ferramentas de compilação (não distribuídas junto)

- Rust: MIT ou Apache-2.0.
- emscripten: MIT e University of Illinois/NCSA.
- protoc (Protocol Buffers): BSD-3-Clause.
- Caddy: Apache-2.0.
