# Paridade: o Ritfer diante dos apps de estudo e de línguas

Conferido em 22/12/2026. Cada linha é uma função que a pessoa percebe usando. A decisão diz o que o Ritfer pretende: **melhor** que os outros, **igual** ou **não fazer**.

**Como ler**

- **não verificado**: não foi achado numa fonte aberta. Não quer dizer que o app não tenha a função.
- **†**: visto só no trecho devolvido pela busca; a página não foi aberta. Trate como indício.
- **pago**: a fonte diz que exige assinatura. Preços mudam por país, loja e promoção.
- **Fonte**: os códigos levam à lista no fim. Eles sustentam as células dos concorrentes; a coluna do Ritfer vem da leitura do código deste repositório, não de teste em aparelho.

## Primeiro uso

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Começar sem criar conta | não verificado | não verificado | não verificado | não verificado | sim (AnkiWeb é à parte) | não verificado | não verificado | sim | melhor | Estudar na hora, sem cadastro, é vantagem rara. | [A4](https://docs.ankiweb.net/syncing.html) |
| Nivelamento no começo | sim | sim† | não verificado | não verificado | não verificado | não verificado | não verificado | sim (em Praticar) | melhor | Deveria ser oferecido na primeira abertura, por língua. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [B6](https://help.busuu.com/hc/en-us/articles/16526383831569-What-is-a-Placement-Test) |
| Perguntar o objetivo | não verificado | sim (plano de estudo) | não verificado | não verificado | não verificado | não verificado | não verificado | sim (3 perguntas) | igual | Já existe; precisa valer para qualquer matéria. | [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) |
| Conteúdo pronto no primeiro minuto | sim | sim | sim | sim | parcial (baralhos compartilhados) | não verificado | não verificado | parcial (Ler e Praticar, só inglês) | melhor | Quem começa do zero encontra o app sem cartões. | [D1](https://apps.apple.com/us/app/duolingo-language-lessons/id570060128) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [A10](https://github.com/ankitects/anki/releases/tag/26.11) |
| Trazer dados do Anki | não verificado | não verificado | não verificado | não verificado | sim | não verificado | sim | sim (.colpkg e AnkiWeb) | melhor | Entra com histórico, mídia e agendamento. | [A7](https://docs.ankiweb.net/importing/intro.html) [R4](https://www.remnote.com/feature/spaced-repetition) |

## Estudo com cartões

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Repetição espaçada | não verificado | parcial (revisão) | sim | sim | sim (SM-2 e FSRS) | sim | sim | sim (FSRS do Anki) | igual | Mesmo núcleo do Anki. | [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [A8](https://apps.apple.com/us/app/ankimobile-flashcards/id373493387) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) [R4](https://www.remnote.com/feature/spaced-repetition) |
| Ajustar a retenção desejada | não verificado | não verificado | não verificado | sim (Pro: ajustes de revisão) | sim | não verificado | não verificado | sim | igual | Já vem do núcleo. | [A5](https://docs.ankiweb.net/deck-options.html) [C2](https://www.clozemaster.com/pro) |
| Poupar dias da semana | não verificado | não verificado | não verificado | não verificado | sim (Easy Days) | não verificado | não verificado | sim | igual | Dias de descanso já ligados aos dias leves. | [A5](https://docs.ankiweb.net/deck-options.html) |
| Modo para data de prova | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | sim (Exam Scheduler) | sim (plano por data) | melhor | Concurso e prova são uso principal. | [R1](https://www.remnote.com/pricing) [R4](https://www.remnote.com/feature/spaced-repetition) |
| Digitar a resposta e ver a diferença | sim | não verificado | não verificado | sim (transcrever) | sim | não verificado | não verificado | sim | igual | Comparação do próprio Anki. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [A6](https://docs.ankiweb.net/templates/fields.html) |
| Lacuna (cloze) | não verificado | não verificado | não verificado | sim | sim | não verificado | sim | sim | igual | Estuda e cria. | [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [A2](https://docs.ankiweb.net/editing.html) [R1](https://www.remnote.com/pricing) |
| Oclusão de imagem | não verificado | não verificado | não verificado | não verificado | sim | não verificado | sim | sim (cria um dos dois modos) | igual | Falta agrupar máscaras e escrever na imagem. | [A10](https://github.com/ankitects/anki/releases/tag/26.11) [R1](https://www.remnote.com/pricing) |
| Fórmulas (MathJax/LaTeX) | não verificado | não verificado | não verificado | não verificado | sim | não verificado | sim (LaTeX) | não (texto cru) | igual | Sem isso, exatas e concursos ficam de fora. | [A2](https://docs.ankiweb.net/editing.html) [A8](https://apps.apple.com/us/app/ankimobile-flashcards/id373493387) [R1](https://www.remnote.com/pricing) |
| Ouvir o cartão (voz sintética) | sim | sim | parcial (pago para importados) | sim | sim | sim | não verificado | sim | igual | Voz do sistema ou chave do Google. | [D1](https://apps.apple.com/us/app/duolingo-language-lessons/id570060128) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L2](https://www.lingq.com/blog/lingq-free-vs-premium/) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [A6](https://docs.ankiweb.net/templates/fields.html) [Q2](https://www.trustpilot.com/review/quizlet.com) |
| Furigana sobre o japonês | não verificado | não verificado | não verificado | não verificado | sim | não verificado | não verificado | não verificado no app | igual | Obrigatório para a prova em japonês. | [A6](https://docs.ankiweb.net/templates/fields.html) |
| Gravar a própria voz e comparar | não verificado | não verificado | não verificado | não verificado | sim | não verificado | não verificado | sim (tecla G) | igual | Já existe no estudo. | [A1](https://docs.ankiweb.net/studying.html) |
| Dica escondida no cartão | não verificado | não verificado | não verificado | não verificado | sim | não verificado | não verificado | sim | igual | Mesma sintaxe do Anki. | [A6](https://docs.ankiweb.net/templates/fields.html) |
| Explicar por que errou | sim | não verificado | sim (tutor Lynx) | sim (Explain) | não verificado | sim (Ask Quizlet) | sim (tutor, pago) | parcial (regras locais; IA com chave) | melhor | Explicação precisa funcionar sem chave. | [D6](https://blog.duolingo.com/courses-teach-advanced-content/) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) [R1](https://www.remnote.com/pricing) |
| Desfazer a última resposta | não verificado | não verificado | não verificado | não verificado | sim (no navegador, 26.10) | não verificado | não verificado | sim | melhor | Ritfer desfaz até no fim da sessão. | [A9](https://forums.ankiweb.net/t/ankimobile-26-10-is-out/74202) |
| Adiar, suspender, marcar, bandeira | não verificado | não verificado | não verificado | parcial (ignorar, dominar†) | sim | não verificado | não verificado | sim | igual | Igual ao Anki. | [A1](https://docs.ankiweb.net/studying.html) [C3](https://forum.clozemaster.com/t/keyboard-shortcuts-not-listed-no-help-in-general/7948) |
| Modo de múltipla escolha com os próprios cartões | sim (nas lições) | não verificado | sim (quizzes, pago) | não verificado | não verificado | sim (Learn) | sim (quiz) | não | melhor | Ajuda no começo de matéria nova, fora do FSRS. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [L2](https://www.lingq.com/blog/lingq-free-vs-premium/) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) [R2](https://feedback.remnote.com/rss/changelog.xml) |
| Simulado / teste gerado do material | não verificado | sim (testes de progresso) | não verificado | não verificado | não verificado | sim (Practice Test) | sim (exames, pago) | não | melhor | Quem faz concurso pensa em simulado. | [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) [R1](https://www.remnote.com/pricing) |
| Jogo com o material | sim (mini-jogos) | não verificado | não verificado | não verificado | não verificado | sim (Charms) | não verificado | não | não fazer | Distrai do estudo e é reclamado. | [D10](https://superpowerdaily.com/posts/duolingo-users-criticize-ai-errors-and-lesson-limits-as-its-daily-audience-grows) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) |

## Criar e importar

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Criar cartão à mão | não verificado | não verificado | sim (LingQ da palavra) | sim (coleções, Pro) | sim | sim | sim | sim | igual | Editor no próprio cartão. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C2](https://www.clozemaster.com/pro) [A2](https://docs.ankiweb.net/editing.html) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) [R1](https://www.remnote.com/pricing) |
| Negrito, listas, cores | não verificado | não verificado | não verificado | não verificado | sim | não verificado | sim | parcial (só negrito) | igual | Itálico, lista e sublinhado bastam. | [A2](https://docs.ankiweb.net/editing.html) [R3](https://help.remnote.com/en/articles/7893440-keyboard-shortcuts) |
| Imagem no cartão pelo editor | não verificado | não verificado | não verificado | não verificado | sim | não verificado | sim | não (só na oclusão) | igual | Falta básica para faculdade e trabalho. | [A2](https://docs.ankiweb.net/editing.html) [R1](https://www.remnote.com/pricing) |
| Gravar áudio dentro da nota | não verificado | não verificado | não verificado | não verificado | sim | parcial (gravar aula) | parcial (gravar aula) | não | igual | Essencial em língua. | [A2](https://docs.ankiweb.net/editing.html) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) [R2](https://feedback.remnote.com/rss/changelog.xml) |
| Cartões a partir de texto colado | não verificado | não verificado | parcial (importar lição) | não verificado | não verificado | sim | sim (pago por créditos) | parcial (palavra do leitor) | melhor | Meta: texto qualquer vira sessão em 2 minutos. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) [R1](https://www.remnote.com/pricing) |
| Cartões a partir de PDF | não verificado | não verificado | não verificado | não verificado | não verificado | sim (upload) | sim | não | melhor | Apostila em PDF é o material de quem presta concurso. | [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) [R1](https://www.remnote.com/pricing) |
| Cartões a partir de áudio ou aula gravada | não verificado | não verificado | sim (importa áudio) | não verificado | não verificado | sim | sim | não (só legenda pronta) | igual | Transcrição depende de chave; vem depois. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) [R2](https://feedback.remnote.com/rss/changelog.xml) |
| Captura rápida de fora do app | não verificado | não verificado | sim (importar) | sim (Quick Capture) | não verificado | não verificado | não verificado | parcial (Atalho do iOS e colar) | igual | Já há caminho; falta ficar fácil. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [C2](https://www.clozemaster.com/pro) |
| Importar CSV / planilha | não verificado | não verificado | não verificado | parcial (coleções†) | sim | sim (colar†) | sim† | sim | igual | Já tem prévia e escolha de colunas. | [C3](https://forum.clozemaster.com/t/keyboard-shortcuts-not-listed-no-help-in-general/7948) [A7](https://docs.ankiweb.net/importing/intro.html) [Q4](https://help.quizlet.com/hc/en-us/articles/360029977151-Creating-sets-by-importing-content) [R5](https://www.remnote.com/feature/flashcard-maker) |
| Importar baralho .apkg | não verificado | não verificado | não verificado | não verificado | sim | não verificado | sim† | sim | igual | Já existe. | [A7](https://docs.ankiweb.net/importing/intro.html) [R5](https://www.remnote.com/feature/flashcard-maker) |
| Exportar os dados | não verificado | não verificado | parcial (vocabulário) | parcial (limitado†) | sim | parcial (copiar texto†) | parcial (oclusão para Anki, beta) | sim (.colpkg) | melhor | Falta exportar um baralho só. | [L6](https://forum.lingq.com/t/lingq-70-an-analysis-of-user-comments/2622890) [C3](https://forum.clozemaster.com/t/keyboard-shortcuts-not-listed-no-help-in-general/7948) [A7](https://docs.ankiweb.net/importing/intro.html) [Q4](https://help.quizlet.com/hc/en-us/articles/360029977151-Creating-sets-by-importing-content) [R2](https://feedback.remnote.com/rss/changelog.xml) |
| Compartilhar um baralho com colega | não verificado | não verificado | não verificado | não verificado | sim (baralhos compartilhados) | sim | não verificado | não | igual | Exportar e receber .apkg resolve sem servidor. | [A10](https://github.com/ankitects/anki/releases/tag/26.11) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) |

## Línguas: lição

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Lições curtas em sequência | sim | sim | não (sem trilha) | parcial (coleções por frequência) | não verificado | não verificado | não verificado | parcial (Trilha, 15 capacidades) | melhor | É o que mais falta para quem começa. | [D1](https://apps.apple.com/us/app/duolingo-language-lessons/id570060128) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L4](https://www.lingq.com/blog/lingq-review/) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Conteúdo até o B2 nas cinco línguas | sim | não verificado | sem níveis fixos | não verificado | não traz curso | não verificado | não verificado | não (só inglês) | igual | Régua mínima das cinco línguas. | [D6](https://blog.duolingo.com/courses-teach-advanced-content/) [D9](https://duolingodata.com/) [L4](https://www.lingq.com/blog/lingq-review/) |
| Cursos de outras línguas além do inglês | sim (40+) | sim (até 14) | sim (50+) | sim (50+) | qualquer baralho | não verificado | qualquer assunto | não | igual | Espanhol, francês, alemão e japonês. | [D1](https://apps.apple.com/us/app/duolingo-language-lessons/id570060128) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Vocabulário por frequência | não verificado | não verificado | não verificado | sim | não verificado | não verificado | não verificado | sim (palavras do dia) | igual | Já existe para inglês. | [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Frases em contexto | sim | sim | sim | sim | depende do baralho | não verificado | não verificado | sim (Tatoeba) | igual | Base boa e com tradução. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Material próprio vira lição | não verificado | não verificado | sim | parcial (coleções) | não verificado | parcial | parcial | sim (texto, EPUB, legenda) | melhor | Sem limite e sem pagar. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [L2](https://www.lingq.com/blog/lingq-free-vs-premium/) [C2](https://www.clozemaster.com/pro) |

## Línguas: ouvir

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Exercícios de escuta | sim | não verificado | sim | sim (pago†) | não verificado | não verificado | não verificado | sim (ditado e outros 6) | melhor | Variedade já é maior; falta nas outras línguas. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [L4](https://www.lingq.com/blog/lingq-review/) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Audição com mãos livres | sim (DuoRadio) | não verificado | sim (playlists) | sim (Radio, beta) | não verificado | sim (Podcasts) | não verificado | sim (Escuta e Rádio) | melhor | Falta provar com a tela bloqueada no iPhone. | [D6](https://blog.duolingo.com/courses-teach-advanced-content/) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) |
| Mudar a velocidade | não verificado | não verificado | parcial (falta 0,9x) | sim (fala) | não verificado | não verificado | não verificado | sim | igual | 0,7x, 0,85x e 1x. | [L6](https://forum.lingq.com/t/lingq-70-an-analysis-of-user-comments/2622890) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Vídeo com legendas e toque na palavra | não verificado | sim (vídeo-flashcards) | sim | não verificado | não verificado | não verificado | não verificado | sim (arquivo seu) | igual | Sem puxar de plataformas de terceiros. | [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [L2](https://www.lingq.com/blog/lingq-free-vs-premium/) |

## Línguas: falar

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Repetir e falar frases | sim | sim | não é foco | sim | parcial (gravar) | não verificado | não verificado | sim (gravação) | igual | Gravar e comparar já existe. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L4](https://www.lingq.com/blog/lingq-review/) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [A1](https://docs.ankiweb.net/studying.html) |
| Reconhecimento automático do que se disse | sim | sim (Premium Plus) | não verificado | sim | não verificado | não verificado | não verificado | parcial (Whisper com chave própria) | melhor | Quase ninguém cria chave de API. | [D7](https://blog.duolingo.com/october-2026-update/) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Conversa com IA por voz | sim (Video Call) | sim (AI Conversations) | sim (Lynx, chat) | não verificado | não verificado | não verificado | sim (voz, pago) | não (texto, com chave) | não fazer | Custa servidor; manter texto com chave. | [D8](https://www.sec.gov/Archives/edgar/data/0001562088/000162828026069474/q3fy26duolingo9-30x26share.htm) [B2](https://www.busuu.com/en/how-to/corrections) [L4](https://www.lingq.com/blog/lingq-review/) [R2](https://feedback.remnote.com/rss/changelog.xml) |
| Situações encenadas (roleplay) | sim | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | sim (roteirizado) | igual | Roteiro local funciona sem rede. | [D5](https://blog.duolingo.com/guide-to-duolingo-practice-hub/) |
| Correção por falantes nativos | não verificado | sim | sim (escrita) | não verificado | não verificado | não verificado | não verificado | não | não fazer | Exige comunidade, servidor e moderação. | [B2](https://www.busuu.com/en/how-to/corrections) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) |

## Línguas: ler e escrever

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Biblioteca de textos graduados | sim (Stories) | não verificado | sim | sim (Wikipedia) | não verificado | não verificado | não verificado | sim (1.186 textos, inglês) | igual | Precisa existir nas outras línguas. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Toque na palavra mostra o sentido | não verificado | não verificado | sim | sim (Quick Capture traduz) | não verificado | não verificado | não verificado | sim | igual | Já mostra pronúncia e sentidos. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Palavras pintadas pelo que se sabe | não verificado | não verificado | sim | não verificado | não verificado | não verificado | não verificado | sim | igual | Ponto forte; manter nas cinco. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [L2](https://www.lingq.com/blog/lingq-free-vs-premium/) |
| Perguntas sobre o texto | sim | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | sim | igual | Geradas do próprio texto. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) |
| Escrita livre com correção | não verificado | sim (comunidade) | sim (pago/tutores) | não verificado | não verificado | não verificado | não verificado | sim (32 regras locais) | melhor | Correção imediata e sem enviar o texto. | [B2](https://www.busuu.com/en/how-to/corrections) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) |
| Escrever sistemas novos (kana, traço) | sim | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | não | igual | Japonês sem kana não é curso. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) |

## Línguas: gramática

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Exercícios de gramática | sim | sim | não (só explicação) | sim (desafios, Pro) | não verificado | não verificado | não verificado | sim (contrastes, transformar) | melhor | Feitos para erros de brasileiro. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L4](https://www.lingq.com/blog/lingq-review/) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Explicação de gramática à mão | não verificado | sim (Smart Review) | sim (guias) | sim (explicações) | não verificado | não verificado | não verificado | parcial (regra após responder) | melhor | Falta um lugar para consultar antes de errar. | [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Lista dos próprios erros | sim (Mistakes) | sim (Mistake Repair†) | não verificado | não verificado | não verificado | não verificado | não verificado | sim (banco de erros) | igual | Já reaparece até acertar três vezes. | [D5](https://blog.duolingo.com/guide-to-duolingo-practice-hub/) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) |

## Caminho e progresso

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Mostrar o que vem a seguir | sim (path) | sim (plano) | não | parcial (plano de hoje) | parcial (fila do dia) | não verificado | parcial | parcial (Hoje e Trilha) | melhor | Um próximo passo só, para línguas e matérias. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L4](https://www.lingq.com/blog/lingq-review/) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [A1](https://docs.ankiweb.net/studying.html) |
| Nível estimado | sim (Score) | sim (certificado) | parcial (palavras conhecidas) | não verificado | não verificado | não verificado | sim (domínio, pago) | parcial (nivelamento e palavras) | igual | Só número medido, com o que ele significa. | [D6](https://blog.duolingo.com/courses-teach-advanced-content/) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L4](https://www.lingq.com/blog/lingq-review/) [R1](https://www.remnote.com/pricing) |
| Estatísticas detalhadas | não verificado | não verificado | sim (pago) | sim (Pro) | sim | sim (retenção) | não verificado | sim (Progresso e gráficos do Anki) | melhor | Já supera; falta ficar legível. | [L2](https://www.lingq.com/blog/lingq-free-vs-premium/) [C2](https://www.clozemaster.com/pro) [A3](https://docs.ankiweb.net/stats.html) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) |
| Calendário do ano | não verificado | não verificado | parcial (dias recentes) | não verificado | sim | não verificado | não verificado | sim | igual | Já existe. | [L3](https://forum.lingq.com/t/daily-goal-coins-streak-activity-level/2622125) [A3](https://docs.ankiweb.net/stats.html) |
| Retrospectiva anual | sim | não verificado | não verificado | sim | não verificado | não verificado | não verificado | sim | igual | Já existe para a prática. | [D1](https://apps.apple.com/us/app/duolingo-language-lessons/id570060128) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Certificado | não verificado | sim | não verificado | não verificado | não verificado | não verificado | não verificado | não | não fazer | Sem prova supervisionada, não vale nada. | [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) |

## Hábito e motivação

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Sequência de dias | sim | não verificado | sim | sim | não verificado | não verificado | não verificado | sim (com folgas e volta) | melhor | Sem penhasco: a ofensiva não zera à toa. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [L3](https://forum.lingq.com/t/daily-goal-coins-streak-activity-level/2622125) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Proteger ou recuperar a sequência | sim (pago e gemas) | sim (Premium Plus†) | sim (5.000 moedas) | sim (Streak Saves) | não verificado | não verificado | não verificado | sim (grátis, ganho estudando) | melhor | Proteção nunca vendida. | [D1](https://apps.apple.com/us/app/duolingo-language-lessons/id570060128) [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [L3](https://forum.lingq.com/t/daily-goal-coins-streak-activity-level/2622125) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Meta diária | não verificado | sim (plano) | sim | sim | parcial (limites) | não verificado | não verificado | sim | igual | Já existe. | [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L3](https://forum.lingq.com/t/daily-goal-coins-streak-activity-level/2622125) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [A5](https://docs.ankiweb.net/deck-options.html) |
| Lembrete no celular | não verificado | sim | não verificado | sim | não verificado | não verificado | não verificado | sim (push no PWA) | igual | Um por dia, só se não estudou. | [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Número de cartões no ícone | não verificado | não verificado | não verificado | não verificado | sim | não verificado | não verificado | sim | igual | Já existe. | [A9](https://forums.ankiweb.net/t/ankimobile-26-10-is-out/74202) |
| Ligas e placar | sim | sim† | sim (desafios) | sim | não verificado | não verificado | não verificado | não | não fazer | Exige conta e servidor; pressiona. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [B5](https://help.busuu.com/hc/en-us/articles/16902244416913-What-is-a-leaderboard) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Amigos | sim | sim | não verificado | não verificado | não verificado | sim | não verificado | não | não fazer | Mesmo motivo. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) [B2](https://www.busuu.com/en/how-to/corrections) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) |
| Vidas ou energia que travam o estudo | sim (grátis) | não verificado | não verificado | sim (limite diário no grátis) | não | sim (limite de rodadas†) | sim (créditos de IA) | não | não fazer | Estudar nunca deve ser bloqueado. | [D4](https://blog.duolingo.com/duolingo-energy/) [C2](https://www.clozemaster.com/pro) [A8](https://apps.apple.com/us/app/ankimobile-flashcards/id373493387) [Q6](https://quizlet.com/upgrade) [R1](https://www.remnote.com/pricing) |
| Conquistas e prêmios | sim | não verificado | sim (moedas) | sim (pontos) | não verificado | não verificado | não verificado | parcial (marcos com data) | igual | Marcos reais bastam. | [D1](https://apps.apple.com/us/app/duolingo-language-lessons/id570060128) [L3](https://forum.lingq.com/t/daily-goal-coins-streak-activity-level/2622125) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) |
| Sons e animação de acerto | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | sim | melhor | Peça do acabamento, com opção de desligar. | código do Ritfer |

## Computador

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Atalhos de teclado no estudo | não verificado | não verificado | sim (quebraram no 7.0†) | sim (opcionais†) | sim | sim (setas e espaço†) | sim (configuráveis) | sim | melhor | Falta remapear e mostrar na tela. | [B3](https://www.trustpilot.com/review/www.busuu.com) [L6](https://forum.lingq.com/t/lingq-70-an-analysis-of-user-comments/2622890) [C3](https://forum.clozemaster.com/t/keyboard-shortcuts-not-listed-no-help-in-general/7948) [A1](https://docs.ankiweb.net/studying.html) [Q5](https://quizlet.com/blog/7-tips-and-tricks-for-studying-on-quizlet) [R3](https://help.remnote.com/en/articles/7893440-keyboard-shortcuts) |
| Paleta de comandos ou busca global | não verificado | não verificado | não verificado | não verificado | sim (trocar de baralho) | não verificado | sim (Omnibar) | sim (Ctrl K) | igual | Deve achar ações, não só cartões. | [A1](https://docs.ankiweb.net/studying.html) [R3](https://help.remnote.com/en/articles/7893440-keyboard-shortcuts) |
| Seleção e ações em lote | não verificado | não verificado | sim (7.0) | não verificado | sim | não verificado | não verificado | sim | igual | Já existe. | [L6](https://forum.lingq.com/t/lingq-70-an-analysis-of-user-comments/2622890) [A9](https://forums.ankiweb.net/t/ankimobile-26-10-is-out/74202) |
| Ordenar a lista por coluna | não verificado | não verificado | não verificado | não verificado | sim | não verificado | não verificado | não | igual | Esperado em tela larga. | [A9](https://forums.ankiweb.net/t/ankimobile-26-10-is-out/74202) |
| Renomear, mover, excluir baralhos | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | não (só criar) | igual | Hoje obriga a abrir o Anki. | código do Ritfer |
| Arrastar arquivo para dentro | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | não | melhor | No computador é o gesto natural de importar. | código do Ritfer |
| Vários itens lado a lado em tela larga | não verificado | não verificado | sim (vídeo e texto) | não verificado | não verificado | não verificado | sim (abas e documentos) | parcial (colunas em algumas telas) | melhor | Computador tão bom quanto o celular. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [R2](https://feedback.remnote.com/rss/changelog.xml) |
| App instalado no computador | sim (web) | sim (web) | sim (web) | sim (web) | sim | sim (web) | sim | sim (PWA e Windows) | igual | Já existe. | [D6](https://blog.duolingo.com/courses-teach-advanced-content/) [B2](https://www.busuu.com/en/how-to/corrections) [L2](https://www.lingq.com/blog/lingq-free-vs-premium/) [C2](https://www.clozemaster.com/pro) [A10](https://github.com/ankitects/anki/releases/tag/26.11) [R2](https://feedback.remnote.com/rss/changelog.xml) |

## Sem internet

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Estudar offline no celular | não verificado | pago† | pago | pago | sim | parcial (app†) | sim† | sim | melhor | Tudo offline e de graça. | [B4](https://help.busuu.com/hc/en-us/articles/16526881245713-Can-I-learn-offline) [L2](https://www.lingq.com/blog/lingq-free-vs-premium/) [C2](https://www.clozemaster.com/pro) [A8](https://apps.apple.com/us/app/ankimobile-flashcards/id373493387) [Q3](https://help.quizlet.com/hc/en-us/articles/360030565412-Studying-offline-with-Quizlet-mobile-apps) [R5](https://www.remnote.com/feature/flashcard-maker) |
| Baixar áudio antes | não verificado | sim† (por capítulo) | sim (pago) | sim (automático no Wi-Fi) | sim (mídia no aparelho) | não verificado | não verificado | sim | igual | Já há pacote de áudio. | [B4](https://help.busuu.com/hc/en-us/articles/16526881245713-Can-I-learn-offline) [L2](https://www.lingq.com/blog/lingq-free-vs-premium/) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [A8](https://apps.apple.com/us/app/ankimobile-flashcards/id373493387) |
| Sincronizar entre aparelhos | sim | sim | sim | não verificado | sim (grátis) | sim† | sim | parcial (cartões sim, prática não) | melhor | Celular e computador mostram números diferentes. | [D6](https://blog.duolingo.com/courses-teach-advanced-content/) [A4](https://docs.ankiweb.net/syncing.html) [Q3](https://help.quizlet.com/hc/en-us/articles/360030565412-Studying-offline-with-Quizlet-mobile-apps) [R1](https://www.remnote.com/pricing) |

## Acessibilidade

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Aumentar a letra | não verificado | não verificado | sim (Dynamic Type) | não verificado | não verificado | não verificado | sim (zoom) | sim (80% a 150%) | igual | Falta seguir o ajuste do iPhone. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [R2](https://feedback.remnote.com/rss/changelog.xml) |
| Leitor de tela | não verificado | não verificado | sim (declarado) | não verificado | não verificado | não verificado | não verificado | não verificado em aparelho | melhor | Há rótulos e avisos; falta testar com VoiceOver. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) |
| Reduzir movimento | não verificado | não verificado | sim | não verificado | não verificado | não verificado | não verificado | sim | igual | Três opções em Aparência. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) |
| Cor não é o único sinal | não verificado | não verificado | sim | não verificado | não verificado | não verificado | não verificado | não verificado | igual | Palavra pintada precisa de outro sinal. | [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) |
| Pular exercício de som ou microfone | sim (desliga escuta) | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | sim (filtros) | igual | Já existe no Praticar. | [D3](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) |
| Tema escuro | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | não verificado | sim | igual | Três opções. | código do Ritfer |

## Preço e dados da pessoa

| Função | Duolingo | Busuu | LingQ | Clozemaster | Anki | Quizlet | RemNote | Ritfer hoje | Decisão | Por quê | Fonte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Uso completo de graça | parcial (energia e anúncios) | parcial | parcial (20 palavras, 5 importações) | parcial | sim (iOS pago) | parcial | parcial | sim | melhor | Diferencial principal. | [D4](https://blog.duolingo.com/duolingo-energy/) [D10](https://superpowerdaily.com/posts/duolingo-users-criticize-ai-errors-and-lesson-limits-as-its-daily-audience-grows) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L2](https://www.lingq.com/blog/lingq-free-vs-premium/) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [A8](https://apps.apple.com/us/app/ankimobile-flashcards/id373493387) [Q2](https://www.trustpilot.com/review/quizlet.com) [R1](https://www.remnote.com/pricing) |
| Preço pago (loja dos EUA ou site) | Super US$ 9,99 a 119,99 (R$ 179,90 e 224,90 no BR) | Premium 12 meses US$ 70 a 138,99 | US$ 14,99/mês | US$ 8,99 ou 12,99/mês | US$ 24,99 só iOS | US$ 9,99 a 44,99 | Pro US$ 8/mês | grátis | igual | Manter grátis. | [D1](https://apps.apple.com/us/app/duolingo-language-lessons/id570060128) [D2](https://apps.apple.com/br/app/duolingo-li%C3%A7%C3%B5es-de-idiomas/id570060128) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [L1](https://apps.apple.com/us/app/lingq-language-learning/id379385811) [C1](https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075) [A8](https://apps.apple.com/us/app/ankimobile-flashcards/id373493387) [Q1](https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125) [R1](https://www.remnote.com/pricing) |
| Sem anúncio | não (grátis) | não (grátis) | não verificado | não verificado | sim (iOS) | não (grátis) | não verificado | sim | igual | Manter. | [D1](https://apps.apple.com/us/app/duolingo-language-lessons/id570060128) [B1](https://apps.apple.com/us/app/busuu-language-learning/id379968583) [A8](https://apps.apple.com/us/app/ankimobile-flashcards/id373493387) [Q2](https://www.trustpilot.com/review/quizlet.com) |
| Dados só no aparelho | não verificado | não verificado | não verificado | não verificado | sim (sync opcional) | não verificado | sim† (offline primeiro) | sim | igual | Sem rastreador. | [A4](https://docs.ankiweb.net/syncing.html) [R5](https://www.remnote.com/feature/flashcard-maker) |
| Código aberto | não verificado | não verificado | não verificado | não verificado | sim | não verificado | não verificado | sim (AGPL) | igual | Manter. | [A10](https://github.com/ankitects/anki/releases/tag/26.11) |

## As 10 lacunas que mais pesam

A lista é a de 22/12/2026. Em 24/12/2026 estão fechadas a 1 (as cinco línguas têm pacote com áudio), a 2 (lição pronta e Trilha de 45 capacidades), a 3 (texto, tabela, foto e PDF viram cartões, com prévia), a 4 (imagem, áudio, código e fórmula), a 6 (12 matérias prontas), a 7 (kana, kanji, furigana e escrita pelo teclado japonês) e a 9. Continuam abertas a 5, em parte (há prova com data, mas não simulado), a 8 e a 10.

1. **Só há inglês.** Não existem pacotes de espanhol, francês, alemão nem japonês (`ui/public/pacotes` tem só `en`). O Duolingo anuncia conteúdo até o B2 nas cinco [D6].
2. **Não há um caminho do zero para seguir.** A Trilha é uma lista de 15 capacidades e a prática é um catálogo; quem começa precisa escolher sozinho. Duolingo e Busuu entregam a próxima lição [D3, B1].
3. **Transformar material em cartões é trabalho manual.** Não há cartões a partir de PDF, foto ou texto inteiro. Quizlet e RemNote fazem [Q1, R1]. É o que separa o app do uso em prova, faculdade e concurso.
4. **O editor não aceita imagem, áudio nem fórmula, e o MathJax aparece como texto cru.** Baralhos de exatas ficam ilegíveis [A2, R1].
5. **Só existe um jeito de estudar os próprios cartões** (mostrar e dar nota, além de digitar e lacuna). Falta teste de múltipla escolha e simulado, fora do FSRS [Q1, B1].
6. **Quem começa do zero não tem cartões prontos.** O acervo é de textos e exercícios de inglês; nada de outras matérias e nenhum baralho para escolher.
7. **O japonês ainda não tem base:** ensino de kana e kanji, escrita pelo teclado japonês e furigana conferida na tela [D3, A6].
8. **A prática fica presa no aparelho.** Erros, palavras guardadas e Trilha diferem entre celular e computador (a sincronização leva os cartões e os dias, não os exercícios).
9. **No computador faltam gestos básicos:** arrastar arquivo, ordenar a lista por coluna, renomear, mover e excluir baralhos (o núcleo só expõe `baralho_criar`).
10. **Ouvir a fala da pessoa exige uma chave de API própria** e a conversa com IA é só por texto. Duolingo, Busuu e Clozemaster reconhecem a fala no próprio app [D7, B1, C1].

## Fontes

Todas consultadas em 22/12/2026.

- **D1** — App Store EUA, versão 7.152.1: https://apps.apple.com/us/app/duolingo-language-lessons/id570060128
- **D2** — App Store Brasil: https://apps.apple.com/br/app/duolingo-li%C3%A7%C3%B5es-de-idiomas/id570060128
- **D3** — blog oficial, 02/12/2024: https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/
- **D4** — blog oficial, 03/07/2025: https://blog.duolingo.com/duolingo-energy/
- **D5** — blog oficial, 18/02/2026: https://blog.duolingo.com/guide-to-duolingo-practice-hub/
- **D6** — blog oficial, 22/04/2026: https://blog.duolingo.com/courses-teach-advanced-content/
- **D7** — blog oficial, 19/10/2026: https://blog.duolingo.com/october-2026-update/
- **D8** — carta aos acionistas, 3º tri de 2026: https://www.sec.gov/Archives/edgar/data/0001562088/000162828026069474/q3fy26duolingo9-30x26share.htm
- **D9** — levantamento não oficial, 18/12/2026: https://duolingodata.com/
- **D10** — reportagem da WIRED republicada, 18/12/2026: https://superpowerdaily.com/posts/duolingo-users-criticize-ai-errors-and-lesson-limits-as-its-daily-audience-grows
- **B1** — App Store EUA, versão de 13/12/2026: https://apps.apple.com/us/app/busuu-language-learning/id379968583
- **B2** — página oficial: https://www.busuu.com/en/how-to/corrections
- **B3** — avaliações de usuários, ago–dez/2026: https://www.trustpilot.com/review/www.busuu.com
- **B4** — ajuda oficial †: https://help.busuu.com/hc/en-us/articles/16526881245713-Can-I-learn-offline
- **B5** — ajuda oficial †: https://help.busuu.com/hc/en-us/articles/16902244416913-What-is-a-leaderboard
- **B6** — ajuda oficial †: https://help.busuu.com/hc/en-us/articles/16526383831569-What-is-a-Placement-Test
- **L1** — App Store EUA, versão 7.0.2 de 04/12/2026: https://apps.apple.com/us/app/lingq-language-learning/id379385811
- **L2** — blog oficial, atualizado em 30/11/2026: https://www.lingq.com/blog/lingq-free-vs-premium/
- **L3** — fórum oficial, 19/08/2026: https://forum.lingq.com/t/daily-goal-coins-streak-activity-level/2622125
- **L4** — blog oficial, atualizado em 01/12/2026: https://www.lingq.com/blog/lingq-review/
- **L5** — fórum oficial, 19/02/2026: https://forum.lingq.com/t/updates-february-19-2026/2540679
- **L6** — fórum oficial, nov–dez/2026: https://forum.lingq.com/t/lingq-70-an-analysis-of-user-comments/2622890
- **C1** — App Store EUA, versões até 3.26.0 (dez/2026): https://apps.apple.com/us/app/clozemaster-language-learning/id1149199075
- **C2** — página oficial do Pro: https://www.clozemaster.com/pro
- **C3** — fórum oficial e base de ajuda † (sem data recente): https://forum.clozemaster.com/t/keyboard-shortcuts-not-listed-no-help-in-general/7948
- **A1** — manual oficial: https://docs.ankiweb.net/studying.html
- **A2** — manual oficial: https://docs.ankiweb.net/editing.html
- **A3** — manual oficial: https://docs.ankiweb.net/stats.html
- **A4** — manual oficial: https://docs.ankiweb.net/syncing.html
- **A5** — manual oficial: https://docs.ankiweb.net/deck-options.html
- **A6** — manual oficial: https://docs.ankiweb.net/templates/fields.html
- **A7** — manual oficial: https://docs.ankiweb.net/importing/intro.html
- **A8** — App Store EUA, versão 26.10.3 de 12/12/2026: https://apps.apple.com/us/app/ankimobile-flashcards/id373493387
- **A9** — fórum oficial, 03/11/2026: https://forums.ankiweb.net/t/ankimobile-26-10-is-out/74202
- **A10** — notas da versão, 09/12/2026: https://github.com/ankitects/anki/releases/tag/26.11
- **Q1** — App Store EUA, versão 10.65 de 14/12: https://apps.apple.com/us/app/quizlet-more-than-flashcards/id546473125
- **Q2** — avaliações de usuários, até 16/12/2026: https://www.trustpilot.com/review/quizlet.com
- **Q3** — ajuda oficial † (texto antigo): https://help.quizlet.com/hc/en-us/articles/360030565412-Studying-offline-with-Quizlet-mobile-apps
- **Q4** — ajuda oficial †: https://help.quizlet.com/hc/en-us/articles/360029977151-Creating-sets-by-importing-content
- **Q5** — blog oficial †: https://quizlet.com/blog/7-tips-and-tricks-for-studying-on-quizlet
- **Q6** — página de preço † (recusou acesso direto): https://quizlet.com/upgrade
- **R1** — página de preço oficial: https://www.remnote.com/pricing
- **R2** — registro de versões oficial, out–dez/2026: https://feedback.remnote.com/rss/changelog.xml
- **R3** — ajuda oficial: https://help.remnote.com/en/articles/7893440-keyboard-shortcuts
- **R4** — página oficial: https://www.remnote.com/feature/spaced-repetition
- **R5** — páginas oficiais † (offline e importação): https://www.remnote.com/feature/flashcard-maker
