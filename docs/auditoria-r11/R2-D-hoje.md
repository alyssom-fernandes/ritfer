# R2-D: Hoje, Baralhos e componentes comuns (rodada 2, 20/12/2026)

Construtor do pacote D. Todas as mudanças são de interface, em arquivos do pacote D. Não mexi no núcleo, não fiz commit e não toquei arquivos de outros pacotes.

## 1. O que foi feito, por achado

| Id | O que mudou | Arquivos |
|---|---|---|
| 03-6 | O Consultar recebe `dids` (o id do baralho e os de todos os subbaralhos) e busca `did:1,2,3 -is:suspended`. Assim acha os subbaralhos, e um `*` ou `_` no nome não vira curinga. O mesmo defeito aparecia no "Plano por data" de Metas: a lista de baralhos usava só o nome curto. Agora usa o caminho inteiro (`Frases::Casa`). | `lib/Consultar.svelte`, `telas/Baralhos.svelte`, `lib/Habito.svelte` |
| 03-7 | Metas guarda o JSON lido e só grava quando o texto muda. Abrir a seção não grava mais nada. Falha ao gravar mostra um aviso. | `lib/Habito.svelte` |
| 03-9 | Sem revisões vencidas, "Estudar agora" (e Enter, e `comecarJa`) abre os novos: o baralho atual se tiver algo para hoje, senão o que tem mais. Não chama mais `planoAplicar`, então a mensagem errada sobre a Recuperação sumiu. Se o plano voltar `encerrado`, também cai nos novos. O cartão da Sessão mostra "N cartões novos · nada vencido hoje". Sem nada para estudar, mostra "As próximas revisões aparecem amanhã." e não mostra o botão. | `telas/Inicio.svelte`, `lib/Plano.svelte` |
| 03-10 | `dataLocal()` nova em `habito.ts`, usada no `vigiarLembrete` e no `hoje` de Metas. Elas usavam `toISOString`, que dá o dia em UTC. | `lib/habito.ts`, `lib/Habito.svelte` |
| 03-12 | Estado `comecando`. O botão fica desligado e mostra "Abrindo…"; os baralhos do Hoje ficam desligados. Erros de `escolherBaralho` e de `planoAplicar` aparecem no aviso da sessão. Em Baralhos, `abrindo` impede um segundo toque e o erro aparece como alerta. | `telas/Inicio.svelte`, `lib/Plano.svelte`, `telas/Baralhos.svelte` |
| 03-15 | A URL da imagem é liberada por um `$effect` ao trocar a imagem e ao sair da tela. `onpointercancel` encerra o desenho. | `lib/Oclusao.svelte` |
| 07-3 | **Regras globais** em `tokens.css`, dentro de `@media (pointer: coarse)`, todas com altura mínima de 44 px: `.botao`, `.voltar-pagina`, `input`/`select`, rótulos com checkbox ou rádio e `summary` (este com `:where`, sem peso). **Dica:** o "?" continua com 24 px, e um `::after` invisível leva a área de toque a 44. **Por tela:** "Ligar a sincronização" e "Ajustar" crescem para fora com margem negativa, sem mudar a linha. Também foram para 44 px: Calendário/Linha, as abas e opções do plano, os links da Ajuda, o "›" da árvore e o "…" de Baralhos, "Lapsos…", "Pedir para digitar", o "Apagar a máscara" e os selects do objetivo. | `tokens.css`, `lib/Dica.svelte` e os componentes citados |
| 07-4 | O topo do Hoje diz só o estado: "Nada vence hoje." / "As revisões de hoje estão feitas." / "Você está em dia." / "Há atraso: o plano reparte até 1 de janeiro.". Saíram dele o total de vencidos, os minutos e o total de cartões. O único número grande é o da Sessão de hoje, e o total atrasado fica na linha do atraso. A frase da meta mínima na volta só aparece quando o que falta da sessão é maior que a meta. A conta foi para `calcularPlano()` (módulo de `Plano.svelte`), usada pelo Plano e pelo Hoje. | `telas/Inicio.svelte`, `lib/Plano.svelte` |
| 07-5 | O foco vai para o título do diálogo (antes ia para o rádio "Ler"). O foco agora é tracejado e afastado, e a opção marcada tem fundo e "✓": as duas coisas não se confundem mais. "Começar" e "Agora não" ficam presos no pé do diálogo (`sticky`); "Agora não" passou para dentro do `ObjetivoForm` (prop `ondispensar`). Os selects ganharam a mesma cara do campo de texto. | `lib/PrimeiraAbertura.svelte`, `lib/ObjetivoForm.svelte` |
| 07-8 | A tela de erro do Hoje diz "Não deu para abrir os seus cartões." e tem "Tentar de novo", que roda a carga outra vez. Tem também "Restaurar um backup", que depende de B passar `onbackups` (pedido abaixo); até lá, aparece "Abrir Ajustes". O detalhe técnico fica recolhido. | `telas/Inicio.svelte` |
| 07-9 | Abaixo de 1100 px, as ferramentas vêm antes da imagem (`.painel` com `display: contents` e `order`). A imagem fica com no máximo 60 % da altura da tela (`--alto-imagem: 60dvh`). No toque, há o seletor "Desenhar / Rolar": com Rolar, a caixa fica com `touch-action: auto` e não desenha. Não deixei as ferramentas fixas ao rolar: o bloco tem a lista de máscaras e cobriria a imagem. | `lib/Oclusao.svelte` |
| 07-12 | Baralhos no celular virou uma lista com uma linha por baralho. O nome fica à esquerda e só os números diferentes de zero, à direita, com rótulo (o "1 novos" virou "1 novo"). Um "…" de 44 px abre Consultar e Opções numa linha embaixo. Sumiram os traços soltos de borda. "Cartão com imagem" passou a ter a largura do próprio texto. No computador, a tabela continua igual (`R2-D-d-baralhos.png`). | `telas/Baralhos.svelte` |
| 07-13 | Na Ajuda, os atalhos de teclado somem em `(hover: none) and (pointer: coarse)`, a mesma condição que já esconde os `kbd`. O mesmo vale para "Atalhos de teclado" em Metas. | `telas/Ajuda.svelte`, `lib/Habito.svelte` |
| 07-14 | Um `$effect` apaga "Escreva a frente…" assim que a frente tem texto. | `lib/NovoCartao.svelte` |
| 07-15 | O Novo cartão usa `.botao` e `.botao.principal`, de `tokens.css`, no lugar dos estilos próprios. O "Agora não" da primeira abertura também virou `.botao`. EditarNota e o "Entrar" de Dados ficam fora do meu pacote (pedidos abaixo). | `lib/NovoCartao.svelte`, `lib/ObjetivoForm.svelte` |
| 07-17 | Os trechos entre crases da mensagem do Anki viram `<code>`. | `telas/Baralhos.svelte` |
| 02-M2 | O `NomeVazado` não mede mais nada em JavaScript, então saíram o `getComputedTextLength`, o `onMount` e o `requestAnimationFrame`. Um texto invisível com a mesma fonte dá a largura, e o SVG fica na mesma célula de um `inline-grid`, com `margin-top: -0.22em; top: 0.22em`. A linha de base e a largura batem com o antigo: comparei os recortes ampliados antes e depois. Já `liberarIrmaos` sai junto com as quatro leituras, sem esperar; se soltou algo (`liberados > 0`), o resumo e os baralhos são relidos. | `lib/NomeVazado.svelte`, `telas/Inicio.svelte` |
| `gravarPlano` calado | Uma falha agora mostra "O ritmo não foi salvo: … Tente escolher de novo." e devolve `planoGravado` ao valor anterior, para a próxima escolha gravar. O aviso some quando uma gravação dá certo. | `telas/Inicio.svelte` |
| Trilha de produto, item 2 | Novo `lib/emblema.ts`: `temEmblema()` (a API existe **e** o app está instalado, `display-mode: standalone` ou `navigator.standalone`), `emblemaLigado()`, `atualizarEmblema(n)` e `ligarEmblema(bool)`. A escolha vale para este aparelho (`ritfer:emblema` no localStorage) e começa desligada. O Hoje manda o número quando carrega: o que falta da sessão (`calculo.falta`) e, sem vencidos, os novos que o botão abre. Com zero, chama `clearAppBadge`. Em Metas, o controle "Mostrar no ícone quantos cartões faltam" só aparece quando `temEmblema()` é verdadeiro. Ao ligar no Safari (`navigator.vendor` Apple), ele pede `Notification.requestPermission()`, que só sai pelo toque nesse controle. Se a permissão for negada, o controle volta a desligado e explica onde liberar. No Chrome e no Edge, a permissão não é pedida. | `lib/emblema.ts` (novo), `lib/Habito.svelte`, `telas/Inicio.svelte` |

