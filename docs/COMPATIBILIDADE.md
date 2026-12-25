# Compatibilidade com o Anki

O que o Ritfer mostra, o que só preserva e o que ainda não suporta (escopo, seção 9). A coleção é a do próprio Anki, aberta pelo rslib 26.11. Por isso, o que o Ritfer não mostra continua guardado e intacto, e volta a aparecer no Anki original.

Estado em 24/12/2026, no ramo `nivel-mundial` (o endereço oficial ainda é o de 22/12). Os códigos 06-n são os achados da [auditoria 11](auditoria-r11/06-fidelidade-ao-anki.md). **"Conferido"** quer dizer testado nos experimentos (ver [fase-0.md](fase-0.md)) ou nas rodadas de auditoria.

Legenda: **Mostra** (funciona no Ritfer), **Em parte** (funciona com limites), **Preserva** (não aparece, mas fica intacto na coleção), **Não suporta**.

## Estudo e agendamento

| Recurso do Anki | No Ritfer | Difere do Anki |
|---|---|---|
| Fila do dia (novos, aprendizado, revisão) | Mostra | Pelo `get_queued_cards` do rslib. Numa sessão de baralho, vai até a fila esvaziar, como no Anki; a sessão do plano para na cota |
| Responder (De novo, Difícil, Bom, Fácil) | Mostra | **Conferido:** revlog e cartões iguais ao Anki em 4 cenários de 300 e 600 respostas. Tocar no cartão mostra a resposta |
| SM-2 e FSRS-6 | Mostra | Conferido com o FSRS ligado numa cópia |
| Intervalos nos botões | Mostra | Rótulos do Anki em pt-BR, reescritos na forma natural |
| Desfazer | Mostra | `undo` do rslib (Ctrl+Z); também um botão no fim da sessão. Desfaz resposta, adiar, suspender, editar, bandeira e marca, e as ações do navegador (criar, excluir, mudar de baralho, etiqueta) |
| Adiar e suspender | Mostra | O cartão com `-`, `S` ou `@`; a nota inteira com `=` e `!`, como no Anki |
| Reativar suspensos e adiados | Mostra | Em Matérias: na tabela, na seleção e no atalho Suspensos. No fim de um baralho: "Trazer os adiados de volta" (`unbury_deck`, como na tela de parabéns) |
| Bandeiras e marcar a nota | Mostra | Ctrl+1 a Ctrl+7 e `*`. A bandeira do cartão chega com ele; a mesma tecla tira. Também em lote, em Mais ações |
| Opções do baralho | Mostra | As de todo dia numa folha do Ritfer; todas, na tela do próprio Anki, embutida. Valem os limites, as ordens, o FSRS e o enterrar irmãos |
| Opções de áudio (tocar sozinho, repetir a pergunta) | Mostra | `autoplay` desligado cala também o `{{tts}}`, a leitura automática do app e o vídeo. `replayq` decide o que o R e o "Ouvir de novo" tocam no verso |
| Cronômetro e avanço automático | Mostra | Pelos campos da predefinição (`show_timer`, `seconds_to_show_question` e os outros). O avanço liga com Shift+A ou em Mais ações, vale só na sessão e para enquanto há uma janela aberta por cima. O cronômetro para no teto, sem ficar vermelho |
| Agendamento personalizado (JavaScript das opções) | **Não suporta** | O script não roda; o agendamento segue o padrão do rslib (06-19) |
| Baralhos filtrados | Em parte | O app monta e desfaz dois: "Recuperação", do plano do atraso, e o da revisão final de uma prova (sem reagendar, só durante a sessão). São achados pelo id, não pelo nome. Outros filtrados o rslib estuda, mas a interface não cria nem edita (06-10) |
| Subbaralhos | Mostra | A árvore completa, com recolher |
| Criar, renomear, mover e excluir baralhos | Mostra | No menu de cada baralho, com desfazer. Baralho de primeiro nível aparece como matéria |
| Limites "Today only", easy days, load balancer | Preserva | O rslib aplica; mudam pela tela de opções do Anki |

## Cartões

