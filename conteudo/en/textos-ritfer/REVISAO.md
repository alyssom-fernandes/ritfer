# Revisão dos 300 textos de leitura

Li os seis arquivos inteiros, nas três partes de cada texto: inglês, português e palavras-chave. As correções estão nos próprios arquivos. Ids, quantidade de itens e formato não mudaram. Em todos os itens, `num_palavras` é igual à contagem de `texto_en` (palavras separadas por espaço) e fica dentro da faixa do nível. Os seis arquivos passam no `JSON.parse`.

## Notas e alterações por arquivo

As notas (0 a 10) são minha avaliação da qualidade geral, antes e depois da revisão. Para saber quantos textos foram alterados, comparei os arquivos com uma cópia dos originais.

| Arquivo | Antes | Depois | Textos alterados | Tipos de mudança |
|---|---|---|---|---|
| casa-e-familia | 8,0 | 8,8 | 19 | 17 em inglês, 12 em português, 2 em palavras-chave, 1 título. Duas cartas B1 (b1-06 e b1-14) tinham uma frase colada depois da assinatura; a frase voltou para o corpo da carta. Passado em A1 e past perfect em A2 foram simplificados. Também corrigi colocações (*a spoon of salt*, *lower the music*, *light bill*, *Every second Sunday*, *whom to call*). |
| compras-e-dinheiro | 7,8 | 8,7 | 26 | 20 em inglês, 20 em português, 6 em palavras-chave, 2 títulos. A tradução trocava libras por quilos (a1-01 e a1-02). Corrigi um "Embora," solto no português e "juntas" numa carta assinada por um homem. Troquei termos pouco americanos (*change* → *exchange*, *brown bread* → *wheat*). Uma frase estava fora do lugar (a2-14). O português de b1-15 dizia "tudo precisa sair" e passou a "queima total". |
| saude-e-corpo | 8,0 | 8,8 | 21 | 20 em inglês, 16 em português, 3 em palavras-chave, 1 título. Um conselho de remédio era genérico demais (a2-09, "termine a caixa inteira"); agora o texto diz para seguir os dias indicados no rótulo. O present perfect em A2 foi trocado. Corrigi "Depois da ligada", o termo "deductible" (b1-04), uma pergunta que contradizia a resposta (b1-13) e o ditado *better safe than sorry*. |
| trabalho-e-estudo | 8,3 | 8,9 | 20 | 17 em inglês, 12 em português e 4 em palavras-chave. Um diálogo não fazia sentido ("Me too" sem gancho, a1-08). Tirei de A2 o modal perfeito e o past perfect. Em faculdade, *teacher* virou *professor*. Algumas palavras-chave tinham rótulo entre parênteses, como `leave (a job)` e `catch (words)`. |
| cidade-e-viagem | 8,1 | 8,8 | 27 | 25 em inglês, 20 em português e 3 em palavras-chave. As temperaturas estavam em Celsius num texto em inglês americano; passaram a Fahrenheit, com a conversão no português. Tirei o passado de A1 e o present perfect de A2. Desfiz a inversão *Had we arrived* em B1 e troquei *Besides* por *By the way*. Também corrigi *fast mail* e *guide book*, e os finais "is very happy". |
| lazer-e-relacoes | 6,8 | 8,5 | 49 | 36 em inglês, 35 em português, 9 em palavras-chave e 47 títulos. Nenhuma fala direta tinha aspas, nem em inglês nem em português; agora todas têm. Os títulos estavam em minúsculas e passaram ao formato dos outros arquivos. Os diálogos B1 não usavam contrações (*Let us start*, *I do not know*). Um final era idêntico ao de cidade-a2-08 (a2-13). Corrigi também um tempo verbal misturado em A1 (a1-09) e a2-09, que dizia *three-day weekend* com a palavra-chave *long weekend*. |
| **Total** | **7,8** | **8,7** | **162 de 300** | |

Os pedidos explícitos foram todos atendidos:

- **Palavras-chave da lista automática:** nas que não estavam no texto, troquei a palavra ou ajustei o texto (casa-a2-08 *upstairs*, casa-b1-06 *landlord*, lazer-a2-09 *long weekend*, lazer-b1-06 *lose a job*, entre outras). As que aparecem só flexionadas ficaram na forma de dicionário: *took out*, *tried on*, *broke down*, *fell asleep*, *froze*, *got lost* e similares.
- **Títulos repetidos:** "Moving Day" de lazer virou "A Hand with the Boxes", e "A Day at the Beach" de lazer virou "Sand Castles".
- **Nomes repetidos:** reduzi a repetição entre arquivos com 42 trocas de nome. Os mais repetidos eram Priya (7 textos), Omar, Sam e Ben (6 cada), Tomás (5), Tom, Mia, Carlos, Rosa, Hana, Lena e Yuki. Também troquei Max (cachorro e criança), Okafor, Alvarez, Petrov, Lee, Pepper e as ruas Pine e Maple repetidas.

## Os 5 problemas mais frequentes

1. **Gramática acima do nível:** passado em textos A1, present perfect, past perfect e modal perfeito (*could have saved*) em A2, e inversão condicional em B1. Corrigi cerca de 20 casos.
2. **Nomes, lugares e finais repetidos:** sete personagens apareciam em 5 a 7 textos, e muitos finais eram iguais ("is very happy", "proud of myself", "It is a perfect day"). Um final aparecia idêntico em dois arquivos.
3. **Palavras-chave com defeito:** algumas não estavam no texto, outras tinham rótulo entre parênteses no campo `en` e outras eram uma expressão que o texto não usa. Foram cerca de 35 itens.
4. **Inglês de livro didático ou colocação estranha:** *a spoon of salt*, *the noise is very high*, *Can I change them?*, *Walk straight*, *fast mail*, *the seller said*, *Read the paper inside the box*, diálogos sem contração e frases ilógicas (*arrived at eight, but they were late*).
5. **Erros de tradução e de formato:** libras traduzidas como quilos, palavras acrescentadas ("macarrão instantâneo"), concordância de gênero, "Depois da ligada", cartas com frase depois da assinatura e falas sem aspas em todo o arquivo de lazer.

## O que não consegui resolver

- **Parágrafos em lazer:** os textos A1 e A2 de lazer continuam num bloco único. Não quebrei em parágrafos.
- **Narração sem contrações em lazer:** a narração ainda evita contrações (*I do not*, *It is*). Só contraí nos diálogos.
- **Temas repetidos:** continuam dois aniversários com velas e pedido, duas festas surpresa, duas hortas de tomate e duas trilhas com joelho dolorido. Só variei os finais.
- **Passado em A1:** ficaram algumas expressões fixas no passado (*How was your day?*, *I think I ate too fast*, *Did you save your work?*) e alguns *will*.
- **Nomes que ainda se repetem:** cerca de 25 nomes aparecem em 3 textos cada (Kenji, Elena, Kofi, Amara, Rafael, Nora e outros). Nenhum passa de 3.
- **Quilos sem conversão:** ficaram em dois textos de contexto internacional (check-in no aeroporto e correio).
- **Originalidade:** não comparei os textos com textos publicados; só li os 300. A piada de *embarazada* (trabalho-b1-07) é uma anedota popular, um clichê; mantive.
- **Saúde:** nenhum texto dá conselho perigoso depois da revisão, mas o conteúdo não foi conferido por um profissional de saúde.
