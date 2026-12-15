# Pesquisa de produto (15/12/2026)

Pergunta feita às seis IAs da validação (ChatGPT, Gemini, Perplexity, DeepSeek, Grok e Muse, nas mesmas conversas de `Flashcards/validacao/conversas.md`), mais uma busca própria. Cinco receberam três pranchas da coleção de demonstração; o ChatGPT e a Perplexity receberam só texto (o plano grátis não aceitou anexo). Os números abaixo são das fontes citadas pelas IAs, não medidos aqui; quando duas fontes discordam, está dito.

## 1. Extensões do Anki: o que entra no Ritfer

Citadas por quase todas, nesta ordem de valor para o Ritfer:

| Extensão | O que faz | Decisão |
|---|---|---|
| HyperTTS / AwesomeTTS | áudio falado no cartão, em lote, com vozes do Google, da Microsoft e outras | **Entrou em parte** (voz do sistema, `{{tts}}` do Anki). Falta gerar e guardar áudio neural como mídia (seção 4) |
| FSRS Helper | adiar, antecipar, dispersar irmãos, dias fáceis, pausa planejada | O plano de retomada cobre parte; faltam dispersão de irmãos e adiar/antecipar um bloco com prévia |
| Review Heatmap | calendário de constância | A linha do ritmo já faz o papel; um modo "grade" opcional é barato |
| AnkiMorphs / FrequencyMan | ordena novos por palavras desconhecidas (i+1) ou frequência | Próximo: ordenação opcional dos novos |
| AnkiConnect + Yomitan | captura de frase de um texto real | Trazer a função (captura dentro do app), não a porta local aberta |
| See Previous Card Ratings | notas anteriores no estudo | Barato: vira detector de cartão-problema |
| Image Occlusion | ocultar partes de imagem | Já é nativo no rslib; falta a tela de criação |
| Edit Field During Review | corrigir no estudo | **Já existe** (tecla E) |
| Advanced Browser | colunas na busca | Em parte: vencimento, lapsos e retenção como colunas |

Não trazer: Ankimon, Leaderboard, confete e temas (gamificação e cosmética, contra a proposta). A Muse cita, pela Mindomax, que dos 100 add-ons mais bem avaliados 42 não eram atualizados desde antes do Anki 23.10: depender de add-on é depender de abandono, e no celular nenhum roda.

## 2. Do que as pessoas mais reclamam no Anki

1. Interface datada e curva de entrada (todas as seis).
2. Acúmulo depois da pausa vira culpa e abandono (Muse, ChatGPT, Grok, Perplexity). O plano de retomada é a resposta, e é o diferencial.
3. Sincronização que perde revisões ou pede para escolher um lado (DeepSeek: "a dor nº 1"; Muse cita casos no fórum oficial). Estados em linguagem humana e backup antes da completa já existem.
4. App de iPhone pago (todas; a Muse cita pedido de preço regional no fórum oficial, com R$ 149,90). O PWA grátis é vantagem direta.
5. Criar cartões consome o tempo de estudar (Muse, ChatGPT, DeepSeek).
6. "Difícil" usado como "errei" (DeepSeek, Muse). O aviso de saúde já existe; falta o aviso no momento.
7. Modernizar perdendo densidade gera revolta: o redesenho do AnkiMobile 26.10 irritou quem queria lista densa (Muse, DeepSeek, Grok). Lição: bonito sem perder densidade.

## 3. O que os outros fazem melhor

- **Captura com contexto** (Language Reactor, Migaku, LingQ, Readwise): a frase vira cartão com áudio e fonte, sem montar à mão. Maior ganho apontado por ChatGPT, Muse e Grok.
- **Palavras conhecidas e cobertura** (LingQ, Migaku): "você conhece 92% das palavras deste texto" (Muse), calculável localmente com o baralho de frases.
- **Escuta mãos-livres** (Clozemaster Radio, 墨墨背单词 "磨耳朵"): frase, pausa, tradução, sem alterar o agendamento (Muse, DeepSeek).
- **Gravar e comparar / shadowing** (Memrise, 不背单词): **entrou** (gravador no estudo).
- **Formatos progressivos** (Quizlet Learn): múltipla escolha antes da escrita, como modo opcional fora do FSRS.
- **Markdown como entrada** (Mochi) e **cartão ligado à fonte** (RemNote, Readwise).
- **Mnemônico como campo** (Memrise "mems"), mostrado depois de errar.

