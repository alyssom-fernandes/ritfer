# Pesquisa: o que os apps de curso de massa têm (rodada 9, 15/12/2026)

A rodada 8 (`docs/pesquisa-rodada-8.md`) foi para ferramentas de imersão e de repetição espaçada. Esta cobre os apps de curso que milhões de pessoas usam:
- **Globais:** Duolingo (com Max, Video Call, Roleplay, Explain My Answer, Stories, Adventures, DuoRadio, Practice Hub e Score), Babbel, Busuu, Memrise, Rosetta Stone, Pimsleur, Mondly, LingoDeer, Drops, Lingvist e Mango.
- **De fala com IA:** Speak, Praktika, ELSA e Cake.
- **De aula e de conversa com gente:** Falou, Open English, Cambly, HelloTalk e Tandem.
- **De vídeo:** FluentU e Dreaming Spanish.
- **De massa na Ásia:** 流利说, 开言英语, 扇贝, 百词斩, 不背单词, 墨墨, 每日英语听力, 网易有道, Teuida e Airlearn.

**As seis IAs responderam:** ChatGPT, Gemini, Perplexity, DeepSeek, Muse e Grok. A Muse e o Grok receberam um pedido resumido.
- Briefing: `Flashcards/validacao/briefing-rodada-9.md`.
- Notas por IA: `Flashcards/validacao/rodada-9-notas.md`.
- Os números e as notícias de mercado abaixo foram citados por elas e não foram conferidos.

## O que funciona por baixo da gamificação

As seis chegaram à mesma tese, que a Perplexity resumiu melhor: **lição curta e diária, próximo passo claro, repetição espaçada por item e retorno imediato.** O resto é embrulho.
- O que mais irrita os usuários é o que **pune**: energia, corações, ofensiva que zera, notificação com culpa.
- Também irrita o que **some**: recurso removido, progresso perdido num redesenho.
- E o que **cobra cedo**: paywall depois da primeira lição, renovação automática.

O Ritfer não deve virar "um Duolingo menor" (ChatGPT). O caminho é trazer o miolo pedagógico desses apps para dentro do que já existe: FSRS, leitor, fábrica e motor de palavras conhecidas.

## As ideias, agrupadas

Entre parênteses: o app de origem e quantas IAs, das seis, apontaram a ideia.

### Estrutura e orientação

1. **Hub de prática** (Duolingo Practice Hub; 4 IAs). Uma aba que junta "Erros", "Palavras frágeis", "Ouvir", "Falar", "Ler" e "Vídeo", sem energia. O Ritfer já tem quase tudo espalhado; o hub dá o atalho.
2. **Reparar o erro com um exercício novo** (Busuu Mistake Repair, Speak "Made For You"; 5 IAs).
   - Um erro recorrente gera uma tentativa **diferente** do mesmo padrão, e não a repetição do mesmo cartão.
   - Liga-se ao banco de erros e aos contrastes gramaticais da rodada 8.
3. **Trilha guiada aberta, opcional, para iniciantes** (Duolingo, Busuu, Babbel, Falou, 开言英语; 5 IAs).
   - Não é trilha única travada: é um **mapa de capacidades** ("consigo me apresentar", "pedir", "contar o que fiz ontem", "falar do trabalho") (Muse).
   - Avança por **evidência de domínio**, não por "concluir" (ChatGPT), e quem já sabe pula por teste.
   - Cada unidade é curta: diálogo, a regra no momento do uso, produção e revisão.
   - A espinha dorsal é a biblioteca graduada; o Tatoeba é apoio, porque não é currículo e tem qualidade desigual.
   - É um pacote local (JSON) que alimenta cartões e leitor; não substitui o FSRS.
   - A Perplexity sugeriu uma trilha **derivada**: a próxima lição é calculada a partir das palavras frequentes que a pessoa não sabe.
   - Para o Alyssom (intermediário), é o item menos urgente.
4. **Módulos por objetivo** (Falou, ELSA, Open English, 开言英语; 6 IAs).
   - Temas: entrevista, reunião, apresentação, explicar um problema, pedir esclarecimento, viagem, restaurante.
   - Precisam de diálogos próprios revisados: um pacote CC0, como o acervo de textos.
5. **Nivelamento por habilidade, com faixa e incerteza** (Lingvist, Babbel, 流利说; 5 IAs).
   - Teste de 2 minutos: reconhecimento por faixas de frequência e algumas de produção. O Lingvist prevê ~2.000 palavras a partir de ~50.
   - O resultado semeia o motor de palavras conhecidas.
   - Não declara um nível CEFR exato a partir de dez perguntas.
