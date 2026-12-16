# Rodada 10: avaliação geral com as seis IAs, uma categoria por vez

Dezembro de 2026. A avaliação própria está em `docs/avaliacao-geral-r10.md`; as anotações completas de cada
resposta, em `Flashcards/validacao/rodada-10-notas.md` (fora do repositório), e os briefings, em
`Flashcards/validacao/briefing-r10-*.md`.

## Como foi feita

- Dez categorias, um briefing por vez, na mesma conversa de cada IA: 1 estrutura e navegação; 2 design, layout e
  tipografia; 3 animações, microinterações e som; 4 responsividade, acessibilidade e desempenho; 5 núcleo de estudo;
  6 métodos de aprendizagem de línguas; 7 ferramentas de aprendizagem e a documentação delas; 8 atividades de inglês;
  9 pessoas e motivação; 10 relatórios e dados.
- Seis pranchas de capturas (`ui/tools/pranchas-r10.mjs`) foram anexadas onde a IA aceita imagem.
- IAs: ChatGPT (modo Pensar), Gemini, Perplexity, Grok, Muse e DeepSeek.
- Limites encontrados: o DeepSeek bateu no limite de uso depois da categoria 1 (a resposta terminou em chinês) e o
  Grok bateu no limite do plano gratuito ao receber a categoria 5. Na manhã de 16/12 o Grok respondeu à categoria 5 e
  bateu no limite de novo ao receber a 6.
- Números de estudos citados abaixo são os que as IAs informaram, com a fonte que deram; não foram conferidos um a
  um. Onde a própria IA disse que não pesquisou, está dito.

## O que houve de consenso, por categoria

### 1. Estrutura e navegação (as seis)

- Uma "Sessão do dia" no Hoje: revisões → 1 ou 2 práticas recomendadas → input i+1 → fechamento; durações
  mínima, recomendada e completa. Um só botão principal.
- Exercício aberto pela Trilha volta à Trilha; "continuar de onde parei"; Ctrl+K como paleta de ações.
- Praticar com "Recomendado agora" (com o motivo), grupos recolhíveis, filtros e favoritos.
- Primeira abertura em 2 ou 3 telas por perfil (vem do Anki, começa do zero, outra língua ou assunto).
- Quatro áreas (Hoje, Idiomas, Baralhos, Progresso), Ajustes num menu.

### 2. Design (cinco)

- Um banner de retorno comum: ícone + rótulo + fundo semântico, estados certo/erro/quase/info, sem depender só
  da cor (WCAG 1.4.1), anunciado ao leitor de tela, sem sumir sozinho.
- Correção do ditado em linhas: "Você escreveu" / "O certo é" / as diferenças (escuta × grafia).
- Modo de foco nos exercícios; coluna de 680 a 760 px; ação principal fixa embaixo no celular.
- Tokens semânticos (certo, erro, quase, info), componentes (casca do exercício, banner, chip, barra, estado vazio).

### 3. Animações, microinterações e som (as cinco ativas)

- Movimento só nos momentos em que a pessoa pergunta "registrou?", "acertei?", "onde foi parar?", "está
  gravando?", "terminei?" (Muse). Acerto 120 a 200 ms com o ícone surgindo; erro sem tremida forte (no máximo
  4 px, só no campo ou opção); progresso com `scaleX`; troca de cartão mais curta.
- As transições do Svelte usam a Web Animations API: a regra CSS de movimento reduzido não as alcança. É preciso
  `prefersReducedMotion` (svelte/motion) nos parâmetros (Perplexity e Muse).
- Sons poucos e sempre os mesmos, com timbre de madeira (a senoide pura "soa como exame de audiometria"),
  volume abaixo da voz, três níveis, nunca por cima da frase em inglês; desligados por padrão.
- Hápticos só no Android (o Safari do iPhone nunca lançou a Vibration API), sempre opcionais.

### 4. Responsividade, acessibilidade e desempenho (as cinco ativas)

