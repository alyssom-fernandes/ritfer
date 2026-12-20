# 06 — Fidelidade ao Anki (rodada 11, 19/12/2026)

## Resumo

O que o rslib faz sozinho sai igual ao Anki: modelos, cloze (inclusive aninhado e com dica), campos condicionais, `{{FrontSide}}`, agendamento, FSRS, enterrar irmãos, sanguessugas e a busca. A tela de opções do baralho é a do próprio Anki e funciona inteira. As diferenças estão no que o Anki faz fora do rslib: o filtro `hint:` não funciona, e clicar na dica faz o cartão sumir. Não há como reativar um cartão suspenso. Não dá para criar cloze nem importar `.apkg`. As opções de áudio, cronômetro e avanço automático aparecem na tela e o estudo as ignora. Faltam as classes `card1`/`card2` do Anki, a mídia citada no CSS do modelo e o MathJax. O `docs/COMPATIBILIDADE.md` (de 14/12) está desatualizado nos dois sentidos.

Achados: **4 altos, 7 médios, 10 baixos**.

---

## Achados

### 1. `{{hint:Campo}}` não abre, e o clique troca o cartão pela página do app
- **Gravidade:** alto
- **Onde:** `ui/src/lib/PalcoCartao.svelte:107` (iframe `sandbox="allow-same-origin"`, sem scripts), `ui/src/lib/cartao.ts:154-181` (o documento não trata `a.hint`); no Anki: `anki-upstream/rslib/src/template_filters.rs:181-203`.
- **Cenário:** um modelo com `{{hint:Exemplo}}` (muito comum em baralhos compartilhados). O rslib gera `<a class=hint href="#" onclick="...">` e uma `<div style="display:none">`. No Ritfer, o `onclick` não roda (o iframe não aceita script). O `href="#"` é lido contra o endereço do app, porque um iframe `srcdoc` herda a URL base da página que o contém. Clicar na dica, então, carrega `http://127.0.0.1:5173/#` dentro do quadro e o cartão some, sem nenhuma mensagem. Acontece o mesmo com qualquer `<a href="https://...">` do cartão (por exemplo, link para dicionário): o site abre dentro do cartão, quando o Anki o abriria no navegador.
- **Evidência:** teste com Playwright, usando `documento()` do próprio app num iframe igual ao do palco: antes do clique, `#hintabc` tem `display:none`. Depois do clique, `contentWindow.location.href = "http://127.0.0.1:5173/#"` e o corpo fica vazio.
- **Correção sugerida:** em `cartao.ts`, antes do `srcdoc`, trocar cada par `a.hint` + `div.hint` por `<details class="hint"><summary>Campo</summary>texto</details>`, que abre sem script, ou tratar o clique no `PalcoCartao` (o app tem acesso ao documento por `allow-same-origin`). No `PalcoCartao.carregou()`, interceptar os cliques em `a[href]`: `#` não faz nada, `http(s)` abre fora com `window.open(url, "_blank", "noopener")` e o resto é ignorado. Pôr `<base target="_blank">` não basta, porque o sandbox não tem `allow-popups`.
- **Custo de igualar:** baixo (umas 30 linhas).
- **Confiança:** confirmado por teste.

### 2. Um cartão suspenso não volta mais (nem os enterrados manualmente)
- **Gravidade:** alto
- **Onde:** `ui/src/telas/Estudo.svelte:400` e `:621` ("não volta até você reativar"), `ui/src/telas/Baralhos.svelte:329` (a dica de Suspensos), `ui/src/telas/Baralhos.svelte:245` (o resultado só abre o editor). No núcleo, `restore_buried_and_suspended_cards` aparece só em `crates/ritfer-core/src/nota_idioma.rs:190`, para uso interno.
- **Cenário:** no estudo, aperte S ou "Deixar de lado". Passada a sessão, o Desfazer já não alcança essa ação. Baralhos > Suspensos lista o cartão, mas tocar nele só abre o editor. Não existe "Reativar". O Anki tem Ctrl+J no navegador. Com os cartões adiados (o "-") acontece o mesmo: o Anki mostra "Desenterrar" na visão geral e na tela de parabéns, e o Ritfer não. O texto do app promete o que o app não faz.
- **Evidência:** `grep` por `unsuspend|restore_buried` em `ui/src` e em `crates/ritfer-core/src` só encontra o uso interno de `liberar_irmaos`.
- **Correção sugerida:** um método `reativar` no `lib.rs` com `restore_buried_and_suspended_cards` (`card_ids`), que já entra no desfazer. Nos resultados da busca, um botão "Reativar" quando o `estado` for suspenso ou adiado, e "Reativar todos" no atalho Suspensos. Na tela de fim do baralho, "Trazer os adiados de volta" (`unbury_deck`).
- **Custo de igualar:** baixo.
- **Confiança:** lido no código; o caminho na interface foi conferido.

