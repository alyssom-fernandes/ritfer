# Rodada 2, pacote E: Inglês e Relatórios (20/12/2026)

## 1. O que foi feito

| Id | O que mudou | Arquivos |
|---|---|---|
| 04-1 | A leitura das gravações (`gravacoes(chave)`) vem antes de abrir a transação de escrita. Antes, o `await` no meio deixava a transação fechar e o `add` falhava. Em memória, a gravação ganha `id`, para a poda funcionar. Nos três componentes, a falha ao guardar não impede mais o `registrar`. | `pratica/armazem.ts`, `ShadowingFrase.svelte`, `Dialogos.svelte`, `FalaLivre.svelte` |
| 04-2 | Revisor de escrita: idade só com `years old` ou com fim de frase, e sem "old" só para I/he/she. "There is" só com "Has" afirmando, sem "Have". O pp-past com momento terminado fica na mesma oração, com até 4 palavras no meio, sem sujeito novo nem conjunção e sem "since last year". O pp-past com since/for: `for` só com duração (sai "work for a company", "for sure" e "8 hours a day") e `since` só com ponto no tempo (sai o "since" causal). "in the last year" deixou de ser marcado. "the + geral" virou dica (saíram money e time). O comparativo só vale antes de "than" ou no fim da oração. -ing por mapa (seeing, having). "married with" com filhos, "a news story", "my friends don't" e "When you go…" (sem "?") não são mais marcados. "evidences" saiu da lista. Há também o teste novo, com 44 frases corretas e 21 erradas. | `pratica/regras.ts`, novo `pratica/regras.teste.mjs` |
| 04-3 | A lacuna só aceita um pedaço com uma única sequência de letras: "well-known", "twenty-five" e "don't" ficam de fora, e os distratores seguem a mesma regra. | `pratica/leitura.ts` |
| 04-4 | O cronômetro grava a cada vez que a tela some (`visibilitychange` → hidden) e no `pagehide`, não só ao fechar o leitor. | `pratica/armazem.ts` |
| 04-5 | `'d` vale would ou had, e `'s` (depois de pronome) vale is ou has. Os números vão de 0 a 100 por extenso, com os ordinais (4th = fourth, 21st = twenty first). | `pratica/comparar.ts` |
| 04-6 | "legenda" e "acento" contam em Ouvir. A conversa com a IA (`fala` com `modo: "ia"`) conta como escrita, inclusive no histórico já gravado. | `pratica/dominio.ts` |
| 04-7 | `dia()` usa a data local (`toLocaleDateString("sv")`). Entrou `tempoDosUltimosDias(n)`, e "7 dias" soma 7 chaves. | `armazem.ts`, `RelatorioPratica.svelte` |
| 04-8 | Importar: o tempo de cada dia fica com o **maior** valor de cada tipo. Somar contaria em dobro ao reimportar o mesmo arquivo, ou um arquivo que já trouxe o tempo daqui. O campo é guardado antes do `await`, os números são relidos depois de importar e a caixa de palavras importadas respeita `LIMITE_CANDIDATOS`. | `armazem.ts`, `RelatorioPratica.svelte` |
| 04-9 | `eventos({desde})` usa o índice `em`. A Trilha lê os eventos uma vez (`eventosEmOrdem`) e passa a lista para as 15 capacidades. | `armazem.ts`, `dominio.ts`, `Trilha.svelte` |
| 04-10 | As partes de "Palavras conhecidas" são as que somam o total: "nos seus cartões" (vista) no lugar de "em estudo". | `RelatorioPratica.svelte` |
| 04-11 | Os erros da Groq ficam em português (401/403: chave; 429: limite; 5xx: fora do ar; sem rede: "Sem conexão"). JSON malformado ou `frases` que não é lista dão "A IA respondeu fora do formato". O caminho da chave diz "Ajustes, seção IA". | `idioma/ia.ts` |
| 04-12 | "Sem novos hoje", "Devolver" e "Espalhar" estão em `try/catch`, com aviso e botão desativado enquanto roda. A lista de segurados é regravada a cada baralho que dá certo. | `telas/Relatorios.svelte` |
| 04-13 | A resposta livre compara pelo começo da palavra ("how" não casa com "show"; "problem" casa com "problems"). Quando só aparecem palavras genéricas (like, how, what, people…), são precisas duas. | `pratica/Roleplay.svelte` |
| 07-1 | No celular, cada grupo do Praticar é uma linha que abre (nome e quantidade), com a descrição do grupo dentro e os cartões sem a descrição. No desktop nada muda. | `pratica/Praticar.svelte` |
| 07-6 | A Escada usa o `Retorno` comum (rodapé preso no polegar). Os degraus deixaram de parecer abas. No celular, com um exercício aberto, o título "Inglês" e as abas saem (CSS em `Exercicio.svelte`, na classe `.app.imersivo` que a casca já põe). | `Escada.svelte`, `Exercicio.svelte` |
| 07-7 | Campo `material` no catálogo (legendas e lição), que fica fora da recomendação. Entre os nunca feitos, vêm primeiro os que cabem nos minutos do objetivo. | `pratica/catalogo.ts` |
| 07-11 | As palavras perderam o `aria-label` "palavra: estado": o estado vai por `aria-describedby`. No celular, a folha da palavra tem no máximo 55 % da altura da tela e a linha tocada sobe acima dela, com espaço de rolagem no fim do texto. | `telas/Ler.svelte` |
| 07-13 | Relatórios no celular: os 6 números e a carga ficam à vista. "Espalhar um pico" começa fechado. O resto fica atrás de "Mais relatórios", e a calibração só é pedida ao núcleo quando essa parte abre. Na Trilha, a linha de progresso fica embaixo do título. | `Relatorios.svelte`, `Trilha.svelte` |
| 07-20 | No degrau 1, o retorno diz "Ainda não: a frase volta depois". | `Escada.svelte` |
| 07-21 | A linha curta mostra só a primeira tradução. As outras ficam em "Outros sentidos" ("também: …"). | `Ler.svelte` |
| 07-22 | O subtítulo do texto quebra a linha e ficou mais curto ("A2 · 72 palavras · você conhece 54,2% · faltam 10 para 95%"). | `Ler.svelte` |
| 07-3 (leitor) | No toque (`pointer: coarse`), a área de cada palavra cresce 6 px na vertical e 2 px nos lados, com `::after` e sem mudar o texto. Um toque no espaço entre palavras vale a mais próxima, até 20 px, na mesma linha. | `Ler.svelte` |

