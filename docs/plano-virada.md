# Plano: levar o visual Virada (paleta Ameixa) ao app

Proposta de 21/12/2026. **Aprovada pelo autor no mesmo dia, sem agentes. Etapas 1 a 4 feitas no ramo `virada` e publicadas no oficial em 21/12/2026, à noite, depois do teste dele no iPhone.** Referência visual: `dados/prototipos/virada` (`PASSAGEM.md` diz como abrir). Decisões e notas: `docs/pesquisa-visual-r12.md`.

## O que existe hoje
- As cores vêm quase todas de `ui/src/tokens.css`, então a paleta troca em um lugar só. Fora dele: `cartao.ts`, o CSS das telas do Anki embutidas (`ui/telas-anki/ritfer-anki.css`), `NomeVazado.svelte`, `Plano.svelte` e um ponto em `App.svelte`. As cores da oclusão são as do Anki e ficam.
- 82 componentes têm estilo próprio; 47 deles são de inglês (prática e idioma). O desenho novo é aplicado tela a tela.
- O protótipo tem 64 telas, mas só um exercício completo, o Ditado. Os outros exercícios, a fábrica de cartões, a oclusão, a escuta e a ajuda não têm desenho próprio: seguem o padrão do Ditado, das folhas e dos ajustes.

## O que não muda
Agendamento, sincronização, formato da coleção, compatibilidade com o Anki, atalhos de teclado e as funções atuais. Função do app que o protótipo não mostra continua acessível.

## Etapas

| Etapa | Entra | Pronto quando |
|---|---|---|
| 1. Base e estudo | Paleta, botões, barra, logotipo e ícone; Hoje, cartão, notas e fim da sessão | Regressão passa; contraste e alvos de 44 px medidos; você estuda uma sessão no iPhone |
| 2. Cartões e progresso | Baralhos, busca, novo cartão, editar, importar, opções, Progresso | Criar, editar, mover, excluir, desfazer e importar testados numa cópia da coleção |
| 3. Inglês | Ler, leitor, Praticar, Trilha, Ditado e os demais exercícios | Cada exercício aberto e percorrido, nos dois temas |
| 4. Ajustes e estados | Ajustes, conta, conflito, falhas, primeira abertura, computador; as funções novas de Aparência | Estados ruins capturados; tema manual vale também dentro do cartão e das telas do Anki |
| 5. Conferência final | Todas as telas em 320, 375, 390 e 1280 px, iPhone real, documentação | Sem problema na medição e com o seu ok no iPhone |

A partir da etapa 1 as outras telas já ficam com as cores novas, ainda no desenho antigo.

## O que não é só visual

| Item | De onde sai | Etapa |
|---|---|---|
| Inclinação das notas, progresso e registro do fim | Já existe na sessão de estudo | 1 |
| "Já voltou N vezes" e último intervalo | O núcleo hoje só manda ao cartão o número de esquecimentos. Pede um campo novo no núcleo e recompilar o WebAssembly | 1 |
| Letra do Ritfer nos cartões | Novo. Só em cartão com o visual padrão do Anki; os personalizados ficam como estão | 1 |
| "O próximo cartão volta na quinta", por baralho | Consulta nova no núcleo | 2 |
| Prévia da importação como cartão | A leitura das primeiras linhas (até 5) já existe; falta a tela | 2 |
| Tema claro, escuro ou automático | Novo. Hoje o app só segue o aparelho | 4 |
| Tamanho da letra dos cartões e a chave da letra do Ritfer | Novo | 4 |

## Riscos
1. **O cartão virando no iPhone.** Cada cartão roda num quadro isolado, e o app o redesenha ao revelar. O efeito de virar precisa de duas faces prontas, o que pode pesar ou piscar. É a primeira coisa a testar; se falhar, a resposta troca sem virar, como já acontece em "movimento reduzido".
2. **Cartões personalizados do Anki** com cor própria sobre o fundo ameixa. Conferir contraste numa cópia da coleção; se um modelo define cores, ele fica sobre fundo neutro.
3. **Ícone do iPhone.** O sistema pode manter o ícone antigo até o app ser removido e adicionado de novo à tela de início. Remover pode apagar os dados locais: antes, sincronizar e baixar um backup.
4. **Regressão.** A bateria usa textos e classes da tela atual ("Mostrar", "Relatórios"). Ela é ajustada junto, sem tirar nenhum teste.

