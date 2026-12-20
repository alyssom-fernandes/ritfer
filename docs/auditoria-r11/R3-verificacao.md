# Rodada 3: verificação final (20/12/2026)

O dono (Alyssom) pediu e aprovou esta verificação. Revisei o diff do commit f902a11 (`git diff HEAD~1 HEAD`, 40 arquivos) e testei no build PWA da porta 8788, com um perfil próprio de Playwright (Chromium headless, 390×844), carregado com a coleção de teste (806 cartões). Não alterei código, não fiz commit nem publiquei nada. O perfil e a pasta temporária foram apagados no fim.

Antes de testar, conferi o build:
- o `ui/dist-pwa/ritfer_wasm.72b6017386c4.wasm` tem 10.255.798 bytes;
- ele foi compilado às 10:03, depois da última mudança no Rust (09:20);
- nenhum arquivo de `ui/src` ou `ui/public` é mais novo que o build (10:10).

**Veredito: publicável.** Não achei nada que perca dados ou quebre o uso no iPhone a ponto de segurar a publicação.

## Bloqueia a publicação

Nada.

## Importante, mas não bloqueia

1. **O backup "antes da completa" fica só na memória durante toda a sincronização completa.**
   - **Onde:** `ui/src/lib/wasm.ts:304-307` (`pedirWasm`), com `crates/ritfer-core/src/sync.rs:248`.
   - **Cenário:** antes desta rodada, o backup ia para o IDBFS. Se o app fosse escondido no meio da completa, o `persistir()` do `visibilitychange` o gravava. Agora ele fica em `/backups` (memória) até o pedido inteiro terminar. Ao terminar, `pedirWasm` dispara `void persistir()`, que grava a coleção recebida, **antes** de `await recolherBackups()`. Se o iPhone matar o app entre os dois, a coleção nova fica gravada e o backup da coleção anterior se perde.
   - **Avaliação:** a janela é estreita (o tempo de gravar um Blob de 20 a 200 MB) e só existe numa completa "receber". Por isso não bloqueia.
   - **Correção:** em `pedirWasm`, quando `haParaRecolher()` for verdadeiro, rodar `await recolherBackups()` **antes** do `persistir()`. Melhor ainda, no PWA:
     - fazer o backup num pedido próprio antes da completa (`backup_criar` com o motivo `antes-da-completa`, recolhido logo);
     - depois chamar a completa com uma opção que pule o backup interno.
   - **Confiança:** lido no código.
2. **O `[patch]` das traduções depende do caminho absoluto, e a falha passa sem erro.**
   - **Onde:** `experimentos/wasm/Cargo.toml:31`, com `ui/tools/publicar-pwa.mjs:55`.
   - **Cenário:** num clone em outra pasta, o Cargo ignora o patch com um simples aviso. O wasm volta a ter 25,9 MB, e o `publicar-pwa` só escreve "ACIMA DE 25 MiB", sem parar. O Cloudflare então recusa o arquivo.
   - **Correção:** fazer o `publicar-pwa.mjs` falhar (`process.exit(1)`) quando o `.wasm` passar de uns 15 MB, com a mensagem "rode tools/preparar_i18n.sh e confira o [patch]".
   - **Confiança:** lido no código. Nesta máquina, o patch funciona (10,3 MB, e o rslib responde em pt-BR: "novo, posição 408" na busca).
3. **No iPhone, o seletor de arquivos pode deixar o `.apkg` cinza.**
   - **Onde:** `ui/src/lib/Importar.svelte:175`, que tem `accept=".apkg,.csv,.tsv,.txt"`.
   - **Cenário:** o Safari do iOS traduz o `accept` em tipos de arquivo do sistema (UTI). Para uma extensão que o sistema não conhece, como `.apkg`, ele pode não deixar escolher o arquivo no app Arquivos.
   - **Correção:** testar no aparelho. Se o arquivo ficar cinza, tirar o `accept` no iOS ou acrescentar `application/zip,application/octet-stream`. A checagem por extensão já existe no `escolher`.
   - **Confiança:** suspeita. O `.colpkg` das boas-vindas usa o mesmo padrão.
4. **Planilha com cabeçalho em português: o verso fica sem coluna, e a coluna do verso vira etiquetas.**
   - **Onde:** o `get_csv_metadata` do rslib (`metadata.rs:439-520`), mostrado em `Importar.svelte`.
   - **Cenário:** um CSV com `#columns:Frente;Verso;Tags` no tipo "Basic" fica assim:
     - Front recebe a coluna 1;
     - Back fica em "Nenhuma";
     - Etiquetas recebe a "Coluna 2: Verso".
   - **Avaliação:** o Anki faz o mesmo, porque os nomes não batem com os campos. A tela mostra o mapeamento antes de importar, mas quem não olha importa notas sem verso. Pela captura `R3-V-csv-previa-390.png`, a escolha é fácil de corrigir.
   - **Correção (opcional):** quando nenhum rótulo bater com um campo, mapear as colunas por posição, com `map_field_columns_by_index`, e só depois escolher a coluna das etiquetas. Ou mostrar um aviso "o campo Back ficou sem coluna".
   - **Confiança:** confirmado por teste.
5. **Linha da lista de backups espremida no celular.**
   - **Onde:** `ui/src/telas/Dados.svelte:576-598`.
   - **Cenário:** em 390 px, os três botões (Baixar, Restaurar, Apagar) deixam uns 40 px para a data e o motivo, que viram "20 / de / dez., / 18:48 / Ant… / de / im…" (captura `R3-V-backups-lista-390.png`).
   - **Avaliação:** o problema já existia na rodada 2, mas o motivo novo piorou.
   - **Correção:** abaixo de uns 30em, passar os botões para uma linha própria debaixo do texto (`flex-wrap`, ou `grid-template-columns: 1fr` no celular).
   - **Confiança:** confirmado por captura.

