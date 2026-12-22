# Plano de produto (15/12/2026)

Decisões do Alyssom depois da pesquisa de produto (`docs/pesquisa-de-produto.md`), revistas pela rodada 7 com as seis IAs da validação (ChatGPT, Gemini, DeepSeek, Grok, Muse e Perplexity). As notas por IA estão em `Flashcards/validacao/rodada-7-notas.md`. Nada daqui foi implementado ainda.

Os números da coleção dele vêm da exportação de 15/12, lida só para consulta. Uma afirmação marcada **(conferido)** foi checada no código do Anki em `anki-upstream`; as demais são das IAs e das fontes que elas citaram.

## Princípio: o Ritfer aprende com quem estuda

Quanto mais o app conhece a pessoa, melhor fica a experiência, para qualquer usuário. Tudo é calculado no aparelho, sem servidor e sem conta.

Duas regras vieram da rodada 7, com acordo de todas:
- **Inferência visível e reversível.** A pessoa vê o que o app concluiu ("você parece conhecer *although*") e pode desfazer.
- **A personalização muda ordem, contexto e apresentação, nunca o agendamento.** O FSRS continua decidindo só com as notas dadas.

## 0. A base: o motor de palavras conhecidas

Foi o ponto de maior consenso: cinco das seis IAs puseram este item antes da fábrica. A palavra em negrito marca a palavra-**alvo** de um cartão, não uma palavra **conhecida**.

- **Unidade de conhecimento:** lema, forma e sentido. *build*, *built* e *building* são o mesmo lema. *charge* como cobrança e como carregar são sentidos diferentes.
- **Estados:** nunca vista → vista → consultada → reconhecida → produzida → estável. Reconhecer não é produzir.
- **De onde vem:**
  - cartões maduros (do revlog);
  - uma semente inicial: uma lista de frequência livre (NGSL, ~2.809 palavras, ou wordfreq, ambas CC BY-SA 4.0) e um teste curto de sim/não com pseudopalavras, no estilo do LexTALE, que pune quem diz "sim" a palavra inventada;
  - o toque "já sei" nos textos.

  O que vem da semente fica marcado como "suposta conhecida", nunca como aprendida.
- **Evitar:** Oxford 3000/5000 (marca da editora), EFLLex (não comercial), COCA (paga) e SUBTLEX direto (licença ambígua).

### Onde guardar

1. **Tudo o que sai de notas, cartões e revlog é recalculado em cada aparelho**, por um algoritmo versionado e determinístico. Assim o PC e o iPhone convergem depois de sincronizar.
2. **Preferências pequenas** podem ir numa chave própria do `col.conf`, que o AnkiWeb sincroniza. Mas a configuração não é mesclada chave por chave: o lado com a coleção mais recente manda a configuração inteira, e o outro a substitui (conferido: `rslib/src/sync/collection/changes.rs:131-132` e `237-239`). Se a mesma preferência mudar nos dois aparelhos antes de sincronizar, uma das mudanças se perde. Serve só para o que muda pouco.
3. **Marcas "já sei" e eventos de leitura e escuta:** há três caminhos, e a decisão está em aberto:
   - um arquivo por aparelho na pasta de mídia, com registro só de acréscimos, unido na leitura. O AnkiWeb sincroniza esse arquivo, e um nome começando por `_` nunca é tratado como mídia não usada (conferido: `rslib/src/media/check.rs:580`). A Perplexity propôs; o ChatGPT e a Muse desconfiam de usar a mídia como banco;
   - banco local com exportação e importação, sem sincronização automática;
   - um tipo de nota interno: sincroniza, mas aparece no Anki oficial. Ninguém recomenda.

## 1. Fábrica de cartões

O método i+1 é antigo e não tem dono. O Ritfer não cita nome de curso nem de professor.

Fluxo:
1. A pessoa abre um texto da biblioteca. As palavras já conhecidas aparecem diferentes das novas, como no LingQ e no Satori Reader.
2. Ela toca nas palavras que não conhece.
3. Para cada palavra aparecem 5 frases, **cada uma com o número de palavras novas que contém**. A primeira é a mais compreensível, levando em conta frequência, tamanho e sintaxe, e não só a contagem de palavras novas.
4. **"Gerar outras 5" sorteia primeiro mais frases do corpus.** A IA só entra quando o corpus acabar. A tela sempre diz se a frase é do corpus ou gerada.
5. Prévia, confirmação, e o cartão entra no baralho.

