# 09: verificação dos relatórios 01 a 08 e plano da rodada 2

Agente 09, 19/12/2026. Conferi cada achado no código atual (depois do commit 7eef309). Testei no build 8789 a abertura e a leitura inicial com falha (simulei o primeiro `indexedDB.open("/dados")` lançando erro). Não compilei nada. O app de desenvolvimento não foi usado: os auditores já tinham reproduzido os achados de interface, e conferi as linhas citadas.

## 1. Resumo

1. Os 7 relatórios de defeitos somam 110 itens. 7 já estão corrigidos no 7eef309 (C1, C2, C3, M3 e M7 do 01, item 2 do 05 e item 2 do 07). Confirmei a correção no código e, no caso do C3, também no 8789. 4 itens são duplicados, e 1 é só informativo.
2. **Nenhum achado inteiro caiu.** Em 10 deles, uma parte caiu: linha errada, gravidade exagerada, ou algo que é decisão de projeto e não defeito (seção 3). Outros 4 são suspeitas plausíveis, não reproduzidas. 5 foram aceitos sem conferir, porque são documentos ou recursos que não existem.
3. Somei 1 achado novo (09-N1): a tela de falha do 7eef309 não tem saída. Se a coleção estiver de fato corrompida, o dono fica preso nela, sem restaurar backup nem baixar os dados.
4. Ficam 99 itens únicos: **3 P0, 13 P1, 33 P2 e 50 P3**. Os P0 são os backups com mídia que se acumulam na RAM sem como apagar, a restauração do backup mais antigo que apaga esse mesmo backup, e o cartão com `%` no nome da imagem, que trava o estudo.
5. O 7eef309 só mexe na interface: o núcleo é o mesmo do build publicado. Dá para publicar já, sem cair na mistura de versões do 02-A1, e isso fecha no aparelho do dono a falha de leitura que apagava a coleção.
6. Rodada 2: 5 pacotes em paralelo, com arquivos disjuntos (A núcleo, B casca do PWA, C estudo, D Hoje e Baralhos, E Inglês). Depois vem uma segunda onda curta, que depende do núcleo novo, e um pacote de documentos.

## 2. Tabela dos achados verificados

Legenda. **Veredito:** C = confirmado (com `arquivo:linha` conferido); C-t = confirmado por teste (meu ou do auditor, com o código conferido); Par = parcial; Plaus = suspeita plausível, não reproduzida; Acc = aceito sem conferir; Corr = já corrigido; Dup = duplicado (vale o item indicado). **Núcleo:** "sim" = muda o Rust do núcleo e exige recompilar o WebAssembly (emsdk); "wasm" = só recompilar ou mudar a configuração do build; "—" = só interface ou ferramentas.

