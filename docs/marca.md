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

## Ícone (15/12/2026, segunda versão): o metrônomo

A primeira versão (três batidas, uma pausa e o ponto de hoje) foi lida pelas seis IAs da pesquisa de produto como ícone genérico de gráfico ou equalizador (`docs/pesquisa-de-produto.md`). A segunda é um metrônomo: o corpo trapezoidal é o compasso, o pêndulo marca a batida e o peso é o ponto de hoje; o intervalo regular é a própria ideia da repetição espaçada. O Gemini listou o metrônomo geométrico entre as direções; a silhueta trapezoidal com a diagonal do pêndulo é o que se lê em 16 px.

Cores: ladrilho no vermelhão da marca (`#e4572e`), corpo em nanquim (`#1c1a16`), pêndulo no tom do papel (`#f3efe7`). No app (`ui/src/lib/Marca.svelte`), sem o ladrilho: corpo na cor do texto, pêndulo e peso no vermelhão; o pêndulo dá uma batida ao abrir, e fica parado para quem prefere menos movimento.

A fonte única continua em `casca/tauri/icone.svg`, e `node ui/tools/icones.mjs PASTA` gera os ícones do Tauri (pelo `npx tauri icon`), do PWA, o favicon e a prancha de prova em 16, 32 e 180 px.

## Paleta (15/12/2026)

Saiu o violeta sobre azul-marinho, apontado pelas IAs como o sinal mais reconhecível de interface gerada por modelo. Entrou papel e nanquim, como uma partitura impressa: papel quente (`#f3efe7`) e tinta (`#1c1a16`) no claro; nanquim quente (`#131210`) e papel (`#ede9e0`) no escuro. Um só acento, o vermelhão, usado no ponto de hoje, na pausa nomeada e nos links; foco e seleção são em tinta, para não brigar com as cores das notas. O contraste foi medido de novo em todos os textos de seis telas, nos dois temas (`node ui/tools/capturas.mjs PASTA URL a11y`).