### 3. Criar cartão: só Básico e "digitar"; nada de cloze, de cartão invertido ou de outro tipo de nota
- **Gravidade:** alto
- **Onde:** `ui/src/lib/NovoCartao.svelte:66` (`nucleo.notaCriar(..., digitar ? "digitar" : "basico")`), `crates/ritfer-core/src/idioma.rs:151` (só `tipo_basico` ou `tipo_digitar`, e só os campos 0 e 1).
- **Cenário:** quem vem do Anki procura o seletor de tipo e não encontra: não há Cloze, Básico com invertido, Básico com invertido opcional nem tipos próprios com 3 ou mais campos. Também não há numeração automática de cloze (Ctrl+Shift+C) nem tipo e baralho lembrados por tipo. O próprio formulário aconselha "dá para … usar uma lacuna?" (`NovoCartao.svelte:24-25`), e o app não cria lacuna. A coleção de teste tem os tipos Cloze e "Basic (and reversed card)" (`notas_estudo` lista 8 tipos).
- **Correção sugerida:** `nota_criar` passa a aceitar `notetype_id` e `campos: []` (todos), o que o `new_note` + `add_note` do rslib já suportam. Na interface, um seletor de tipo, os campos do tipo e, no Cloze, um botão ou atalho "Nova lacuna" que insere `{{cN::…}}` com o próximo N (ou o mesmo N com Alt). O aviso de "nota vazia" vem do `note_fields_check` do rslib.
- **Custo de igualar:** médio.
- **Confiança:** lido no código.

### 4. Não importa `.apkg` (baralhos compartilhados) nem CSV
- **Gravidade:** alto (para quem só usa o PWA no iPhone; com o Anki no computador e sincronização, dá para contornar)
- **Onde:** `ui/src/telas/Dados.svelte:530` (`accept=".colpkg"`). O contrato não tem `import_anki_package` nem `import_csv`.
- **Cenário:** baixar um baralho do AnkiWeb Shared Decks é como a maioria começa no Anki. No Ritfer, a única importação troca a coleção inteira (`.colpkg`).
- **Correção sugerida:** o Anki já tem as telas web `import-anki-package` e `import-csv` (`anki-upstream/ts/routes`). Elas podem ser embutidas pelo mesmo `TelaAnki`, liberando em `telas_anki.rs` (`METODOS_TELAS`) os métodos que o `mediasrv.py` expõe a elas (`get_import_anki_package_presets`, `import_anki_package`, `get_csv_metadata`, `import_csv` e os de progresso). Falta resolver como o arquivo escolhido chega ao núcleo: no PWA, gravar no FS do wasm e passar o caminho.
- **Custo de igualar:** médio.
- **Confiança:** lido no código.