| Id | Título curto | Veredito | Prior. | Esforço | Núcleo |
|---|---|---|---|---|---|
| 01-C1 | SQLite e WAL de momentos diferentes no IndexedDB | Corr (`wasm.ts:57-71`: getRemoteSet, depois getLocalSet e reconcile na mesma tarefa; `loadLocalEntry` é síncrono, `libidbfs.js:365-371`) | — | — | — |
| 01-C2 | Falha de gravação calada | Corr (nova tentativa com conexão nova, prazo de 20 s, faixa). Sobra: `persist()` e `estimate()` não aparecem em Ajustes (P3) | — | — | — |
| 01-C3 | Leitura que falha vira "app novo" | Corr, testado no 8789: aparece "Não deu para ler os dados deste aparelho"; a falta de saída ficou no 09-N1 | — | — | — |
| 01-C4 | Backups com mídia carregados na RAM, até 30, sem como apagar | Par (a residência na RAM foi confirmada, `dados.rs:27`, `main.rs:59`, `Dados.svelte:194-196`; o app deixar de abrir é suspeita) | **P0** | M | sim |
| 01-A1 | Restaurar o mais antigo de 30 apaga esse backup | C-t (`dados.rs:121-122` e `:62`, poda dentro de `criar_backup`) | **P0** | P | sim |
| 01-A2 | Núcleo abortado trava a interface; sem cancelar e sem progresso | C (`wasm.ts:153-173`, sem `onAbort`; `config.toml:14` `panic=abort`) | P1 (aviso e intervalo, em JS) / P2 (cancelar e progresso) | M | parcial: cancelar e progresso exigem núcleo |
| 01-M1 | Mídia sincroniza no PWA sem retorno ao usuário | Par (`sync.rs:133`; `estado_midia` só devolve `ativa`. Com o C1 corrigido, o risco de apagar mídia caiu) | P2 | P | sim |
| 01-M2 | Completa perde as chaves `ritfer:*` do lado que perde | C (`sync.rs:162`, junção só em "feita"; `:188-212`) | P2 | P | sim |
| 01-M3 | Opções do baralho não gravam | Corr (`wasm.ts:25`, `LEITURA_ANKI`) | — | — | — |
| 01-M4 | Marcas `_ritfer-*.jsonl` não sobem na sincronização de mídia | C (`idioma.rs:357`, acréscimo; `changetracker.rs:58-69` pula se o mtime da pasta não mudou) | P2 | P | sim |
| 01-M5 | Importar `.colpkg` grande: temporário dentro do IDBFS | C no código (`wasm.ts:234`); a memória no iPhone é suspeita | P2 | P | — |
| 01-M6 | Cada escrita varre FS e IndexedDB; leituras gravam | Par (`historico` já está em `SO_LEITURA`, `wasm.ts:27`; `buscar`, `comparar`, `nota_ler`, `calibracao`, `tts_*` não estão) | P2 | P (lista) / G (só os sujos) | — |
| 01-M7 | Coleção que não abre parece primeira abertura | Corr (`wasm.ts:137-142`) | — | — | — |
| 01-B1 | Dois backups no mesmo segundo: o segundo sobrescreve | C-t (`dados.rs:48`, carimbo em segundos) | P3 | P | sim |
| 01-B2 | "Recuperação" achado pelo nome | C (`plano.rs:29-41`) | P3 | P | sim |
| 01-B3 | `.tmp` de exportação órfãos | Plaus (vai junto do 01-M5) | P3 | P | — |
| 01-B4 | SYNC.md desatualizado | C | P3 | P | — |
| 02-A1 | Depois de publicar, interface nova com núcleo velho e 54 MB baixados | C-t (`sw.js:119-133`; `publicar-pwa.mjs:13-14`, nome fixo do núcleo; nenhum `reg.update()`) | P1 | M | — |
| 02-A2 | "Rede primeiro" em tudo: sinal fraco trava a abertura | C-t (`sw.js:129-133`) | P1 | P | — |
| 02-A3 | `/dados` inteiro (mídia) na RAM a cada abertura | C-t (correção de fundo: WasmFS com OPFS) | P2 | G | wasm (troca de sistema de arquivos) |
| 02-M1 | Traduções de ~70 línguas: 17,5 MB do wasm | C (tamanhos medidos) | P2 | M | wasm |
| 02-M2 | Disposições forçadas e `liberar_irmaos` em série na abertura | C (`NomeVazado.svelte:18`; `Inicio.svelte:127`) | P2 | P | — |
| 02-M3 | Praticar e Trilha em branco depois de publicar; o SW guarda HTML como JS | C-t (`sw.js:129-131`; `Ingles.svelte:66,69` sem `{:catch}`) | P1 | P | — |
| 02-M4 | Resposta perdida se o app morre logo depois | C-t (não há `pagehide`) | P2 | P | — |
| 02-B1 | `setInterval(buscar, 4)` sempre ligado | Dup de 01-A2 (`wasm.ts`, `buscar`) | — | — | — |
| 02-B2 | `/index.html` (307) no cache; offline, caminho desconhecido dá erro | C (`sw.js:71`, `:133`) | P3 | P | — |
| 02-B3 | `assets/*` sem `immutable`; wasm em br padrão | C (`_headers`) | P3 | P | — |
| 02-B4 | URLs `blob:` de mídia nunca liberadas | C (`wasm.ts:250-264`) | P3 | P | — |
| 02-B5 | 6 pthreads pré-criadas | Plaus | P3 | P | wasm |
| 03-1 | Imagem com `%` no nome deixa o estudo em branco e trava o baralho | C-t (`cartao.ts:26,50,52,95`) | **P0** | P | — |
| 03-2 | Cartão suspenso não volta (= 06-2) | C (só o uso interno em `nota_idioma.rs:190`; textos prometem em `Estudo.svelte:400,621,668`, `Baralhos.svelte:329`) | P1 | P | sim |
| 03-3 | Sessão de baralho acaba com cartões em aprendizado | C-t (`Estudo.svelte:152`) | P1 | P | — |
| 03-4 | Sem desfazer na tela de fim (iPhone) | C (`Estudo.svelte:509-565`) | P1 | P | — |
| 03-5 | Ctrl+Z ignorado com o campo de digitar focado | C-t (`Estudo.svelte:438`) | P3 | P | — |
| 03-6 | Consultar um subbaralho vem vazio | C-t (`Consultar.svelte:26`, `Baralhos.svelte:314` passa `b.nome`) | P2 | P | — |
| 03-7 | Abrir Metas regrava o hábito com mtime novo | C-t (`Habito.svelte:22-37`) | P2 | P | — |
| 03-8 | Tempo e média do resumo congelam | C-t (`Estudo.svelte:45`, sem `$state`) | P3 | P | — |
| 03-9 | "Estudar agora" sem vencidos: mensagem errada, novos não estudados | C (`plano.rs:46-49`; `Inicio.svelte:195-197`; `Plano.svelte:77`) | P2 | P | — |
| 03-10 | Lembrete do Windows pelo dia UTC | C (`habito.ts:83`, `Habito.svelte:43`) | P2 | P | — |
| 03-11 | Desfazer que falha não avisa | C | P3 | P | — |
| 03-12 | "Começar" sem estado de ocupado | Plaus (o núcleo fica preso na sincronização automática, 4 s depois de abrir) | P2 | P | — |
| 03-13 | Um áudio que falha corta a sequência | C (`Estudo.svelte:266-268`, sem `onerror`) | P3 | P | — |
| 03-14 | Dois toques abrem dois microfones | Plaus | P3 | P | — |
| 03-15 | Oclusão: blob não liberado, sem `pointercancel` | C | P3 | P | — |
| 03-16 | Aviso de voz manda abrir o Windows também no iPhone | C (`Estudo.svelte:262`) | P3 | P | — |
| 04-1 | Gravações da prática nunca são salvas | C-t (`armazem.ts:217-219`: a transação fecha durante o `await gravacoes`) | P1 | P | — |
| 04-2 | Revisor marca frases corretas como erro e grava no banco de erros | Par (confirmado; as linhas estão erradas: `regras.ts` tem 122 linhas, as regras ficam em `:58` be-have, `:62` pp-past, `:75` there-is, `:79` comparativos, `:81` -ing) | P1 | P | — |
| 04-3 | Lacuna quebra em palavra com hífen | Par (confirmado; as linhas certas são `leitura.ts:39` e `:43`) | P2 | P | — |
| 04-4 | Tempo de leitura perdido quando o iOS mata o app | C (`armazem.ts:289-302`) | P2 | P | — |
| 04-5 | Ditado recusa 's/'d por extenso e números acima de 12 | C-t | P3 | M | — |
| 04-6 | Legendas e Acento não contam em habilidade | C (`dominio.ts:49-53`) | P3 | P | — |
| 04-7 | Tempo pelo dia UTC; "7 dias" soma 8 | C (`armazem.ts:259`, `:276`; `RelatorioPratica.svelte:35`) | P3 | P | — |
| 04-8 | Importar a prática perde o tempo do outro aparelho; `currentTarget` nulo | C (`armazem.ts:362`; `RelatorioPratica.svelte:83`) | P3 | P | — |
| 04-9 | Eventos lidos inteiros, várias vezes | C (`armazem.ts:109-116`) | P3 | P | — |
| 04-10 | Partes de "Palavras conhecidas" não somam o total | C (`RelatorioPratica.svelte:73`, `:135-139`) | P3 | P | — |
| 04-11 | Erros da Groq crus | C (`ia.ts:33`) | P3 | P | — |
| 04-12 | Espalhar e segurar novos sem tratamento de erro | C (`Relatorios.svelte:110-125`) | P3 | P | — |
| 04-13 | Resposta livre aceita quase qualquer frase | C (`Roleplay.svelte:66`, `includes`) | P3 | P | — |
| 05-1 | Servidor de desenvolvimento aceita qualquer Origin e Host | C (nenhuma conferência em `servidor_dev.rs`) | P2 | P | não (só o exemplo de desenvolvimento) |
| 05-2 | Opções do baralho não gravam | Corr (= 01-M3) | — | — | — |
| 05-3 | Site sem CSP nem Permissions-Policy | C (`_headers`) | P3 | M (exige teste no iPhone) | — |
| 05-4 | Nome de mídia com `../` lê fora da pasta (PWA) | C (`wasm.ts:257`, sem validar o nome) | P2 | P | — |
| 05-5 | Link no cartão tira o cartão da tela | Dup de 06-1 | — | — | — |
| 05-6 | SEGURANCA.md desatualizado | Acc | P3 | P | — |
| 05-7 | Retransmissor sem limite de duração | Acc | P3 | P | — |
| 05-8 | `oclusao_criar` aceita `:` (Windows) | C (`idioma.rs:251`) | P3 | P | sim |
| 05-9 | Chaves em texto puro (informativo) | sem ação | — | — | — |
| 06-1 | `{{hint:}}` e links trocam o cartão pela página (= 05-5) | C-t (`PalcoCartao.svelte:96`, sandbox sem scripts; `cartao.ts` sem `base-uri`) | P1 | P | — |
| 06-2 | Reativar | Dup de 03-2 | — | — | — |
| 06-3 | Criar só Básico e "digitar" | Par (confirmado em `NovoCartao.svelte:64`; "alto" é demais para o dono, que cria cloze no Anki do PC) | P2 | M | sim |
| 06-4 | Não importa `.apkg` nem CSV | Par (confirmado, `Dados.svelte:530`; o dono contorna pelo PC) | P2 | M–G | sim |
| 06-5 | Áudio automático, cronômetro e avanço das opções ignorados | C (nada de `autoplay` em `ui/src` nem no núcleo) | P2 | P (áudio) / M (avanço) | sim (a `fila` passa a mandar a configuração) |
| 06-6 | Sem `card1`/`card2` e `.card.nightMode` no body | C-t (`cartao.ts:154`, `:181`) | P2 | P | sim (a `fila` passa a mandar `ord`) |
| 06-7 | `url()` no CSS do modelo, `@import` e imagens remotas não carregam | C (`cartao.ts:24-27`, `:134-140`) | P2 | M | — |
| 06-8 | MathJax aparece cru | C-t | P3 | M (pacote novo, pede autorização) | — |
| 06-9 | Navegador sem excluir, mudar baralho nem ação em lote | C | P2 | M | sim |
| 06-10 | Filtrados e Estudo personalizado | C | P3 | M | sim |
| 06-11 | Editor de HTML cru (= 07-10) | C | P2 | M | — (`midia_adicionar` já existe) |
| 06-12 | Baralhos: criar, renomear, excluir | C | P3 | P | sim |
| 06-13 | `[sound:video.mp4]` só toca o som | C | P3 | P | — |
| 06-14 | Oclusão: modos, grupos, texto, edição | Acc | P3 | M | sim |
| 06-15 | Editar tipos de nota | Acc | P3 | G | sim |
| 06-16 | Atalhos diferentes dos do Anki | Par (mostrar o verso depois de desfazer é decisão, não defeito) | P3 | P | — |
| 06-17 | Ordem dos áudios e botão por som | C | P3 | P | — |
| 06-18 | Endereço novo do AnkiWeb não fica gravado; servidor próprio no PWA | C (`sync.rs:137-141`) | P3 | P | sim |
| 06-19 | Agendamento personalizado (JS) ignorado | C | P3 | P (só avisar) | — |
| 06-20 | Sem Verificar banco, Cartões vazios e Verificar mídia | C | P3 | P | sim |
| 06-21 | COMPATIBILIDADE.md desatualizado | Acc | P3 | P | — |
| 07-1 | Praticar com 5,6 telas no celular | C-t | P1 | M | — |
| 07-2 | Tela em branco enquanto o núcleo abre | Corr, testado no 8789 ("Abrindo a coleção…" aos 300 ms). Sobra: esqueleto estático no `index.html` e as barras durante "carregando" (P3) | — | — | — |
| 07-3 | Alvos de toque abaixo de 44 px | C-t (`App.svelte:510`, 38 px; `Dica.svelte:81`, 24 px; nenhuma regra de tamanho em `@media (pointer: coarse)`) | P1 | P | — |
| 07-4 | Três números diferentes no Hoje | C-t | P2 | P | — |
| 07-5 | Primeira abertura: "Começar" fora da tela, duas opções parecem marcadas | C-t | P3 | P | — |
| 07-6 | Retorno e cabeçalho diferentes em cada exercício | C-t | P2 | M | — |
| 07-7 | Recomenda exercício que exige arquivo próprio | C (`catalogo.ts:38-39`) | P2 | P | — |
| 07-8 | Erro ao abrir: técnico e sem saída | C (`Inicio.svelte:220-221`) | P2 | P | — |
| 07-9 | Oclusão no celular: a imagem ocupa a tela e prende a rolagem | C-t | P2 | P | — |
| 07-10 | Editor de HTML cru | Dup de 06-11 | — | — | — |
| 07-11 | Leitor: VoiceOver lê o estado em cada palavra; o painel cobre a frase | C (`Ler.svelte:420`) | P2 | P | — |
| 07-12 | Baralhos no celular em tabela espremida | C-t | P2 | M | — |
| 07-13 | Rolagens longas: Relatórios, Ajuda, Trilha, Voz e áudio | C-t | P2 | M | — |
| 07-14 | Erro "Escreva a frente" não some | C (`NovoCartao.svelte:62`) | P3 | P | — |
| 07-15 | Dois estilos de botão principal | Par (o neutro do "Mostrar resposta" é de propósito) | P3 | P | — |
| 07-16 | Ajustes: "Ajustes" repetido e um "voltar" diferente | C-t | P3 | P | — |
| 07-17 | Erro da busca com crases | C-t | P3 | P | — |
| 07-18 | Fim de sessão: três botões quebrados | C-t | P3 | P | — |
| 07-19 | Aviso do estudo cobre o nome do baralho | C-t | P3 | P | — |
| 07-20 | "Desce um degrau" no primeiro degrau | C (`Escada.svelte:148`) | P3 | P | — |
| 07-21 | Sentido "testículo" em segundo lugar | Par (é dado do dicionário, não defeito; o caso é a ordem dos sentidos) | P3 | P | — |
| 07-22 | Subtítulo do texto cortado | C-t | P3 | P | — |
| **09-N1** | **Tela de falha sem saída (novo)** | C (`App.svelte`, ramo `falha`: só "Tentar de novo"). Com coleção corrompida ou uma entrada ilegível no IndexedDB, o dono fica preso. Falta "Restaurar um backup" e "Baixar os dados brutos" (ler o IndexedDB direto, sem o IDBFS) | P1 | P | — |