Menores, só para registro:
- **Seleção depois de "Todos" (`Baralhos.svelte:142`):** com "Todos" marcado, a seleção não é filtrada depois de uma ação que não seja excluir. Ids de cartões que saíram da busca continuam selecionados, e o núcleo os aceita sem erro.
- **Tipo padrão criado no Novo cartão (`paridade.rs`, `nota_adicionar` com `estoque`):** o tipo criado não sai no "Desfazer"; só a nota sai.

## Entregue por pacote

| Pacote | Prometido | Entregue? | Como conferi |
|---|---|---|---|
| **N:** traduções só em pt-BR e inglês | wasm perto de 12 MB | **Sim**: 10,26 MB (antes, 25,89 MB) | Tamanho do arquivo; a busca mostra textos do rslib em pt-BR |
| **N:** backups fora da memória (01-C4) | Fora do IDBFS, sem leitura na abertura | **Sim** | Perfil com 2 backups no formato antigo em `/dados/app/backups`. Ao abrir, o console registrou "2 backup(s) mudaram para o banco próprio". O `/dados` ficou só com a chave da pasta, o `ritfer-backups` ficou com os 2 (249.525 bytes cada) e a marca foi gravada. Ajustes mostra "2 backups ocupam 0,5 MB" |
| **N:** restaurar um backup migrado | — | **Sim** | Pela interface. Entrou "antes-de-restaurar" no banco, `/backups` ficou vazio e o total de cartões ficou igual (806) |
| **N:** limpeza do `collection.anki2.nao-abriu-*` e tela de falha com motivo e segundos | — | **Sim, pelo código e pelo relatório de N** | Não reproduzi a coleção que não abre. Li `guardadas`, `guardada_apagar` (só nomes `.nao-abriu-` com carimbo validado; testes em `dados.rs`) e a confirmação em Ajustes |
| **P:** novo cartão com cloze, tipo e baralho (06-3) | — | **Sim** | Cloze no PWA: "[…]" numerou c1 e c2 → "2 cartões criados", e o baralho novo "R3V" nasceu com 2 cartões. A lista de tipos traz Basic, os invertidos, digitar e Cloze |
| **P:** navegador com excluir, desfazer, lote e páginas (06-9) | — | **Sim** | Seleção de 1 de 3 resultados, depois "Excluir 1 nota? O cartão sai…". Os cartões foram de 809 para 808, e o "Desfazer" voltou a 809. Depois de recarregar, as 3 notas continuam lá (o desfazer foi gravado). As ações de mudar de baralho, etiqueta, suspender e paginação só li no código e no relatório de P |
| **I:** importar CSV | Pelo rslib, backup antes, resumo | **Sim** | CSV de 3 linhas: prévia, mapeamento, "3 notas novas, 0 ignoradas" com exemplos. Os cartões foram de 806 para 809, o "antes-de-importar" entrou no banco próprio e `/tmp` ficou vazio |
| **I:** importar .apkg | — | **Sim no núcleo** (testes de I), **não testado no PWA** | Sem um `.apkg` à mão no PWA |
| **L:** `#ler=` e "Colar e ler" | O texto no fragmento, direto no leitor | **Sim** | `#ler=` com acentos, aspas curvas e 😀 abriu no leitor, e o endereço ficou sem `#`. Com o app aberto, um `#ler=` novo também abriu. Nenhum pedido saiu para fora de 127.0.0.1 |
| **L:** palavras do dia e `docs/idioma.md` | — | **Sim, pelo código e pelo relatório de L** | Não testei aqui |
| **F:** "O que a máquina entendeu" (Groq) | Só com a chave, aviso antes, erros tratados | **Sim** | Pelo código (`entendeu.ts`, `Entendeu.svelte`): <br>• o envio só sai depois de "Enviar" e com a chave; "Agora não" não envia; <br>• vão só `file`, `model`, `language`, `response_format` e `temperature`, mais o cabeçalho com a chave; a frase esperada não vai; <br>• prazo de 30 s e mensagens por código de erro; <br>• "Desligar o envio" fica em Privacidade. <br>Não enviei áudio de verdade |

Capturas desta verificação: `dados/capturas/r11/R3-V-*.png` (migração, restaurar, prévia e resumo do CSV, seleção, excluir, desfazer, cloze, ler e lista de backups).

## Pendências

- **No iPhone, depois de publicar:**
  - a primeira abertura migra os backups antigos (conferir em Ajustes que a contagem bate);
  - o "Baixar" de um backup em dois toques;
  - o seletor aceitando `.apkg` (item 3);
  - a gravação `audio/mp4` aceita pela Groq;
  - o Atalho do iOS abrindo no Safari, e não no app instalado.
- **No PWA:** importar um `.apkg` de verdade, e conferir a memória com um baralho grande, porque o arquivo inteiro fica em `/tmp`, na memória.
- **Item 1 acima:** recolher o backup antes de gravar a coleção (ou fazer o backup da completa num pedido próprio).
- **Item 2 acima:** fazer o `publicar-pwa` falhar quando o wasm passar de 15 MB.
- **Sem fazer, já registrado pelos construtores:**
  - "Baixar os dados deste aparelho" (tela de falha) não leva mais os backups;
  - a função da Groq fica escondida no app do Windows (falta um comando na casca);
  - do 06-9 faltam ordenar por coluna, Esquecer, bandeira em lote, buscar e substituir e seleção com Shift.
- **Efeito no perfil de teste:** nenhum. O perfil era meu e foi apagado; a coleção de teste original não foi tocada.