Formatos:
- **Nível 1:** frente com a frase em inglês, a palavra em negrito e o áudio; verso com a tradução e o significado em negrito.
- **Nível 2:** o verso traz a palavra, a fonética, a definição em inglês **do sentido daquela frase** (não o verbete inteiro) e os significados em português.
- A passagem do nível 1 para o 2 é escolhida pela pessoa, por baralho ou por lote. Não é automática aos 1.000 cartões.

Cuidados apontados:
- **Atribuição do Tatoeba no cartão:** um campo de fonte com o autor e o ID da frase, e uma tela de créditos. A licença CC BY 2.0 FR exige isso.
- Os áudios do Tatoeba têm licença própria e alguns não são comerciais. O Ritfer gera o seu próprio áudio.
- **A fonética e a voz precisam ter o mesmo sotaque.** O exemplo /ˈbɒtlnek/ da coleção dele é britânico, e a voz do Google é americana.
- O Tatoeba mistura português do Brasil e de Portugal e tem frases artificiais. É preciso filtrar por tamanho, por revisor, por variante e por nomes próprios.
- Em palavra com vários sentidos, o significado destacado vem da glosa do dicionário, e a pessoa confirma.

## 2. Produção guiada (português → inglês)

Para os baralhos de verbos.

- **Frente:** a frase em português com uma pista de tempo quando ela importar ("ano passado"), e a frase em inglês com uma lacuna e o infinitivo como dica.
- **Correção:** a pessoa escolhe **digitar** ou **revelar**.
  - Ao digitar, o app consulta uma lista de respostas aceitas, criada junto com o cartão, e uma tabela de conjugações e contrações (*didn't*/*did not*).
  - Ele **explica o quase-acerto** ("*builded* não existe; *have built* também cabia aqui").
  - "Revelar" funciona como um cartão comum do Anki, com autoavaliação. Nos relatórios, porém, não conta como produção.
- Depois vêm o áudio da frase inteira e a gravação.
- Mais adiante: variar pessoa e tempo para não decorar a frase, e depois preposições e colocações. O Bunpro é a referência para revisão espaçada de gramática.

## 3. Escuta mãos-livres

- Toca os **MP3 já gravados** com `<audio>` e Media Session API. No iPhone, `speechSynthesis` para quando a tela bloqueia. Tem de ser testado num iPhone real antes de ser prometido.
- **Sequência:** a frase, uma **pausa para repetir em voz baixa**, e a tradução, que pode vir atrasada ou ser omitida. A pausa cresce com o tamanho da frase.
- **Ajustes:**
  - velocidade de 0,8× a 1,5×;
  - pular e repetir;
  - "só os vencidos" ou "todos";
  - a tradução também tem voz, gerada uma vez e guardada.
- **Não conta como revisão.** Um gesto no fone marca "esqueci", e o cartão vai para a fila de estudo normal. O app mostra um selo "modo escuta".

## 4. Botões da nota

Conferido no FAQ oficial (`anki-upstream/docs-site/faqs/frequently-asked-questions-about-fsrs.mdx:15-17`): *"I only use Again and Good, will FSRS work fine? Yes. In some cases, FSRS may even be more accurate if you only use Again and Good."*

A Muse e o DeepSeek, que a princípio eram contra, mudaram de posição ao ver essa fonte.

- Modo de dois botões, mapeados literalmente para De novo (1) e Bom (3). O revlog continua igual ao do Anki.
- Difícil e Fácil ficam acessíveis pelo teclado ou por um toque longo.
- Depois de mudar o hábito, vale reotimizar os parâmetros.
- **Padrão para usuários novos:** quatro botões. O app sugere o modo de dois quando, depois de umas 500 revisões, Difícil e Fácil somarem menos de 2% (limiar sugerido pela Perplexity).
- Para o Alyssom, o modo de dois já vem ligado.

## 5. Relatórios

Três regras, com acordo de todas:
- **Amostra mínima.** Mostrar o número de revisões e o período de cada recorte, e avisar "amostra pequena" abaixo de 30 a 50 revisões.
- **Uma ação por gráfico** (suspender, reescrever, mudar de hora, pausar os novos). Se não muda nada amanhã, o gráfico não entra.
- **Reaproveitar os gráficos do Anki** (`ts/routes/graphs`) e construir só os novos. Isso depende do build das telas web do Anki, parado na fase 0.7 (ver `docs/fase-0.md`).

Organização em três camadas: saúde da coleção, aprendizagem e comportamento.

Relatórios novos, em ordem de valor:
1. **Reconhecido × produzido.** Foi o mais citado como o mais valioso.
2. **Calibração do FSRS:** previsto contra real por faixa de recuperabilidade, e por nota (De novo, Difícil, Bom, Fácil).
3. **Detector de cartão-problema:**
   - De novo nos 3 primeiros dias de vida do cartão;
   - "quase sanguessugas", pela trajetória;
   - custo, em revisões, dos 20 piores cartões no mês.
4. **Carga futura em cenários:** 5, 10 ou 20 novos por dia, projetados para 30, 60 e 90 dias pelo simulador do rslib, sempre com uma faixa de valores.
5. **Vocabulário:** domínio das N palavras mais frequentes, curva com faixa de incerteza e cobertura dos textos lidos.
6. **Custo real:**
   - minutos por palavra que sobreviveu 30 dias;
   - sobrevivência dos novos na primeira semana;
   - acerto na primeira revisão por origem do cartão (fábrica, manual ou baralho pronto).
7. **Comportamento:**
   - tempo por palavra da frase;
   - pares de palavras confundidas;
   - tipo de erro (verbo, preposição, ortografia);
   - queda de desempenho na sessão. A queda é comparada entre cartões de mesma estabilidade, para não confundir cansaço com dificuldade.
8. Também: distribuição de intervalos, cartões criados e nunca estudados, áudio ouvido × disponível, retenção por modalidade, e exportação.

## 6. Outros itens

- **Cobertura de texto colado** ("você conhece 92%"): usa o motor do item 0, e a IA a colocou entre as primeiras entregas. Cobertura de palavras não é compreensão; o app mostra uma faixa de valores.
- **Ordenação dos novos** por frequência ou por i+1: usa o mesmo motor.
- **Adiar ou antecipar um bloco** mostra a carga dos próximos 14 dias antes e depois.
- **Colunas na busca:** baratas; com perfis salvos.
- **Oclusão de imagem:** o Anki já tem a tela e o editor de máscaras em `ts/routes/image-occlusion`, mas reaproveitá-los depende do mesmo build da fase 0.7. Quatro IAs a puseram no fim da fila; o Grok a pôs em segundo lugar.
- **Mnemônico:** um campo pessoal, mostrado **depois da segunda falha seguida**, e não da primeira. Fica na tela de estudo, não no modelo do cartão.

## 7. Fontes de conteúdo, sem custo

| Para quê | Fonte | Licença e cuidado |
|---|---|---|
| Frases com tradução | Tatoeba (~197 mil pares EN–PT de nativos, segundo a Muse) | CC BY 2.0 FR, atribuição por frase; não misturar no pacote CC0 |
| Dicionário e sentidos | Kaikki/Wiktextract (Wiktionary), Open English WordNet, CMUdict | Wiktionary é CC BY-SA, num pacote de dados separado do código AGPL; OEWN é CC BY 4.0; CMUdict é BSD e só americano, em ARPAbet (converter para IPA) |
| Frequência e nível | NGSL, wordfreq, CEFR-J | CC BY-SA 4.0 |
| Textos graduados | VOA Learning English (domínio público, salvo material de agências; conferir a página de direitos), StoryWeaver (CC BY 4.0, infantil), Simple English Wikipedia (CC BY-SA, não graduada) | Fora: News in Levels, ESL Fast, os readers de Paul Nation (não podem ser vendidos) |
| Histórias por nível, em massa | StoryWeaver/Pratham Books (os textos já estão em Markdown no repositório `global-asp/pb-source`, CC BY 4.0, com algumas em domínio público), African Storybook e Global Storybooks (CC BY 4.0, inglês e português, com áudio) | Livros CC BY 4.0; os vídeos e leituras narradas do StoryWeaver são CC BY-NC-ND e ficam de fora. Público infantil: servem para A1–A2 |
| Conferidos e **fora** (busca de 15/12) | British Council Story Zone, Linguapress, Olly Richards (direitos reservados); eslreading.org (ShareAlike só para sala de aula); antologias da CUNY (NC) | Só como referência de temas e níveis |
| **Biblioteca do dia a dia** | **Própria, gerada uma vez, revisada e publicada em CC0** | Começar com 60 textos bem revisados; depois 100 A1, 100 A2 e 100 B1 por tema |
| Tradução offline | Bergamot en-pt (Firefox Translations) | O modelo é "pt" genérico, sem variante, treinado com corpora europeus e brasileiros (conferido pela Muse no repositório). Testar com frases como ônibus/autocarro e celular/telemóvel antes de usar |

Cuidados com a biblioteca própria:
- Arquivar o modelo, a data e o prompt usados.
- Nada de texto protegido, personagem, marca ou imitação de autor.
- Pelo que a Muse disse sobre a Lei 9.610, a proteção alcança a seleção, a reescrita e a organização humanas, não a saída crua da IA.
- Conferir o nível de cada texto contra CEFR-J e wordfreq, ler em voz alta e procurar duplicidades.
- Ter uma matriz de temas, para o "dia a dia" não virar só escritório e compras.
- Pedir a revisão do inglês por alguém independente.

## 8. IA sem custo

Ninguém encontrou uma IA na nuvem com qualidade, custo zero, sem chave e sem servidor. Uma chave embutida no app pode ser extraída por qualquer pessoa.

1. **Padrão: sem IA.** A biblioteca revisada e o Tatoeba cobrem o uso normal.
2. **Chave do próprio usuário, opcional:** Groq primeiro (não retém nem treina por padrão) ou os modelos `:free` do OpenRouter (50 pedidos por dia, com provedor variável). Pedir de 20 a 50 frases por requisição e guardá-las em cache. Toda frase gerada passa por **validação** antes de virar cartão: contém a palavra, tem o tamanho certo e só usa palavras conhecidas mais a nova.
3. **Modelo local, experimental:** Qwen3-4B no computador. Os modelos de 0,5B a 1,7B são fracos em português e em seguir formato. No iPhone, nada foi testado.
4. **Fora:**
   - o Gemini grátis, porque usa os textos para melhorar os produtos e permite leitura por revisores humanos;
   - o Cloudflare Workers AI, porque exigiria operar um servidor próprio, com uma cota compartilhada entre todos os usuários.

Antes de escolher um modelo, fazer um teste próprio com 50 palavras de vários sentidos, medindo o sentido, a naturalidade, o nível e quantas frases dá para aceitar sem editar.

## 9. Ordem proposta

A maioria das IAs propôs esta sequência. As divergências estão anotadas.

1. **Botões da nota** (dois ou quatro): barato e com fonte oficial. Pode entrar já.
2. **Motor de palavras conhecidas + semente + cobertura de texto colado.**
3. **Pacote de dados**: Tatoeba filtrado e dicionário compacto (Kaikki + OEWN + CMUdict), pré-processados num arquivo.
4. **Fábrica de cartões, nível 1 e depois nível 2**, com a primeira leva da biblioteca (60 textos).
5. **Escuta mãos-livres**, depois do teste no iPhone.
6. **Produção guiada**, com explicação do quase-acerto.
7. **Relatórios essenciais**: reconhecido × produzido, calibração, cartão-problema e carga futura.
8. **Refinamentos**: ordenação dos novos, adiar e antecipar, mnemônico, colunas na busca.
9. **Oclusão de imagem e gráficos do Anki**, quando o build das telas web do Anki (fase 0.7) for feito.
10. **IA com a chave do usuário**, só para o que faltar no corpus.

Divergências:
- A Perplexity e o DeepSeek fariam relatórios básicos antes da fábrica.
- O Grok poria a oclusão em segundo lugar.
- O ChatGPT começaria a registrar eventos de estudo já, para não perder dados enquanto o resto não fica pronto.

## 10. Decisões

Tomadas pelo Alyssom em 15/12:
- **Sotaque padrão: americano** (voz, IPA e dicionário). O app é desenhado para vários idiomas desde o início: cada idioma é um "pacote" com frases, dicionário, voz e forma de pronúncia próprios (IPA no inglês, pinyin no chinês, furigana no japonês). O inglês é o primeiro pacote.
- **Onde guardar: como recomendado.**
  - O que sai de notas e revlog é recalculado em cada aparelho.
  - As preferências pequenas vão no `col.conf`.
  - As marcas "já sei" e os eventos de leitura e escuta vão num arquivo por aparelho na pasta de mídia, `_ritfer-<aparelho>.jsonl`, com registro só de acréscimos e unido na leitura. Ele sincroniza pelo AnkiWeb, entra no backup e não se mistura com as notas.
- **Biblioteca e frases:** montar um acervo grande, que vai crescendo. Os textos e frases são produzidos com a ajuda das IAs e de fontes com licença livre. Sites com direitos reservados servem só de referência de temas e níveis, não de conteúdo copiado.

Ainda pendentes: a ordem do item 9 e se a semente de palavras conhecidas usa o teste curto.

## 11. Andamento

15/12/2026:
- **Botões da nota (item 4):** feito.
  - Fica em Dados > Preferências: quatro botões, ou dois com a escolha do "não lembrei" e do "lembrei".
  - A preferência vai em `ritfer:botoes` no `col.conf`; as teclas 1 a 4 continuam valendo, e o Espaço responde o botão "lembrei".
  - O código está em `ui/src/lib/botoes.ts`.
- **Acervo de leitura, primeira leva:**
  - 300 textos próprios em `conteudo/en/textos-ritfer`, em CC0, 50 por tema, escritos por 6 agentes Sonnet e revisados por 1 Opus; o relatório da revisão está em `REVISAO.md`.
  - Fontes livres baixadas para `dados/acervo` (fora do git): StoryWeaver, African Storybook e VOA Learning English (com o áudio em MP3), além dos 197 mil pares de frases do Tatoeba.
  - O catálogo, com a licença, os créditos e o nível estimado de cada item, é montado por `conteudo/ferramentas/catalogo.mjs`. Ver `conteudo/README.md`.
- **Itens 0 a 3, 5, 6 e parte do 8, e as frases por IA:** feitos. Ficaram prontos:
  - o pacote de dados do inglês;
  - o motor de palavras conhecidas, com semente e "já sei";
  - a aba Ler: biblioteca, leitor, texto colado e cobertura;
  - a fábrica de cartões, níveis 1 e 2;
  - a produção de verbos, com explicação do quase-acerto e o modo "só revelar";
  - a escuta mãos-livres;
  - os relatórios;
  - a ordenação dos novos;
  - o mnemônico;
  - as frases por IA com a chave da Groq.

  Detalhes, verificação e o que falta: `docs/idioma.md`.

## 12. Próximos recursos (rodada 8, 15/12/2026)

Pesquisa com as IAs sobre o que outras ferramentas de idioma têm: `docs/pesquisa-rodada-8.md`. A ordem que saiu dela:
- **Fase 1:** caixa de candidatos, ditado por frase e 8 a 10 contrastes gramaticais para brasileiros. Junto, os itens baratos: "Consultar" sem nota, aviso de novos rápidos demais, ouvir os cartões de hoje, teclado completo, leitura ajustável e exportar as palavras conhecidas.
- **Fase 2:** cartão que começa pelo áudio, importador de legendas mínimo, frase-âncora com transferência e o registro local de experimentos.
- **Fase 3:** áudio gerado no Windows, pares mínimos com várias vozes, leitor com áudio por frase, shadowing simples e captura de trechos de legenda.
- **Fase 4:** escrita curta com banco de erros, "pergunte sobre a frase" e fala conectada.

Decisão nova: no iPhone não se gera voz neural; o áudio vem pronto do Windows.

Rodada 9 (apps de curso de massa: Duolingo, Babbel, Busuu, Pimsleur, Falou, Speak e outros; `docs/pesquisa-rodada-9.md`). Entram, junto das fases acima:
- **Fase 1:** "Por que errei?" com regras locais, reparar o erro com exercício novo, hub de prática e hábito sem culpa (meta pequena, constância que não zera, dias de descanso, resumo da sessão).
- **Fase 2:** tocar as palavras que ouviu, produção em escada (blocos → digitar → falar), recall graduado em áudio, histórias e "rádio" com perguntas, toque no verbo.
- **Fase 3:** dublagem de clipe, diálogo desmontado e falado linha a linha, nivelamento por habilidade e progresso compreensível (horas, vocabulário, cobertura).
- **Fase 4:** trilha aberta por capacidades e módulos por objetivo, roleplay roteirizado offline, exercícios de sistema (transformar, corrigir, escolher a forma natural), produção oral sem modelo, lição a partir do material da pessoa, plano por data e retrospectiva do ano.

**Feito em 15/12/2026:** as quatro fases das duas rodadas, na área Inglês (abas Ler, Praticar e Trilha), no estudo, na escuta, na fábrica, no Hoje, nos Relatórios (aba Prática) e em Ajustes. O que ficou onde está em `docs/implementacao-rodadas-8-9.md`; o funcionamento e o que falta verificar, em `docs/idioma.md`.

## Rodada 10 (dezembro de 2026): avaliação geral com as IAs, por categoria

A avaliação própria está em `docs/avaliacao-geral-r10.md`; o consenso das dez categorias (estrutura, design,
movimento e som, responsividade e acessibilidade, núcleo de estudo, métodos, ferramentas, atividades, hábito,
relatórios), o que já entrou no app e o plano do que falta, separado entre o que não depende de decisão do autor e o
que depende, estão em `docs/pesquisa-rodada-10.md`.

## Engajamento: a sequência sem penhasco (21/12/2026)

Pesquisa do puxão do Duolingo (fontes primárias, estudos, Hacker News, lojas e cinco das seis IAs) em
`docs/pesquisa-engajamento.md`. A pedido do dono ("Faça tudo que você e as IAs recomendarem"), entrou no mesmo dia: a
sequência pequena no Hoje com folgas, a volta (estudar no dia seguinte guarda o dia que faltou, uma vez a cada 30 dias),
recorde e total que nunca zeram, dias de descanso (com os dias leves do FSRS, se a pessoa quiser), marcos, o convite
para escolher até onde ir, o número no ícone por convite e o lembrete da noite por push num Worker à parte
(`casca/cloudflare/lembrete`). É uma exceção ao "sem servidor": só para quem liga, sem nada dos cartões. Publicar o app
e o Worker espera o ok dele.

Em 22/12/2026, o dono pediu o foguinho da sequência e títulos que sobem com ela, "como se subisse de ranking"; entraram
o foguinho (apagado até estudar no dia, aceso depois) e nove títulos que saem do recorde (de Faísca, aos 3 dias, a
Constelação, aos 1.000). Pediu também, **para o futuro, ver amigos**: a concorrência ajudaria. Isso muda a decisão
da rodada 9, que recusava o social; precisa de servidor e de contas, e fica para depois, com a pesquisa do que o
Duolingo faz (sequência com amigos em níveis de 7, 14, 30 e 50 dias; ligas semanais) em `docs/pesquisa-engajamento.md`.

Também em 22/12/2026, a pedido do dono: o plano dos atrasados aceita um número livre de dias e de minutos ("Outro") e,
por tempo, a sessão acaba quando o tempo estudado hoje chega aos minutos, em vez de virar uma estimativa de cartões; a
cota feita oferece "Estudar mais um pouco" no próprio fim da sessão; a frente do cartão usa a maior letra em que a
frase cabe, centralizada (o verso não muda); o botão de som do topo do estudo silencia o que tocaria sozinho (tecla M);
e a linha "Já voltou N vezes" saiu do pé do cartão.