Contagem: 110 itens + 1 novo. 7 já corrigidos, 4 duplicados, 1 informativo; ficam 99 únicos (3 P0, 13 P1, 33 P2, 50 P3). Entre os 102 não corrigidos e não informativos: 79 confirmados, 10 parciais, 4 plausíveis, 5 aceitos sem conferir e os 4 duplicados.

## 3. Falsos positivos e afirmações derrubadas

Nenhum achado caiu por inteiro. Estas partes caíram:

- **01-M6:** `historico` já está em `SO_LEITURA` (`wasm.ts:27`). O resto da lista (`buscar`, `comparar`, `nota_ler`, `calibracao`, `tts_tipos`, `tts_candidatos`) está certo; o 02-M2 tem a lista correta.
- **01-C4:** que o app deixe de abrir no iPhone é conta, não medição. Mesmo assim fica P0, porque cada "Levar para o Anki" guarda uma cópia inteira com mídia e não há como apagar.
- **01-M1:** com o C1 corrigido, a rota que apagaria mídia em todos os aparelhos fechou. O que sobra é a falta de retorno e o documento errado.
- **04-2 e 04-3:** os achados valem, mas as linhas citadas não existem (`regras.ts:228…` e `leitura.ts:314`). As certas estão na tabela.
- **06-3 e 06-4:** "alto" vale para quem só usa o celular. O dono tem o Anki no computador e a sincronização, então ficam em P2.
- **06-16:** mostrar o verso depois de desfazer é decisão ("Corrigir a última resposta"), não diferença a corrigir.
- **07-15:** o "Mostrar resposta" neutro é de propósito. Só os diálogos precisam de padrão.
- **07-21:** "testículo" é um sentido real de "ball" no dicionário. A correção é mostrar só os sentidos comuns na linha curta.