## Como trabalhar
- Num ramo próprio (`virada`), com um commit por etapa. O `main` continua igual ao app publicado, livre para correções.
- `ui/tools/capturas.mjs` tem mudança de outra sessão sem commit: não entra nos commits deste trabalho.
- Testes só com coleção de demonstração ou cópia, nunca com a sua.
- iPhone: um endereço de teste separado, com cartões de exemplo. Os dados do app oficial ficam em outro endereço e não são tocados, e o retransmissor só aceita a origem do app, então o teste não sincroniza. Criar esse endereço e cada publicação pedem o seu ok na hora.
- Voltar atrás: publicar de novo a versão do `main`. As etapas não mudam o formato da coleção.

## Quem faz e quanto custa
Recomendado: **sem agentes**, na sessão principal, uma etapa por vez. As telas dividem os mesmos arquivos de base, e uma mão só mantém o desenho igual.

| | Sessão principal | Com agentes (alternativa) |
|---|---|---|
| Agentes | 0 | 4 construtores Opus (1 high no estudo, 3 medium) e 1 verificador Opus medium, 3 ao mesmo tempo no máximo |
| Tempo de trabalho | 4 a 7 h no total; etapa 1, 1 a 2 h | 2 a 3,5 h |
| Tokens dos agentes | 0 | 1,5 a 2,5 M |
| Limite de 5 h | Sem medição anterior; será medido na etapa 1 | +26 a 43 pontos |
| Limite semanal | Sem medição anterior; será medido na etapa 1 | +3 a 5 pontos |
| O que se perde | Mais demorado | Risco de telas com acabamento diferente e de conflito nos arquivos de base |

São estimativas. As dos agentes partem da rodada 2 de correções do Ritfer (20/12: 2,15 M, +37 pontos de 5 h, +4 semanais, cerca de 1 h 30). Os tempos não incluem as suas conferências.
Uso em 21/12, antes de começar: 20% do limite de 5 h e 17% do semanal.