| Recurso | No Ritfer | Difere do Anki |
|---|---|---|
| Modelos com HTML e CSS | Mostra | Iframe isolado, com o CSS do modelo. O `<body>` leva `card card{n}`, `nightMode night_mode` e, no toque, `mobile` (e `iphone`/`android`), como no Anki e nos apps de celular |
| `{{hint:…}}` | Mostra | Abre no lugar, sem script |
| Links no cartão | Em parte | `https` abre fora do app; âncoras `#` rolam. Outros esquemas não fazem nada |
| Áudio `[sound:…]` e `{{tts}}` | Mostra | Na ordem do HTML. R e "Ouvir de novo" repetem. A voz segue a língua do baralho. Não há botão ▶ por som dentro do cartão (06-17) |
| Vídeo `[sound:x.mp4]` | Em parte | Vira `<video>` no cartão; toca sozinho só o primeiro do lado (06-13) |
| Imagens da coleção | Mostra | Pelo protocolo de mídia (Tauri), pelo servidor de desenvolvimento ou por `blob:` com o tipo do arquivo (PWA) |
| Mídia citada no CSS (fontes, `@import`, fundos) | Mostra | `url(...)` relativo e `@import` apontam para a mídia da coleção |
| Imagens remotas (`https://…`) | **Não suporta** | Bloqueadas pela CSP do cartão (06-7) |
| Modo noturno do modelo | Mostra | `nightMode` e `night_mode` no `<body>` (e no `<html>`) |
| JavaScript nos modelos | **Não suporta** | O iframe não roda scripts (segurança). O app trata por ele a dica, os links e o toque para revelar |
| MathJax | Mostra | O MathJax 3 roda no app, fora do cartão, e só o desenho pronto entra no iframe. O editor tem a janela da fórmula, com prévia |
| LaTeX | Preserva | O app não gera LaTeX; mostra só imagens já geradas |
| Digitar a resposta (`{{type:…}}`) | Mostra | `compare_answer` do Anki, com `nc:`, `ci:` e `cloze:`; conferido |
| Cloze | Mostra | Estuda, mostra e cria. No Novo cartão, "[…]" (Ctrl+Shift+C) numera a próxima lacuna e "[…] igual" (Ctrl+Shift+Alt+C) repete o número |
| Oclusão de imagem | Em parte | Estuda todas as formas do Anki. Cria retângulos e elipses, um cartão por parte, com as outras cobertas e o nome da parte na resposta. Não agrupa máscaras (06-14) |

## Notas, busca e tipos de nota

| Recurso | No Ritfer | Difere do Anki |
|---|---|---|
| Adicionar notas | Mostra | Qualquer tipo de nota da coleção, com todos os campos, mais os padrão do Anki que faltarem (Básico, e invertido, invertido opcional, digitar a resposta, Cloze), criados no primeiro uso. Tipo e baralho iniciais como no Anki (`defaults_for_adding`; cada tipo lembra o último baralho). Avisa nota duplicada; recusa a vazia e o cloze sem lacuna (`note_fields_check`). O editor tem negrito, itálico, lista, fórmula e mídia, como em "Editar notas" |
| Editar notas | Mostra | Negrito, itálico, listas, código, lacuna, fórmula, imagem, som e gravação no próprio campo, ou o HTML cru. Avisa nota repetida |
| Buscar cartões | Mostra | Toda a sintaxe do Anki (é o rslib); respeita o modo de notas do navegador |
| Ações do navegador | Mostra | Tabela que ordena pela coluna; seleção com Shift, Ctrl e Ctrl+A; mudar de baralho (também arrastando), etiqueta, bandeira, data de volta, voltar a novo, trocar texto, suspender, reativar e excluir, tudo com desfazer. O cartão aparece ao lado, com as informações. Não há colunas à escolha |
| Editar tipos de nota (campos, modelos, CSS) | Mostra | Ajustes, Tipos de cartão: copiar, excluir, mudar campos, modelos e CSS, com prévia. Mudar o tipo das notas fica em Mais ações |

## Coleção e dados

| Recurso | No Ritfer | Difere do Anki |
|---|---|---|
| Abrir a coleção do Anki | Mostra | A mesma `collection.anki2`, sem conversão |
| Chaves próprias na `config` | — | Só `ritfer:*`. Conferido: sobrevivem à sincronização e ao "Verificar banco de dados" (ver [SYNC.md](SYNC.md)) |
| Sincronizar com o AnkiWeb | Mostra | Ajustes > Conta: entrar, sincronizar, decisão antes da completa, histórico. O endereço novo do AnkiWeb fica gravado. No PWA, só o AnkiWeb (o campo "Servidor" não aparece) |
| Backup `.colpkg` com mídia e restauração | Mostra | Ajustes > Dados e backups. No PWA, até 5 backups e 256 MB; nas outras cascas, 30. Restaura também da tela de falha, quando a coleção não abre |
| Exportar para o Anki (`.colpkg`, `.apkg`) | Mostra | A coleção inteira, com histórico, agendamento e mídia, ou um baralho só |
| Importar `.colpkg` | Mostra | Na primeira abertura e em Ajustes |
| Importar `.apkg`, CSV e texto | Mostra | Pelo botão, colando ou soltando o arquivo na janela. O CSV mostra como cada coluna entra antes de gravar |
| Estatísticas do Anki | Mostra | Os gráficos do Anki em Progresso, Mais números; um clique numa barra abre a busca |
| Verificar banco de dados, cartões vazios, mídia sem uso | Mostra | Ajustes, Dados: diz o que achou antes de mudar. A mídia vai para a lixeira do Anki e pode voltar |
| Add-ons Python | **Não suporta** | Fora do escopo; os essenciais viram recursos (escopo, seção 6) |

## Plataformas

| Plataforma | Estado |
|---|---|
| iPhone (PWA pelo Safari) | Publicado em ritfer.retransmissor.workers.dev; a bateria abre o app no simulador do iPhone, no GitHub |
| Navegador no PC (PWA, núcleo em WebAssembly) | Funciona; a coleção fica no IndexedDB |
| Windows (Tauri 2) | Funciona, com as cinco línguas e as matérias prontas numa pasta ao lado do programa |
| Android (Tauri 2) | Não feito |
