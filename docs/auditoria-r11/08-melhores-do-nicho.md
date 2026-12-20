# 08 — O Ritfer diante dos melhores do nicho (auditoria r11, 19/12/2026)

## 1. Resumo

- No núcleo de cartões (FSRS do próprio Anki 26.11, sincronização pelo AnkiWeb, desfazer, oclusão) e no leitor i+1, o Ritfer já está no nível do Anki, do LingQ e do Readlang. Em métodos de prática, tem mais do que qualquer um deles isolado.
- O que falta é o que um app de celular usado todo dia faz sem a pessoa pedir: avisar e mostrar o número de cartões no ícone, capturar texto de outros apps, responder com toques e gestos, ouvir a fala da pessoa e conversar por voz.
- Quatro das dez recomendações reaproveitam a chave da Groq que o app já aceita: transcrição da gravação, conversa por voz, transcrição de podcast e o "o que a máquina entendeu".
- Nada aqui mexe no agendamento do FSRS nem contraria as decisões de `plano-de-produto.md` e `pesquisa-rodada-10.md`.

Legenda: **Ritfer** = sim, parcial ou não. **Impacto** para o dono (inglês todo dia no iPhone): alto, médio ou baixo. **Esforço:** P (até 1 dia), M (alguns dias), G (semanas, ou depende de algo externo). As fontes [F*n*] estão na seção 4. Toda afirmação sobre outro produto sem fonte está marcada como *(incerto)*.

## 2. As 25 capacidades que mais pesam