Também conferi que o 7eef309 cobre o que diz. A foto de um momento só está certa: a leitura dos arquivos (`loadLocalEntry`) é síncrona dentro do `reconcile`. Há nova tentativa e prazo de 20 s. Leitura que falha não grava nada, e o teste no 8789 mostrou a tela de falha. O `LEITURA_ANKI` está certo. A tela "Abrindo a coleção…" apareceu aos 300 ms. A única lacuna é o 09-N1.

## 4. Pacotes da rodada 2, em ordem de execução

Regra de divisão: cada arquivo pertence a um pacote só. `ui/src/lib/nucleo.ts` (o cliente do núcleo) fica no pacote A, e os outros só consomem o que A acrescentar. Toda mudança no Rust do núcleo exige recompilar o wasm e rodar o `cargo test`, que ficam com a sessão principal no fim da onda 1.

**Antes de tudo (sessão principal, sem agente):** publicar o 7eef309. Só a interface mudou, então não cai na mistura de versões do 02-A1. Com isso, o aparelho do dono deixa de ficar exposto à leitura que falha e apaga a coleção.

### Onda 1: em paralelo (5 construtores)

**A — Núcleo e backups** (Rust, recompila o wasm). Esforço: G (o código é M; a recompilação e os testes pesam).
- **Arquivos:** `crates/ritfer-core/src/{dados.rs, sync.rs, lib.rs, plano.rs, idioma.rs, cartoes.rs}`, `experimentos/wasm/src/main.rs`, `ui/src/lib/nucleo.ts`, `ui/src/telas/Dados.svelte`.
- **Cobre:**
  - 01-C4: limite de backups por casca (5 no PWA) e teto de bytes; `backup_apagar` com botão e total ocupado em Ajustes; "Levar para o Anki" apaga o arquivo depois de entregue ou exporta para fora da lista;
  - 01-A1 (a poda protege a origem), 01-B1 (nome único), 01-M2, 01-M4 (gravar e renomear), 01-B2 (id do filtrado);
  - o método `reativar` (`restore_buried_and_suspended_cards`) e `desenterrar_baralho` (`unbury_deck`), com os clientes em `nucleo.ts`;
  - a `fila` passa a devolver `ord` e a configuração de áudio do baralho (base de 06-5 e 06-6);
  - 06-18, 05-8 e 01-M1 (estado da mídia em Ajustes);
  - em `Dados.svelte`: 07-16 e 07-13 (Voz e áudio numa subpágina).
