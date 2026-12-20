# Compatibilidade com o Anki

O que o Ritfer mostra, o que só preserva e o que ainda não suporta (escopo, seção 9). A coleção é a do próprio Anki, aberta pelo rslib 26.11. Por isso, o que o Ritfer não mostra continua guardado e intacto, e volta a aparecer no Anki original.

Estado em 20/12/2026, depois da rodada 3 da auditoria 11 (achados em [auditoria-r11/06-fidelidade-ao-anki.md](auditoria-r11/06-fidelidade-ao-anki.md), citados como 06-n). **"Conferido"** quer dizer testado nos experimentos (ver [fase-0.md](fase-0.md)) ou nas rodadas de auditoria.

Legenda: **Mostra** (funciona no Ritfer), **Em parte** (funciona com limites), **Preserva** (não aparece, mas fica intacto na coleção), **Não suporta**.

## Estudo e agendamento

| Recurso do Anki | No Ritfer | Difere do Anki |
|---|---|---|
| Fila do dia (novos, aprendizado, revisão) | Mostra | Pelo `get_queued_cards` do rslib. Numa sessão de baralho, vai até a fila esvaziar, como no Anki; a sessão do plano para na cota |
| Responder (De novo, Difícil, Bom, Fácil) | Mostra | **Conferido:** revlog e cartões iguais ao Anki em 4 cenários de 300 e 600 respostas. Tocar no cartão mostra a resposta |
| SM-2 e FSRS-6 | Mostra | Conferido com o FSRS ligado numa cópia |
| Intervalos nos botões | Mostra | Rótulos do Anki em pt-BR, reescritos na forma natural |
| Desfazer | Mostra | `undo` do rslib (Ctrl+Z); também um botão no fim da sessão. Desfaz resposta, adiar, suspender, editar, bandeira e marca, e as ações do navegador (criar, excluir, mudar de baralho, etiqueta) |
| Adiar e suspender o cartão | Mostra | Tecla `-`, `S` ou `@`. `!` e `=` (suspender e enterrar a nota) não existem (06-16) |
| Reativar suspensos e adiados | Mostra | Em Baralhos: "Reativar" em cada resultado da busca, nos selecionados e "Reativar todos" no atalho Suspensos. No fim de um baralho: "Trazer os adiados de volta" (`unbury_deck`, como na tela de parabéns) |
| Bandeiras e marcar a nota | Em parte | Ctrl+1 a Ctrl+7 e `*`. A `fila` não traz a bandeira atual: Ctrl+N de novo só tira a bandeira posta na mesma sessão (06-16) |
| Opções do baralho | Mostra | A tela do próprio Anki, embutida. Valem os limites, as ordens, o FSRS e o enterrar irmãos |
| Opções de áudio (tocar sozinho, repetir a pergunta) | Mostra | `autoplay` desligado cala também o `{{tts}}`, a leitura automática do app e o vídeo. `replayq` decide o que o R e o "Ouvir de novo" tocam no verso |
| Cronômetro e avanço automático | **Não suporta** | As seções aparecem na tela de opções do Anki, mas não fazem efeito (06-5) |
| Agendamento personalizado (JavaScript das opções) | **Não suporta** | O script não roda; o agendamento segue o padrão do rslib (06-19) |
| Baralhos filtrados | Em parte | O plano cria e reconstrói o "Recuperação" (achado pelo id, não pelo nome). Outros filtrados o rslib estuda, mas a interface não cria nem edita (06-10) |
| Subbaralhos | Mostra | A árvore completa, com recolher |
| Criar, renomear, mover e excluir baralhos | **Não suporta** | O baralho só nasce ao criar uma nota nele ou ao mudar cartões para um nome novo (06-12) |
| Limites "Today only", easy days, load balancer | Preserva | O rslib aplica; mudam pela tela de opções do Anki |

## Cartões