### 5. As opções Áudio, Cronômetro e Avanço automático aparecem e não valem
- **Gravidade:** médio
- **Onde:** `ui/src/telas/Estudo.svelte:215` (toca a frente sempre), `:309` (toca o verso sempre). `crates/ritfer-core/src/lib.rs:578-591`: a `fila` não envia nada da predefinição. No Anki: `qt/aqt/reviewer.py:379` e `:469` (`c.autoplay()`), `pylib/anki/cards.py:206-213`.
- **Cenário:** em Baralhos > Opções (a tela do Anki), ligue "Não reproduzir o áudio automaticamente" e salve. O Ritfer continua tocando o `[sound:]` e o `{{tts}}` assim que o cartão aparece. "Mostrar cronômetro de resposta", "Segundos para mostrar a pergunta/resposta" e as ações do avanço automático também não fazem efeito. A tela promete o comportamento porque é a do Anki.
- **Evidência:** a captura `dados/capturas/r11/06-opcoes.png` mostra as três seções. `grep autoplay|replayq|seconds_to_show` em `ui/src` e em `crates/ritfer-core/src` não encontra nada.
- **Correção sugerida:** a `fila` devolve `config: {autoplay, replayq, mostrar_cronometro, segundos_pergunta, segundos_resposta, acao_pergunta, acao_resposta}`, lida da predefinição do baralho do cartão (`get_deck_config`). O `Estudo` respeita `autoplay` e `replayq` (o R no verso). O avanço automático pode vir depois. Se não for feito, ao menos avisar na tela de opções que essas seções não valem no Ritfer.
- **Custo de igualar:** baixo para áudio e cronômetro; médio para o avanço automático.
- **Confiança:** confirmado (a tela foi carregada no app de desenvolvimento) e lido no código.

### 6. O cartão não recebe as classes que o Anki põe no `<body>` (`card1`, `card2`…, `.card.nightMode`)
- **Gravidade:** médio
- **Onde:** `ui/src/lib/cartao.ts:154` (`nightMode` vai no `<html>`) e `:181` (`<body><div class="card">`). No Anki: `qt/aqt/theme.py:187-191`, que põe `card card{ord+1}` e `nightMode night_mode isWin…` no mesmo `body`.
- **Cenário:** um modelo com CSS por cartão, como `.card2 .exemplo {display:none}` ou `.card1 .x {...}` (comum em notas de vocabulário com cartões de reconhecimento e de produção), aparece sem esse estilo. Seletores como `.card.nightMode` e `.card.night_mode` também não casam, porque as duas classes estão em elementos diferentes. Faltam ainda `isMobile`/`mobile` e `iphone`/`android`, que o AnkiMobile e o AnkiDroid põem e que modelos usam para o celular.
- **Evidência:** teste com Playwright e o `documento()` do app, usando o CSS `.card1 .x{color:rgb(9,9,9)} .x{color:rgb(5,5,5)}`: a cor calculada de `.x` sai `rgb(5, 5, 5)` (a regra de `.card1` não casou), e `body.className` sai vazio.
- **Correção sugerida:** a `fila` passa a devolver `ord` (`card.template_idx`). O `documento()` monta `<body class="card card{ord+1} {nightMode night_mode} {mobile}">` com o corpo direto dentro dele, em vez da `div.card`, e as regras do Ritfer que usam `.card` passam para `body.card`.
- **Custo de igualar:** baixo.
- **Confiança:** confirmado por teste.

### 7. Mídia citada no CSS do modelo (fontes, `@import`, fundos) e imagens remotas não carregam
- **Gravidade:** médio (pesa mais em baralhos de japonês e chinês e nos baralhos "bonitos" compartilhados)
- **Onde:** `ui/src/lib/cartao.ts:24-27` (`midiaAbsoluta` só reescreve `src="..."`) e `:136-141` (CSP: `style-src 'unsafe-inline'`, `img-src`/`font-src` só a origem da mídia).
- **Cenário:** o Anki recomenda guardar a fonte na mídia como `_fonte.ttf` e usá-la com `@font-face { src: url("_fonte.ttf") }`. No Ritfer, o `url()` relativo é lido contra a página do app (no Tauri, `tauri.localhost`; no PWA, a origem do app), não contra a pasta de mídia, e a fonte não carrega. `@import url("_estilo.css")` é barrado pelo `style-src`, e `background: url(_fundo.png)` tem o mesmo problema da fonte. `<img src="https://...">` é barrado pelo `img-src`, onde o Anki mostra a imagem.
- **Evidência:** código; no teste do achado 1, `naturalWidth` de uma imagem `https://` deu 0, mas sem rede isso não separa CSP de falta de conexão.
- **Correção sugerida:** em `documento()`, reescrever também `url(...)` relativo, tanto no `css` do modelo quanto em `style=""` do corpo, com `urlMidia`. Ler os `@import "_x.css"` da mídia e incluir o conteúdo inline. A imagem remota pode virar uma escolha ("Mostrar imagens da internet nos cartões", desligada por padrão), por privacidade.
- **Custo de igualar:** baixo a médio.
- **Confiança:** lido no código.

