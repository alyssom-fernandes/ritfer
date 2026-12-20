# Rodada 3: núcleo menor, paridade com o Anki, importar, leitura e fala (20/12/2026)

O dono do Ritfer (Alyssom) pediu e aprovou esta rodada. Ela parte do que a rodada 2 deixou (commit a2bf0f2, publicado). Leia `CONTEXTO.md` (o app e o ambiente), `RODADA-2.md` (as regras, que continuam valendo, com as mudanças abaixo), `09-verificacao.md` (seções 4 e 5) e `R2-verificacao.md` (pendências).

## Mudanças nas regras

- A regra 5 da rodada 2 muda: o pacote N pode recompilar o WebAssembly (`cd experimentos/wasm && source ./ambiente.sh && cargo build --release`, uns 5 min). Os pacotes P e I rodam `cargo test -p ritfer-core` e podem compilar o exemplo `servidor_dev` (perfil debug) numa porta própria, com `RITFER_PORTA`. Combinem o uso da memória: compile uma coisa de cada vez e não deixe compilação rodando à toa.
- Arquivos compartilhados, **só acrescentando, no seu próprio bloco** e sem reescrever o que é de outro: `crates/ritfer-core/src/lib.rs` (a tabela de pedidos), `ui/src/lib/nucleo.ts` (os clientes). Releia o arquivo logo antes de editar: outro construtor pode ter mexido.

## Donos dos arquivos

| Pacote | Arquivos |
|---|---|
| N: núcleo menor e backups fora da memória | `experimentos/wasm/**`, `crates/ritfer-core/src/dados.rs`, `ui/src/lib/wasm.ts`, `ui/src/main.ts`, `ui/public/sw.js`, `ui/tools/publicar-pwa.mjs`, `ui/src/App.svelte` (exceto o bloco do L), `ui/src/telas/Dados.svelte` (seção de backups e o resto, exceto os blocos de I e F), `docs/SYNC.md` |
| P: paridade com o Anki | `crates/ritfer-core/src/cartoes.rs` e módulos novos seus, `ui/src/lib/NovoCartao.svelte`, `ui/src/lib/EditarNota.svelte`, `ui/src/lib/Consultar.svelte`, `ui/src/telas/Baralhos.svelte`, `docs/COMPATIBILIDADE.md` |
| I: importar .apkg e CSV | `crates/ritfer-core/src/importar.rs` (novo), `ui/src/lib/Importar.svelte` (novo), o bloco "Coleção" de `Dados.svelte` (só o botão ou link que abre o Importar) |
| L: leitura | `ui/src/telas/Ler.svelte`, `ui/src/lib/idioma/**`, `ui/src/telas/Ingles.svelte`, e um bloco seu em `App.svelte` só para receber `#ler=` (o texto que vem de outro app) |
| F: fala | `ui/src/lib/pratica/**`, a seção "Privacidade" de `Dados.svelte` (o que sai do aparelho) |

## Combinados

- **N:** traduções do Anki só em pt-BR e en (o wasm deve cair de 25,9 MB para perto de 12 MB; meça). Backups fora do IndexedDB que vai para a memória (o 01-C4 inteiro: eles não podem ser lidos na abertura). Limpeza do `collection.anki2.nao-abriu-*` (apagar com confirmação, em Ajustes). Na tela de falha, a lista de backups mostra o motivo e a hora com segundos. Antes de publicar, a sessão principal recompila o wasm de novo com o Rust de todos os pacotes.
- **P:** criar cartão com cloze, invertido e escolha do tipo de nota e do baralho (06-3); no navegador de Baralhos, excluir, mudar de baralho, ações em lote e paginação (06-9). Use os serviços do rslib (`add_note`, `remove_notes`, `set_deck`), nada de SQL direto.
- **I:** importar `.apkg` (baralho compartilhado, junto com a coleção, sem trocar) e CSV, pelo importador do rslib (`import_anki_package`, `import_csv`), com um resumo do que entrou. Antes de importar, um backup.
- **L:** "Colar e ler" e o Atalho do iOS: o Atalho abre `https://ritfer.retransmissor.workers.dev/#ler=<texto>`; o texto fica no fragmento (nunca vai a servidor) e abre direto no leitor. Escreva em `docs/idioma.md` como o dono cria o Atalho no iPhone, passo a passo. Também "palavras do dia por frequência" (trilha de produto, item 7) no Ler.
- **F:** "O que a máquina entendeu": a gravação do shadowing e da fala livre vai ao Whisper da Groq (`whisper-large-v3-turbo`, com a chave que o app já guarda) e volta o texto, comparado com a frase, sem dar nota. Só com a chave configurada, com aviso de que o áudio sai do aparelho, e com falha de rede tratada.

## Relatório

`docs/auditoria-r11/R3-<pacote>.md`, no mesmo formato da rodada 2. Resposta final ao coordenador: no máximo 200 palavras.