## 4. Voz, escuta e fala

Medido nesta máquina (15/12):
- No Chrome, `speechSynthesis` lista 21 vozes, entre elas as do Google (online) em inglês e português.
- **No app Windows (WebView2), só duas: Microsoft Daniel e Maria, ambas pt-BR, locais.** As vozes do Google não existem fora do Chrome, e as "Natural" da Microsoft não aparecem para o WebView2.
- O rslib tem `AllTtsVoices` e `WriteTtsStream` (WinRT), que gravam áudio com as mesmas vozes instaladas.

Consenso das seis: voz do sistema como padrão (feito); **áudio neural gerado uma vez e guardado como mídia da coleção** (HyperTTS faz isso), com a chave do próprio usuário, nunca embutida no app; gravar e comparar (feito); reconhecimento de fala só experimental (no WebView2 os eventos podem não disparar; no PWA do iPhone há fontes que discordam). Custos citados (a confirmar na conta antes de decidir): Google WaveNet e Standard com 4 milhões de caracteres grátis por mês e Neural2/Chirp 3 HD com 1 milhão (Perplexity, Muse, ChatGPT); Azure com 0,5 milhão grátis (Muse, Perplexity). A Muse e o DeepSeek desaconselham o endpoint não oficial do Edge.

## 5. O que tinha cara de IA no visual

Consenso: violeta de acento sobre azul-marinho quase preto, um raio só e sombra suave em tudo, navegação e seletores em pílula, cinza pequeno em todo metadado, cartões flutuando dentro de cartões (DeepSeek, Muse, Gemini, ChatGPT, Grok). Também: frases de demonstração "geradas em lote" (Gemini). O que já é autêntico e deve crescer: a linha do ritmo com a pausa nomeada, o compasso, o plano com consequência e o texto sem culpa (Muse, DeepSeek).

Transições com função sugeridas: o cartão sai na direção da nota (Muse), a linha do ritmo desenha só na primeira abertura do dia (Muse), o número do plano anima ao mudar (já existe), a batida que voa (já existe).

## 6. Logo

Direções: barra dupla de compasso com uma batida (DeepSeek, Gemini), linha do ritmo em miniatura (Muse), compasso incompleto (ChatGPT), metrônomo geométrico (Gemini), "R" de batidas (Grok, Muse). Escolha e motivo em `docs/marca.md`.

## 7. Próximos passos, em ordem

1. Áudio neural guardado como mídia, com a chave do usuário (decisão dele: custo e conta).
2. Captura de frase com contexto (colar frase, marcar a palavra, tradução e áudio, revisar antes de virar cartão).
3. Fila de escuta mãos-livres das revisões do dia.
4. Ordenação i+1 dos novos e detector de cartão-problema.
5. Tela de criação de oclusão de imagem.

Fontes que as IAs citaram e que foram conferidas como existentes nesta pesquisa: [Awesome Add-ons, fórum do Anki](https://forums.ankiweb.net/t/awesome-add-ons/54116), [HyperTTS](https://forums.ankiweb.net/t/hypertts-spirtual-successor-to-awesometts/17143), [TTS no manual do Anki](https://docs.ankiweb.net/faqs/text-to-speech-support.md), [Learning curve, fórum do Anki](https://forums.ankiweb.net/t/learning-curve-for-anki/7574), [Capterra, avaliações do Anki](https://www.capterra.com/p/229584/Anki/reviews/), [RemNote: alternativas ao Anki](https://www.remnote.com/blog/best-anki-alternatives) (blog de concorrente).