| # | Capacidade | Quem tem (fonte) | Ritfer | Impacto | Esforço | Observação sobre o Ritfer |
|---|---|---|---|---|---|---|
| 1 | Algoritmo moderno com otimização pelos próprios dados (FSRS-6, balanceador de carga, dias leves) | Anki 25.07+ [F8], AnkiDroid com Anki 26.05 [F6], RemNote com FSRS 6 [F29] | sim | alto | — | rslib 26.11 e as Opções do baralho do próprio Anki embutidas. O FSRS-7 aparece num artigo [F9], mas não há sinal de que o Anki o tenha adotado. Quando o Anki adotar, basta atualizar a tag |
| 2 | Sincronizar a coleção entre celular e computador | Anki, AnkiMobile e AnkiDroid pelo AnkiWeb [F1][F6] | sim | alto | — | Sincroniza pelo AnkiWeb, por um retransmissor |
| 3 | Estudar sem internet no celular | AnkiMobile *(incerto: não está nas páginas lidas)*; Clozemaster Pro com downloads offline [F22] | sim | alto | — | PWA com o núcleo em wasm; áudio por pacote |
| 4 | Importar baralhos prontos (.apkg) e listas (CSV) | AnkiMobile tem uma página de baralhos compartilhados [F4]; Anki 26.05 traz importação de CSV com coluna de tipo de nota [F6] | **não** | médio | M | O app só importa a coleção inteira (`importarColecao` em `ui/src/lib/nucleo.ts:168`). Não há `import_anki_package` nem importação de CSV em `crates/ritfer-core/src` |
| 5 | Lembrete no celular e número de cartões no ícone | AnkiDroid: lembretes *(incerto)*. PWA no iOS 16.4+: Web Push e Badging API só quando instalado na Tela de Início [F11][F12]. AnkiMobile não tem widget e os pedidos de widget e notificação estão abertos no fórum [F5] | parcial | **alto** | P (ícone) / M (push) | Hoje há o .ics e o lembrete no Windows. Nenhuma chamada a `setAppBadge`, `PushManager` ou `showNotification` em `ui/src` |
| 6 | Responder com toques e gestos (tocar no cartão para revelar, zonas de toque) | AnkiMobile: toque no cartão mostra e responde, configurável em Preferências [F2] | **não** | alto | P | `Estudo.svelte:600` só revela pelo botão "Mostrar"; não há toque no cartão nem gesto (nenhum `touch` ou `pointer` de gesto no arquivo) |
| 7 | Gravar a própria voz e comparar com o áudio do cartão | AnkiMobile "Record Voice" [F1]; AnkiDroid 2.25 (os modelos de cartão gravam áudio) [F6] | sim | médio | — | Gravador no estudo (`Estudo.svelte:661`, `voz.ts`) |
| 8 | Estudo mãos-livres: avanço automático e modo só áudio | AnkiMobile Auto Advance [F1]; Glossika modo só escuta [F28] | parcial | médio | P | A escuta mãos-livres existe, mas não conta como revisão. O Auto Advance das opções do Anki não é aplicado na tela de estudo do Ritfer *(lido no código; não testado)* |
| 9 | Editor com foto, imagem colada, gravação e formatação | AnkiMobile: câmera, microfone, fotos, arquivos, negrito e itálico, cor, HTML [F3] | **não** | médio | M | O editor é só texto (`NovoCartao.svelte`: nada de imagem nem gravação). A avaliação da r10 já apontou isso, mas não houve plano |
| 10 | Mandar um texto de outro app (Safari, e-mail) para estudar | LingQ: extensão no menu Compartilhar do Safari [F17]; Readlang [F20], Language Reactor [F19] e Migaku [F18] por extensão de navegador | parcial | **alto** | P | Hoje é preciso copiar e colar no Ler. Um PWA não aparece no menu Compartilhar do iPhone: o Safari não suporta Web Share Target [F13]. A saída possível é um Atalho do iOS |
| 11 | Legendas duplas e mineração de frases em YouTube e Netflix | Language Reactor [F19], Migaku [F18] (extensões de computador) | parcial | baixo | G | `Legendas.svelte` com vídeo e .srt locais. Netflix no iPhone não é alcançável por PWA; no Windows, seria uma extensão, outro produto |
| 12 | Leitor com palavras pintadas pelo que a pessoa sabe e com qualquer texto | LingQ [F16], Readlang [F20], Migaku [F18] | sim | alto | — | Ler com cobertura, "faltam N palavras para 95%", séries |
| 13 | Cartão em um toque a partir da palavra no contexto | Migaku (tecla Q) [F18]; Readlang [F20]; Language Reactor exporta para o Anki [F19] | sim | alto | — | Cartão com um toque no leitor, já como nota de idioma |
| 14 | Transcrever áudio ou vídeo da pessoa (podcast, aula) para ler e ouvir junto | LingQ "AI Audio Transcription" [F16] | **não** | alto | M | A lição do material aceita texto, .srt, .vtt e EPUB, mas não áudio sem legenda. A Groq oferece Whisper com marcação de tempo por palavra [F15] |
| 15 | Áudio de falantes reais, não sintético | Glossika (gravações de nativos) [F28]; Memrise (vídeos de nativos) [F24] | parcial | médio | M | Só o áudio da VOA é humano; o resto é Kokoro ou a voz do Google |
| 16 | Retorno automático sobre a pronúncia | ELSA (por fonema) [F27]; Speak (em tempo real) [F26]; Busuu Premium Plus [F25]; Clozemaster, modo de fala em 2026 [F22] *(incerto: só fonte secundária)* | **não** | alto | M | Decisão anterior: sem nota automática. Dá para mostrar "o que a máquina entendeu" sem dar nota (recomendação 2). O reconhecimento de fala do Safari não é confiável no PWA instalado [F14] |
| 17 | Conversa por voz com IA | Speak Tutor Calls [F26]; Duolingo Max Video Call e Roleplay [F23]; ELSA com cenários [F27] | parcial | alto | M | `ConversaIa.svelte` conversa por texto, com a chave da Groq |
| 18 | Explicar por que a resposta está errada | Duolingo "Explain My Answer" [F23]; gratuito desde 01/2026 *(incerto: só fonte secundária)* | sim | médio | — | Regras locais, quase-acerto e "Explicar com IA" |
| 19 | Curso de vocabulário por frequência, com lacuna em frase | Clozemaster Fluency Fast Track [F22]; Lingvist [F21]; Readlang escolhe as palavras pela frequência [F20] | parcial | médio | M | Há o motor de palavras, a fábrica e a ordenação por frequência, mas não um "próximas palavras mais frequentes que você não sabe" pronto para o dia |
| 20 | Gerar cartões de um documento com IA, com prévia | RemNote (PDF e notas) [F29]; Brainscape [F31]; Quizlet *(incerto)* [F32] | parcial | baixo | M | A IA só gera frases para a fábrica. A lição do material lê o documento, mas não propõe cartões |
| 21 | Leitura incremental, ou destaques que voltam | SuperMemo [F33]; RemNote (anotações de PDF viram cartões) [F29] | sim | médio | — | Destaques que voltam, com fila própria |
| 22 | Confiança antes da resposta | Brainscape, escala de 1 a 5 [F31] | sim | baixo | — | Nos Contrastes e nos Sons parecidos, sem tocar no FSRS |
| 23 | Curso guiado por nível, com nivelamento | Memrise "My Lessons" [F24]; Busuu [F25]; Duolingo *(incerto)* | parcial | médio | G | A Trilha vai até B1, com 15 capacidades. Ampliá-la depende de conteúdo |
| 24 | App nativo: loja, widget, menu Compartilhar, Siri e Atalhos | AnkiDroid, widgets [F7]; AnkiMobile, URL para estudar um baralho *(incerto, ver F5)* e sem widget [F5]; LingQ no menu Compartilhar [F17] | parcial | médio | G | É PWA. O Tauri 2 compila para iOS *(incerto: não conferido)*, mas publicar exige a conta de desenvolvedor da Apple e manutenção |
| 25 | Progresso da prática igual no celular e no computador | Todos os apps de nuvem *(incerto: genérico)*; Readlang e LingQ guardam no servidor [F16][F20] | parcial | médio | M | A prática fica no IndexedDB do aparelho (`armazem.ts`), com exportação e importação manuais em JSON. As marcas "já sei" já sincronizam pelo arquivo `_ritfer-<aparelho>.jsonl` |