- **Pronto quando:**
  - houver testes Rust novos: restaurar o mais antigo com 30 backups, dois backups no mesmo segundo, a poda que não apaga a origem, as marcas que mudam o mtime da pasta, a completa "receber" que mantém a chave local mais nova;
  - o `cargo test` passar e o wasm estiver recompilado;
  - no PWA: 3 "Levar para o Anki" não aumentam a lista de backups, e apagar um backup reduz o IndexedDB.

**B — Casca do PWA.** Não toca o núcleo. Esforço: M.
- **Arquivos:** `ui/src/lib/wasm.ts`, `ui/src/main.ts`, `ui/src/App.svelte`, `ui/public/sw.js`, `ui/tools/publicar-pwa.mjs`, `casca/cloudflare/pages/_headers`, `ui/index.html`, `ui/src/telas/Ingles.svelte`.
- **Cobre:**
  - 02-A1: núcleo com resumo no nome e `locateFile`; casca servida do cache; `reg.update()` ao voltar ao app; aviso de versão nova;
  - 02-A2 e 02-M3: cache primeiro para `assets/*`; recusar guardar HTML no lugar de JS; `vite:preloadError`; `{:catch}` em Ingles;
  - 02-B2 e 02-B3;
  - 01-A2 na parte JS e 02-B1: `onAbort` com a tela "o app precisa recarregar"; intervalo ligado só com pedidos pendentes;
  - 01-M5 e 01-B3: o temporário em `/tmp` e a limpeza de `.tmp*` ao abrir;
  - 01-M6 e 02-M2: a lista `SO_LEITURA`; não gravar depois de `liberar_irmaos` com 0 liberados; `medirRealce` sem ler o layout;
  - 05-4 e 02-B4: validar o nome em `urlMidiaWasm` e revogar as URLs;
  - 02-M4: gravar no `pagehide` e mostrar "Salvando…/Salvo" no fim da sessão;
  - 09-N1: na tela de falha, baixar os dados brutos e restaurar um backup;
  - o resto do 07-2 e o 07-3 no `.acao-topo`.