6. **Progresso compreensível** (Dreaming Spanish, Duolingo Score; 5 IAs).
   - Mostra horas de leitura e de escuta, vocabulário estimado, cobertura de textos ("você entende 92% deste") e domínio por habilidade.
   - "Progresso na trilha" e "domínio estimado" aparecem separados.
   - O contador de horas foi a mecânica que a Perplexity achou mais adequada ao Ritfer.
7. **Plano de trás para frente por data** (百词斩, 扇贝; Muse; o DeepSeek já tinha apontado na rodada 8). Calcula a carga diária a partir da data de uma prova ou entrevista, com teto.

### Formatos de exercício (a escada de produção)

O princípio, da Muse e do ChatGPT: recuperar, produzir e receber retorno ajuda; só reconhecer entre opções ajuda pouco. Cada formato tem uma função; nada de "tela com vinte minijogos".

8. **Produção em escada** (Duolingo, Speak, LingoDeer; 4 IAs): escolher → montar com blocos → completar → digitar → falar → conversar. Os blocos somem conforme o domínio; servem de andaime, não substituem digitar.
9. **Tocar as palavras que ouviu, na ordem** (Duolingo; 4 IAs). Treina a segmentação da fala ligada ("excelente para inglês", Muse). É o degrau antes do ditado.
10. **Recall graduado em áudio, só pela voz** (Pimsleur; 5 IAs): a frase em português, uma pausa para a pessoa falar em inglês, depois a resposta. É uma extensão da escuta mãos-livres que o Ritfer já tem.
11. **Histórias e "rádio" com perguntas de compreensão** (Duolingo Stories e DuoRadio, 每日英语听力; 6 IAs).
    - Perguntas de inferência e de compreensão global sobre os textos da biblioteca, e áudio curto com transcrição que aparece depois.
    - A pergunta não deve virar prova de memória do enredo.
12. **Diálogo desmontado, reconstruído e falado linha a linha** (Mango, Falou; 3 IAs):
    - ouvir o diálogo, ver os blocos, reconstruir a ordem;
    - falar cada fala (com a tradução em português, como no Falou);
    - comparar com o nativo.
13. **Roleplay roteirizado offline, com objetivo e reparo dentro da cena** (Duolingo Adventures, Rosetta Chat Missions, Teuida; 4 IAs). Pacotes locais com falas ramificadas; o erro é corrigido na própria cena ("você quis dizer…?"). Sem chatbot.
14. **Exercícios de sistema** (Muse, ChatGPT; alto valor para B1):
    - transformar a frase (tempo, pessoa, voz, pergunta, negativa);
    - corrigir a frase errada, de preferência com os erros reais da pessoa;
    - escolher a forma natural entre duas quase iguais;
    - comparar duas estruturas.
15. **Produção oral sem modelo** (Muse, ChatGPT): responder uma pergunta falada com frase própria, descrever uma imagem (foto da própria pessoa), recontar um texto. Grava-se; sem nota automática.
16. **Toque no verbo para ver a conjugação em contexto** (Mondly; 3 IAs). Barato, com as formas do Wiktionary.
17. **Dublagem de clipe** (流利说, Cake; 3 IAs): shadowing com contexto, usando o vídeo e a legenda da própria pessoa (o importador da rodada 8).
18. **Regra antes ou no momento do uso** (Babbel, Airlearn, LingoDeer; 3 IAs): nota gramatical curta ligada ao ponto em estudo, nunca apostila.
19. **Revisão por cenário ou tema** (Memrise, Drops; ChatGPT): revisar o vocabulário de uma situação, além da fila global do FSRS.

### Explicação e IA

20. **"Por que errei?"** (Duolingo Explain My Answer; as 6 IAs).
    - Primeiro regras próprias, que citam a regra e o contraste em português.
    - Depois, opcionalmente, a IA com a chave do usuário, sempre depois de uma tentativa.
21. **IA com a chave do usuário** (ChatGPT, Muse, Perplexity), para:
    - diálogos curtos por objetivo, com o vocabulário que a pessoa conhece;
    - reformular uma frase para mais simples ou mais avançado;
    - **lição a partir do material da pessoa:** texto, foto, PDF ou a descrição de uma vaga de emprego (Praktika, Lingvist, Rosetta Studio);
    - correção de escrita por categoria.
22. **Cuidados com a IA:**
    - toda saída de IA entra como candidata revisável, nunca vira cartão sozinha;
    - o app diz claramente que, com IA remota, o texto sai do aparelho;
    - a chave fica no cofre do sistema no Windows; no PWA, com aviso;
    - um limite protege contra custo descontrolado.