Contagem: o Ritfer tem 10 (sim), 10 em parte e 5 não. Das 15 que faltam no todo ou em parte, 6 têm impacto alto: 5, 6, 10, 14, 16 e 17.

## 3. As 10 recomendações que mais aproximariam o Ritfer dos melhores

Estão em ordem de impacto por esforço para quem estuda todo dia no iPhone.

1. **Número de cartões no ícone e lembrete pelo sistema (capacidade 5).** É o que mais pesa no hábito, e hoje o iPhone não avisa nada.
   - **Primeiro passo (P):** depois de cada resposta e ao abrir, chamar `navigator.setAppBadge(vencidos)`, com `clearAppBadge` quando zerar. Funciona sem servidor, mas no iOS só aparece com a permissão de notificação, pedida num toque da pessoa [F12].
   - **Segundo passo (M):** Web Push com um `cron` no Worker que já existe, enviando um aviso por dia no horário do plano se-então. Para isso, o Worker guardaria a assinatura de push (um identificador, sem dados de estudo). No iOS, só funciona com o app na Tela de Início, que é o caso do dono [F11].
   - **Onde mexer:** `App.svelte` (contagem), `ui/public/sw.js` (eventos `push` e `notificationclick`) e `casca/cloudflare`.
   - **Atenção:** a privacidade em Ajustes precisa dizer o que passa a sair do aparelho.
2. **"O que a máquina entendeu" depois de cada gravação (capacidade 16).** O ELSA e o Speak ganham público com isso [F26][F27].
   - **Como:** enviar a gravação ao Whisper da Groq com a chave que o app já guarda [F15] e mostrar a transcrição alinhada com a frase-alvo pelo mesmo `comparar.ts` do ditado. As palavras que a máquina não reconheceu ficam marcadas.
   - **Sem nota:** é inteligibilidade, não nota, o que respeita a decisão de não dar nota automática.
   - **Onde:** shadowing, Falar sem modelo, 4/3/2, "Agora diga as duas" dos pares e o gravador do estudo.
   - **Por que a Groq:** o reconhecimento de fala do Safari não é confiável no PWA instalado [F14].
3. **Conversa por voz (capacidade 17).**
   - **Como:** a mesma transcrição da recomendação 2 vira a fala da pessoa em `ConversaIa.svelte` e no roleplay. A resposta da IA sai em voz (a do sistema ou a do Google). Um botão de segurar para falar basta; não precisa de chamada contínua.
   - **Por que:** é o centro do Speak e do Duolingo Max [F23][F26].
   - **Depende:** da recomendação 2.