### 8. MathJax aparece como texto cru
- **Gravidade:** médio (baixo para quem só estuda inglês, alto para quem estuda exatas)
- **Onde:** `ui/src/lib/cartao.ts` (nenhum tratamento de `\(...\)` ou `\[...\]`).
- **Cenário:** um cartão com `\(x^2\)` mostra a barra e os parênteses.
- **Evidência:** no teste do achado 1, o `innerText` do cartão terminou em `\(x^2\)`.
- **Correção sugerida:** pré-renderizar no app, fora do iframe, com KaTeX (`renderToString` produz HTML e CSS e não precisa de script no cartão). O `documento()` troca os delimitadores pelo resultado e injeta o CSS e as fontes do KaTeX, liberando essa origem no `font-src`. Depende de autorização para adicionar o pacote.
- **Custo de igualar:** médio.
- **Confiança:** confirmado por teste.

### 9. O navegador só busca e edita: não exclui nota, não troca baralho, não age em lote, não ordena
- **Gravidade:** médio
- **Onde:** `ui/src/telas/Baralhos.svelte:236-262` e `crates/ritfer-core/src/cartoes.rs:259-320` (`buscar`: no máximo 100 na tela, sempre do mais novo para o mais velho, por `noteCrt`).
- **Cenário:** quem vem do Anki procura, no navegador ou no estudo, excluir a nota (Ctrl+Del), mudar de baralho, esquecer ou redefinir, reposicionar novos, definir data de vencimento, pôr ou tirar etiqueta e bandeira em vários de uma vez, buscar e substituir, ordenar por coluna e ver as informações do cartão (o histórico de revisões, Ctrl+Shift+I). Nada disso existe. Excluir é o que mais faz falta: um cartão ruim só pode ser suspenso, e o achado 2 mostra que daí ele não sai. Os resultados param em 100 ("aqui, os 100 mais novos"), sem paginação.
- **Correção sugerida:** seleção múltipla nos resultados e uma barra com Excluir (`remove_notes`), Mudar baralho (`set_deck`), Reativar/Suspender, Esquecer (`schedule_cards_as_new`), Data de vencimento (`set_due_date`) e Etiquetas (`add_note_tags`/`remove_note_tags`). Excluir também no estudo. As "Informações do cartão" podem vir da tela web `card-info` do Anki, embutida pelo `TelaAnki` (métodos `card_stats` e `get_review_logs`). Paginação ou "carregar mais".
- **Custo de igualar:** médio (o núcleo é chamada direta ao rslib; o trabalho está na interface).
- **Confiança:** lido no código.

### 10. Baralhos filtrados e Estudo personalizado: só o "Recuperação" do plano
- **Gravidade:** médio
- **Onde:** `crates/ritfer-core/src/plano.rs:43-75` (só o filtrado do plano), `ui/src/telas/Baralhos.svelte:270-272` (filtrado sem Opções nem ações), `crates/ritfer-core/src/relatorios.rs:192` (o único pedaço do Estudo personalizado é aumentar o limite de novos, nos Relatórios).
- **Cenário:** um filtrado criado no Anki pode ser estudado, mas não reconstruído, esvaziado nem editado. Também não dá para criar um. Do Estudo personalizado ficam de fora "Revisar esquecidos hoje", "Revisar adiantado", "Pré-visualizar novos", "Estudar por etiqueta" e "Aumentar revisões".
- **Correção sugerida:** botões Reconstruir e Esvaziar no filtrado (`rebuild_filtered_deck`, `empty_filtered_deck`). As quatro opções principais do Estudo personalizado com `custom_study` (`CustomStudyRequest`), que cria o "Sessão de estudo personalizada" como o Anki faz.
- **Custo de igualar:** baixo para reconstruir e esvaziar; médio para o Estudo personalizado.
- **Confiança:** lido no código.