- Escala do Windows: 1366×768 a 125 % dá cerca de 1093×614 px CSS; a 150 %, cerca de 911×512.
- "Responsivo não é caber; é continuar estudável": o Hoje pode rolar se a ação principal estiver na primeira dobra.
- Poucas quebras (em rem) para o esqueleto e container queries nos componentes.
- Uma região viva única para o resultado dos exercícios; foco no "Continuar"; teclado igual em todos.
- WCAG 2.2 AA pede alvo de 24×24 px; 44 px é a meta de conforto.
- Celular: campo de resposta acima do teclado (visualViewport); campos com 16 px ou mais (o Safari dá zoom
  nos menores); esconder a barra das áreas nos exercícios.
- PWA: o Safari apaga em 7 dias sem uso o armazenamento de sites não instalados (não dos instalados na tela
  inicial); pedir `navigator.storage.persist()`; áudio sob demanda.

### 5. Núcleo de estudo (cinco; o Grok respondeu na manhã de 16/12)

- O Grok concorda que "o maior ganho agora não é no algoritmo": tipos de cartão de idioma, carga visível e leeches.
  Acrescenta o limite de novos sugerido pela carga de amanhã, a prévia do cartão antes de salvar e um relatório dos
  cartões que mais travam (longos, sem áudio, muito "De novo").
