# Rodada 3, pacote I: importar .apkg e CSV (20/12/2026)

## 1. O que fiz (06-4)

- **Núcleo, `crates/ritfer-core/src/importar.rs` (novo)**, com cinco pedidos na tabela de `lib.rs` (só acrescentados, num bloco meu):
  - `importar_parte {nome, inicio, dados(base64)}`: o arquivo chega em partes pelo próprio contrato JSON e vai para a pasta temporária do sistema (`/tmp` no WebAssembly, fora do IndexedDB), como `ritfer-importar-<nome>`. Só o nome do arquivo é usado (os outros caracteres viram `_`), só `.apkg/.csv/.tsv/.txt`, até 1 GB, partes fora de ordem são recusadas. Temporários largados há mais de um dia são apagados.
  - `importar_apkg {nome, agendamento?}`: `import_anki_package` do rslib com as opções da coleção (`get_import_anki_package_presets`); a tela só troca "trazer o histórico de estudo" (desligado por padrão). Junta à coleção, não troca.
  - `csv_metadados {nome, delimitador?, tipo_id?, baralho_id?, html?}`: `get_csv_metadata` (separador, colunas, as 5 linhas de prévia do Anki, o mapeamento sugerido) e, junto, os tipos de nota com os campos e os baralhos.
  - `importar_csv {...}`: relê os metadados e põe por cima as escolhas da tela (tipo de nota ou coluna do tipo, coluna de cada campo, baralho existente, novo ou da coluna, coluna de etiquetas, etiquetas em todas, o que fazer com as que já existem) e chama `import_csv`.
  - `importar_descartar {nome}`: apaga o temporário.
  - Antes de importar, `criar_backup("antes-de-importar")`. **Se o backup falhar, nada é importado.** O resumo traz notas novas, atualizadas e ignoradas (com o motivo: iguais ou mais novas, conflito, mesmo primeiro campo, sem tipo, sem baralho, primeiro campo vazio), até 5 exemplos e o nome do backup. O `first_field_match` do CSV é contado conforme a escolha (criar outra = nova; atualizar = atualizada; manter = ignorada), como no `text/import.rs` do rslib.
- **`ui/src/lib/nucleo.ts`**, bloco meu no fim: `importacao.enviar` (partes de 2 MB em base64, com progresso), `apkg`, `csvMetadados`, `csv`, `descartar`, e os tipos `ResumoImportacao`, `MetadadosCsv`, `EscolhasCsv`.
- **`ui/src/lib/Importar.svelte` (novo)**: o botão "Importar baralho ou planilha", o seletor (`.apkg,.csv,.tsv,.txt`; um `.colpkg` é mandado para o "Importar backup do Anki") e uma caixa (`<dialog>`) com: progresso do envio; no .apkg, o aviso de que nada é trocado e a opção do histórico; no CSV, separador, tipo de nota, baralho (ou novo), a coluna de cada campo e das etiquetas, o que fazer com as que já existem, "o texto tem HTML" e a prévia das primeiras linhas; no fim, o resumo. Trocar o separador, o HTML ou o tipo relê o arquivo (o Anki refaz o mapeamento). Cancelar apaga o temporário. Avisa a tela de fora só ao fechar.
- **`ui/src/telas/Dados.svelte`, bloco "Coleção"**: o `<Importar>` antes do botão do backup e a frase do bloco. Precisei também de uma linha de `import` no script (não há como usar o componente sem ela).

## 2. Como testei

- `cargo test -p ritfer-core --test importar` (novo, `crates/ritfer-core/tests/importar.rs`): **4 de 4 passam**. Cobrem: .apkg gerado por `export_anki_package` de outra coleção, enviado em partes de 1000 bytes, entra junto (a nota de antes fica, 1 → 4 cartões, baralhos "Meu" e "Compartilhado"), backup `-antes-de-importar` na lista, temporário apagado; importar de novo dá 0 novas e 3 ignoradas; CSV de 10 linhas com `#separator`/`#columns`, prévia de 5 linhas, mapeamento, baralho novo e etiqueta (10 novas; de novo com "manter", 10 ignoradas); sem pasta de dados o backup falha e nada entra; nomes e extensões recusados, caminho vira nome, parte fora de ordem recusada.
- Playwright no app de desenvolvimento (Vite meu na 5181 com `servidor_dev` meu na 27811, cópia da coleção de teste de 806 cartões), pela interface: .apkg 806 → 809 cartões ("3 notas novas, 0 ignoradas"); CSV de 10 linhas com baralho novo e a coluna 3 como etiquetas: 809 → 819, `deck:"Planilha R3I" tag:tag3` acha 1; 2 backups `antes-de-importar`; cancelar apaga o temporário; nenhum erro na página. No celular (390×844), a segunda vez: 3 e 10 ignoradas ("já existiam iguais ou mais novas"). Capturas: `dados/capturas/r11/R3-I-*.png` e `R3-I-celular-*.png`.
- `npx svelte-check --threshold warning`: 0 erros; o único aviso é de `Baralhos.svelte` (pacote P).

## 3. O que ficou de fora

- **Não testei no PWA (WebAssembly) nem no app do Windows.** O wasm precisa ser recompilado com este Rust. No Tauri o seletor é o `<input type=file>` da página (o WebView2 abre a janela de arquivo do Windows) e os bytes vão pelo comando `ritfer`: não mexi na casca, que não é de nenhum pacote.
- O Anki não trata a primeira linha do CSV como cabeçalho sem `#columns:`; mantive o comportamento dele (a linha vira nota). A prévia mostra isso antes de importar.
- Desfazer a importação: o rslib a põe no desfazer, mas não verifiquei pelo app.

## 4. Pedidos a outros pacotes

- **N (`wasm.ts`)**: pôr `importar_parte`, `importar_descartar` e `csv_metadados` em `SO_LEITURA`. Eles só mexem em `/tmp`, e hoje cada parte de 2 MB dispara uma gravação do IndexedDB. Para arquivos grandes no iPhone, opcional: exportar uma função que grave um `File` direto em `/tmp` (como `importarArquivo`), para eu trocar o base64 por ela.
- **Sessão principal**: recompilar o wasm e reiniciar o `servidor_dev` da 27800 para os pedidos novos aparecerem no 5173.

## 5. Riscos para a revisão

- No PWA, o arquivo inteiro fica na memória do wasm (`/tmp` é MEMFS) e a importação lê de lá. É o mesmo risco do `.colpkg` (01-M5). Um baralho compartilhado de centenas de MB pode estourar a memória do iPhone.
- O tipo de nota sugerido no CSV é o último usado para adicionar (`defaults_for_adding`), como no Anki. Na coleção de teste foi "Basic (type in the answer) Ritfer".
- O backup antes de cada importação conta no limite do PWA (5): importar várias vezes seguidas empurra os backups antigos para fora.
