# Estudo de idioma no Ritfer

O que foi construído em 15/12/2026 a partir do plano de produto (`docs/plano-de-produto.md`). O inglês é o primeiro idioma; tudo foi desenhado como "pacote por idioma".

## Pacote de dados (`ui/public/pacotes/en`)

> Retrato de 15/12/2026, quando só havia inglês. Desde a rodada nível mundial, cada língua é um pacote no formato de [pacote-de-lingua.md](pacote-de-lingua.md), montado por `conteudo/ferramentas/montar-lingua.mjs`. As contagens de hoje estão em [relatorio-nivel-mundial.md](relatorio-nivel-mundial.md).

O pacote é gerado por `conteudo/ferramentas/pacote.mjs` a partir de `dados/acervo`, que é baixado à parte e fica fora do git. As licenças estão em `pacotes/en/LEIA-ME.md`.

| Arquivo | Conteúdo | Tamanho |
|---|---|---|
| `frequencia.json` | 30.333 palavras em ordem de frequência (contagem própria: Tatoeba + acervo) | 0,3 MB |
| `frases.tsv` | 151.049 pares inglês–português do Tatoeba, com id e autor | 14 MB |
| `textos.json` | 1.186 textos da biblioteca: 300 próprios (CC0), 382 StoryWeaver e 300 African Storybook (CC BY 4.0), 204 VOA (domínio público) | 3 MB |
| `dicionario.json` | 17.742 palavras com sentidos, definições, significados em português e pronúncia americana | 6,9 MB |
| `formas.json` | 27.867 formas flexionadas ligadas ao lema (built → build) | 0,6 MB |

Ordem das etapas:

```
node conteudo/ferramentas/pacote.mjs dados/acervo frequencia frases textos
node conteudo/ferramentas/pacote.mjs dados/acervo dicionario
node conteudo/ferramentas/pacote.mjs dados/acervo complemento
```

**Como a etapa `dicionario` funciona.** Ela lê o Kaikki em inglês (534 MB comprimidos) em fluxo, sem guardar no disco, e fica só com as palavras da lista de frequência. Cada tradução para o português traz o sentido inglês a que pertence: "trem" leva a *line of connected cars*. A fábrica usa esse vínculo para escolher a definição certa.

**O que a etapa `complemento` acrescenta:**
- os significados escritos em português, do Wiktionary em português (`dados/acervo/wiktionary-pt-ingles.jsonl`);
- a pronúncia do CMUdict (BSD), convertida para IPA, nas palavras em que o Wiktionary não tinha pronúncia.

**A VOA entra filtrada.** Por enquanto, só as 204 matérias que não citam agência (AP, Reuters, AFP) estão no pacote. As 796 restantes estão marcadas no catálogo e esperam conferência.

## Núcleo (`crates/ritfer-core/src/idioma.rs` e `relatorios.rs`)

| Pedido | O que faz |
|---|---|
| `notas_estudo {busca?}` | as notas com os campos e o estado dos cartões (intervalo, revisões, lapsos, fila, posição) |
| `nota_criar {baralho, frente, verso, etiquetas?, tipo?}` | cria a nota no tipo Básico ou, com `tipo: "digitar"`, num tipo com `{{type:}}`; o tipo "Basic (type in the answer)" é criado se não existir; o baralho é criado se não existir; tem desfazer |
| `marcas_ler` / `marcas_gravar {aparelho, linhas}` | o arquivo de marcas do aparelho, `_ritfer-<aparelho>.jsonl`, na pasta de mídia; o "_" faz o Anki nunca tratá-lo como mídia sem uso (`rslib/src/media/check.rs:580`); ele sincroniza pelo AnkiWeb; cada aparelho só acrescenta linhas ao seu arquivo |
| `fila_escuta {modo, limite}` | cartões vencidos hoje, ou já estudados, já renderizados, para a escuta |
| `bandeira {card_ids, bandeira}` | a bandeira do Anki (1 = vermelha) |
| `ordenar_novos {card_ids}` | o "Reposicionar" do Anki, na ordem dada |
| `relatorios` | retenção por período e por hora, botões, tempo por dia, carga de 30 dias, cartões-problema, novos na primeira semana e cartões que chegaram a 21 dias |
| `adiar_bloco {dia, quantos, para}` | tira revisões de um dia e as põe alguns dias antes ou depois (os cartões de intervalo maior; `set_due_date` do Anki, com desfazer) |
| `calibracao {busca?}` | o erro de calibração do FSRS (RMSE por faixas e log loss), com os parâmetros do baralho atual (`evaluate_params_legacy` do Anki) |
| `oclusao_criar {nome, dados, mascaras, cabecalho?, extra?, baralho}` | uma nota de oclusão de imagem no tipo "Image Occlusion" do próprio Anki, uma máscara por cartão |