### 11. O editor é HTML cru, sem mídia, sem aviso de duplicata e sem atalho de cloze
- **Gravidade:** médio
- **Onde:** `ui/src/lib/EditarNota.svelte:90-101`, `crates/ritfer-core/src/cartoes.rs:220-255`.
- **Cenário:** uma nota formatada no Anki aparece como `<b>…</b><br><div>…`, e é fácil quebrar uma tag no celular. Não dá para colar ou anexar imagem e áudio, embora o núcleo já tenha `midia_adicionar`. Não há aviso de duplicata do primeiro campo nem Ctrl+Shift+C (lacuna) e Ctrl+B/I/U. Num cartão de oclusão, o campo "Occlusion" aparece como texto `{{c1::image-occlusion:rect:...}}`.
- **Correção sugerida:** um `contenteditable` simples com negrito, itálico, sublinhado e lista, mais um botão "Ver HTML". Imagem e áudio pelo `midia_adicionar`. O aviso de duplicata pelo `note_fields_check`. Nos tipos de oclusão, esconder o campo Occlusion ou abrir o editor de oclusão (achado 14). Outra saída: embutir a tela web `editor` do Anki, que é bem mais cara.
- **Custo de igualar:** médio.
- **Confiança:** lido no código.

### 12. Baralhos: não cria (só ao criar nota), não renomeia, não move nem exclui
- **Gravidade:** baixo
- **Onde:** `ui/src/telas/Baralhos.svelte`. O baralho novo só nasce pelo `baralho_por_nome` (`idioma.rs:128`), quando se digita um nome inexistente ao criar uma nota.
- **Correção sugerida:** menu do baralho com Renomear (`rename_deck`, e `::` move para dentro de outro), Novo baralho (`add_deck`) e Excluir (`remove_decks`, com confirmação e o número de cartões).
- **Custo de igualar:** baixo.
- **Confiança:** lido no código.

### 13. `[sound:video.mp4]` só toca o áudio
- **Gravidade:** baixo
- **Onde:** `ui/src/telas/Estudo.svelte:266` (`new Audio(urlMidia(...))` para qualquer extensão).
- **Cenário:** o Anki mostra o vídeo, no computador pelo mpv e no AnkiMobile dentro do cartão. O Ritfer toca só o som. Já `<video src>` escrito no HTML do cartão funciona, porque `media-src` permite.
- **Correção sugerida:** para `.mp4`, `.webm`, `.mov` e `.m4v`, trocar a marca por `<video controls playsinline src=...>` dentro do cartão em vez de tirá-la, e tocar automaticamente pelo app (o documento é acessível por `allow-same-origin`).
- **Custo de igualar:** baixo.
- **Confiança:** lido no código.

### 14. Oclusão de imagem: só "esconder tudo, adivinhar um", sem grupos, sem texto e sem editar
- **Gravidade:** baixo
- **Onde:** `crates/ritfer-core/src/idioma.rs:293` (`oi=1` fixo; cada máscara vira um `cN` próprio), `ui/src/lib/cartao.ts:120` (forma de texto não é desenhada).
- **Cenário:** no Anki dá para escolher "Esconder um, adivinhar um", agrupar várias formas num cartão (o mesmo `cN`) e escrever rótulos de texto. Uma nota criada assim no computador aparece no Ritfer sem os rótulos, e uma nota de oclusão existente não abre no editor de máscaras.
- **Correção sugerida:** um interruptor de modo (`oi=1` ou nada) em `Oclusao.svelte`, agrupar as formas selecionadas, desenhar as formas `text` (os atributos `data-text`, `data-left` e `data-top`, com `data-scale`) e abrir a nota existente no editor, lendo o campo Occlusion.
- **Custo de igualar:** médio (o modo é barato; editar a nota existente é o caro).
- **Confiança:** lido no código.