Extra: a Ajuda dizia que o app "mantém os 30 mais recentes" backups. Como o pacote A muda esse limite no PWA, agora diz "mantém os mais recentes".

## 2. Testes e resultados

Os scripts estão em `dados/capturas/r11/R2-D-scripts/`. Todos usam Playwright headless no Vite (`127.0.0.1:5173`), com a tela em 390×844, toque, `isMobile` e tema escuro.

- **Alvos de toque** (`alvos.cjs` e `outras.cjs`, com o mesmo critério do 07: todo elemento interativo visível com menos de 44 px em alguma dimensão; no "?" conta o `::after`):

  | Tela | Antes (sem a barra do topo, que é de B) | Depois |
  |---|---|---|
  | Hoje | 10 | 0 |
  | Hoje com "Ajustar" aberto | 12 | 0 |
  | Baralhos | 18 | 0 |
  | Busca (resultados e erro) | 2 e 1 | 0 e 0 |
  | Ajuda | 9 | 0 |
  | Ajustes, Objetivo e metas | 15 (o "‹ Ajustes" é de A) | 0 |
  | Novo cartão | 2 próprios | 0 |
  | Primeira abertura | — | 0 |
  | Cartão com imagem (imagem em pé, 280×604) | — | 0 |

  Na última rodada, a barra do topo (B) e o voltar de Ajustes (A) também deram 0.