## 2. Como testei

- **Revisor:** `node src/lib/pratica/regras.teste.mjs` (na pasta `ui`, com Node 24) deu "44 corretas, 21 com erro: tudo certo". As 44 corretas incluem todas as da tabela do 04. O erro "looking forward to see" agora sugere "seeing".
- **Funções no app de desenvolvimento** (Playwright, perfil temporário, `import()` dos módulos):
  - `guardarGravacao` 5 vezes na mesma chave: `gravacoes()` devolveu 3 (`g0`, `g3`, `g4`: a primeira e as duas últimas);
  - 10 dias de 1 min de leitura: `tempoDosUltimosDias(7)` deu 7 min;
  - importar duas vezes o mesmo tempo: ficou o maior de cada tipo, sem somar;
  - 300 rodadas de `perguntasDoTexto` com "well-known", "Twenty-five" e "old-fashioned": 0 lacunas sem hífen e 0 frases que não se recompõem;
  - `comparar`: "He's/He has", "I'd/I had", "13/thirteen", "4th/fourth" e "21/twenty-one" deram certo; "It's/It was" e "13/14" continuam errados, como devem.
- **Celular 390×844, toque, escuro:**

  | Tela | Antes (07) | Depois |
  |---|---|---|
  | Praticar | 5,56 telas | **1,04** (1,59 com um grupo aberto) |
  | Relatórios | 3,91 | **1,53** (3,64 com "Mais relatórios" aberto) |
  | Trilha | 3,27 | 2,85 |

  Na Escada, com o exercício aberto, a faixa "Inglês" ficou com `display: none`. No leitor, nenhuma palavra tem `aria-label`, o subtítulo não fica cortado, e um toque 1 px à direita de "is" (16 px de largura) abriu "is". A linha tocada ficou acima da folha (base em 268, folha a partir de 316).