- O algoritmo está resolvido; falta o que fica em volta: retenção em linguagem simples ("quanto você quer
  lembrar"), "ajustar à minha memória" (otimizar, uma vez por mês basta), simulador de carga em minutos.
- Uma nota de idioma com vários cartões, liberados aos poucos (reconhecer primeiro); irmãos em dias diferentes.
- Sanguessugas como diagnóstico: reescrever, dica, dividir, deixar de lado; uma lista de cartões difíceis.
- Reconhecer não é produzir (múltipla escolha superestimou em ~20 % o conhecimento lexical frente à lacuna,
  Sevigny et al. 2024, segundo o ChatGPT).

### 6. Métodos de aprendizagem (quatro)

- Organizar por mecanismo (compreender, perceber, recuperar, produzir, corrigir), não por nome de método.
- Evidência mais firme: leitura extensiva com cobertura alta (95 % mínimo, 98 % ideal), tarefas, feedback
  corretivo, shadowing, treino de percepção com muitas vozes, espaçamento.
- Ideias que se repetem: ditado-reconstrução (dictogloss), percepção seguida de produção gravada, pista antes da
  correção, horas de input com marcos, "quis dizer e não consegui", séries temáticas de leitura, recall em áudio
  estilo Pimsleur, diário corrigido, self-talk, missões com objetivo, perfil de pronúncia do brasileiro, pacote por
  língua.

### 7. Ferramentas de aprendizagem e a documentação delas (quatro)

- Quatro ideias que se repetem nas melhores: capturar sem atrito, priorizar sem piedade, revisar no formato certo,
  transformar erro em próxima prática (Muse). Caminho único: documento → destaque → nota → cartão ou atividade →
  domínio (ChatGPT).
- Readwise: destaques que voltam; SuperMemo: leitura incremental com prioridade e as 20 regras (informação mínima);
  Khan: níveis Tentou, Familiar, Proficiente, Dominado, que sobem e descem (regras da ajuda oficial, trazidas pelo
  Perplexity); Brainscape: confiança antes da resposta como dado de calibração, nunca no lugar do FSRS; add-ons do
  Anki: Speed Focus, Review Heatmap, AnkiConnect, Load Balancer; YouGlish e Forvo por link de busca.
- Lumosity/Elevate como contraexemplo: melhorar no jogo não prova melhorar fora dele.

### 8. Atividades que ajudam no inglês (quatro)

- O que mais rende por minuto para o intermediário brasileiro: recontar, 4/3/2 (a evidência mais firme achada:
  mais velocidade e menos hesitação; a repetição pesa na precisão), diário com reescrita, colocações em frase
  própria, leitura em voz alta com modelo, ditado seletivo das palavras fracas, tradução reversa, descrever imagem.
  Jogos de palavra só como "sobremesa" com as palavras do próprio estudo.
- Conteúdo livre: VOA Learning English (domínio público com atribuição, sem material de agências), Tatoeba,
  LibriVox e Gutenberg (verificar a situação no Brasil), Wikimedia Commons (licença por arquivo), Common Voice
  (CC0). Letras de música e legendas: só o material que a pessoa traz.

### 9. Engajamento, hábito e outras pessoas (quatro)

- Evidência citada: intenções de implementação d = 0,65 (94 testes); Lally: mediana de 66 dias para o hábito
  (18 a 254), e perder um dia não destrói a curva; gamificação com efeito pequeno (g = 0,257 em 2024), vindo de
  autonomia e vínculo, não de pontos.
- Consenso: meta semanal flexível (prática conta), "por quê" visível, plano se-então, volta sem culpa, marcos reais,
  revisão semanal com uma decisão, privacidade em linguagem simples, comparação só consigo mesmo.
- Para outras pessoas: onboarding por objetivo, perfis locais, interface em inglês e espanhol, baralhos livres,
  troca por arquivo ou QR, modo simples (idosos, crianças), "a área Idioma deve virar módulo, não dono do app".

### 10. Relatórios e dados (quatro)

- Painéis sozinhos têm pouca evidência (revisão de 38 estudos; experimento com 8.745 alunos: mais persistência, nota
  igual): todo número precisa levar a uma decisão.
- Consenso: "o que faço agora?" no primeiro nível; revisão semanal; exportar e importar a prática (eventos
  mescláveis); backup com restauração testada; vocabulário e CEFR com faixa e "não medido"; funil de palavras; mapa
  de erros com botão de treino; carga futura em minutos com ação; retenção real × desejada (o manual do Anki: com
  FSRS devem ficar próximas); esconder gráficos sem decisão (hora do dia, pizzas).

## O que já entrou no Ritfer nesta rodada

| Item | Onde | De onde veio |
|---|---|---|
| Retorno comum dos exercícios (ícone, título, explicação, próxima ação com foco, botão preso no polegar no celular) | `lib/pratica/Retorno.svelte`; Ditado, Contrastes, Sons parecidos, Tocar o que ouviu, Transformar e corrigir, Reconstruir | categorias 2, 3 e 4 |
| Correção do ditado em linhas ("Você escreveu", "O certo é", diferenças, legenda) | `Ditado.svelte` | categoria 2 |
| Opções respondidas com ✓/✕ e fundo, não só cor; tremida curta só na opção errada | `tokens.css` | categorias 2 e 3 |
| Tokens de estado (certo, erro, quase, info) e de movimento (curvas e durações) | `tokens.css` | categorias 2 e 3 |
| Movimento reduzido nas transições do Svelte e ajuste Movimento (Sistema, Reduzido, Completo) | `lib/movimento.svelte.ts`, Ajustes | categoria 3 |
| Sons de retorno (acerto, erro, quase, fim, marco) com harmônico, três níveis, desligados por padrão, nunca por cima de uma frase | `lib/sons.ts`, botão no exercício, Ajustes | categoria 3 |
| Barra de progresso da rodada (`scaleX`) | `Exercicio.svelte` | categoria 3 |
| Região viva única para o leitor de tela | `lib/anuncio.svelte.ts`, `App.svelte` | categoria 4 |
| Modo de foco: a barra das áreas some no celular durante um exercício | `lib/imersao.svelte.ts` | categorias 2 e 4 |
| Campo de resposta sobe para o meio da tela quando o teclado abre; campos com 16 px no toque | `App.svelte`, `tokens.css` | categoria 4 |
| Hoje sem rolagem a 1093×614 (o elemento invisível que gerava 16 px de rolagem saiu) e mais compacto em janela baixa | `Inicio.svelte`, `App.svelte` | categoria 4 |
| `navigator.storage.persist()` com a coleção aberta | `App.svelte` | categoria 4 |
| Opções do baralho do próprio Anki embutidas (retenção, FSRS, otimizar, simulador, limites, dias leves) | `lib/TelaAnki.svelte`, Baralhos → Opções; núcleo: `telas_anki.rs` libera os 16 métodos da tela | categoria 5 |
| Clínica do cartão difícil no estudo (esquecido 4 vezes ou mais: reescrever, criar dica, deixar de lado) | `Estudo.svelte` | categoria 5 |
| Praticar: "Recomendado agora" com o motivo, filtros (sem som agora, sem microfone, até 5 min), duração de cada exercício | `Praticar.svelte` | categorias 1 e 4 |
| Exercício aberto pela Trilha volta à Trilha | `Praticar.svelte`, `Exercicio.svelte`, `Ingles.svelte` | categoria 1 |
| Reconstruir (dictogloss) com as palavras pequenas que sumiram | `lib/pratica/Reconstruir.svelte` | categoria 6 |
| Sons parecidos: "Agora diga as duas" no fim da rodada (percepção → produção) | `Pares.svelte` | categoria 6 |
| Pista em degraus antes da correção (o ponto, depois as iniciais) | `Sistema.svelte` | categoria 6 |
| Horas de input com marcos de volume | `RelatorioPratica.svelte` | categoria 6 |
| "Quis dizer e não consegui" no Escrever e no Falar sem modelo | `lib/pratica/QuisDizer.svelte`, Palavras guardadas | categoria 6 |
| Aviso de voz só ao pedir o áudio; "12 de 11 feitas" corrigido; Consultar sem botão repetido | `Estudo.svelte`, `Plano.svelte`, `Consultar.svelte` | avaliação própria |
| Lembrete depois de um minuto parado no mesmo cartão (a ideia do Speed Focus), sem decidir nada pela pessoa | `Estudo.svelte` | categoria 7 |
| Avisos de informação mínima ao criar cartão (mais de uma pergunta, resposta longa, lista, frente igual ao verso), das 20 regras do SuperMemo; avisam, não bloqueiam | `NovoCartao.svelte` | categoria 7 |
| Ouvir a palavra em uso real (YouGlish e Forvo, só por link de busca) no painel da palavra do leitor; no app de computador os links abrem no navegador do sistema por um comando próprio que só aceita https | `Ler.svelte`, `App.svelte`, `casca/tauri/src/main.rs` (`abrir_link`) | categoria 7 |
| Destaques que voltam: frase destacada no leitor volta em 1, 3, 7, 14, 30, 60 e 120 dias com uma palavra escondida, fila própria fora do FSRS | `lib/pratica/destaques.ts`, `Destaques.svelte`, `Ler.svelte`, `Praticar.svelte` | categoria 7 |
| Exportar toda a prática deste aparelho em JSON (eventos, erros, palavras guardadas, tempo) | `armazem.ts`, `RelatorioPratica.svelte` | categoria 7 |
| Níveis da Trilha no estilo da Khan Academy: Tentou, Familiar, Proficiente (conta como feito), Dominado (confirmado 2 dias depois), com o nível que também desce e a capacidade em pontos (50, 80, 100) | `dominio.ts`, `Trilha.svelte` | categoria 7 |
| 4/3/2 (Paul Nation): o mesmo tema três vezes com tempo menor (4, 3, 2 min, ou a versão curta), cada rodada gravada para comparar a primeira com a última | `lib/pratica/QuatroTresDois.svelte` | categoria 8 |
| Palavras fracas (ditado seletivo): a frase escrita com lacunas só nos artigos, preposições e auxiliares que a fala engole | `lib/pratica/Fracas.svelte` | categoria 8 |
| Do português de volta (tradução reversa): escrever em inglês e comparar com a frase original, sem tratar a diferença como erro | `lib/pratica/Reversa.svelte` | categoria 8 |
| Sessão do dia no Hoje: "Depois das revisões" começa pela prática recomendada (com o motivo) e pelos destaques do dia, e abre o exercício direto; catálogo e recomendação num módulo só | `lib/pratica/catalogo.ts`, `Inicio.svelte`, `App.svelte`, `Ingles.svelte` | categoria 1 |
| "Por que estou estudando" e o plano se-então ("depois do café, 10 minutos") em Ajustes, mostrados no Hoje; volta sem culpa depois de 3 dias ou mais (começar pela meta mínima, o plano espalha o resto) | `habito.ts`, `Habito.svelte`, `Inicio.svelte` | categoria 9 |
| Privacidade em linguagem simples: o que sai do aparelho em cada ação (sincronizar, IA, voz do Google, links, exportar) | `Dados.svelte` | categoria 9 |
| Meta da semana flexível: dias com estudo de segunda a hoje, em qualquer ordem, contando cartões e prática; meta não cumprida não vira dívida | `habito.ts`, `Habito.svelte`, `Inicio.svelte` | categoria 9 |
| Lembrete no calendário (.ics) com repetição diária, para onde o app não notifica (PWA do iPhone) | `Habito.svelte` | categorias 4 e 9 |
| Sua semana: revisão semanal curta em Relatórios › Prática (dias com estudo, cartões, prática e acerto, o erro que mais volta, uma sugestão de ajuste e a decisão da pessoa, que reaparece na semana seguinte) | `lib/pratica/SuaSemana.svelte` | categoria 9 |
| Importar a prática de outro aparelho: junta o JSON exportado sem apagar nada (eventos que faltam entram; erros e palavras guardadas ficam com a versão mais recente; destaques se juntam); o mesmo arquivo importado duas vezes não duplica | `armazem.ts`, `RelatorioPratica.svelte` | categoria 10 |
| Paleta de ações no Ctrl+K (ou "/"): a busca de cartões com o texto digitado continua a primeira opção; depois estudar, novo cartão, as áreas e cada exercício da prática, com filtro sem acento | `lib/Paleta.svelte`, `App.svelte` | categoria 1 |
| Relatórios › Prática: "Treinar esses erros" abre o banco de erros com o reparo de cada ponto | `RelatorioPratica.svelte`, `Relatorios.svelte`, `App.svelte` | categoria 10 |
| Leitura estreita: no fim de um texto, "Próximo do mesmo tema" com o mais fácil para você (a cobertura de cada um) | `Ler.svelte` | categoria 6 |
| Relatórios: um "E daí?" de uma linha na retenção real e na carga dos próximos 30 dias; o acerto por hora do dia (sem decisão ligada) recolhido em "Mais" | `Relatorios.svelte` | categoria 10 |
| Carga em minutos pelo tempo médio por resposta medido (hoje, a média e o pico; também no Hoje) e "Aliviar": "Sem novos hoje" segura o limite de novos só do dia nos baralhos principais, pelo mesmo mecanismo do Estudo personalizado do Anki (`extend_limits`), e devolve com um toque; atalho para as Opções do baralho | `Relatorios.svelte`, `Inicio.svelte`, `Baralhos.svelte`; núcleo: `novos_hoje` em `relatorios.rs` | categorias 5 e 10 |
| Cartão com um toque no leitor: a frase do próprio texto com a palavra em negrito, o significado do dicionário e o áudio da frase, no baralho da fábrica; "Escolher a frase na fábrica" continua para quem quer outra frase | `Ler.svelte` | categorias 5 e 7 |
| "Faltam N palavras para 95% e M para 98%" no texto aberto (as mais repetidas primeiro) | `conhecidas.ts` (`faltamPara`), `Ler.svelte` | categoria 6 |
| Séries de leitura: textos lidos (20 s ou mais abertos) marcados na biblioteca, "Série: N de M lidos" e o próximo do tema prefere os não lidos | `Ler.svelte` | categoria 6 |
| "Recontar este texto" no fim do leitor: abre o reconto com as palavras-chave do texto lido e volta ao mesmo texto | `Ler.svelte`, `FalaLivre.svelte`, `Praticar.svelte`, `Ingles.svelte` | categorias 6 e 8 |
| Confiança antes da resposta nos Contrastes (opcional, tecla C): errar com certeza ganha um aviso e a rodada termina com "com certeza: X de Y certas" | `Contrastes.svelte` | categoria 8 |
| Cartões-problema com "Ver e editar" (abre o cartão na busca) | `Relatorios.svelte` | categoria 5 |

## O plano do que falta

### Sem depender do dono (todos entraram em 16/12)

1. ~~Nota de idioma com vários cartões liberados aos poucos~~: tipo "Ritfer Idioma" com reconhecer, lacuna, ouvir e
   produzir; só o primeiro nasce ativo e cada irmão entra quando o anterior chega a 7 dias de intervalo
   (`nota_idioma.rs`, com teste). É o padrão das notas novas da fábrica e do cartão com um toque; as antigas não mudam.
2. ~~Criar o cartão com um toque a partir do leitor~~ (já cria a nota de idioma).
3. ~~Funil de palavras~~ (vista → em estudo → reconhecida → produzida, com "E daí?") e "faltam N palavras para 95% e
   98%" no texto aberto. Fica de fora a etapa "estável" (o app não tem uma medida própria dela).
4. ~~"E daí?" nos Relatórios~~: retenção, carga, vocabulário e tempo; os outros blocos já tinham a ação. Os Gráficos do
   Anki são a tela do próprio Anki e ficam como estão.
5. ~~Carga futura em minutos com um botão "Aliviar"~~.
6. ~~Acerto por habilidade com faixa de incerteza (Wilson, 95%) e "não medido" abaixo de 20 tentativas~~. Previsão de
   nível não entrou: sem dados de calibração, seria número inventado.
7. ~~Confiança antes da resposta~~ nos Contrastes e nos Sons parecidos (`Certeza.svelte`); o banco de erros põe
   primeiro o que foi errado com certeza.
8. ~~Perfil de pronúncia do brasileiro~~: oito pontos com o acerto medido e perceber → produzir, e o exercício novo
   Acento dos cognatos.
9. ~~Fala conectada~~ com a forma escrita ao lado da falada, a redução destacada e "Ouvir devagar". O recall em áudio
   com pausa já existia na Escuta (português → inglês graduado).
10. ~~Reconto~~ depois das Histórias e da leitura; ~~diário~~ com versões, "Reescrever sem olhar" e a evolução das
    marcas no histórico.
11. ~~Séries temáticas de leitura~~.
12. ~~Marcos reais~~ com data nos Relatórios (cartões com 21 dias, primeiro texto a 95%, séries completas, capacidades
    concluídas).
13. ~~Quebras de tela em em, container queries e a matriz fixa~~ (`ui/tools/matriz.mjs`); a matriz achou e as
    correções resolveram: Baralhos e Relatórios no celular e o Hoje em tela muito baixa.
14. ~~Áudio do PWA sem internet~~ por pacote (Ajustes), num cache à parte da coleção, com resposta 206 do service worker.

### Decisões do dono (respondidas em 16/12: seguir as recomendações)

- Navegação: só Ajustes foi para a engrenagem do topo; as outras quatro áreas ficaram com os nomes de antes. **Feito.**
- Primeira abertura por objetivo (foco, minutos por dia, nível), uma vez só, e em Ajustes; sem perfis locais. **Feito.**
- Interface em inglês e espanhol: não fazer agora.
- Notas antigas: não converter agora; depois, só um grupo escolhido, com sincronização e backup antes (a mudança de
  tipo obriga a próxima sincronização a ser completa).
- Biblioteca pública: não agora; só troca por arquivo.
- Doações: não agora.
- As categorias que faltaram no Grok (6 a 10) e no DeepSeek (2 a 10) ficam sem fazer.