- **Consultar "Frases::Casa"** (abri a árvore, "…" de Casa, Consultar): o resultado foi "1 de 300 (os primeiros 300)". Antes, a tela dizia "Este baralho não tem cartões".
- **Metas sem regravar**: li `config_ler ritfer:habito` antes de abrir a seção e 3 s depois de abri-la. Nas duas leituras, `mtime 1797733845173`, igual. Mudar a meta para 11 gravou (o mtime mudou). Voltei a meta para 10.
- **Coleção só com novos** (`sonovos.cjs`): simulei com `route` um resumo com `vencidos 0`, sem revisões hoje e com os baralhos sem revisões a fazer. O topo mostrou "Nada vence hoje." e a Sessão "20 cartões novos · nada vencido hoje". Um toque em "Estudar agora" fez os pedidos `escolher_baralho, fila, …` (sem `plano_aplicar`), e o estudo de Frases abriu. A coleção não foi trocada de verdade, por isso uso a simulação.
- **Um número em destaque**: `R2-D-m-hoje.png` e `R2-D-d-hoje.png`. O número grande é só o da Sessão; o topo diz "Há atraso: o plano reparte até 1 de janeiro."
- **Número no ícone** (`emblema.cjs`): simulei o app instalado e a API com espiões. Com o controle desligado, o Hoje chama só `clearAppBadge`. O controle aparece; ao ligar, saiu `setAppBadge(9)` e a preferência ficou `sim`; ao voltar ao Hoje, `setAppBadge(9)`; ao desligar, `clearAppBadge`. Sem a simulação (aba comum), o controle não aparece.
- **Outros**:
  - "Escreva a frente" some ao digitar (testado);
  - a tela de erro com o `resumo` em 502 mostra "Tentar de novo" e o detalhe recolhido (`R2-D-m-erro-abrir.png`);
  - a busca com crases (`R2-D-m-busca-erro.png`);
  - a primeira abertura põe o foco no H2, e os dois botões ficam visíveis (base em 808 de 844);
  - a URL da imagem da oclusão deixa de carregar depois de sair da tela.