4. **Responder com toques (capacidade 6).** É P e pesa em cada cartão do dia.
   - **Tocar no cartão revela** a resposta.
   - **Zonas configuráveis** depois de revelar: metade esquerda "De novo", direita "Bom", no modo de dois botões, como as zonas do AnkiMobile [F2].
   - **Deslizar** opcional, com um limiar alto para não responder sem querer. Nos dois casos, sempre com o desfazer já existente.
   - **Onde:** `Estudo.svelte` e uma preferência em Ajustes. Respeitar o movimento reduzido.
5. **Mandar texto ao Ritfer de qualquer app (capacidade 10).** O Safari não deixa um PWA receber do menu Compartilhar [F13], mas dá para contornar em P:
   - **Atalho do iOS:** "Estudar no Ritfer", que recebe o texto compartilhado e abre o PWA com o texto no fragmento da URL (`#texto=`), que não vai a servidor nenhum. O Ler abre o texto colado com a cobertura. Junto, uma página de ajuda com o link para instalar o Atalho;
   - **Ler:** um botão "Colar e ler" que lê a área de transferência num toque.
   - **Por que:** é o que o LingQ faz pelo menu Compartilhar [F17]. Sem isso, o leitor fica preso à biblioteca.
6. **Transcrever áudio e vídeo da pessoa para uma lição (capacidade 14).**
   - **Como:** a lição do material passa a aceitar mp3, m4a e mp4 sem legenda. O Whisper da Groq devolve o texto com o tempo de cada palavra [F15]; o app monta um .vtt e abre no `Legendas.svelte`, que já tem frase a frase, palavra, guardar e "Entendi".
   - **Por que:** dá áudio humano de verdade (podcasts, aulas) sem esbarrar em licenças, porque o material é da pessoa. É o "AI Audio Transcription" do LingQ [F16].
   - **Atenção:** limite de 25 MB por envio no plano grátis [F15]; partir arquivos maiores.
7. **Importar .apkg e CSV (capacidade 4).**
   - **Como:** expor no núcleo os importadores do rslib (pacote do Anki e CSV), no app e no PWA, com prévia: quantas notas, em que baralho e o que é duplicado.
   - **Por que:** é a porta de entrada de baralhos prontos (frases, verbos irregulares) e de listas exportadas do Language Reactor e de outros [F19]. Hoje, quem baixa um baralho precisa do Anki do computador.
   - **Onde:** `crates/ritfer-core/src/lib.rs`, `nucleo.ts` e Baralhos.
8. **Editor com imagem e áudio (capacidade 9).**
   - **Como:** no Novo cartão e no Editar, colar uma imagem, tirar foto ou escolher da galeria (`<input type=file accept="image/*" capture>`) e gravar o áudio do campo com o gravador que já existe. Negrito e itálico com Ctrl+B e Ctrl+I, porque a palavra-alvo do motor depende do negrito.
   - **Por que:** é o mínimo do editor do AnkiMobile [F3].
9. **Sincronizar a prática entre aparelhos (capacidade 25).**
   - **Como:** levar os eventos, os erros e as palavras guardadas da prática para o mesmo arquivo de acréscimos por aparelho que já sincroniza as marcas (`_ritfer-<aparelho>.jsonl`), com a mesma junção da importação manual (`armazem.ts`).
   - **Exceção:** as gravações ficam fora (pesadas).
   - **Por que:** o dono usa o iPhone e o PC. Hoje a Trilha, o banco de erros e "Sua semana" mostram números diferentes em cada aparelho.
10. **Palavras do dia por frequência (capacidade 19).**
    - **Como:** no Hoje ou em Praticar, "as próximas 5 a 10 palavras mais frequentes que você ainda não sabe", vindas da lista de frequência do pacote e do motor de palavras conhecidas. Cada uma com a frase mais compreensível do Tatoeba e "Criar os cartões" em lote, na nota de idioma.
    - **Por que:** é o centro do Clozemaster (Fluency Fast Track, por blocos de frequência) e do Lingvist [F21][F22]. O Ritfer tem todas as peças, mas a pessoa precisa achá-las no Ler.