## Medido
- **Etapa 1 (21/12/2026), na sessão principal, sem agentes:** cerca de 30 min depois da aprovação; +7 pontos do limite de 5 h e +1 do semanal, com a escrita do plano incluída. A estimativa era de 1 a 2 h.
- Regressão: 18 de 18 itens da interface e 7 de 7 de gravação no PWA local. Núcleo: 13 testes. Hoje, ritmo, frente, verso, menu do cartão e frase nova sem problema de alvo, contraste ou vazamento em 4 larguras e 2 temas.
- Ficaram para as próximas etapas: alvos menores que 44 px em Relatórios, Baralhos, Ler, Praticar e Trilha; ícones do app Windows; seletores de `capturas.mjs` e das outras ferramentas de captura.
- **Endereço de teste (criado em 21/12/2026, com o ok do autor):** https://ritfer-virada.retransmissor.workers.dev, Worker `ritfer-virada` no Cloudflare. Separado do oficial, com o nome "Ritfer teste", sem indexação e sem sincronizar. Apagar quando a Virada for publicada.
- **Etapa 2 (21/12/2026), sem agentes:** Baralhos, busca, seleção, criar, editar, mover, importar, opções e Progresso (antes, Relatórios). Núcleo: criar baralho vazio, ler e gravar as opções principais (`opcoes.rs`) e quando cada baralho volta. `ui/tools/regressao-cartoes.mjs`: 24 de 24 ações conferidas na coleção, no celular e no computador; regressão 18 de 18 e 7 de 7. Problemas de medida só em Ler e Praticar, que são da etapa 3.
- **Etapa 3 e o desenho da etapa 4 (21/12/2026), sem agentes:** o dono pediu o app inteiro no nível das melhores telas, com as seis IAs (`docs/pesquisa-visual-r12.md`, rodada 9). Regra: um objeto dominante por tela; pergunta é a frente do cartão, resposta é o verso, no estudo e em todos os exercícios (`lib/pratica/Mesa.svelte`). Refeitos: 26 exercícios, Ler, Praticar, Trilha, fábrica e palavras do dia, Baralhos, Escuta, cartão com imagem, Ajustes (com o tema claro, escuro ou automático), Ajuda e primeira abertura. Corrigidos no caminho: rádio que pulava as perguntas, subbaralho sem o nome do pai na fábrica e no ordenar, contagem do modo sem barras.
- Medição (`verificar-visual.mjs`): app inteiro em 320, 390, 800 e 1280 px e exercícios em 390 e 1280, nos dois temas, sem problema. Regressão 18 de 18, cartões 24 de 24, dados do PWA 7 de 7, oclusão ok. Falta o iPhone real, com teclado aberto e microfone.
- Consumo da etapa 3: +4 pontos do limite de 5 h antes da virada da janela e +12 depois; +2 do semanal.
- Falta: tamanho da letra dos cartões, a chave "Usar a letra do Ritfer", estados ruins (conflito, falha, conta) vistos um a um, seletores de `capturas.mjs` e `varrer-erros.mjs`, e a etapa 5.
- **Rodada 10 (21/12/2026, à noite), sem agentes; aprovada pelo dono no mesmo dia ("Aprovo"):** os tracinhos da lateral do cartão saíram (a frase "Já voltou N vezes" ficou). 81 telas foram às IAs em dois temas; Gemini, DeepSeek e Muse viram as imagens (média geral 7,4 no app e 7,2 em Inglês, antes das melhorias); ChatGPT (sem anexo até 22/12 às 8h29) e Perplexity (sem imagem no plano grátis) leram as telas descritas em texto; o Grok recusou por limite do plano. O que entrou e o que foi recusado está na rodada 10 de `docs/pesquisa-visual-r12.md`.
- Novo: editar o cartão mostra o negrito como negrito (`lib/CampoRico.svelte`); acerto e "ainda não" com as peças do app (`lib/pratica/Sinal.svelte`); `regressao-cartoes.mjs` ganhou o item do negrito (põe, tira, escreve depois e grava `<b>`) e aceita `RITFER_LARGURAS`; `verificar-visual.mjs` acusa tela quase vazia (antes passava sobre "Praticar" ainda carregando) e espera a carga por até 40 s.
- Medição final, com a versão publicada no teste (`ritfer-pwa-4ac78504c2bc`): app inteiro em 390, 1280, 320 e 800 px e todos os exercícios do Praticar em 390 e 1280, nos dois temas, sem problema; regressão da interface 18 de 18, dados do PWA 7 de 7, cartões 13 de 13 no celular e 13 de 13 no computador, oclusão ok. O oficial segue em `ritfer-pwa-428f12df69bd`.
- Consumo da rodada 10: +24 pontos do limite de 5 h (de 12% a 36%) e +4 do semanal (de 22% a 26%), na sessão principal, sem agentes.
- Pendência achada nesta rodada, de antes dela (etapa 1): se a letra do cartão demora mais que a carga do quadro (aparelho lento, primeira abertura sem cache), o cartão fica escondido até ela chegar; medido com a letra atrasada 2,5 s, ele aparece aos 2,8 s. A letra agora usa `font-display: swap`, o que evita o texto invisível quando o cartão aparece antes dela, mas não a espera. Corrigir pede mostrar a face antes do fim da carga do quadro, na tela mais sensível do app. **Corrigida na sessão seguinte (abaixo).**
- **Aplicação da rodada 10 e o resto da etapa 4 (21/12/2026, à noite, sessão nova), sem agentes; aprovada pelo dono no mesmo dia ("Aprovo"), pelas pranchas:**
  - Cartão com a letra lenta: o app liga o documento do quadro assim que o texto entra (cliques, teclas e medida) e mostra a face no `load`, como antes, ou 250 ms depois de montar o quadro, com a letra do sistema até a do Ritfer chegar. Com a letra atrasada 2,5 s, o texto aparece aos 0,36 a 0,38 s do toque em Começar (antes, 2,7 a 3,5 s); o toque revela e as teclas respondem antes de a letra chegar. Sem atraso, nada muda: aparece aos 0,13 s, já com a letra. `letra-atrasada.mjs` agora mede dentro da página, quadro a quadro.
  - Achado no caminho: o documento novo do quadro passa por "complete" ainda vazio (11 vezes em 6 cartões); ligar esse documento dava um erro de página raro. O código espera o corpo do documento.
  - Etapa 4: Ajustes, Aparência ganhou a amostra de cartão, o tamanho da letra dos cartões (80% a 150%, deste aparelho; na letra do Ritfer muda o corpo da frase, sem partir palavra; nos outros cartões, o zoom) e a chave "Usar a letra do Ritfer" (desligada, o cartão de fábrica fica com a letra do próprio modelo, nas cores do Ritfer). O resumo da seção diz o tamanho; a Ajuda tem a pergunta.
  - Estados ruins vistos um a um, de cima a baixo, no celular claro e escuro e no computador: sem conta, senha errada, em dia, sincronizando, sincronizado, servidor fora, outro erro, conflito, sem internet, mídia com erro, aviso de decisão no Hoje, backup que falhou, sem espaço para salvar e leitura que falhou (app instalado). Corrigidos: a falha da mídia nunca aparecia (o núcleo manda o motivo no campo `erro`, que o app lia como falha do pedido); sem internet virou aviso neutro, sem borda vermelha; "o" fora do negrito em "o AnkiWeb"; a lista virou "Sincronizações deste aparelho"; erro e aviso ficam junto da seção (no computador, iam para o alto da página); "Detalhe técnico" com a seta de abrir e alvo de 44 px; botões da tela de falha com 48 a 52 px.
  - `varrer-erros.mjs` com os seletores da Virada e oito exercícios que faltavam (27 no total): todas as telas e exercícios sem erro de console, de página ou de pedido, e o clique no gráfico do Anki leva à busca.
  - Medição final: app inteiro em 390, 1280, 320 e 800 px e todos os exercícios do Praticar em 390 e 1280, nos dois temas, sem problema (26 medições); regressão da interface 18 de 18, dados do PWA 7 de 7, cartões 13 de 13 no computador (e 26 de 26 nas duas larguras, antes de Ajustes mudar), oclusão ok. Publicado no teste (`ritfer-pwa-0f8c342410b8`), que abre sem erro; o oficial segue em `ritfer-pwa-428f12df69bd`.
  - Consumo: o limite de 5 h estava em 52% e o semanal em 28% no fim (a rodada 10 terminou em 36% e 26%); outra sessão rodou ao mesmo tempo, então a parte desta não é isolável. Sem agentes.
  - Falta: os seletores de `capturas.mjs` (tem mudança de outra sessão, sem commit: ficam para quando ela fechar), os ícones do app Windows e a etapa 5, com o iPhone real (teclado aberto e microfone). Publicar no oficial e apagar o endereço de teste, só com o ok do dono.