- **Computador** (1440×900, claro): Hoje e Baralhos sem rolagem lateral, e a tabela de Baralhos igual à de antes.
- `npx svelte-check --threshold warning`: 193 arquivos, 0 erros, 0 avisos.
- Capturas: `dados/capturas/r11/R2-D-{m-hoje, m-baralhos, m-busca-erro, m-novo, m-erro-abrir, m-oclusao, m-primeira, m-so-novos, d-hoje, d-baralhos}.png`.

## 3. O que ficou de fora e por quê

- O 07-12 sugere levar "Cartão com imagem" para o "+" do topo, mas o topo é de B (`App.svelte`). O botão ficou em Baralhos, mais estreito.
- No 07-15, `EditarNota.svelte` (`.primario` na cor da tinta) não pertence a nenhum pacote, e o "Entrar" de `Dados.svelte` é de A.
- O 07-9 pede as ferramentas fixas ao rolar. Não fiz, porque o bloco inteiro (com a lista de máscaras e "Trocar a imagem") cobriria a imagem. Elas vêm antes da imagem, que agora tem no máximo 60 % da altura.
- O pedido de permissão no iPhone de verdade não foi testado: o Chromium não é da Apple e o fluxo só roda no Safari. Também não confirmei que o número aparece no ícone do iPhone (a trilha de produto já pedia para conferir no aparelho do dono antes de prometer).
- Não medi o ganho de tempo do 02-M2 (perfil com CPU x4).

## 4. Pedidos a outros pacotes

- **B (`App.svelte`)**: passar `onbackups={() => abrirAjustes("dados")}` ao `<Inicio>`, para o "Restaurar um backup" da tela de erro (07-8). Até lá, o botão mostra "Abrir Ajustes" (Conta). Se quiserem, "Cartão com imagem" pode ir para o "+" do topo (07-12).
- **A (`Dados.svelte`)**: o "Entrar" da Conta para `.botao.principal` (07-15).
- **Sem dono (`EditarNota.svelte`)**: `.primario` para `.botao.principal` e o Cancelar para `.botao` (07-15). Fica para a sessão principal ou para a onda 2.
- **Onda 2 (D2)**: "Reativar" na busca e "Reativar todos" em Suspensos, quando A publicar `reativar`.

## 5. Riscos que a revisão deve olhar

1. **Mudança de comportamento no plano por tempo:**
   - antes, no modo "minutos por dia", a cota era o que cabia nos minutos, mesmo com menos vencidos (com 5 vencidos mostrava "112 revisões");
   - agora a cota é `min(o que cabe, vencidos + feitas)`, e os minutos acompanham;
   - eu achei que era o certo para "um número", mas não estava pedido.
2. **Regras globais de toque** (`tokens.css`, só em `pointer: coarse`):
   - `min-height: 44px` em todo `input`/`select` e em rótulos com checkbox ou rádio também vale nas telas do pacote E (exercícios, leitor) e em Dados;
   - conferi só as minhas telas;
   - `:where(summary)` ganhou `padding-block: 10px`, e um `summary` sem padding próprio fica mais alto.
3. **`NomeVazado` em `inline-grid`:**
   - testado só no Chromium;
   - vale conferir no Safari do iPhone se o nome fica na linha de base certa (a correção usa a base sintetizada do SVG na grade e `top: 0.22em`).
4. **Capturas no modo celular:**
   - no Playwright, a captura de página inteira (`fullPage`) com `isMobile` perde as regras de `pointer: coarse`/`hover: none`: os `kbd` e o seletor Desenhar/Rolar somem nessa captura;
   - as minhas capturas são da tela visível, e as medições foram feitas na página;
   - quem repetir com `fullPage` vai ver o desenho antigo.
5. **`liberarIrmaos` em paralelo:**
   - no WebAssembly, a fila atende um pedido por vez, na ordem;
   - no servidor nativo, as leituras podem rodar ao mesmo tempo que ele, e por isso o resumo é relido quando `liberados > 0`;
   - o `comecarJa` pode sair antes dessa releitura.
6. **Número no ícone:**
   - é o que falta da cota do dia, não o total vencido; com a cota cumprida e atraso restante, o ícone fica sem número (de propósito, para bater com o Hoje);
   - o número só muda quando o Hoje carrega, e não muda durante o estudo.