Ficam de fora das 10, para o dono decidir:
- **App nativo para iOS** (Tauri 2 ou outro): resolveria de uma vez o widget, o menu Compartilhar, as notificações sem servidor e o reconhecimento de fala no aparelho. Mas pede a conta paga de desenvolvedor da Apple e a manutenção de uma segunda casca. O AnkiMobile nem tem widget [F5].
- **Áudio de falantes reais no acervo** (capacidade 15): pede uma curadoria de licenças, arquivo por arquivo.
- **Correção por pessoas** (Busuu [F25]): pede uma comunidade e moderação. Não combina com um app sem servidor.
- **Legendas duplas no Netflix** (capacidade 11): só com extensão de navegador no computador; outro produto.

## 4. Fontes

As afirmações sobre outros produtos vieram das páginas abaixo, lidas em 19/12/2026. Onde a página é do próprio fabricante ou de uma loja, isso está dito. Resenhas de terceiros (FluentU, StoryLearning) podem estar desatualizadas.

- [F1] AnkiMobile, ferramentas de estudo (Record Voice, Auto Advance, Scratchpad): https://docs.ankiweb.net/ankimobile/study-tools.md
- [F2] AnkiMobile, tela de estudo (toques configuráveis): https://docs.ankiweb.net/ankimobile/study-screen.md
- [F3] AnkiMobile, edição (câmera, microfone, fotos, formatação): https://docs.ankiweb.net/ankimobile/editing.md
- [F4] AnkiMobile, baralhos compartilhados (página listada no índice do manual, não aberta): https://docs.ankiweb.net/ankimobile/shared-decks.md e https://docs.ankiweb.net/llms.txt
- [F5] Pedidos de widget e notificação no AnkiMobile, ainda abertos: https://forums.ankiweb.net/t/ankimobile-widget/32633 e https://forums.ankiweb.net/t/ios-widgets-notifications-watch-app-other-features/57853. A busca também trouxe a nota da versão 25.07.1, com o esquema de URL `anki://x-callback-url/study?deck=` *(incerto: não abri a nota original)*
- [F6] AnkiDroid 2.25 e os recursos do Anki 26.05 (gravação de áudio nos modelos, CSV, FSRS): https://forums.ankiweb.net/t/ankidroid-2-25-changelog/71237
- [F7] AnkiDroid 2.23 (widgets): https://forums.ankiweb.net/t/ankidroid-2-23-0-changelog/67744
- [F8] Anki 25.07 (FSRS-6, balanceador de carga, dias leves no reagendamento): https://newreleases.io/project/github/ankitects/anki/release/25.07
- [F9] FSRS-7, num artigo: https://arxiv.org/pdf/2610.10548. A adoção pelo Anki ainda está em discussão no fórum: https://forums.ankiweb.net/t/when-will-anki-integrate-fsrs-7/69997
- [F10] Equipe do Anki, junho de 2026 (complementos, instalador): https://forums.ankiweb.net/t/updates-from-the-anki-team-june-2026/70120
- [F11] WebKit, Web Push em apps da Tela de Início (iOS 16.4): https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- [F12] WebKit, Badging API (o selo só aparece com a permissão de notificação; chamada direto da página): https://webkit.org/blog/14112/badging-for-home-screen-web-apps/
- [F13] WebKit, Web Share Target sem suporte, pedido aberto desde 2019: https://bugs.webkit.org/show_bug.cgi?id=194593
- [F14] Reconhecimento de fala em app da Tela de Início no iOS: https://bugs.webkit.org/show_bug.cgi?id=225298 e https://caniuse.com/speech-recognition (suporte parcial e incerto no modo instalado)
- [F15] Groq, voz para texto (Whisper large-v3 e turbo, 25 MB no plano grátis, tempo por palavra): https://console.groq.com/docs/speech-to-text
- [F16] LingQ na App Store (importar Netflix, YouTube e podcasts; AI Audio Transcription): https://apps.apple.com/us/app/lingq-fast-language-learning/id379385811
- [F17] LingQ, suporte do iOS (importar pelo menu Compartilhar do Safari): https://www.lingq.com/en/ios-app-support/
- [F18] Migaku, perguntas frequentes (extensão em YouTube e Netflix, cartão pela tecla Q, app de celular): https://migaku.com/faq/features
- [F19] Language Reactor, exportação para o Anki: https://languagereactor.com/help/export. Loja do Chrome: https://chromewebstore.google.com/detail/language-reactor/hoombieeljmmljlkjmnheibnpciblicm
- [F20] Readlang, "sobre" (palavras escolhidas pela frequência, repetição espaçada): https://readlang.com/about
- [F21] Lingvist na App Store (repetição espaçada, curso adaptativo): https://apps.apple.com/app/id969093402. Resenha: https://www.fluentu.com/blog/reviews/lingvist-review/
- [F22] Clozemaster Pro (escuta, offline): https://clozemaster.com/pro. Resenha (Fluency Fast Track; modo de fala, que seria de 2026): https://storylearning.com/clozemaster-review
- [F23] Duolingo Max: https://blog.duolingo.com/duolingo-max. Que o "Explain My Answer" ficou gratuito em 2026 veio só de fonte secundária *(incerto)*
- [F24] Memrise, mudanças no app e nova experiência (vídeos de nativos, My Lessons): https://www.memrise.com/blog/changes-to-the-memrise-app e https://explore.memrise.com/new-experience
- [F25] Busuu, resenha (correção pela comunidade, Premium Plus com conversa e pronúncia por IA): https://www.fluentu.com/blog/reviews/busuu/
- [F26] Speak, site oficial (conversa com IA, retorno de pronúncia): https://www.speak.com/. Tutor Calls: https://androidauthority.com/speak-ai-tutor-call-3725246
- [F27] ELSA, página de eficácia (do fabricante): https://elsaspeak.com/en/efficacy. App Store (cenários de conversa): https://apps.apple.com/us/app/elsa-learn-and-speak-English/id1083804886
- [F28] Glossika na App Store (áudio de nativos, modo só escuta): https://apps.apple.com/app/id1597902556. Resenha: https://fluentu.com/blog/reviews/glossika
- [F29] RemNote, cartões de PDF por IA e FSRS 6: https://remnote.com/pdf_to_cards e https://www.remnote.com/user/language-learners
- [F30] Mochi (markdown, IA para frases de exemplo; sem linha própria na tabela): https://mochi.cards/
- [F31] Brainscape (confiança de 1 a 5, cartões por IA): https://en.wikipedia.org/wiki/Brainscape
- [F32] Quizlet (Magic Notes e Study Guides, limites do plano grátis): https://www.techlearning.com/how-to/what-is-quizlet-and-how-can-i-teach-with-it *(incerto: as fontes divergem)*
- [F33] SuperMemo, leitura incremental: https://en.wikipedia.org/wiki/Incremental_reading