### 15. Tipos de nota: não se editam campos, modelos e CSS, nem se troca o tipo de uma nota
- **Gravidade:** baixo (quem ajusta modelos costuma fazer isso no computador)
- **Onde:** o contrato não tem nada de `update_notetype` nem `change_notetype`.
- **Correção sugerida:** o Anki tem a tela web `change-notetype` (embutível pelo `TelaAnki`). A edição de modelos é um diálogo Qt e teria de ser feita do zero; pode ficar para depois.
- **Custo de igualar:** médio (trocar o tipo) a alto (editar modelos).
- **Confiança:** lido no código.

### 16. Atalhos e ações do estudo diferentes dos do Anki
- **Gravidade:** baixo
- **Onde:** `ui/src/telas/Estudo.svelte:439-458`.
- **Cenário:** no Anki, `@` suspende o cartão, `!` suspende a nota, `=` enterra a nota, `Ctrl+1..7` põe bandeira, `*` marca e `Ctrl+Del` exclui. No Ritfer há `S` (suspender), `-` (adiar) e `E`, e nenhum dos outros. O Desfazer só alcança as ações da sessão aberta (`feitos`), enquanto o Ctrl+Z do Anki vale em qualquer tela. Depois de desfazer uma resposta, o Ritfer mostra o verso; o Anki volta à pergunta. Isso parece de propósito ("Corrigir a última resposta"), mas difere.
- **Correção sugerida:** aceitar também `@`, `!`, `=`, `Ctrl+1..7` (o `set_flag` já existe) e `*` (a etiqueta `marked`), e listar no "?" de atalhos.
- **Custo de igualar:** baixo.
- **Confiança:** lido no código.

### 17. A ordem dos áudios e o botão de cada som
- **Gravidade:** baixo
- **Onde:** `ui/src/telas/Estudo.svelte:249-270`.
- **Cenário:** o Anki toca `[sound:]` e `{{tts}}` na ordem em que aparecem e põe um botão ▶ para cada som dentro do cartão. O Ritfer toca todos os `[sound:]` primeiro, depois os `{{tts}}`, e tem um só "Ouvir de novo".
- **Correção sugerida:** extrair uma lista única, na ordem do HTML, misturando som e fala. Botões ▶ por som podem vir depois.
- **Custo de igualar:** baixo.
- **Confiança:** lido no código.

### 18. Sincronização: o novo endereço do AnkiWeb não fica gravado, e o "servidor próprio" não passa no PWA
- **Gravidade:** baixo
- **Onde:** `crates/ritfer-core/src/sync.rs:137-141` (o `new_endpoint` só fica na memória; o `sincronizacao.json` mantém o antigo), `casca/cloudflare/retransmissor/worker.js:11` (só `sync*.ankiweb.net`), `ui/src/telas/Dados.svelte:378` (o campo "Servidor" é oferecido também no PWA).
- **Cenário:** o Anki do computador grava o endereço novo (`set_current_sync_url`). No Ritfer, a cada abertura a primeira conversa vai ao endereço antigo. Quem usa um servidor próprio (o `anki-sync-server`) consegue entrar no Tauri, mas no PWA o retransmissor recusa o host, e a tela não avisa.
- **Correção sugerida:** gravar o `new_endpoint` no `sincronizacao.json`. No PWA, esconder o campo "Servidor" ou avisar que só o AnkiWeb funciona ali.
- **Custo de igualar:** baixo.
- **Confiança:** lido no código.

### 19. O agendamento personalizado (JavaScript das opções) é ignorado
- **Gravidade:** baixo
- **Onde:** `crates/ritfer-core/src/lib.rs:326-352` (usa os estados de `get_scheduling_states` sem rodar o script de "Agendamento personalizado").
- **Cenário:** quem tem script de agendamento no Anki recebe no Ritfer intervalos diferentes, e o `customData` não é atualizado.
- **Correção sugerida:** avisar na tela de Opções (ou no estudo) quando o campo estiver preenchido. Rodar o script exigiria um sandbox próprio.
- **Custo de igualar:** alto para igualar; baixo para avisar.
- **Confiança:** lido no código.