A busca (`buscar`) passou a trazer também lapsos, revisões, intervalo e recuperabilidade.

A fila do estudo passou a trazer `note_id` e `lapsos` de cada cartão.

## Interface

- **Motor de palavras conhecidas** (`ui/src/lib/idioma/conhecidas.ts`). É recalculado em cada aparelho a partir de três fontes:
  - os cartões: a palavra em negrito é o alvo; com um cartão maduro (21 dias ou mais), o lema conta como aprendido; as outras palavras das frentes já revisadas contam como "vistas";
  - as marcas "já sei", com desfazer;
  - a semente do teste rápido.

  O resultado nunca mexe no agendamento.
- **Ler** (`telas/Ler.svelte`):
  - biblioteca filtrada por nível, fonte e tema, ordenada pelos textos que você mais conhece;
  - leitor com as palavras pintadas (nova, em estudo, conhecida); um toque mostra a pronúncia, os significados e as opções "Já sei" e "Criar cartão";
  - texto colado, com a cobertura;
  - teste rápido de vocabulário, com palavras inventadas para calibrar;
  - produção de verbos;
  - ordenar os novos.
- **Fábrica** (`lib/idioma/Fabrica.svelte`):
  - frases do Tatoeba da mais compreensível para a mais difícil, cada uma com a contagem de palavras novas, e o botão "Outras 5";
  - prévia nos níveis 1 e 2; no nível 1, o significado vem adivinhado em negrito na tradução, e um toque corrige;
  - no nível 2, a definição sai do sentido indicado pela tradução;
  - áudio da voz do Google, se a chave estiver configurada;
  - frases por IA (Groq, com a chave do usuário), só quando faltar frase, com conferência e o selo "gerada por IA".
