# Marca "Ritfer": busca preliminar

Feita em 14/12/2026, nas bases públicas, sem login. **É uma busca preliminar, não um parecer.** Antes de registrar a marca ou de publicar o projeto com ela, vale uma busca feita por um profissional de propriedade industrial, que também olha a semelhança fonética e as classes certas.

## Resultados

| Base | Busca | Resultado |
|---|---|---|
| USPTO (EUA), tmsearch.uspto.gov | palavra "ritfer" | **Nenhum resultado** |
| INPI (Brasil), pePI, marcas | radical "ritfer", todas as classes | **2 processos**, ambos da marca "SPIRIT FERRETTI" (o trecho "ritfer" aparece no meio das duas palavras): nº 828657386 (classe 35) e nº 828657394 (classe 12), titular Leader Ship Comércio e Representações de Produtos Náutico Ltda, prioridade 21/08/2006, situação **arquivado** |

Nenhuma marca "Ritfer" apareceu. Os dois processos do INPI estão arquivados e são de classes fora das de software (a 9 cobre programas de computador; a 41, educação; a 42, serviços de software).

## Antes, em 14/12 (registrado na passagem)

- Os domínios ritfer.com, ritfer.app e ritfer.dev estavam livres.
- No GitHub havia 5 repositórios com o nome.
- No Google Play não havia nenhum app.

## Próximos passos, se o autor quiser registrar

1. Busca fonética e por semelhança, nas classes 9, 41 e 42, no INPI.
2. Decidir se o registro vale a pena para um projeto sem fim comercial. A marca protege o nome, mas o código continua AGPL de qualquer jeito.

## Logotipo (15/12/2026, quarta versão): o pingo que é um cartão

O autor não quis símbolo separado: queria uma marca tipográfica em que alguma letra do nome fosse estilizada. Depois de rodadas de opções desenhadas aqui e de cinco gerações na IA de vetores do Figma (arquivo "Ritfer — logotipo", nos rascunhos dele; imagens em `dados/capturas/logo-figma`), ele escolheu a do pingo do i como cartão e pediu o desenho idêntico ao gerado. Por isso `ui/src/lib/Marca.svelte` usa os traçados exatos do vetor do Figma (nó 1:68, exportado em SVG), sem redesenho; só as cores fixas viraram as do tema:

- **Letras:** "ritfer" em minúsculas, pesadas e de cantos redondos, na cor do texto.
- **O pingo do i é um cartão de estudo inclinado,** no acento (`--marca`), com a dobra num tom mais claro (`--marca-cartao`), como um cartão sendo virado. Ao abrir o app, o cartão vira uma vez; quem prefere menos movimento já o vê no lugar.
- **Ícone:** o "i" dessa arte, com o mesmo cartão, ampliado num ladrilho índigo (`casca/tauri/icone.svg`, fonte única). Prancha de prova em 16, 32 e 180 px, sobre claro e escuro, gerada por `node ui/tools/icones.mjs PASTA`. Os ícones do Tauri saem de `npx tauri icon casca/tauri/icone-fonte.png` numa pasta temporária, copiando só os arquivos que já existem em `casca/tauri/icons`.

Versões anteriores, descartadas pelo autor: três batidas e uma pausa (lida como gráfico genérico), o metrônomo e "ritfer" com uma faixa de marca-texto.

## Paleta e tipo (15/12/2026): índigo e lavanda

Escolhida pelo autor entre cinco alternativas (marca-texto, lousa e giz, petróleo e coral, índigo e lavanda, caderno azul):

| Função | Claro | Escuro |
|---|---|---|
| Papel (fundo) | `#f3f1fb` | `#141226` |
| Superfície (cartão, painéis) | `#ffffff` | `#1d1a36` |
| Tinta (texto) | `#2a2560` | `#efedff` |
| Grafite (texto secundário) | `#585380` | `#aba6d1` |
| Acento (violeta) | `#5b3fff` | `#a28dff` |

O acento marca o que se faz ou se escolhe agora: a aba ativa, os botões que começam ou fecham uma sessão, os links, o calendário (em cinco intensidades) e o pingo do logotipo. Sobre ele o texto é branco no claro e índigo no escuro. As cores das quatro notas continuam as do Anki.

Uma família só, a Mona Sans variável, em duas larguras: condensada (78%) e pesada (780) nos títulos e nos números que contam a história; largura normal no texto corrido.

O contraste é medido em todos os textos de seis telas, nos dois temas (`node ui/tools/capturas.mjs PASTA URL a11y`); nenhum texto pode ficar abaixo de 4,5:1.

## Paleta Ameixa (21/12/2026)

Substitui a índigo e lavanda, no app inteiro. Escolha do autor; as rodadas e as notas estão em `pesquisa-visual-r12.md`. Fundo neutro (`#0b0b0c` no escuro, `#ececee` no claro), cartão `#5c2a50` / `#6a2d5c`, pingo do logotipo `#b85a9f` / `#94457f`. O ladrilho do ícone passou a preto neutro, com o cartão em ameixa. Todos os valores estão em `ui/src/tokens.css`.