## 5. O que está bom

- O núcleo do Anki 26.11 deixa o Ritfer com o mesmo algoritmo e as mesmas opções do Anki oficial. Nenhum app de idioma comercial deixa a pessoa otimizar o FSRS com os próprios dados.
- O leitor i+1, a fábrica com frases reais, o cartão de um toque e os destaques que voltam já juntam o que o LingQ, o Readlang, o Migaku e o SuperMemo fazem separados.
- A prática (ditado, pares, 4/3/2, reconstrução, escada de produção) é mais variada que a do Clozemaster ou do Lingvist, e tudo funciona sem conta e sem servidor.

## 6. O que não consegui verificar

- **Fontes:** muitas páginas foram lidas pelo resumo da ferramenta de busca, não abertas uma a uma; as abertas foram [F1], [F2], [F3], [F6], [F10], [F12] e [F15]. Preços, datas de lançamento e números de outros produtos ficaram de fora de propósito.
- **No iPhone:**
  - se o `setAppBadge` e o Web Push funcionam no iPhone do dono com o PWA atual;
  - se o `getUserMedia` grava no PWA instalado (`idioma.md` também lista isso como não verificado).
- **Tauri 2 no iOS:** não conferi se compila para iOS nem o custo de manter.
- **Auto Advance:** não testei se a opção do Anki é ignorada na tela de estudo do Ritfer; só li o código.