- **Etapa 5, começo (21/12/2026, à noite):** app inteiro e exercícios também em 375 × 667 (o iPhone menor), nos dois temas, sem problema; `verificar-visual.mjs` passou a ter essa largura. Ícones do app Windows gerados de novo na paleta Ameixa (`npx tauri icon casca/tauri/icone-fonte.png`). Roteiro do iPhone passado ao dono: estudo, Aparência, teclado aberto (novo cartão e Ditado), microfone (Falar sem modelo ou Situações) e tema escuro.
- **Publicada no oficial (21/12/2026, por volta das 21h, com o ok do dono depois do teste dele no iPhone: "Passou, pode publicar"):** `ritfer-pwa-4215f91ade65`, versão do Worker `faace879-5371-4ea3-9a76-5da7e5dce895`, com o retransmissor conferido no JS principal. Num perfil novo, o oficial abre, estuda, mostra Aparência e Praticar sem erro (logo depois de publicar, os arquivos do Praticar levaram alguns segundos para chegar; quem abre nesse instante pode ver o Praticar falhar uma vez). O `main` avançou até o ramo `virada`, sem push. O endereço de teste continua no ar até o dono pedir para apagar.
- **Publicada de novo no oficial (22/12/2026, com o ok do dono: "Pode publicar oficial logo"):** `ritfer-pwa-886c1776d086`, núcleo `ritfer_wasm.0cb80124fec7`, versão do Worker `bfefd9df-e152-4868-8f1a-11655ae5754b`. Entram a sequência sem penhasco, o foguinho e os títulos, o plano por tempo e "Outro", as rodadas 12 e 13 (menos texto; Hoje sem Baralhos; "Mais números" à parte; Objetivo, Metas e sequência e Lembretes) e o lembrete à noite. Conferido antes: regressão da interface 18 de 18 e dados do PWA 7 de 7 com o próprio build; depois, num perfil novo, o oficial abre, estuda, mostra as seções novas dos Ajustes, o "Lembrete à noite" e o Progresso, sem erro no console. Voltar: `wrangler rollback faace879-5371-4ea3-9a76-5da7e5dce895 --config casca/cloudflare/app/wrangler.jsonc` (a versão de 21/12).
- **Rodada nível mundial no oficial (25/12/2026, 0h06, com o ok do dono: "Pode publicar"):** `ritfer-pwa-5142bd906020`, núcleo `ritfer_wasm.d90bb2df204f`, versão do Worker `12b5c8bb-52fb-4a9c-8666-656c272166e5`. Montado com o retransmissor e com o lembrete (`VITE_RITFER_RELAY` e `VITE_RITFER_LEMBRETE`, os dois). Conferido antes, com a coleção de demonstração, no Chromium e no WebKit: a troca da versão de 22/12 para esta, e a volta, sem perder resposta, cartão, prática nem cópia de segurança. Depois, num perfil novo no oficial: matéria pronta, francês com som, nenhum erro. Voltar: `wrangler rollback bfefd9df-e152-4868-8f1a-11655ae5754b --config casca/cloudflare/app/wrangler.jsonc` (a versão de 22/12). O envio tem centenas de MB: se a internet cair, rodar de novo só manda o que falta.
- **Lembrete à noite no ar (22/12/2026, com o ok do dono: "Vamos testar"):** Worker `ritfer-lembrete` (versão `f636968a-d35e-49b1-9c6c-c7672d809fc4`, cron a cada 15 min), KV `LEMBRETES`, chave pública em `casca/cloudflare/lembrete/wrangler.toml` e a privada só no segredo `VAPID_PRIVADA` (gerada na memória e enviada direto ao wrangler, sem arquivo). O app foi montado com `VITE_RITFER_LEMBRETE=https://ritfer-lembrete.retransmissor.workers.dev`. Para desligar de vez: publicar o app sem essa variável e apagar o Worker e o KV.
- **Publicar no oficial (só com o ok do dono):** em `ui`, `VITE_RITFER_RELAY=wss://ritfer-retransmissor.retransmissor.workers.dev/ npx vite build --mode pwa --outDir dist-pwa --emptyOutDir` e `node tools/publicar-pwa.mjs`; conferir que o JS principal traz esse endereço (sem ele o app não sincroniza) e publicar com o wrangler e `--config casca/cloudflare/app/wrangler.jsonc`. Voltar: `wrangler rollback e35d01d9-650f-48f2-90ff-9d85fd5dc208` com a mesma configuração (a versão de 20/12, que serve `ritfer-pwa-428f12df69bd`); os dados do aparelho não mudam. Depois, juntar o ramo `virada` ao `main` (sem push) e apagar o Worker `ritfer-virada`.