- **Produção de verbos** (`lib/idioma/Producao.svelte` e `producao.ts`):
  - lacuna com o verbo e os auxiliares, a partir do acervo ou de uma frase sua;
  - respostas aceitas (contrações; *learned*/*learnt*) guardadas num comentário da frente;
  - no estudo, a explicação do quase-acerto (*builded*, auxiliar que faltou ou sobrou, forma trocada);
  - em Dados > Preferências, a opção "só revelar".
- **Escuta mãos-livres** (`telas/Escuta.svelte`, entrada pela tela Hoje):
  - a frase, uma pausa proporcional ao tamanho e a resposta;
  - o idioma de cada lado é detectado;
  - os botões do fone funcionam pela Media Session; voltar duas vezes marca "esqueci", e o cartão ganha a bandeira vermelha;
  - não conta como revisão.
- **Relatórios** (`telas/Relatorios.svelte`): cada bloco mostra a amostra (apagado abaixo de 50 revisões) e uma frase de ação.
- **Botões da nota** (`lib/botoes.ts`): o modo de dois botões, guardado em `ritfer:botoes` no `col.conf`.
- **Mnemônico**: a dica pessoal aparece quando o cartão já foi errado de novo (2 ou mais lapsos, ou um "De novo" na sessão). Fica no arquivo de marcas e sincroniza.

## Verificação (15/12/2026)

- `svelte-check`: 0 erros e 0 avisos, em 120 arquivos.
- `cargo test -p ritfer-core --lib`: 4/4.
- Oráculo `oraculo/nucleo_teste.py`: **50/50**, contando os 8 do teste K (criar nota básica e de digitar, marcas de dois aparelhos, aparelho inválido recusado, escuta, bandeira, relatórios).
- No navegador, com a demonstração: biblioteca, leitor, texto colado, fábrica (escolha da frase, níveis 1 e 2, criação), produção (variantes e explicações; no estudo, "built" no lugar de "have built" explicou o auxiliar que faltou) e ordenação dos novos (408 reposicionados).
- Com uma cópia temporária da coleção do Alyssom, só leitura, já apagada:
  - relatórios: retenção de 82,2% nos últimos 7 dias e 95% no ano; 1.169 cartões chegaram a 21 dias;
  - motor: 920 palavras aprendidas;
  - leitor: textos A1 com 97% a 98% de cobertura.

## Feito depois (15/12/2026, à tarde)

- **Oclusão de imagem sem depender das telas do Anki.**
  - Editor próprio (`ui/src/lib/Oclusao.svelte`, botão em Baralhos): escolher a imagem, arrastar para desenhar as máscaras, cabeçalho e verso extra.
  - A nota é criada pelo serviço de oclusão do rslib, no tipo do próprio Anki.
  - No estudo, as máscaras do Anki, que dependem de um script no `<canvas>`, viram blocos posicionados por CSS (`oclusaoEmCss` em `ui/src/lib/cartao.ts`), sem script, com as cores do Anki.
  - Testado: 2 máscaras viraram 2 cartões; na frente aparece a máscara ativa (vermelha) e a outra (amarela); na resposta, o texto revelado com contorno.
- **Espalhar um pico** (Relatórios > Revisões dos próximos 30 dias): escolher o dia, quantas revisões e para quando, com prévia das barras antes de aplicar. Testado na demonstração: 2 revisões foram para 2 dias depois.
- **Calibração do FSRS** (Relatórios). Na cópia da coleção do Alyssom: erro de 6,8% com os parâmetros padrão (o baralho i+1 nunca foi otimizado), log loss 0,205.
- **Reconhece × produz** (Relatórios): palavras aprendidas × verbos já produzidos nos cartões de produção maduros.
- **Mais colunas na busca** (Baralhos): lapsos, revisões, intervalo e "lembra hoje" (recuperabilidade do FSRS).
- **PWA**: o núcleo wasm foi recompilado com tudo isso (`experimentos/wasm/web/ritfer_wasm.wasm`).

## Feito na revisão estrutural (15/12/2026, noite)

- **Oclusão de imagem completa:**
  - o editor desenha retângulo, elipse e polígono (`ui/src/lib/Oclusao.svelte`; teclas R, E e P), no formato que o editor do Anki grava (`ellipse:left:top:rx:ry`, `polygon:left:top:points`);
  - no estudo, a elipse é lida pelos raios `rx` e `ry`, que é como o Anki grava. Antes ela era lida pela largura e altura, e as elipses das notas novas do Anki não apareciam;
  - o ângulo (`angle`, em passos de 1/10000 de volta) gira a forma em torno do canto, como no Anki;
  - as máscaras antigas, em pixels (Anki 23.10), são convertidas pelo tamanho natural da imagem, medido antes de desenhar (`imagensAMedir` e `medirImagens` em `ui/src/lib/cartao.ts`).
- **Testado** (`ui/tools/testar-oclusao.mjs`): uma nota com retângulo, elipse e polígono virou 3 cartões. Cada máscara aparece na frente do seu cartão, e as outras aparecem amarelas.

## Prática, trilha e hábito (rodadas 8 e 9, 15/12/2026)

O que a pesquisa das rodadas 8 e 9 pediu (`docs/pesquisa-rodada-8.md`, `docs/pesquisa-rodada-9.md`), item a item em `docs/implementacao-rodadas-8-9.md`.

- **Área Inglês** (era "Ler em inglês"), com três abas: Ler, Praticar e Trilha (`ui/src/telas/Ingles.svelte`). A aba escolhida fica no aparelho. A prática e a trilha carregam sob demanda.
- **Dados da prática** (`ui/src/lib/pratica/armazem.ts`): um IndexedDB por aparelho (`ritfer-pratica`). Guarda:
  - os eventos de cada exercício (tipo, item, acerto, se o item era novo);
  - o banco de erros por ponto de gramática;
  - as palavras guardadas, com a frase de onde vieram;
  - as gravações (a primeira e as duas últimas por frase);
  - o tempo de leitura, escuta, vídeo e fala.

  Nada disso entra no FSRS nem na coleção.
- **Exercícios** (`ui/src/lib/pratica/`):
  - Ouvir: ditado em 4 níveis, com a diferença palavra a palavra e o erro classificado como de escuta ou de grafia (`comparar.ts`); tocar as palavras na ordem; fala conectada; sons parecidos (pares mínimos em 6 vozes, com 4 tentativas de teste num par nunca treinado); rádio.
  - Gramática e escrita: contrastes para brasileiros, com a regra e o "Explicar com IA" depois da tentativa; transformar, corrigir e escolher a forma natural; escada de produção (escolher, montar, digitar); escrita livre com 32 regras dos erros típicos de brasileiros (`regras.ts`), aplicar ou ignorar.
  - Falar: diálogos desmontados (ouvir, montar, fazer um papel); situações com caminhos; responder, descrever uma foto e recontar. Shadowing em 0,7×, 0,85× e 1×, com gravação.
  - Ler: histórias com perguntas geradas do texto (lacuna, ordem das frases, qual frase está no texto); lição do material da pessoa (texto, .txt, .srt, .vtt, EPUB, lido no aparelho por `material.ts`); vídeo com legenda (`Legendas.svelte`).
  - Progresso: palavras guardadas, banco de erros com reparo (3 acertos seguidos tiram o ponto da fila), nivelamento por habilidade, revisão por tema e conversa com a IA.
- **Trilha** (`Trilha.svelte`): 15 capacidades. Um passo só conta como dominado com 80% de acerto nas últimas tentativas (`dominio.ts`).
- **No leitor:**
  - áudio frase a frase nos textos próprios, com a frase destacada e a velocidade sem mudar o tom;
  - leitura ajustável (letra, linhas, largura, sublinhado, serifa);
  - as formas da palavra (go, went, gone);
  - "Guardar para depois";
  - "Explicar a frase com IA";
  - o tempo de leitura.

  Os cartões criados de um texto levam a etiqueta `tema::`.
- **No estudo:**
  - F mostra a palavra do cartão numa frase nova do Tatoeba, com "Entendi" e "Não entendi"; é a transferência, fora do FSRS;
  - ? mostra os atalhos;
  - o fim da sessão diz em quantos dos últimos 7 dias houve estudo e leva à escuta dos cartões de hoje.
- **Consultar** (`ui/src/lib/Consultar.svelte`): rever os cartões de um baralho sem responder, em Baralhos. Usa o modo `busca` da fila de escuta no núcleo, que não responde cartão.
- **Escuta:**
  - modo "Revisados hoje" (modo `hoje` no núcleo);
  - ordem português → pausa → inglês;
  - recall graduado: cada cartão volta depois de 2 e de 6 outros.
- **Fábrica:** cartão de ouvir (a frente é só o áudio: o arquivo gravado ou `[anki:tts]`). Pode ser "não criar", "criar também" ou "sortear por palavra". O sorteio é o experimento local, com as etiquetas `exp::ouvir-sim` e `exp::ouvir-nao`, comparado na aba Prática dos Relatórios.
- **Hoje e Ajustes** (`ui/src/lib/habito.ts`):
  - meta mínima do dia, dias na semana e no mês;
  - aviso quando a semana teve mais cartões novos começados do que antigos revistos (30 novos ou mais);
  - plano por data (novos por dia até a data, terminando antes para revisar);
  - lembrete do app no Windows (notificação pelo `tauri-plugin-notification`, com o app aberto);
  - atalhos Alt+1 a Alt+5 (áreas) e Alt+N (novo cartão).
- **Relatórios, aba Prática** (`RelatorioPratica.svelte`):
  - tempo com o inglês;
  - palavras conhecidas, com exportação em CSV;
  - acerto por habilidade e em itens novos;
  - frases novas entendidas;
  - erros que mais voltam;
  - o experimento;
  - a retrospectiva do ano.
- **Áudio** gerado no Windows com o Kokoro-82M (`conteudo/ferramentas/vozes.py`; licenças em `ui/public/pacotes/en/pratica/LEIA-ME.md`). Instalado em `.ferramentas/kokoro`: Python 3.14 com kokoro-onnx, onnxruntime 1.32.0 e soundfile. O modelo `kokoro-v1.0.onnx` tem 325.532.387 bytes e as vozes `voices-v1.0.bin`, 28.214.398. A geração levou cerca de 1 s de processamento por segundo de áudio. Contagem dos arquivos, medida no fim:
  - 1.414 arquivos curtos (pares, diálogos, situações, fala conectada, perguntas, ditado), em 1.153 s;
  - 4.320 arquivos, um por frase dos 300 textos próprios (A1, A2 e B1), em duas execuções: a primeira parou no texto 150 por falta de memória do Windows (o arquivo de paginação, com o cargo compilando ao mesmo tempo); a segunda retomou e gerou 2.240 arquivos em 4.387 s;
  - no total, 5.734 arquivos e 53 MB (medido com `du`).

- **Verificado em 15 e 16/12/2026:**
  - svelte-check: 0 erros e 0 avisos em 168 arquivos;
  - `cargo test -p ritfer-core`: 6 de 6;
  - oráculo `oraculo/nucleo_teste.py`: 50 de 50;
  - contraste medido nas telas novas (`ui/tools/capturas.mjs`, a11y): 0 falhas, menor razão 4,81:1 no claro e 5,68:1 no escuro;
  - varredura de erros (`ui/tools/varrer-erros.mjs`), que abre cada um dos 20 exercícios, a trilha, o Consultar, a aba Prática, o hábito em Ajustes e a escuta de hoje: nenhum erro no navegador, no app Windows (pelo WebView2) e no PWA com uma cópia importada da demo;
  - no app: o mp3 da prática toca, os 300 textos têm áudio, e o comando `avisar` retorna sem erro;
  - vídeo com legenda: um mp3 e um .srt montados à mão; tocar a fala, abrir a palavra, guardá-la com a frase e marcar "Entendi" funcionaram;
  - lição: um EPUB montado à mão, com 2 capítulos, foi lido na ordem;
  - o Hoje continua sem rolagem em 1366×768, 1366×688, 1366×638 e 1280×640 (`ui/tools/medir-hoje.mjs`);
  - o pacote JS de abertura tem 363 KB; a prática vem à parte, num arquivo de 141 KB.

## Mandar um texto de outro app para o Ler (rodada 3, 20/12/2026)

O Safari não deixa um PWA aparecer no menu Compartilhar (não há Web Share Target no iOS). O caminho é um Atalho do iOS, que aparece nesse menu e entrega o texto ao Ritfer.

### Como o app recebe

- **Pelo endereço:** `https://ritfer.retransmissor.workers.dev/#ler=<texto codificado>` abre o texto direto no leitor, com a cobertura e as palavras pintadas.
  - O texto vai depois do `#` (o fragmento). O navegador nunca manda o fragmento ao servidor.
  - O app lê o texto e o tira da barra de endereço na hora: ele não fica no histórico nem num favorito.
  - Com o app já aberto, um link novo troca o texto. Durante o estudo, o texto espera a sessão acabar.
  - Texto vazio: o app abre o campo de colar, com o aviso "Nenhum texto chegou".
  - Acima de 20 mil caracteres (umas 3.500 palavras), o app abre o começo, cortado no fim de uma frase, e avisa.
  - Link cortado no meio de um acento: o app aproveita o que der e avisa que parte chegou estragada.
  - Código: `ui/src/lib/idioma/textoDeFora.ts`, um bloco em `ui/src/App.svelte` e `ui/src/telas/Ler.svelte`.
- **Pela área de transferência:** no Ler, o botão **Colar e ler** abre o texto copiado num toque. O iPhone mostra o balão "Colar" para confirmar. Sem texto copiado, abre o campo de colar.

### Criar o Atalho "Ler no Ritfer" no iPhone

**Atenção, não testado no iPhone:** o atalho que abre o endereço pode abrir o Ritfer no **Safari**, e não no app da Tela de Início. Os dois guardam os dados em lugares separados. No Safari não há a sua coleção, então o Ritfer mostraria as boas-vindas e o texto ficaria esperando. Faça primeiro o atalho A. Se ele cair no Safari, troque pelo B, que funciona com o app instalado.

**Atalho A: abre direto no leitor**

1. Abra o app **Atalhos** e toque em **+** (canto de cima).
2. Toque no nome no alto, escolha **Renomear** e escreva `Ler no Ritfer`.
3. Toque no **ⓘ** (embaixo) e ligue **Mostrar na Folha de Compartilhamento**. Volte.
4. O atalho ganha no topo a linha "Receber **Qualquer** entrada de **Compartilhar**". Toque em **Qualquer**, desmarque tudo e marque só **Texto**.
5. Toque em **Buscar Ações**, procure `URL` e adicione **Codificar URL**. Na ação, o campo deve mostrar **Entrada do Atalho**. Se aparecer "Decodificar", toque e troque para "Codificar".
6. Procure `Texto` e adicione a ação **Texto**. Escreva `https://ritfer.retransmissor.workers.dev/#ler=` e, logo depois do `=`, sem espaço, toque em **Texto Codificado em URL** na barra acima do teclado.
7. Procure `Abrir URLs` e adicione. Ela deve usar o **Texto** do passo anterior.
8. Toque em **OK**.

**Atalho B: pela área de transferência (se o A abrir no Safari)**

1. a 4. Igual ao atalho A.
5. Adicione **Copiar para Área de Transferência**, com a **Entrada do Atalho**.
6. Adicione **Mostrar Notificação**, com o texto `Copiado. Abra o Ritfer e toque em Colar e ler.`
7. Toque em **OK**.

**Usar:** no Safari (ou em outro app), selecione o texto em inglês, toque em **Compartilhar** no balão da seleção e escolha **Ler no Ritfer**. Na primeira vez, o iPhone pergunta se o atalho pode abrir o site: toque em **Permitir**.

- Sem seleção, o Safari compartilha a página (o endereço), e não o texto. Por isso o passo 4 aceita só **Texto**.
- O Atalho vai para a lista de cima do menu Compartilhar quando você o arrasta em **Editar Ações**, no fim da lista.

**No computador:** um favorito com este endereço faz o mesmo com o texto selecionado na página:

```
javascript:void(open('https://ritfer.retransmissor.workers.dev/#ler='+encodeURIComponent(String(getSelection()))))
```

## Palavras do dia (rodada 3, 20/12/2026)

No Ler: o botão **Palavras do dia** no celular, ou o bloco ao lado da biblioteca no computador.

- **Quais palavras:** as 5 mais frequentes da lista do pacote (`frequencia.json`) que o motor de palavras conhecidas ainda dá como "nova".
  - Ficam de fora as palavras que já estão num cartão, as marcadas como "já sei", as vistas nos cartões e as indicadas pelo teste.
  - Ficam de fora também nomes do Tatoeba (Tom, Mary, Boston…), palavras gramaticais e palavras sem tradução no dicionário.
- **A lista vale o dia inteiro:** fica guardada neste aparelho e troca à meia-noite. Criar um cartão não puxa outra palavra no lugar. No fim, **Mais 5** pede outras.
- **Cada palavra mostra:** o significado e a frase mais fácil do acervo (a primeira da fábrica), com a tradução. Os botões:
  - **Criar o cartão:** cria num toque, com a mesma nota, o mesmo baralho e o mesmo nível de verso da fábrica, e com a etiqueta `fonte::palavras-do-dia`;
  - **Outra frase:** abre a fábrica só com essa palavra;
  - **Já sei:** marca a palavra, com o desfazer no leitor.
- Sem o teste de vocabulário, as primeiras da lista costumam ser palavras sabidas. A tela sugere o teste de 2 minutos.
- Código: `ui/src/lib/idioma/palavrasDoDia.ts` e `ui/src/lib/idioma/PalavrasDoDia.svelte`.

## Não verificado

- **A chamada à Groq de verdade**: depende da chave do usuário, que só ele digita. Isso vale para as frases da fábrica e para as ferramentas de IA da prática (explicar, corrigir, conversar, montar diálogo).
- **O microfone na prática**: a gravação (shadowing, diálogos, falar sem modelo) usa o mesmo gravador do estudo. Não foi testada com um microfone de verdade nesta rodada.
- **A notificação do lembrete na tela**: no app, a chamada `avisar` retornou sem erro, mas a aparência do aviso do Windows não foi conferida.
- **Vídeo e EPUB reais**: o vídeo com legenda foi testado com um mp3 e um .srt montados à mão; a lição, com um EPUB montado à mão. Nenhum vídeo ou livro real foi aberto.
- **A prática no iPhone**: depende de um iPhone (IndexedDB do PWA, gravação, áudio).
- **A escuta com a tela bloqueada no iPhone**: depende de um iPhone.
- **Máscaras antigas, em pixels**: a conversão foi testada com coordenadas montadas à mão. Nenhuma coleção real com notas do Anki 23.10 foi aberta.

### Como verificar o que depende de chave ou de iPhone

**Frases por IA (Groq).** Passos:
1. Crie uma chave grátis em console.groq.com (API Keys, Create API key).
2. No Ritfer, abra Ajustes, role até "IA (opcional)", cole a chave e aperte "Guardar a chave". A chave fica só neste aparelho.
3. Em Inglês, aba Ler, abra um texto e toque numa palavra que o acervo não tenha em frases (uma palavra rara). Aperte "Adicionar aos cartões" e, no quadro "Para virar cartão", "Criar o cartão".
4. Na fábrica, aperte "Gerar frases com IA".

Deve aparecer uma lista de frases marcadas "gerada por IA". O cartão criado com uma delas leva a etiqueta `fonte::ia`.

Na prática, com a mesma chave: em Inglês, Praticar, "Conversar com a IA" deve responder no nível escolhido; num contraste errado, "Explicar com IA" deve trazer uma explicação marcada "Sugestão da IA (pode errar)".

**Voz do Google.** Passos:
1. No Google Cloud, ative a "Cloud Text-to-Speech API" e crie uma chave de API restrita a ela.
2. Em Ajustes, "Voz do Google", cole a chave.
3. Escolha a voz, o tipo de nota e o campo, aperte "Contar" e depois "Gerar o áudio" num baralho de teste.

O contador do mês sobe, e a trava impede passar da franquia grátis.

**Escuta com a tela bloqueada (iPhone).** O iPhone só roda o PWA com threads em HTTPS (`docs/fase-0.md`, "O que falta: o teste no iPhone"). Passos:
1. Conecte o PC e o iPhone ao Tailscale.
2. No PC, no Git Bash, rode `bash casca/pwa/iniciar.sh`: ele compila o que faltar e serve o PWA em `http://localhost:8443/`. Em outro terminal, rode `tailscale serve --bg 8443`.
3. No iPhone, abra o endereço `https://<nome-do-pc>.<rede>.ts.net` no Safari e adicione à Tela de Início.
4. Importe um backup sem mídia, abra "Ouvir as revisões" e aperte "Começar".
5. Bloqueie a tela.

O que observar:
- cartões com áudio gravado (Voz do Google) devem continuar tocando;
- a voz do sistema para quando a tela bloqueia (limite do iOS, já avisado no app);
- os botões do fone devem avançar e voltar.