- **Pronto quando:**
  - repetir o teste do 02 (`atualizar2.cjs`, servidor que imita o Cloudflare) e a 1ª abertura depois de publicar já vier com interface e núcleo da mesma versão;
  - com 3 s de atraso na rede, o Hoje aparecer em menos de 3,5 s (cache primeiro);
  - Praticar abrir depois de uma publicação;
  - `urlMidiaWasm("../app/x")` devolver `""`;
  - a falha de leitura simulada (como no meu teste) oferecer "Baixar os dados";
  - sem pedido pendente, o `buscar` não rodar.

**C — Estudo e cartão.** Esforço: M.
- **Arquivos:** `ui/src/telas/Estudo.svelte`, `ui/src/lib/cartao.ts`, `ui/src/lib/PalcoCartao.svelte`, `ui/src/lib/voz.ts`.
- **Cobre:**
  - 03-1: `decodeURIComponent` protegido e `<svelte:boundary>` no palco;
  - 06-1 e 05-5: `hint` como `<details>`, cliques em links interceptados, `base-uri` e `form-action` na CSP do cartão;
  - 03-3, 03-4, 03-5, 03-8, 03-11, 03-13, 03-14, 03-16;
  - 06-7, 06-13, 06-16 (atalhos), 06-17, 07-18 e 07-19;
  - da trilha de produto: tocar no cartão para revelar.
