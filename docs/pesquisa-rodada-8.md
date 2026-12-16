# Pesquisa: o que outras ferramentas de idioma têm (rodada 8, 15/12/2026)

Pergunta: o que outras ferramentas de aprender idiomas têm e o Ritfer ainda não tem, e o que vale trazer. Três partes, nas conversas da validação (`Flashcards/validacao/conversas.md`):
1. levantamento amplo (25 ou mais recursos, com app de origem, evidência e encaixe sem servidor);
2. aprofundamento da lista consolidada (notas de valor e custo, desenho dos melhores, dificuldades de brasileiros, fontes de áudio);
3. o plano resultante, com objeções e o desempate das divergências.

Quem respondeu:
- **As três partes:** ChatGPT, Gemini, Perplexity e DeepSeek.
- **Muse:** só a parte 1, numa conversa nova (na antiga respondeu "não consigo ajudar").
- **Grok:** ficou fora, no limite do plano grátis.
- As notas por IA estão em `Flashcards/validacao/rodada-8-notas.md`.

Sobre os números e as fontes:
- Os números de estudos abaixo foram citados pelas IAs. Eu não os conferi, salvo onde está dito "conferido".
- Os links de Reddit e Zhihu que o DeepSeek deu são de busca, não de posts.

## O que entra, em ordem

### Fase 1: o que aproveita o que já existe

**Caixa de candidatos.** Durante a leitura, um toque guarda a palavra com a frase de origem, e a pessoa escolhe depois o que vira cartão.
- A Muse a pôs em primeiro lugar: é "a porteira" de tudo que gera candidatos (legendas, ditado, escrita). Sem triagem, eles viram dívida de revisão.
- Fica fora da coleção, deduplicada por lema e classe gramatical. O sentido fica com a pessoa: sem desambiguação, o app não sabe qual é.
- Ordem sugerida: frequência, vezes encontrada e se existe frase i+1.
- Itens velhos vão para um arquivo, com aviso; nada se apaga sem avisar.

**Ditado por frase.** Ouvir, digitar e comparar palavra a palavra.
- Normaliza caixa, pontuação e contrações, mas não trata *can't* como *can*.
- Aceita uma lista de variantes (US/UK, okay/OK).
- Erro de grafia e erro de escuta ficam separados pelo CMUdict: uma palavra homófona ou quase homófona da certa é erro de grafia; uma de pronúncia diferente é erro de escuta.
- Medida: a taxa de acerto em frases **não treinadas** do mesmo nível.

**Contrastes gramaticais para brasileiros.** Começa com 8 a 10 padrões bem curados, não 30.
- Padrões: present perfect × passado, for/since, regência (depend on, good at, married to, listen to), artigos e incontáveis, auxiliares em perguntas e negativas, 3ª pessoa, there is × "tem", it como sujeito.
- A resposta é digitada ou uma escolha justificada. Cloze só onde a resposta é delimitada.
- Só entram frases em que uma alternativa é claramente a natural.
- Falsos cognatos (actually, pretend, push, college, parents) são vocabulário, num tipo de cartão à parte.

**Baratos, que entram junto:**
- **"Consultar":** rever sem contar. Fica separado de "Estudar", não mexe no FSRS nem nas estatísticas e não aparece como alternativa a uma revisão vencida. As cinco concordaram. Reler vale menos que recuperar, por isso não é estudo.
- Aviso de "você está adicionando novos rápido demais" (por exemplo, novos acima das revisões por 7 dias).
- Ouvir em áudio os cartões de hoje, sem marcar revisão (o 磨耳朵 do 墨墨 e do 每日英语听力).
- Teclado completo no Windows, com atalhos fixos primeiro.
- Leitura ajustável: espaçamento, largura e tamanho.
- Exportar as palavras conhecidas.

### Fase 2

**Cartão que começa pelo áudio.**
- Um tipo de cartão à parte, ligado por opção, palavra a palavra, com os irmãos enterrados. Dobrar todas as palavras dobraria a carga.
- Tem histórico próprio no FSRS, porque reconhecer ouvindo é outra capacidade.

**Importador de legendas mínimo (.srt/.vtt com áudio ou vídeo local).**
- Abrir, navegar por frase, repetir e pausar no fim da frase.
- Quatro IAs o puseram antes do HVPT: alimenta o ditado, o cartão de áudio e o shadowing com conteúdo real.
- Só arquivos da pessoa; nada é distribuído.

