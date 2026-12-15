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

## Ícone (15/12/2026)

O ícone é a linha do ritmo em miniatura: três batidas, a pausa (um ponto pequeno) e o ponto de hoje, num ladrilho escuro (`#171a2c`). A fonte única é `casca/tauri/icone.svg`, desenhada numa grade de 4 unidades, que vira 1 px no ícone de 16 px; por isso as batidas não borram nos tamanhos pequenos. O anel em volta do ponto de hoje foi tirado depois do teste em 16 px, em que ele virava uma mancha.

`node ui/tools/icones.mjs PASTA` gera o PNG de 1024 px para o `npx tauri icon` (`casca/tauri/icons`), os ícones do PWA (`ui/public`, `experimentos/wasm/web`), o favicon SVG e a prancha de prova em 16, 32 e 180 px, sobre fundo claro e escuro. O `ui/src/lib/Marca.svelte` usa a mesma forma, sem o ladrilho.