### 20. Faltam as ferramentas Verificar banco de dados, Cartões vazios e Verificar mídia
- **Gravidade:** baixo
- **Onde:** `crates/ritfer-core/src/cartoes.rs:98-100` manda a pessoa ao "Anki do computador > Ferramentas > Cartões vazios"; não há `check_database`, `get_empty_cards` nem `check_media` no contrato.
- **Correção sugerida:** uma seção "Manutenção" em Ajustes > Dados com as três, todas do rslib (`check_database` e `check_media` já mostram relatório). Antes, fazer um backup.
- **Custo de igualar:** baixo.
- **Confiança:** lido no código.

### 21. `docs/COMPATIBILIDADE.md` está desatualizado (14/12)
- **Gravidade:** baixo
- **Onde:** `docs/COMPATIBILIDADE.md:19-41`.
- **Cenário:** o documento diz "Não suporta ainda" para a resposta digitada, o `{{tts}}`, adicionar e editar notas e o navegador, e "Preserva" para as opções do baralho e a oclusão. Diz também que a lista mostra só o nível de cima dos subbaralhos. Tudo isso já existe: digitar (`cartoes.rs`), tts (`voz.ts`), `NovoCartao`, `EditarNota`, a busca, as opções embutidas, `Oclusao` e a árvore completa. Ao mesmo tempo, faltam as lacunas reais deste relatório: `hint:`, as classes `cardN`, a mídia no CSS, reativar, cloze, `.apkg` e autoplay.
- **Correção sugerida:** reescrever as tabelas com o estado de hoje e uma coluna "difere do Anki", usando este relatório.
- **Custo de igualar:** baixo.
- **Confiança:** confirmado (documento comparado ao código).

---

## O que está bom

- O rendering é todo do rslib (`render_existing_card`): `{{FrontSide}}`, campos condicionais, `text:`, `furigana:`, cloze aninhado e cloze com dica (`[dica]`) saem iguais ao Anki. Conferi a saída do cloze da coleção de teste (`cloze`/`cloze-inactive` com `data-ordinal`).
- Resposta digitada fiel ao `reviewer.py`: `compare_answer` do Anki, modificadores `nc:`, `ci:` e `cloze:`, a fonte e o tamanho do campo, a linha da resposta antes da comparação e o aviso de campo inexistente. Testei "bridge", "Bridge", "brigde", vazio e espaço no fim: saída igual à do Anki.
- `{{tts}}` com `lang`, `voices` e `speed`, e sem ler com a voz errada.
- Oclusão de imagem sem script: retângulo, elipse e polígono, rotação, máscaras antigas em pixels e destaque no verso.
- A tela de opções do baralho é a do Anki e funcionou inteira no desenvolvimento (limites com "Esse baralho" e "Somente hoje", ordens, FSRS, retenção, simulador, dias de descanso, enterrar irmãos e sanguessuga). As predefinições ficam como no Anki.
- A busca aceita toda a sintaxe do Anki (é o rslib) e respeita o modo de notas do navegador do computador.
- Responder, adiar, suspender e editar entram no desfazer do Anki. O tempo de resposta é limitado pelo próprio rslib (`cap_answer_time_to_secs`).
- Sincronização: decisão explícita antes da completa, com backup que inclui a mídia.

## O que não consegui verificar

- O estudo de ponta a ponta no navegador. Para escolher um baralho, o `escolher_baralho` muda o baralho atual da coleção compartilhada com outros agentes, então testei o rendering e a comparação direto no núcleo e no `documento()`.
- O autoplay de áudio no iPhone (o Safari exige gesto por elemento de mídia, e o `play()` sai depois de um `await`) e a sincronização de mídia no PWA (o `docs/SYNC.md:43` ainda diz "não sincroniza mídia no navegador").
- Fonte `@font-face` com arquivo real da mídia: a coleção de teste não tem um, então o achado 7 vem só do código.
- A otimização do FSRS e o simulador no PWA (WebAssembly): só abri a tela no desenvolvimento.

Ficou na coleção de teste uma nota criada para o teste da resposta digitada: baralho "Teste-06", etiqueta `teste-06`, "ponte (06)" → "bridge". O contrato não tem método para excluir nota, por isso ela não foi apagada.
