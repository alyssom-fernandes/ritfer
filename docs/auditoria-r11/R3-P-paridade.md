# R3-P: paridade com o Anki (rodada 3, 20/12/2026)

Pacote P: criar cartão de qualquer tipo (06-3) e as ações do navegador de Baralhos (06-9). Tudo passa pelos serviços do rslib; nenhuma gravação por SQL.

## 1. O que fiz

### 06-3: Novo cartão com tipo de nota, baralho e cloze

- **Núcleo, `crates/ritfer-core/src/paridade.rs` (novo):**
  - `novo_cartao_opcoes`: os tipos da coleção (campos, se é cloze, se é oclusão, qual tipo padrão do Anki ele é, quantas notas, último baralho do tipo por `default_deck_for_notetype`), os tipos padrão que faltam, os baralhos normais (`get_deck_names`), o tipo e o baralho que o Anki escolheria (`defaults_for_adding`) e a preferência "Ao adicionar, usar o baralho atual" (`baralho_segue_tipo`).
  - `nota_adicionar`: `new_note`, `note_fields_check` e `add_note`. O `add_note` grava o tipo atual e o último baralho do tipo, como no Anki.
    - Recusa a nota vazia e o cloze sem lacuna.
    - Avisa a nota duplicada e a lacuna fora de lugar, mas cria.
    - Com `estoque` (0 a 4), cria antes o tipo padrão que falta (`get_stock_notetype_legacy` e `add_notetype_legacy`).
  - Como o tipo padrão é reconhecido: pelo `original_stock_kind` ou pelo nome (em inglês ou no pt-BR do rslib). Um cloze qualquer conta como Cloze, e um tipo de 2 campos com `{{type:` conta como "digitar".
- **Interface, `ui/src/lib/NovoCartao.svelte` (reescrito):**
  - Seletor nativo de tipo: os padrão na ordem do Anki, depois os da coleção. A oclusão fica de fora, porque já tem a tela própria.
  - Um campo por campo do tipo; Front, Back e Text aparecem em português.
  - No invertido opcional, o 3º campo vira a caixa "Criar também o cartão invertido".
  - No Cloze, "[…]" numera a próxima lacuna (Ctrl+Shift+C) e "[…] igual" repete o número (Ctrl+Shift+Alt+C). Sem seleção, o cursor fica dentro da lacuna.
  - Baralho: o do Anki ao abrir. Trocar de tipo só troca o baralho se a preferência do Anki mandar.
  - Etiquetas, quebra de linha vira `<br>`, e a contagem soma os cartões criados.
  - Se o núcleo não tem o pedido, aparece "O Novo cartão não abriu: o núcleo em uso é anterior a este recurso (novo_cartao_opcoes). Reinicie o núcleo ou atualize o app.", com "Tentar de novo".

### 06-9: navegador de Baralhos

- **Núcleo (`paridade.rs`):** cada pedido recebe `card_ids` ou `note_ids` (o navegador pode estar no modo de notas), e cada um é uma operação do Anki, com desfazer.
  - `notas_excluir` usa `remove_notes`; com `previa`, só conta as notas e os cartões, irmãos incluídos.
  - `cartoes_baralho` usa `set_deck`, por id ou por nome; um nome novo cria o baralho.
  - `cartoes_suspender` e `cartoes_reativar`.
  - `notas_etiquetas` usa `add_note_tags` e `remove_note_tags`.
- **`buscar` (`cartoes.rs`):** ganhou `inicio` (paginação) e `so_ids` (todos os ids, sem montar linhas).
- **`ui/src/telas/Baralhos.svelte`:**
  - "Selecionar" põe um círculo em cada linha e uma barra fixa com Baralho, Etiqueta, Suspender, Reativar e Excluir. A barra fica acima das abas no celular.
  - "Todos (N)" marca todos os resultados, não só os da tela.
  - Excluir pergunta antes ("Excluir 2 notas? Saem 3 cartões…"). Ctrl+Delete também exclui; Esc sai da seleção.
  - Depois de cada ação, um aviso com "Desfazer" (8 s).
  - Páginas de 50 com "Mostrar mais · faltam N".
  - "Reativar todos" passou a usar `so_ids`, sem o teto de 500.
- **Arquivos novos de apoio:**
  - `ui/src/lib/EscolherBaralho.svelte`: a folha de escolher o baralho, com "Novo baralho".
  - "Excluir" em `EditarNota.svelte`: aparece só quando quem abre passa `onexcluir` (Baralhos). No estudo, nada muda.
- **Clientes, `ui/src/lib/nucleo.ts`:** um bloco meu no fim, `navegador`. `pedirNovo` troca "pedido desconhecido" pela mensagem acima.
- **Registro dos pedidos, `lib.rs`:** só o meu bloco (o `mod paridade` e os 7 pedidos).
- **`docs/COMPATIBILIDADE.md`:**
  - Cloze e Adicionar notas passaram a "Mostra".
  - Ações do navegador continuam "Em parte", com o que falta.
  - Atualizei também Desfazer, Reativar, baralhos (nascem também ao mudar cartões para um nome novo) e a data do estado.