- **Pronto quando:**
  - um cartão com `<img src="50% off.jpg">` abrir;
  - `{{hint:}}` abrir sem trocar o cartão, e um link `https` abrir fora;
  - a sessão de um baralho só terminar sem cartões em aprendizado;
  - houver Desfazer na tela de fim;
  - o tempo do resumo mudar depois de "Continuar";
  - tudo isso for visto com Playwright no app de desenvolvimento, numa cópia da coleção.

**D — Hoje, Baralhos e componentes comuns.** Esforço: M.
- **Arquivos:** `ui/src/telas/{Inicio.svelte, Baralhos.svelte, Ajuda.svelte}`, `ui/src/lib/{Plano.svelte, Consultar.svelte, Habito.svelte, habito.ts, NovoCartao.svelte, Oclusao.svelte, NomeVazado.svelte, Dica.svelte, PrimeiraAbertura.svelte, ObjetivoForm.svelte}`, `ui/src/tokens.css`.
- **Cobre:**
  - 03-6 (buscar por `did:`), 03-7, 03-9, 03-10, 03-12, 03-15;
  - 07-3 nas regras globais de toque em `tokens.css` e no `Dica`;
  - 07-4, 07-5, 07-8, 07-9, 07-12, 07-13 (Ajuda: atalhos escondidos no toque), 07-14, 07-15, 07-17;
  - 02-M2: `NomeVazado` sem `getComputedTextLength` na montagem e `liberarIrmaos` em paralelo;
  - o `gravarPlano(...).catch(() => {})` calado do `Inicio.svelte:165`.
- **Pronto quando:**
  - nenhum controle de uso diário tiver menos de 44 px no celular (repetir a medição do 07);
  - Consultar "Frases::Casa" achar os 300 cartões;
  - abrir Metas não mudar o mtime de `ritfer:habito`;
  - uma coleção só com novos estudar pelo "Estudar agora";
  - o Hoje mostrar um número em destaque.

**E — Inglês e Relatórios.** Esforço: M.
- **Arquivos:** `ui/src/lib/pratica/*`, `ui/src/telas/Ler.svelte`, `ui/src/lib/idioma/ia.ts`, `ui/src/telas/Relatorios.svelte`.
- **Cobre:** 04-1 a 04-13, 07-1, 07-6, 07-7, 07-11, 07-13 (Relatórios e Trilha), 07-20, 07-21, 07-22 e o 07-3 no leitor (área de toque das palavras).
- **Pronto quando:**
  - houver um teste com 20 frases corretas (as da tabela do 04 e outras) que não geram marca;
  - "seeing" sair certo;
  - `guardarGravacao` guardar e `gravacoes()` devolver até 3;
  - `perguntasDoTexto` não gerar palavra sem o hífen;
  - no celular (390×844), Praticar e Relatórios caberem em até 2 telas;
  - "7 dias" somar 7 chaves.

### Onda 2: depois do núcleo novo (A), curta

- **C2 (arquivos de C):** respeitar `autoplay` e `replayq` (06-5); as classes `card card{ord+1}`, `nightMode` e `mobile` no body (06-6); "Trazer os adiados de volta" no fim do baralho. Esforço: P.
- **D2 (arquivos de D):** "Reativar" nos resultados da busca e "Reativar todos" no atalho Suspensos (03-2). Esforço: P.

### Onda 3: documentos (sessão principal, sem agente)

- **F:** o 05-1 em `servidor_dev.rs` (Host, Origin e Content-Type; 15 a 30 min); `docs/SYNC.md`, `SEGURANCA.md` e `COMPATIBILIDADE.md` com o estado depois da rodada 2 (01-B4, 05-6, 06-21, o aviso do 06-19); opcional: 05-7.