### Hábito sem culpa (as 6 IAs)

23. **Meta pequena escolhida pela pessoa:** minutos ou revisões, com teto; o mínimo pode ser "só abrir o app".
24. **Constância que nunca zera:**
    - "5 de 7 dias esta semana", "semana boa" ou "dias estudados este mês", no lugar de "quebrou a sequência";
    - dias de descanso automáticos ou planejados;
    - retorno depois de pausa com plano, que o Ritfer já tem, sem "recuperar os dias perdidos".
25. **Resumo discreto da sessão** (ChatGPT): o que foi praticado, sem confete.
26. **Um lembrete:**
    - no horário escolhido e no contexto da pessoa, com intenção de implementação ("depois do café, dez minutos"; ChatGPT);
    - só funciona no Windows: o PWA do iPhone não notifica sem servidor.
27. **Marcos reais, discretos:** 100 palavras aprendidas, 30 dias de estudo.
28. **Retrospectiva do ano feita no aparelho** (Perplexity): factual, sem comparação com ninguém.

## O que não fazer (as 6 IAs)

- **Punição e pressão:** energia, corações e qualquer bloqueio de estudo por erro; ofensiva que zera, congelamento vendido e mascote triste ou notificação com culpa.
- **Placar:** XP, moedas, baús, ligas, ranking e feed social.
- **Nota única:** de pronúncia ou de proficiência, sem evidência e sem incerteza. Se houver retorno de fala, mostra a transcrição, o trecho duvidoso e deixa contestar.
  - Divergência: o Grok sugeriu um "score leve de similaridade"; as outras cinco são contra.
- **IA no centro:** avatar ou IA como núcleo obrigatório, e conversa ilimitada.
- **Catálogo fechado:** trilha travada que impede usar o próprio material ou pular o que já sabe.
- **Formatos caros ou fracos:** AR/VR; combinar pares e escolher imagem como estudo principal (só aquecimento ou para substantivos concretos); traçado de letras para o inglês.

## Notícias de mercado (citadas pelas IAs, não conferidas)

- **Duolingo:**
  - o Max está sendo encerrado (o DeepSeek diz que em novembro de 2026), e o Video Call vai para o Super;
  - o Explain My Answer ficou grátis em vários cursos;
  - o Practice Hub é grátis desde fevereiro de 2026.
- **Memrise:** removeu o MemBot, os AI Buddies, o Immerse e o Exam Prep em dezembro de 2026.
- **Open English:** 2.457 reclamações no Reclame Aqui entre junho e novembro de 2026 (cancelamento, renovação, cobrança).
- **Falou:** avaliações brasileiras reclamam do reconhecimento de fala que rejeita pronúncias corretas e da assinatura antecipada.
- **Avaliações escritas de 1 a 2 estrelas** (500 avaliações recentes da App Store dos EUA por app; ChatGPT): Busuu 8%, Duolingo 17%, Rosetta 29%, Memrise 31%, Babbel 39%; e Tandem 53%.

## Como entra no plano (rodadas 8 e 9 juntas)

- **Fase 1:**
  - da rodada 8: caixa de candidatos, ditado, contrastes gramaticais;
  - **novos:** "Por que errei?" com regras locais; reparar o erro com exercício novo; hub de prática;
  - **hábito sem culpa:** meta pequena, constância que não zera, dias de descanso, resumo da sessão;
  - **baratos:** "Consultar", aviso de novos rápidos demais, ouvir os cartões de hoje, teclado, leitura ajustável, exportar.
- **Fase 2:**
  - da rodada 8: cartão de áudio, importador de legendas, frase-âncora, registro de experimentos;
  - **novos:** tocar as palavras que ouviu; produção em escada; recall graduado em áudio; histórias e "rádio" com perguntas; toque no verbo.
- **Fase 3:**
  - da rodada 8: áudio gerado no Windows, pares mínimos, leitor com áudio, shadowing;
  - **novos:** dublagem de clipe; diálogo desmontado e falado linha a linha; nivelamento por habilidade; progresso compreensível (horas, vocabulário, cobertura).
- **Fase 4:**
  - da rodada 8: escrita com banco de erros, IA com a chave do usuário, fala conectada;
  - **novos:** trilha aberta por capacidades e módulos por objetivo (pacote de diálogos CC0 próprio); roleplay roteirizado offline; exercícios de sistema (transformar, corrigir, escolher a forma natural); produção oral sem modelo; lição a partir do material da pessoa; plano de trás para frente por data; retrospectiva do ano.