| Recurso | No Ritfer | Difere do Anki |
|---|---|---|
| Modelos com HTML e CSS | Mostra | Iframe isolado, com o CSS do modelo. O `<body>` leva `card card{n}`, `nightMode night_mode` e, no toque, `mobile` (e `iphone`/`android`), como no Anki e nos apps de celular |
| `{{hint:…}}` | Mostra | Abre no lugar, sem script |
| Links no cartão | Em parte | `https` abre fora do app; âncoras `#` rolam. Outros esquemas não fazem nada |
| Áudio `[sound:…]` e `{{tts}}` | Mostra | Na ordem do HTML. R e "Ouvir de novo" repetem. Não há botão ▶ por som dentro do cartão (06-17) |
| Vídeo `[sound:x.mp4]` | Em parte | Vira `<video>` no cartão; toca sozinho só o primeiro do lado (06-13) |
| Imagens da coleção | Mostra | Pelo protocolo de mídia (Tauri), pelo servidor de desenvolvimento ou por `blob:` com o tipo do arquivo (PWA) |
| Mídia citada no CSS (fontes, `@import`, fundos) | Mostra | `url(...)` relativo e `@import` apontam para a mídia da coleção |
| Imagens remotas (`https://…`) | **Não suporta** | Bloqueadas pela CSP do cartão (06-7) |
| Modo noturno do modelo | Mostra | `nightMode` e `night_mode` no `<body>` (e no `<html>`) |
| JavaScript nos modelos | **Não suporta** | O iframe não roda scripts (segurança). O app trata por ele a dica, os links e o toque para revelar |
| MathJax | **Não suporta** | Aparece como texto cru (06-8) |
| LaTeX | Preserva | O app não gera LaTeX; mostra só imagens já geradas |
| Digitar a resposta (`{{type:…}}`) | Mostra | `compare_answer` do Anki, com `nc:`, `ci:` e `cloze:`; conferido |
| Cloze | Mostra | Estuda, mostra e cria. No Novo cartão, "[…]" (Ctrl+Shift+C) numera a próxima lacuna e "[…] igual" (Ctrl+Shift+Alt+C) repete o número |
| Oclusão de imagem | Em parte | Estuda (retângulo, elipse, polígono, rotação, máscaras antigas); cria só "esconder tudo, adivinhar um", sem grupos nem texto (06-14) |

## Notas, busca e tipos de nota

| Recurso | No Ritfer | Difere do Anki |
|---|---|---|
| Adicionar notas | Mostra | Qualquer tipo de nota da coleção, com todos os campos, mais os padrão do Anki que faltarem (Básico, e invertido, invertido opcional, digitar a resposta, Cloze), criados no primeiro uso. Tipo e baralho iniciais como no Anki (`defaults_for_adding`; cada tipo lembra o último baralho). Avisa nota duplicada; recusa a vazia e o cloze sem lacuna (`note_fields_check`). O editor é texto, sem negrito nem mídia (06-11) |
| Editar notas | Em parte | Campos em HTML cru, sem negrito, mídia nem aviso de duplicata (06-11) |
| Buscar cartões | Mostra | Toda a sintaxe do Anki (é o rslib); respeita o modo de notas do navegador |
| Ações do navegador | Em parte | Editar; selecionar vários (ou todos os resultados) para mudar de baralho, pôr ou tirar etiqueta, suspender, reativar e excluir a nota (com confirmação; Ctrl+Delete), cada ação com "Desfazer". Resultados em páginas de 50 ("Mostrar mais"). Não ordena por coluna, não esquece, não muda a data nem a bandeira em lote, nem mostra as informações do cartão (06-9) |
| Editar tipos de nota (campos, modelos, CSS) | **Não suporta** | Pelo Anki do computador (06-15) |

## Coleção e dados

| Recurso | No Ritfer | Difere do Anki |
|---|---|---|
| Abrir a coleção do Anki | Mostra | A mesma `collection.anki2`, sem conversão |
| Chaves próprias na `config` | — | Só `ritfer:*`. Conferido: sobrevivem à sincronização e ao "Verificar banco de dados" (ver [SYNC.md](SYNC.md)) |
| Sincronizar com o AnkiWeb | Mostra | Ajustes > Conta: entrar, sincronizar, decisão antes da completa, histórico. O endereço novo do AnkiWeb fica gravado. No PWA, só o AnkiWeb (o campo "Servidor" não aparece) |
| Backup `.colpkg` com mídia e restauração | Mostra | Ajustes > Dados e backups. No PWA, até 5 backups e 256 MB; nas outras cascas, 30. Restaura também da tela de falha, quando a coleção não abre |
| Exportar para o Anki (`.colpkg`) | Mostra | "Levar para o Anki", com histórico, agendamento e mídia, sem ocupar a lista de backups |
| Importar `.colpkg` | Mostra | Na primeira abertura e em Ajustes |
| Importar `.apkg` e CSV | **Não suporta** | O rslib faz; falta a tela (06-4) |
| Estatísticas do Anki | Mostra | Os gráficos do Anki em Relatórios; um clique numa barra abre a busca |
| Verificar banco de dados, Cartões vazios, Verificar mídia | **Não suporta** | Pelo Anki do computador (06-20) |
| Add-ons Python | **Não suporta** | Fora do escopo; os essenciais viram recursos (escopo, seção 6) |

## Plataformas

| Plataforma | Estado |
|---|---|
| iPhone (PWA pelo Safari) | Em uso diário pelo dono; publicado em ritfer.retransmissor.workers.dev |
| Navegador no PC (PWA, núcleo em WebAssembly) | Funciona; a coleção fica no IndexedDB |
| Windows (Tauri 2) | Funciona |
| Android (Tauri 2) | Não feito |