## 2. Como testei

- **`cargo test -p ritfer-core --test rodada3_paridade`:** 7 testes, todos passam. Cobrem:
  - os tipos padrão;
  - cloze com 2 cartões, invertido, opcional com e sem o 3º campo;
  - o último baralho por tipo;
  - a nota vazia e o cloze sem lacuna (recusados) e a duplicada;
  - criar o tipo que falta, e o desfazer tirar a nota;
  - excluir levando o irmão, com prévia e desfazer;
  - mudar de baralho, suspender e reativar, pôr e tirar etiqueta, cada um com desfazer;
  - a paginação e o `so_ids`.
- **`cargo test -p ritfer-core` inteiro** (com os testes dos outros pacotes como estavam às 10h): 12 de unidade, 4 de importar, 11 da rodada 2 e 7 meus, todos passam.
- **`npx svelte-check --threshold warning`:** 201 arquivos, 0 erros e 0 avisos.
- **Playwright** (um script na pasta temporária, apagada no fim):
  - Ambiente: Vite em 5173, com `/ritfer` desviado para um `servidor_dev` meu (debug, `RITFER_PORTA=27831`), numa cópia da coleção de teste e no baralho "R3-P".
  - Em 390×844 e 1440×900, nos dois tamanhos:
    - cloze "[…]" numerado (c1, c2, e "igual" repete c2) → 2 cartões;
    - cloze sem lacuna → erro;
    - invertido → 2; opcional com a caixa → 2; digitar → 1;
    - selecionar 2, suspender, desfazer, mudar para "R3-P::Movidos", pôr etiqueta;
    - excluir (a pergunta mostra os irmãos), conferir a contagem, desfazer e voltar ao total;
    - "Excluir" pelo editor;
    - "Mostrar mais" de 50 para 100;
    - "Todos" com 813 e 820.
  - Única falha: "dois no baralho novo" na 2ª rodada, em 1440. É efeito do teste: a mesma cópia já tinha 2 cartões em Movidos da rodada de 390.
  - Alvos no celular: os botões têm 44 px de altura; "[…]" tem 49×44. A dica (?) de Baralho tem 24 px visíveis, com a área de 44 do R2.
  - Com o núcleo antigo da 27800, a mensagem clara aparece.
- **Capturas:** `dados/capturas/r11/R3-P-{novo,novo-cloze,novo-opcional,busca,selecao,feito,escolher-baralho,etiqueta,excluir,paginacao}-{390,1440}.png` e `R3-P-nucleo-velho-390.png`.

## 3. O que ficou de fora

- Do 06-9, ficou de fora:
  - ordenar por coluna;
  - Esquecer e Data de vencimento;
  - bandeira em lote;
  - buscar e substituir;
  - Informações do cartão;
  - selecionar um intervalo com Shift.
- Excluir no estudo: `Estudo.svelte` não é meu.
- Do 06-11, o editor rico (negrito, mídia) segue fora. O aviso de duplicada só aparece depois de criar, não enquanto se digita.
- Trocar o tipo de uma nota já criada (06-15).

## 4. Pedidos a outros pacotes

- **N (`ui/src/lib/wasm.ts`):** pôr `"novo_cartao_opcoes"` em `SO_LEITURA`. Ele só lê, e sem isso cada abertura do Novo cartão grava o IndexedDB à toa.
- **Sessão principal:**
  - reiniciar o núcleo da 27800 com o Rust novo;
  - recompilar o wasm antes de publicar: sem isso, o Novo cartão e as ações em lote mostram o erro de "núcleo anterior".

## 5. Riscos para a revisão

- **"Desfazer" usa o `undo` geral do Anki.** Se outra operação entrar entre a ação e o toque (uma resposta noutra aba, por exemplo), o desfazer volta essa outra. A sincronização limpa a pilha, e aí o desfazer responde "nada para desfazer", com a mensagem na tela.
- **Tipos clonados de um padrão herdam o `original_stock_kind`** (o "Basic (tts) Ritfer" aparece como Básico). Isso só muda a ordem da lista. A caixa do invertido opcional vale para os clones desse tipo, que têm o mesmo 3º campo.
- **`novo_cartao_opcoes` chama `get_notetype` para cada tipo.** Com dezenas de tipos, são dezenas de chamadas, todas rápidas.
- **Com o núcleo antigo, a 1ª página da busca funciona** (o `inicio` é ignorado). Só "Mostrar mais" e "Todos" detectam a falta e avisam.
- **`cartoes_reativar` repete o `reativar` da rodada 2**, mas aceita `note_ids`. O antigo ficou intocado.