- **Desktop 1440:** o Praticar continua com os 27 cartões e sem linhas que abrem, e os Relatórios mostram os 13 blocos sem "Mais". A calibração não aparece porque a coleção de teste tem poucas revisões; o núcleo respondeu "insuficiente", e o comportamento é o mesmo de antes.
- `npx svelte-check --threshold warning`: 0 erros e 0 avisos (193 arquivos).
- **Capturas:** `dados/capturas/r11/R2-E-praticar-celular.png`, `R2-E-praticar-grupo.png`, `R2-E-escada-retorno.png`, `R2-E-relatorios-celular.png`, `R2-E-relatorios-desktop.png`, `R2-E-trilha-celular.png` e `R2-E-ler-palavra.png`.

## 3. O que ficou de fora

- **07-6, em parte:** a Escada ganhou o retorno comum, mas não revi os outros 27 componentes um por um. O Ditado, os Contrastes e o Reversa já usam o `Retorno`.
- **04-9, em parte:** as palavras guardadas arquivadas continuam sem limpeza (apagar dados é decisão do dono).
- **Trilha:** 2,85 telas. O pronto pedia só Praticar e Relatórios.
- **04-4:** não testei no iPhone. O código grava no `visibilitychange` e no `pagehide`.

## 4. Pedidos a outros pacotes

- **Dados do dicionário (fora dos pacotes; sugiro a rodada 3):** `public/pacotes/en/formas.json` tem lemas errados em palavras muito comuns, por exemplo `is→i`, `his→hi`, `as→a`, `did→de`, `come→cum`, `they→it`, `book→bake`, `red→rede`, `bad→bid` e `pen→pan`. No leitor, tocar "is" abre o verbete da letra "i" ("the ninth numeral symbol…"), e as contas de palavras conhecidas ficam juntando palavras diferentes. Vale gerar de novo as formas com uma lista de exceções.
- **B (`Ingles.svelte`):** a regra que esconde a `.faixa` no celular durante um exercício está em `Exercicio.svelte`, como `:global(.app.imersivo .ingles > .faixa)`. Se B preferir, ela pode ir para `Ingles.svelte`. Se a classe `.faixa` mudar de nome, avise.
- **Conteúdo (`public/pacotes/en/pratica/roleplays.json`):** a lista `aceita` do rp-entrevista "d" ainda traz "like" e "how". Com a regra nova (palavras genéricas exigem duas), o efeito já fica contido.

## 5. Riscos para a revisão

- **Regras mais estritas deixam passar erros reais.** Exemplos: "Have many people here" (sem "Has"), "We have 30 years" (sem "old") e "I work for this company for years" (o `for` não vem seguido de número ou duração reconhecida). Foi a decisão tomada: precisão primeiro.
- **Tempo importado:** pelo maior valor, num dia usado nos dois aparelhos fica só o maior de cada tipo, não a soma. É conservador e não conta em dobro.
- **`dia()` local:** as chaves antigas (UTC) continuam valendo, com algumas horas de deslocamento perto da meia-noite.
- **O `tocarPerto` no leitor** chama `.click()` na palavra mais próxima. Um toque no espaço entre palavras, que antes não fazia nada, agora abre a palavra.
- **`movel`** é lido uma vez, por `matchMedia`, na montagem: girar o aparelho não troca o modo até a tela abrir de novo. É o mesmo padrão que os Relatórios já usavam.
- **A regra `:global`** em `Exercicio.svelte` depende das classes `.app.imersivo` (App) e `.ingles > .faixa` (Ingles).