### Depois da rodada 2 (rodada 3, se o dono quiser)

- **Paridade com o Anki** (núcleo e interface; depende de A e D):
  - 06-3: cloze, invertido e escolher o tipo de nota;
  - 06-9: excluir, mudar baralho, ações em lote, paginação;
  - 06-11: editor com negrito, imagem e áudio, que é também a recomendação 8 do 08;
  - 06-4: `.apkg` e CSV pelas telas web do Anki;
  - 06-20, 06-12 e 06-10.
  - Esforço: G.
- **Núcleo WebAssembly** (recompilações; uma rodada só para elas):
  - 02-M1: traduções só em pt-BR; o wasm deve cair de 25,9 para ~12 MB (estimativa);
  - 02-B5: medir as threads e reduzir o pool;
  - 01-A2: cancelar e progresso fora da fila;
  - 02-A3: WasmFS com OPFS, como experimento com teste no iPhone antes de qualquer migração.

## 5. Trilha de produto (relatório 08)

Valem a pena, nesta ordem:

| # | Recomendação | Valor para o dono | Custo honesto | Observação |
|---|---|---|---|---|
| 1 | Tocar no cartão para revelar; zonas e deslizar opcionais (cap. 6) | Alto: pesa em todo cartão, todo dia | P (só `Estudo.svelte` e uma preferência) | Entra no pacote C. Precisa de limiar alto no deslizar e do desfazer que já existe |
| 2 | Número no ícone (`setAppBadge`) (cap. 5, 1º passo) | Alto para o hábito | P | No iOS só aparece com a permissão de notificação, pedida com um toque. Conferir no iPhone do dono antes de prometer |
| 3 | Atalho do iOS "Estudar no Ritfer" + "Colar e ler" (cap. 10) | Alto: tira o leitor da biblioteca fechada | P | O texto vai no fragmento da URL (`#texto=`), que não chega a servidor nenhum. O Atalho é instalado pelo dono |
| 4 | "O que a máquina entendeu" pela Groq/Whisper, sem nota (cap. 16) | Alto | M | Depende do 04-1 (gravações que não salvam) e de o `getUserMedia` funcionar no PWA instalado. A gravação sai do aparelho: a Privacidade precisa dizer |
| 5 | Sincronizar a prática pelo arquivo de marcas (cap. 25) | Médio–alto (iPhone e PC mostram números diferentes) | M | Depende do 01-M4 (as marcas não sobem). Ficam fora as gravações |
| 6 | Conversa por voz (cap. 17) | Médio | M | Depende da 4 |
| 7 | Palavras do dia por frequência (cap. 19) | Médio | M | Todas as peças existem; o trabalho é de interface |
| 8 | Transcrever áudio próprio para uma lição (cap. 14) | Médio | M | Limite de 25 MB por envio; é preciso partir os arquivos |
| 9 | Editor com imagem e áudio (cap. 9) | Médio | M | É o 06-11 da rodada 3 |
| 10 | Importar `.apkg` e CSV (cap. 4) | Baixo–médio para o dono (tem o Anki no PC) | M–G | É o 06-4 da rodada 3 |

Não vale fazer agora:

- **Web Push com cron no Worker:** exige guardar no servidor a assinatura de cada aparelho e muda a promessa de "nada sai do aparelho". Começar pelo número no ícone e só avançar se ele não bastar.
- **App nativo para iOS (Tauri ou outro):** pede conta paga da Apple e uma segunda casca para manter. Resolve o widget e o menu Compartilhar, mas custa semanas e manutenção contínua.
- **Legendas no Netflix, correção por pessoas, curadoria de áudio humano:** são outro produto, exigem comunidade ou envolvem licenças.
- **MathJax/KaTeX (06-8):** o dono estuda inglês. Pede pacote novo e fontes. Fica para quando aparecer um baralho que precise.
- **Rodar o JavaScript de agendamento personalizado (06-19):** basta avisar. Rodar o script exigiria um sandbox próprio.
- **Editar modelos de nota (06-15):** no Anki é um diálogo Qt, e aqui seria feito do zero. O PC resolve.
- **WasmFS/OPFS como migração direta:** só depois de um experimento no iPhone. Errar ali põe em risco a coleção inteira.
- **CSP do site (05-3) sem teste no iPhone:** uma regra errada deixa o app em branco. Fazer só com o aparelho na mão.
- **Cofre de chaves no Windows (05-9):** o ganho é pequeno; documentar basta.