**Frase-âncora com transferência.** Desempate da divergência (a):
- A frase do cartão fica fixa nas revisões.
- Uma frase nova da mesma palavra e do mesmo sentido aparece como **transferência**: depois da resposta, ou a cada 3 ou 4 acertos, ou em intervalos longos. Ela é registrada à parte e não rebaixa a nota do FSRS.
- Iniciantes recebem contextos mais previsíveis.
- O que as IAs citaram:
  - a favor de variar: experimentos de recuperação com frases variáveis (PNAS) e uma meta-análise de 20 estudos, d = 0,44;
  - contra trocar sempre: em prática espaçada, a diversidade dificultou a recuperação (Mak, Hsiao & Nation, 2021);
  - um estudo de 2025 com bilíngues português–inglês: variar ajudou a recuperação, e repetir acelerou o processamento.

**Registro local de experimentos.** Sorteia grupos por cartão (por exemplo, frase fixa × variada; com cartão de áudio × sem) e mede no próprio aparelho. Montado uma vez, serve a todas as fases.

### Fase 3

**Áudio gerado no Windows.** Kokoro (Apache-2.0) e, talvez, Piper.
- As cinco disseram que o iPhone não gera voz neural no navegador de forma usável. A Perplexity citou relatos:
  - o processo de GPU do Safari quebrou num iPhone 16 Pro;
  - em WASM, a voz ficou mais lenta que o tempo real, com 5 a 16 s de silêncio entre frases;
  - o iOS mata a aba entre 1,5 e 2 GB.
- O iPhone só toca arquivos prontos.

**Pares mínimos com várias vozes (HVPT).** É a evidência mais forte da pesquisa: a Perplexity citou uma meta-análise de 79 estudos, g = 0,92 antes/depois e 0,67 contra controle. O ganho é menor na fala do que na percepção.
- Fica fora do FSRS.
- Usa estímulos controlados e várias vozes por par.
- Começa pelo que tem fonte para brasileiros: vogal inserida depois de consoante final e em encontros (pick/picky, stop → "estop") e oclusivas finais.
- Depois vêm /ɪ/–/iː/, /æ/–/ɛ/, th e /ŋ/ final.
- Pares de controle nunca treinados medem a generalização.

**Leitor com áudio por frase.** Frase destacada, parar no fim. Usa o mesmo pipeline de áudio.

**Shadowing simples.**
- Loop A–B, velocidade sem mudar o tom (`preservesPitch`, a testar no Safari).
- Três tentativas guardadas, fora da coleção.
- Sem forma de onda: ela não é retorno pedagógico.

**Capturar o trecho de áudio das legendas.**
- No Windows, com recorte.
- No iPhone, só texto e tempos, porque recortar áudio é pesado demais lá.

### Fase 4

**Escrita curta com banco de erros.** O original fica guardado, e só os erros confirmados pela pessoa viram exercício. Desempate da divergência (c):
- regras próprias para os erros de brasileiros em todos os aparelhos;
- o LanguageTool completo (Java) no Windows;
- um dia de prova de conceito no Safari do iPhone com **LingoTweaker** (porta em Rust do LanguageTool, com WASM; LGPL-2.1+) ou **nlprule** (Rust, MIT/Apache; regras derivadas do LanguageTool 5.2, de abril de 2021). Medir memória, tempo e cache offline com textos de 100, 500 e 1.000 palavras.

**"Pergunte sobre a frase".** Com a chave do usuário, só depois de uma tentativa escrita, rotulado como sugestão. Tutores de IA erram em gramática sutil.

**Fala conectada.** Ditado de reduções e ligações (want to, going to, would have), depois do ditado simples e dos pares.

### Depois, com ideias da Muse que nenhuma outra trouxe

- **Página da palavra:** todos os encontros reais da palavra no que a pessoa leu ou ouviu. Os encontros não contam como revisão (Lute).
- **Expressões como unidade:** phrasal verbs, colocações e expressões rastreados como uma coisa só, e cartões presos a um sentido (Lute, Satori Reader). O Gemini também pediu colocações.
- **Gramática marcada no leitor por regras:** presente perfeito, passiva, condicional, used to (Mirinae).
- **Clínica de sanguessugas:**
  - classifica a causa provável da falha: sentido, forma, som, ortografia ou cartão ambíguo;
  - gera um contraste com o item confundido;
  - procura cartões duplicados ou que entregam a resposta (WaniKani).
