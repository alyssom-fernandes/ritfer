# Revisão de design

Como a interface foi avaliada e corrigida, em rodadas. Cada rodada: capturas de todas as telas e estados (`ui/tools/capturas.mjs`, com a coleção de demonstração inventada de `oraculo/colecao_demo.py`, restaurada antes de cada formato), cartões difíceis (`ui/tools/estresse.mjs`: texto longo, imagem alta, cloze), pranchas (`ui/tools/montagem.mjs`) e avaliação por outras IAs (Grok, DeepSeek, Muse, Gemini; ChatGPT e Perplexity na primeira). Nada da coleção real foi enviado: só a demonstração.

## Notas dadas pelas IAs (0 a 10, nota geral)

| Rodada | Grok | DeepSeek | Muse | Gemini | ChatGPT |
|---|---|---|---|---|---|
| 1 | 8,3 | ~7,6 (média das dimensões) | 7,4 | ~7,0 (média das dimensões) | 8,2 |
| 2 | 8,9 | 8,6 | 8,0 | 7,6 | — |
| 3 | 9,2 | 8,8 | 8,3 | 8,1 | — |
| 4 | 9,4 | 9,0 | 8,6 | 8,4 | — |

As respostas completas, e o que cada rodada mudou, estão nas notas de validação do projeto (`Flashcards/validacao/design-rodada-*.md`).

## O que as rodadas mudaram, em resumo

- Números que fecham: tempo da sessão é a soma do tempo em cada cartão; estimativa do plano arredondada para cima; o plano diz quantas revisões e em quantos dias, contando as de hoje.
- Estudo: cartão com o topo parado ao revelar, ampliado 20% em telas largas (o cartão mantém o CSS do modelo do Anki); verso longo com a pergunta recolhida em duas linhas no topo e a resposta logo abaixo; degradês só quando há mais conteúdo; imagem limitada a 40% da tela.
- Movimento com orçamento: batida 260 ms, cartão 240/110 ms, resposta 260 ms; nada segura a próxima carta; "reduzir movimento" desliga tudo.
- Compasso: altura da batida por nota (a cor não é o único código), vaga atual em contorno, texto para leitor de tela, barra dupla de partitura no fim da sessão.
- Ações de emergência: Adiar (-) e Suspender (S), na mesma pilha do desfazer.
- Celular: na tela Hoje, o plano vem antes do histórico; no estudo, os botões ficam na zona do polegar; o fim da sessão tem a ação embaixo; as dicas de tecla somem em tela de toque.
- Dados: painel de estado (coleção, sincronização, último backup) antes dos formulários; restaurar diz o que será trocado.
- Foco de teclado visível em todo elemento interativo (captura `03b-hoje-foco`).
- Depois da rodada 4: o fim da sessão não repete os números, o tipo do cartão saiu da tela de foco (fica para o leitor de tela), o aviso de "há mais" virou etiqueta no canto em vez de degradê sobre o texto, e a linha do ritmo voltou à altura anterior no computador.

## Pedidos que ficaram para as fases seguintes do escopo

Telas dos estados de erro (sincronizando, offline, servidor fora), prova de acessibilidade com zoom de 200% e fonte ampliada, pranchas de estresse no tema claro, busca global, tela de baralhos, edição de cartão durante o estudo, resposta digitada (cloze com campo), captura rápida de frase, som opcional na batida, ícone derivado da linha do ritmo.

## Achados de funcionamento durante as rodadas

- Importar na primeira abertura falhava ("CollectionNotOpen"): a mensagem do Anki vem em português e o filtro antigo não a reconhecia. Corrigido; teste E do `nucleo_teste.py`.
- PWA: recarregar a página travava ao abrir a coleção salva (a abertura esperava a própria inicialização). Corrigido; testado importar, estudar e recarregar com o progresso preservado.
