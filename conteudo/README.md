# Conteúdo do Ritfer

Dados de estudo usados pelo app, separados do código. O código do Ritfer é AGPL-3.0; cada pacote daqui tem licença própria, indicada abaixo e em cada item.

## en/textos-ritfer: textos de leitura próprios (CC0 1.0)

300 textos originais em inglês americano, para a biblioteca de leitura e a fábrica de cartões. São 6 grupos de temas do dia a dia, 50 textos cada (17 A1, 17 A2, 16 B1):
- casa e família;
- compras e dinheiro;
- saúde e corpo;
- trabalho e estudo;
- cidade e viagem;
- lazer e relações.

Cada texto traz:
- o título;
- a situação;
- a tradução em português do Brasil;
- de 3 a 6 palavras-chave com o significado no contexto;
- a contagem de palavras.

**Como foram feitos (15/12/2026):**
- Seis agentes de IA (Claude Sonnet) escreveram os textos a partir de um roteiro com regras de nível, tamanho e proibições: nenhum texto copiado ou imitado; nenhuma pessoa real, marca ou data.
- Um agente de IA (Claude Opus) revisou e corrigiu tudo. O relatório da revisão está em `en/textos-ritfer/REVISAO.md`.
- A seleção, o roteiro e a organização são do Alyssom Fernandes.

**Licença:** dedicados ao domínio público pela [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.pt-br). A dedicação vale para os direitos que o autor do projeto tenha sobre o pacote.

**O nível é declarado, não validado.** O catálogo também traz um nível estimado pela frequência das palavras.

## Fontes de terceiros (não ficam no repositório)

`conteudo/ferramentas/voa.mjs` baixa as matérias da VOA (1 pedido por segundo; a coleta de 15/12 gravou 1.000 matérias, com texto, glossário e MP3). `conteudo/ferramentas/catalogo.mjs` monta o catálogo a partir de uma pasta baixada à parte (em `dados/acervo`, fora do git). Só entram fontes de licença livre, e cada item guarda a licença, os créditos e o endereço de origem:

| Fonte | Licença | O que entra |
|---|---|---|
| [StoryWeaver / Pratham Books](https://storyweaver.org.in) via [global-asp/pb-source](https://github.com/global-asp/pb-source) | CC BY 4.0 (algumas em domínio público) | histórias em inglês, com os créditos de texto, ilustração e tradução |
| [African Storybook](https://www.africanstorybook.org) via [global-asp/asp-source](https://github.com/global-asp/asp-source) | CC BY 4.0 | só as histórias CC BY; as CC BY-NC ficam de fora |
| [VOA Learning English](https://learningenglish.voanews.com) | Domínio público, com crédito à Voice of America | matérias em inglês simplificado; as que citam agências (AP, Reuters, AFP) ficam marcadas para conferência |
| [Tatoeba](https://tatoeba.org), pares por [ManyThings](https://www.manythings.org/anki/) | CC BY 2.0 FR | só para a lista de frequência do catálogo e, depois, as frases da fábrica, com o autor de cada frase |

Ficaram de fora, por terem direitos reservados ou uso só não comercial: British Council Story Zone, Linguapress, News in Levels, ESL Fast, eslreading.org e os readers de Paul Nation. A conferência foi feita em 15/12/2026.