- **Andaime que desaparece:** IPA e tradução só no que ainda não foi dominado; o mesmo trecho volta só com áudio, depois com lacunas (Du Chinese, Satori).
- **Preparar uma obra:** importar um livro, filme ou roteiro de entrevista e estudar antes as palavras frequentes dele, na ordem em que aparecem (JPDB, VocabSieve).
- **Treinos práticos:**
  - números, datas, preços, horários e telefones;
  - compreensão depois da leitura (Todaii, Du Chinese).
- **Busca pela palavra só ouvida:** por som aproximado, IPA parcial ou letras faltando (Pleco, Akebi).
- **Simulador de carga:** antes de adicionar muitos novos ou de mudar a retenção.
- **Diálogos roteirizados:** pacotes locais de entrevista, reunião e viagem, sem chatbot (Eggbun).

## O que não fazer (consenso)

- **Nota automática de pronúncia.** A Perplexity citou duas medições:
  - num estudo de 2026 com coreanos, a IA deu notas mais altas que os humanos e "alucinou";
  - o reconhecimento de fala acertou 90,25% com nativos e 72,45% com aprendizes.

  Mostrar o que foi ouvido, nunca uma nota.
- **Conversa ilimitada com IA, tutor dependente de servidor e IA que corrige tudo.**
- **Social, ranking, XP, ligas e streak com culpa.**
- **Minerar tudo.** Nem toda palavra desconhecida vira cartão.
- **Contar como conhecida a palavra só vista**, sem recuperação.
- **Tradução permanente ou legenda dupla sempre ligada.** Vira muleta.
- **Letras de música.** Direitos autorais e alinhamento difícil.
- **Copiar código GPL/AGPL de terceiros** (VocabSieve, asbplayer, Yomitan) sem conferir a compatibilidade. Reimplementar a ideia é o caminho.

## Dados e licenças citados

| Fonte | Para quê | Licença (como as IAs disseram) |
|---|---|---|
| Common Voice | vozes humanas variadas | CC0. Desde a versão 23.0 sai só pelo Mozilla Data Collective, cujos termos pedem que não se espelhe o conjunto inteiro (ChatGPT). Recortar palavras exige alinhamento |
| Áudio do Tatoeba | frases faladas | **Licença escolhida por quem gravou** (conferido no wiki e no FAQ do Tatoeba). O padrão novo é CC BY 4.0; antes era "sem licença para uso externo"; há CC BY-NC. Guardar a licença por arquivo |
| LibriVox | leitura longa | domínio público nos EUA (pode não valer em outros países) |
| Kokoro-82M | voz neural local | pesos Apache-2.0; ONNX de ~300 MB, Q8 de ~90 MB; dependências do pipeline com GPLv3 |
| Piper | voz neural leve | o projeto passou de rhasspy/piper (MIT) para OHF-Voice/piper1-gpl (GPL-3.0-or-later); vozes com licença própria |
| Open English WordNet | sentidos, sinônimos | CC BY 4.0 |
| Leipzig Corpora | frequência e contexto | CC BY 4.0 |
| CMUdict | pares mínimos, grafia × escuta | BSD |
| LanguageTool / nlprule / LingoTweaker | correção | LGPL-2.1+ (regras); nlprule MIT/Apache (código) |
| Whisper (whisper.cpp, Transformers.js) | eco de fala, transcrição | MIT / Apache-2.0; no iPhone, só depois de testar memória |
| Lute v3 | referência de leitor com termos e expressões | MIT |

## O que mudou no plano de produto

- **Itens novos:** caixa de candidatos; ditado; contrastes gramaticais; "Consultar"; cartão de áudio; importador de legendas; frase-âncora com transferência; HVPT; leitor com áudio; shadowing simples; escrita com banco de erros.
- **Itens que ficam:** o que já existe (fábrica i+1, produção de verbos, escuta, gravador, relatórios) continua.
- **Mudança de decisão:**
  - a voz neural no iPhone sai da lista de possibilidades;
  - o áudio passa a ser gerado no Windows e entregue pronto.
