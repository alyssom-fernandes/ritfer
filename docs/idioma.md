# Estudo de idioma no Ritfer

O que foi construído em 15/12/2026 a partir do plano de produto (`docs/plano-de-produto.md`). O inglês é o primeiro idioma; tudo foi desenhado como "pacote por idioma".

## Pacote de dados (`ui/public/pacotes/en`)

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

## Não verificado

- **A chamada à Groq de verdade**: depende da chave do usuário, que só ele digita.
- **A escuta com a tela bloqueada no iPhone**: depende de um iPhone.
- **Os gráficos do Anki** (`ts/routes/graphs`): o build das telas web do Anki exige instalar n2/ninja, um Node próprio e as dependências do yarn (fase 0.7, `docs/fase-0.md`). Fica à espera de autorização para instalar. Os relatórios do Ritfer cobrem o essencial sem eles.
- **Máscaras antigas, em pixels**: a conversão foi testada com coordenadas montadas à mão. Nenhuma coleção real com notas do Anki 23.10 foi aberta.

### Como verificar o que depende de chave ou de iPhone

**Frases por IA (Groq).** Passos:
1. Crie uma chave grátis em console.groq.com (API Keys, Create API key).
2. No Ritfer, abra Ajustes, role até "Frases por IA (opcional)", cole a chave e aperte "Guardar a chave". A chave fica só neste aparelho.
3. Em Ler em inglês, abra um texto, adicione aos cartões uma palavra que o acervo não tenha em frases (uma palavra rara) e aperte "Criar os cartões".
4. Na fábrica, aperte "Gerar frases com IA".

Deve aparecer uma lista de frases marcadas "gerada por IA". O cartão criado com uma delas leva a etiqueta `fonte::ia`.

**Voz do Google.** Passos:
1. No Google Cloud, ative a "Cloud Text-to-Speech API" e crie uma chave de API restrita a ela.
2. Em Ajustes, "Voz do Google", cole a chave.
3. Escolha a voz, o tipo de nota e o campo, aperte "Contar" e depois "Gerar o áudio" num baralho de teste.

O contador do mês sobe, e a trava impede passar da franquia grátis.

**Escuta com a tela bloqueada (iPhone).** O iPhone só roda o PWA com threads em HTTPS (`docs/fase-0.md`, "O que falta: o teste no iPhone"). Passos:
1. Conecte o PC e o iPhone ao Tailscale.
2. No PC, sirva `experimentos/wasm/web` (o Caddy do 0.5) e rode `tailscale serve` para o endereço local.
3. No iPhone, abra o endereço `https://<nome-do-pc>.<rede>.ts.net` no Safari e adicione à Tela de Início.
4. Importe um backup sem mídia, abra "Ouvir as revisões" e aperte "Começar".
5. Bloqueie a tela.

O que observar:
- cartões com áudio gravado (Voz do Google) devem continuar tocando;
- a voz do sistema para quando a tela bloqueia (limite do iOS, já avisado no app);
- os botões do fone devem avançar e voltar.
