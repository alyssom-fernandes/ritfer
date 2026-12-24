# Fase 0: resultados

Fase 0 do escopo v4.2 (seção 17.1). Começou em 14/12/2026. Tudo foi feito em cópias, em `C:\dev\ritfer\dados\` (fora do git). O perfil real do Anki só foi lido, nunca aberto pelo Anki nem pelos scripts: `oraculo/comum.py` recusa qualquer caminho dentro de `AppData\Roaming\Anki2`.

| Etapa | Situação |
|---|---|
| 0.1 Leitura e inventário | **Passou** |
| 0.3 Servidor local, backup e restauração | **Passou**, com a mídia inteira (16.396 arquivos) |
| 0.4 rslib fora do Qt | **Passou**: o programa Rust e o Anki deram revlog e cartões iguais, com SM-2 e com FSRS. As chaves próprias sobrevivem, mas há um achado sobre conflito |
| 0.5 WASM (rslib + nossa camada) | **No PC, passou** em todos os critérios. Falta o teste no iPhone (fechar o PWA, Safari com a coleção) |
| 0.6 Tauri no Windows | **Passou:** dentro do app, a fila do dia vem do rslib pela ponte única, e as respostas ficam gravadas na coleção |
| 0.7 Uma tela do Anki embutida | **Passou** (15/12): os gráficos do Anki (`ts/routes/graphs`) rodam na área Relatórios, no app, no servidor de desenvolvimento e no PWA; veja a seção 0.7 |

## Ambiente

- Windows 11, 12 CPUs lógicas, 5,9 GB de RAM.
- Disco C: começou a sessão com 1,5 GB livres. O autor liberou espaço e pausou as atualizações do Windows até 18/01/2027. Ao fim da fase, eram 6,9 GB livres.
- O Anki instalado no PC também é 26.11. O executável não traz `python.exe`, e os `.pyc` são para o Python 3.13; por isso o oráculo usa o pacote do PyPI.

Instalado nesta fase (tamanhos medidos):

| O quê | Onde | Tamanho |
|---|---|---|
| Ambiente virtual com `anki==26.11` (build hash `3bd44804`, o mesmo commit do submódulo) | `C:\dev\ritfer\.venv-oraculo` (fora do git) | 51 MB |
| Rust 1.99.0, perfil mínimo (a versão que o Anki fixa) | `%USERPROFILE%\.rustup`, `.cargo` | 591 MB + 13 MB |
| protoc 31.1 (hash conferido com o que o Anki fixa em `build/ninja_gen/src/protobuf.rs`) | `C:\dev\ritfer\.ferramentas\protoc` (fora do git) | 3 MB |
| Visual Studio Build Tools 2022 (só o compilador C++ x64) | `Program Files (x86)\Microsoft Visual Studio\2022\BuildTools` | 1,7 GB |
| SDK do Windows 11 (10.0.26100) | `Program Files (x86)\Windows Kits` | 1,7 GB |
| Bibliotecas Rust baixadas | `%USERPROFILE%\.cargo\registry` | 440 MB |
| Compilação do oráculo | `C:\dev\ritfer\target` (fora do git) | 1,3 GB |

Para o 0.5:

| O quê | Onde | Tamanho |
|---|---|---|
| Rust nightly-2026-12-13 com `rust-src` (para o `-Zbuild-std`) | `%USERPROFILE%\.rustup` | 669 MB |
| emsdk 4.0.7 (a versão do Kioku), com o Python e o Node próprios | `C:\dev\ritfer\.ferramentas\emsdk` (fora do git) | 1,6 GB |
| Caddy 2.11.9 (checksum conferido com o do release) | `C:\dev\ritfer\.ferramentas\caddy` (fora do git) | 50 MB |
| Compilação wasm | `experimentos\wasm\target` (fora do git) | 1,1 GB |

As Build Tools só instalaram pelo PowerShell de administrador do autor: pelo `winget` desta sessão, o pedido de administrador não aparecia e a instalação terminava com o código 1602.

## 0.1 Leitura e inventário: passou

- Repositório git local em `C:\dev\ritfer`, ramo `main`, sem remoto. O Anki oficial está no submódulo `anki-upstream/`, na tag 26.11 (`3bd448040c3d`), em clone raso (`shallow = true` no `.gitmodules`).
- Inventário em [`inventario-reaproveitamento.md`](inventario-reaproveitamento.md): 31 trechos dos quatro projetos, com commit, licença, copyright, uso (copiar, adaptar ou referência), mudança e destino.
- Achados que corrigem o escopo:
  - o Cardly usa um commit do ramo principal do Anki, não uma tag estável;
  - o Amgi usa a tag 26.05 e é AGPL-3.0 **sem** "or later". Por isso a ponte e o despachante entram como adaptação escrita do zero;
  - o iframe das telas do Anki no Cardly acessa o documento do iframe direto, sem `sandbox`. O Ritfer não copia isso;
  - o Kioku registra dois aprendizados que valem para o 0.5: o `opt-level "s"` (o Safari do iPhone encerrava a aba com `opt-level 3`) e a ordem de gravação da mídia no navegador.

## 0.3 Servidor local, backup e restauração

Script: `oraculo/backup_restauracao.py`. Servidor: o oficial do Anki 26.11 (`python -m anki.syncserver`), ouvindo só em `127.0.0.1:27701`, com usuário e senha de teste (`oraculo/servidor.py`).

**Rodada de 14/12, com a mídia inteira (16.396 arquivos, 260,6 MB): 7 de 7 conferências passaram**, em 11 min 33 s. A rodada anterior, com 300 arquivos (9,1 MB), também passou.

| # | Conferência | Resultado |
|---|---|---|
| 1 | Cliente 1 (cópia da coleção + mídia) faz a sincronização completa (envio) e a de mídia | OK |
| 2 | Cliente 2 (vazio) recebe a coleção inteira | OK |
| 2 | Cliente 2 igual ao 1: cartões, notas, revlog e baralhos | OK |
| 2 | Mídia do cliente 2 igual: SHA-256 de cada arquivo | OK (16.396 de 16.396) |
| 3 | Backup `.colpkg` com mídia | OK (246,5 MB) |
| 4 | Restaurado numa pasta vazia igual ao cliente 1 | OK |
| 4 | Mídia restaurada igual (SHA-256) | OK (16.396 de 16.396) |
| 5 | Depois da restauração, o servidor pede | **sincronização completa** (informativo) |

O item 5 confirma a seção 7 do escopo: restaurar um backup leva a uma sincronização completa, e o app precisa mostrar a tela que explica os dois lados antes dela.

O teste ocupou 1,4 GB ao mesmo tempo (cliente 1, servidor, cliente 2 e restaurado com ~305 MB cada, mais o backup de 247 MB). As cópias foram apagadas no fim.

A "cópia do perfil" sincronizou pelo pacote `anki` 26.11, o mesmo núcleo do Anki do PC. Ligar a interface gráfica do Anki a este servidor ainda não foi feito: isso entra quando o servidor próprio for usado de verdade (seção 7 do escopo).

## 0.4 rslib fora do Qt

### O oráculo (lado Anki): pronto e validado

Scripts em `oraculo/`:

- `gerar_roteiro.py`: prepara uma cópia-base, responde N cartões na ordem da fila e grava o roteiro. Cada passo guarda o cartão, a nota, o horário fixo da resposta e o tempo gasto. Grava também o estado final: o revlog inteiro e todos os cartões.
- `reproduzir.py`: reproduz o roteiro numa segunda cópia da mesma base. Usa `GetSchedulingStates` e `AnswerCard`, a mesma sequência que o programa Rust fará pela ponte única.
- `comparar.py`: compara o revlog inteiro, coluna por coluna, e todos os cartões.

**Limitação medida no código do rslib 26.11:** não dá para fixar o relógio. `TimestampSecs::now()` lê a hora do sistema, e só a variável `ANKI_TEST_MODE` mexe nele, para outra finalidade. Os horários das respostas são fixos (`answered_at_millis`), e por isso o revlog sai idêntico. Duas colunas dos cartões dependem do segundo em que o programa rodou e são normalizadas:

- `cards.mod` é ignorada;
- nos cartões em aprendizado do dia, o `due` é um horário Unix ("agora + intervalo com fuzz"). Compara-se `due - mod`, com tolerância de 1 s.

O dia do Anki tem de ser o mesmo nos dois lados: o script recusa reproduzir se o dia mudou.

**Preparo:** a coleção do autor tem 1.170 cartões, 1.000 revisões vencidas hoje (o limite diário é 1.000), nenhum cartão novo e usa o **SM-2** (FSRS desligado). Para cobrir os quatro tipos de cartão, a cópia-base:

- ganha 30 cartões tornados novos ("esquecer");
- tem o limite de novos de hoje aumentado em 30;
- tem a opção "novos ignoram o limite de revisões" ligada;
- no cenário FSRS, tem o FSRS ligado.

O preparo roda uma vez só, e os dois lados partem da mesma base, porque o "esquecer" grava no revlog uma linha com a hora real. Os cartões em (re)aprendizado são respondidos antes da hora em 1 de cada 5 passos. O rslib aceita isso para cartões em aprendizado; para cartões novos fora da ordem da fila, ele recusa com `not at top of queue`.

**Rodada de 14/12, Python contra Python** (valida o método antes de existir o lado Rust):

| Cenário | Respostas | Revlog | Cartões | Resultado |
|---|---|---|---|---|
| SM-2 | 300 (7 novos, 4 aprendizado, 238 revisão, 51 reaprendizado) | 8.689 × 8.689 linhas | 1.170 × 1.170 | **IGUAIS** |
| FSRS | 300 (mesma distribuição) | 8.689 × 8.689 linhas | 1.170 × 1.170 | **IGUAIS** |

A fila do lado que reproduz teve a mesma ordem do oráculo em todos os passos.

### O programa Rust: passou

`crates/ritfer-oraculo` usa o rslib do submódulo, sem Qt, sem Python e sem modificação. Toda chamada ao núcleo passa pela ponte única, `Backend::run_service_method(serviço, método, bytes)`. Os números de serviço e de método saem dos descritores do protobuf, gravados pelo build do `anki_proto` (variável `DESCRIPTORS_BIN`), e não ficam fixos no código. Para cada passo, ele:

1. confere o topo da fila (`get_queued_cards`);
2. pega os estados (`get_scheduling_states`);
3. responde (`answer_card`) com o horário fixo do roteiro.

`oraculo/rodar_rust.py` copia a base, roda o programa e extrai o estado com a mesma função do lado Python.

- Compilação: 6 min 01 s, sem nenhum aviso, com 2 tarefas em paralelo, sem otimização e sem dados de depuração. A pasta `target/` ficou com 1,3 GB.
- Detalhe de configuração: o `anki-upstream/` precisa ficar em `exclude` no `Cargo.toml` da raiz, senão o cargo trata os crates do Anki como parte do nosso workspace.

**Rodadas de 14/12, Rust contra o oráculo do Anki:**

| Cenário | Respostas | Revlog | Cartões | Fila na mesma ordem | Resultado |
|---|---|---|---|---|---|
| SM-2, semente 42 | 300 (7 novos, 4 aprendizado, 238 revisão, 51 reaprendizado) | 8.689 × 8.689 | 1.170 × 1.170 | 300 de 300 | **IGUAIS** |
| FSRS, semente 42 | 300 (mesma distribuição) | 8.689 × 8.689 | 1.170 × 1.170 | 300 de 300 | **IGUAIS** |
| SM-2, semente 7, 60 novos | 600 (28 novos, 23 aprendizado, 465 revisão, 84 reaprendizado) | 9.019 × 9.019 | 1.170 × 1.170 | 600 de 600 | **IGUAIS** |
| FSRS, semente 7, 60 novos | 600 (mesma distribuição) | 9.019 × 9.019 | 1.170 × 1.170 | 600 de 600 | **IGUAIS** |

### Chaves próprias na tabela `config` (escopo 17.9 e 17.13)

Script: `oraculo/chaves_config.py`, com o servidor local. **Rodada de 14/12: 7 de 8 conferências passaram; a que falhou é um achado esperado pelo código.**

| # | Conferência | Resultado |
|---|---|---|
| 1 | A grava `ritfer:estado` e envia a coleção inteira | OK |
| 2 | B (vazio) recebe a coleção inteira, e a chave chega igual | OK |
| 3 | A chave sobrevive ao "Verificar banco de dados" do Anki | OK |
| 3 | A sincronização normal leva as respostas de B para A | OK |
| 3 | A chave continua igual nos dois depois da sincronização normal | OK |
| 4 | **Conflito, só com o protocolo do Anki:** A muda a chave offline; B responde um cartão depois e sincroniza primeiro; A sincroniza depois | **FALHA: a mudança de A se perde** |
| 5 | O mesmo conflito com a junção do Ritfer | OK: a mudança de A chega a B |

**Por que a 4 falha (lido no código, `rslib/src/sync/collection/changes.rs` e `storage/config/mod.rs`):** na sincronização normal, a tabela `config` não é juntada por chave. Só o lado com a coleção modificada mais recentemente manda a sua `config`, e manda a tabela inteira. O outro lado apaga a tabela (`delete from config`) e grava a recebida. Basta qualquer mudança mais nova do outro lado, mesmo uma resposta de cartão, para uma mudança de chave feita offline sumir.

**Consequência para o escopo:**

- **17.9:** guardar o estado na `config` continua valendo. A chave sobrevive à sincronização completa, à normal e ao "Verificar banco de dados";
- **17.13:** "vence a mais recente por chave" **não vem do Anki**. Tem de ser feito pela camada do Ritfer em volta de toda sincronização: guardar as chaves `ritfer:*` antes, sincronizar, juntar por `mtime` e, se algo mudou, gravar e sincronizar de novo. O teste 5 mostra que isso funciona com o protocolo do Anki;
- **Limite:** se o Anki do PC sincronizar entre o "antes" e o "depois" de um aparelho, a junção ainda funciona, porque o aparelho guardou suas chaves antes. Uma mudança feita offline num aparelho que nunca mais roda o Ritfer se perde.

**"Abrir no Anki original":** feito com o pacote `anki` 26.11, o mesmo núcleo (build `3bd44804`) do Anki do PC, incluindo o "Verificar banco de dados". Abrir a cópia na interface gráfica do Anki ainda não foi feito.

## 0.5 Núcleo em WebAssembly (plano A do navegador)

Código em `experimentos/wasm/`:

- `src/main.rs`: rslib + a nossa camada, compilados para `wasm32-unknown-emscripten`. A página manda pedidos em JSON (`abrir`, `fila`, `responder`, `entrar`, `sincronizar`), e o código Rust os converte em chamadas protobuf pela ponte única `run_service_method`. A interface nunca vê protobuf (decisão 4 do escopo).
- O núcleo roda numa thread do emscripten (`-sPROXY_TO_PTHREAD`), e a thread principal do navegador fica livre para o sistema de arquivos e os sockets. A página põe o pedido numa fila e busca a resposta.
- `web/`: a página de teste, o Caddyfile com COOP/COEP e compressão, e o retransmissor WebSocket → TCP. O retransmissor só deixa passar para o servidor de sincronização local; não é um proxy aberto.
- `patches/`: os patches de dependências do Kioku. Três foram adaptados às versões da 26.11; ver `patches/README.md`.

### Como foi feito sem mexer no rslib

A receita do Kioku não serviu como estava. Os patches dele são para versões mais antigas do tokio, do mio e do socket2, e a 26.11 exige tokio `^1.51.6`. Os três foram adaptados às versões do `Cargo.lock` da 26.11. O tokio 1.54 ainda passou a proibir `net` e `signal` no emscripten, e o rslib usa os dois (o hyper da sincronização usa `net`; o servidor de sincronização embutido usa `tokio::signal`). O patch libera os dois, como na versão que o Kioku usava. Outros dois detalhes:

- o código C (SQLite, zstd, ring) precisa de `CFLAGS_wasm32_unknown_emscripten=-pthread`;
- o workspace do wasm é separado, com lock próprio, para que os patches não afetem o build nativo do 0.4.

**O rslib não foi modificado em nenhuma linha.**

### Rodada de 14/12 no PC (navegador embutido do app Claude, Chromium 156)

A cópia da coleção foi enviada antes ao servidor local, por uma sincronização completa (`oraculo/wasm_teste.py preparar`). Assim, a sincronização do navegador é a normal (delta).

| Critério (escopo 17.1) | Resultado |
|---|---|
| Compila sem modificar o rslib | **OK**. Compilação limpa em 7 min 15 s, com 2 tarefas em paralelo |
| Roda com COOP/COEP no nosso Caddy | **OK**: `crossOriginIsolated = true`, `SharedArrayBuffer` disponível, 6 threads |
| Abre a cópia no navegador | **OK**: a cópia da coleção do autor (1,2 MB), guardada no IndexedDB |
| Responde 20 cartões | **OK**: 20 respostas, de 1 a 14 ms cada; a fila foi de 1.000 para 980 revisões |
| Delta sync com o servidor local | **OK**: sincronização normal em 58 ms no núcleo (185 ms com a página). `oraculo/wasm_teste.py conferir` achou no servidor as 20 revisões, com os mesmos cartões e as mesmas notas |
| Sobrevive a recarregar a página | **OK**: depois de recarregar, a coleção volta do IndexedDB com as 20 respostas (980 revisões, 3 em aprendizado) |
| Sobrevive a fechar o PWA no iPhone; o Safari não encerra a aba | **Falta**: precisa de HTTPS até o iPhone (ver abaixo) |

**Medidas** (servidor local, sem rede real no caminho; no iPhone vão ser maiores):

| Medida | Valor |
|---|---|
| `ritfer_wasm.wasm` | 24,5 MB; **8,0 MB transferidos** com zstd (7,8 MB com gzip -9). O Kioku, com o Anki inteiro, registra 97 MB (31 MB comprimidos) |
| `ritfer_wasm.js` | 119 KB; 34 KB transferidos |
| Do início da página ao núcleo pronto | 0,75 s na primeira vez; 0,42–0,50 s depois de recarregar |
| Abrir a coleção | 77 ms na primeira vez; 21–78 ms depois |
| Memória do wasm | **64 MB** do início ao fim (a memória inicial), com a coleção aberta, 20 respostas e uma sincronização |
| Heap JavaScript | 17–24 MB |

Detalhe: o navegador não concedeu o "armazenamento persistente" (`navigator.storage.persist()`). Isso é comum fora de um PWA instalado e tem de ser medido de novo no iPhone, com o PWA instalado.

### O que falta: o teste no iPhone

O iPhone só ativa o isolamento de origem (e com ele as threads) em HTTPS. Pela rede local em HTTP, não funciona. O caminho privado é o Tailscale, que já está instalado no PC, mas **não está conectado** (estado `NoState` em 14/12). Com o PC e o iPhone na mesma rede Tailscale, `tailscale serve` publica `http://127.0.0.1:8443` em HTTPS só para os aparelhos do autor.

Já está pronto para o teste:

- `experimentos/wasm/iniciar.sh` sobe o servidor de sincronização, a cópia preparada, o retransmissor e o Caddy, e encerra tudo no Ctrl+C (testado);
- o Caddy aceita qualquer nome de host, então aceita o endereço `*.ts.net`;
- há um service worker (`web/sw.js`) que guarda a página e o núcleo, para o PWA abrir sem internet. **Não deu para testá-lo no navegador embutido do app:** o registro falha com "erro desconhecido" mesmo com o arquivo acessível. Fica para o iPhone;
- há ícones PNG e um manifesto para "Adicionar à Tela de Início".

No iPhone, o teste:

1. abrir a página no Safari, importar, abrir e responder 20 cartões;
2. adicionar à Tela de Início;
3. fechar o PWA, abrir de novo e conferir as contagens;
4. sincronizar;
5. medir a primeira abertura pela rede.

## Depois do 0.5: núcleo comum, interface e casca Windows

### O contrato num crate comum

`crates/ritfer-core` reúne a `Ponte` (a ponte única) e o `Nucleo` (o contrato JSON, ver [ARQUITETURA.md](ARQUITETURA.md)), e as cascas só transportam o JSON:

- o wasm, o oráculo e a casca Tauri usam o mesmo crate;
- depois da mudança, o oráculo continuou IGUAL ao Anki (SM-2, 300 respostas);
- o núcleo ganhou `baralhos`, `escolher_baralho`, `desfazer`, `historico`, `resumo`, `config_ler`/`config_gravar` (só chaves `ritfer:*`) e `estado_sync`;
- os rótulos dos botões saem do Anki em pt-BR e são reescritos na forma natural ("1,8 mês", "1,9 ano"), com teste.

### A interface (Svelte 5)

`ui/`: o plano de design está no início de `ui/src/tokens.css`, e o detalhe em [ARQUITETURA.md](ARQUITETURA.md).

- **Hoje:** a linha do ritmo (365 dias de revisões, com a pausa de 161 dias nomeada), o plano de retomada (por prazo ou por tempo, com a cota do dia, os minutos pelo tempo médio medido de 6,8 s por resposta e a data estimada) e os baralhos.
- **Estudo:** o cartão no iframe isolado, o compasso da sessão (uma batida por resposta, na cor da nota), os 4 botões com intervalo e tecla, desfazer, áudio e a batida que voa do botão até o compasso.
- Conferido no navegador: tema claro e escuro, e celular de 375 px **sem rolagem e sem transbordamento** (escopo 17.6). `svelte-check` sem erros nem avisos.

### 0.6: a casca Tauri

`casca/tauri/`:

- o comando `ritfer(pedido)` roda fora da thread da janela;
- o protocolo `midia` só entrega nomes de arquivo da pasta de mídia;
- a CSP da janela é restrita, e a permissão vai só para o núcleo.

A primeira compilação levou 7 min 20 s, com o executável de depuração de 51 MB.

**Rodada de 14/12:** o app abriu a cópia da coleção (em 52 ms). Com `RITFER_LOG=1`, o registro mostra a interface, dentro do WebView2 do Tauri, pedindo ao núcleo `historico`, `resumo`, `config_ler` e `baralhos`, com os dados reais da cópia. A tela Hoje apareceu igual à do navegador.

O registro também revelou um defeito, já corrigido: a tela gravava o plano na coleção toda vez que abria. Isso marcava a coleção como modificada sem motivo (e a tabela `config` vai inteira na sincronização). Agora só grava quando o plano muda, e o registro confirmou que, depois da correção, a tela abre sem gravar.

**Sessão de estudo na janela (feita pelo autor, 14/12):** o registro mostra `escolher_baralho`, 3 pedidos de `fila` e 2 de `responder`, todos sem erro. A cópia ficou com as 2 revisões no `revlog` (as duas com nota 3, Bom).

**Compilação de produção:** feita. Desde 24/12/2026 ela não leva mais o acervo dentro do programa: `montar.mjs` monta a interface sem os pacotes e põe `pacotes` e `baralhos` na pasta `acervo`, ao lado do `ritfer.exe`. Os comandos estão em [ARQUITETURA.md](ARQUITETURA.md), em "Compilação".

**Para testar sem tocar na coleção de verdade:** abrir com `RITFER_COLECAO` (o arquivo da cópia), `RITFER_DADOS` (a pasta de dados do app) e `WEBVIEW2_USER_DATA_FOLDER` (o perfil da janela). Sem elas, o app usa a coleção de quem está no computador.

### Marca

Busca preliminar em [marca.md](marca.md): nenhum resultado para "Ritfer" no USPTO. No INPI, só dois processos arquivados de outra marca ("SPIRIT FERRETTI", classes 35 e 12).

## 0.7 Telas do Anki embutidas: passou com os gráficos (15/12/2026)

As telas web do próprio Anki (`anki-upstream/ts/routes`) rodam dentro do Ritfer num iframe e
falam com o núcleo pela mesma ponte `run_service_method`. A primeira é a de estatísticas
(`graphs`): ela virou a aba "Gráficos do Anki" da área Relatórios, no app, no servidor de
desenvolvimento e no PWA.

### Como as telas falam com o núcleo

- As telas chamam o backend por `POST /_anki/<método>`, com o corpo em protobuf binário
  (`ts/lib/generated/post.ts`). No Anki do computador, quem atende é o servidor de mídia do Qt
  (`qt/aqt/mediasrv.py`), que só aceita uma lista de métodos (`exposed_backend_list`).
- No Ritfer, quem atende é `Nucleo::tela_anki` (`crates/ritfer-core/src/telas_anki.rs`). O nome
  chega em camelCase (`getGraphPreferences`), vira o nome do .proto (`get_graph_preferences`) e
  passa pela ponte com os bytes como vieram. A `Ponte` ganhou uma tabela por nome de método, só
  dos serviços `Backend*`.
- Como no Anki, há uma lista: `METODOS_TELAS` libera só o que a tela de gráficos usa
  (`i18n_resources`, `graphs`, `get_graph_preferences`, `set_graph_preferences`). Qualquer outro
  método volta com erro 500 ("método não liberado para as telas do Anki").
- O contrato JSON ganhou `{"m": "tela_anki", "metodo", "dados"}`, com os bytes em base64, para o
  PWA (que não tem servidor).

### Onde a tela roda em cada modo

| Modo | Endereço da tela | Quem atende `/_anki/` |
|---|---|---|
| App (Tauri) | `http://anki.localhost/graphs`: protocolo próprio `anki`, origem separada da interface | o protocolo, numa thread à parte, chama `tela_anki` |
| Servidor de desenvolvimento | `http://127.0.0.1:27800/graphs`: a porta do `servidor_dev`, origem separada do Vite | o `servidor_dev` |
| PWA | `/graphs`, na mesma origem (o Caddy reescreve `/graphs` e `/_app/` para `anki-web/`) | o service worker (`ui/public/sw.js`) manda o pedido à janela do Ritfer, que tem o núcleo em WebAssembly, e devolve a resposta |

- Os arquivos da tela são os do Anki 26.11 (4,4 MB em 130 arquivos), copiados para
  `ui/public/anki-web` (fora do git) por `node ui/tools/telas-anki.mjs [pasta]`. Desde 23/12/2026
  eles vêm do pacote oficial, sem compilar nada: `pip download aqt==26.11 --no-deps`, abrir o
  arquivo e passar a pasta `_aqt/data/web/sveltekit`. É assim que o GitHub monta
  (`.github/workflows/testes.yml`). Sem a pasta, o script usa o build local
  (`anki-upstream/out/sveltekit`), descrito abaixo. O Vite os leva para `ui/dist` e `ui/dist-pwa`; no app, eles
  vão embutidos no executável com o resto da interface.
- A cópia põe no `index.html` do Anki dois arquivos do Ritfer (`ui/telas-anki`):
  - `ritfer-anki.css`: as cores e a fonte do Ritfer na moldura (fundo, texto, bordas, botões,
    foco). As cores dos gráficos (as escalas do d3) continuam as do Anki. Também corrige o que
    não passava na prova de contraste no tema claro (números dos eixos com opacidade 0,5, verdes
    de "Recentes" e "Maduros") e o que estourava a largura no celular;
  - `ritfer-anki.js`: manda à interface a altura do conteúdo, para o iframe crescer com ele e a
    página rolar inteira, sem segunda barra de rolagem.
- O tema escuro vai pelo `#night` no endereço, como no Anki (`ts/lib/tslib/nightmode.ts`).
- No app e no servidor de desenvolvimento, o iframe tem `sandbox="allow-scripts allow-same-origin
  allow-modals"`: a tela não navega a janela nem abre outras. No PWA ela é da mesma origem (o
  service worker só atende a própria origem) e fica sem sandbox, que ali não isolaria nada. Os
  roteiros são código do Anki, não do usuário; o iframe do cartão continua sem scripts.
- O service worker do PWA passou a ser registrado depois de o núcleo em WebAssembly carregar
  (`ui/src/main.ts`). Registrado junto, a instalação (`cache.addAll`) disputava a rede com o
  download do wasm (25 MB), falhava com erro de rede e o service worker era descartado: sem ele,
  os gráficos não teriam quem atendesse `/_anki/`. Visto no Chromium de testes; num navegador
  comum não foi conferido.

### O que foi instalado (tamanhos medidos em 15/12)

| O quê | Onde | Tamanho |
|---|---|---|
| n2 (o executor de build que o Anki usa; o commit fixado em `tools/install-n2`), compilado com o cargo | `C:\dev\ritfer\.ferramentas\n2` (fora do git) | 0,4 MB |
| Executor de build do Anki (`runner`, `configure`) e os crates `anki_proto` e `anki_i18n`, compilados pelo próprio build | `anki-upstream\out\rust` | 1,1 GB |
| Node 22.17.0 (baixado de nodejs.org, checksum conferido pelo executor) e protoc 31.1 do Anki | `anki-upstream\out\extracted` (100 MB e 13 MB) e os arquivos baixados em `out\download` (38 MB) | 151 MB |
| Dependências JavaScript do Anki (`yarn install`, pelo `yarn.lock` do submódulo) | `anki-upstream\node_modules` | 469 MB |
| Yarn (pelo corepack do Node) | `%LOCALAPPDATA%\node\corepack` | 2,9 MB |
| Telas geradas (`yarn build` do SvelteKit) e a pasta de trabalho do SvelteKit | `anki-upstream\out\sveltekit` (4,7 MB) e `anki-upstream\ts\.svelte-kit` (7,2 MB) | 12 MB |

Tudo dentro do submódulo fica em pastas que o git dele ignora: `git status` no submódulo
continua limpo. O cache de pacotes do Yarn (474 MB em `%LOCALAPPDATA%\Yarn`), criado pela
instalação, foi apagado no fim: os pacotes já estão em `node_modules`.

### O tropeço do n2 no Windows

O primeiro build parou com o n2 em pânico ao formatar uma mensagem de erro do Windows em
português (`process_win.rs`, `from_utf8(...).unwrap()`). Com uma cópia do n2 que mostra a
mensagem, o erro real era "O sistema não pode encontrar o arquivo especificado": o
`build.ninja` gerado chama o executor como `out/rust/release/runner.exe`, e o `CreateProcessA`
do n2 não acha o programa com barra normal (com barra invertida, acha). A saída foi trocar só
essa linha no `build.ninja` gerado (em `out/`, que o configure reescreve) e rodar o n2 direto.
O código do submódulo não mudou.

### Como repetir (Git Bash)

```bash
cd /c/dev/ritfer/anki-upstream
export CARGO_BUILD_JOBS=2
cmd //c "tools\\ninja.bat sveltekit"     # compila o executor e gera out/build.ninja (o n2 falha no fim)
sed -i 's|^runner = \$builddir/rust/release/runner.exe|runner = out\\rust\\release\\runner.exe|' out/build.ninja
export PATH="$PWD/out/bin:$PWD/out/extracted/node:$PWD/node_modules/.bin:/c/dev/ritfer/.ferramentas/n2/bin:$PATH"
/c/dev/ritfer/.ferramentas/n2/bin/n2.exe -j 3 -f out/build.ninja sveltekit < /dev/null
cd .. && node ui/tools/telas-anki.mjs
```

Na segunda vez, o `tools\ninja.bat` não precisa rodar de novo: basta o n2. Com 5,9 GB de RAM,
o build rodou com `-j 3` e 2 tarefas do cargo. A compilação do executor levou 2 min 43 s e a do
configure, 2 min 51 s (tempos do cargo); o resto não foi cronometrado.

### O que foi conferido

- App (`target\release\ritfer.exe`, com uma cópia de `dados/demo` e o WebView2 dirigido pelo
  Playwright): a aba abre `http://anki.localhost/graphs` e mostra os 12 gráficos.
- PWA (Caddy na porta 8443, Chromium de testes com perfil limpo, coleção nova): o service worker
  assume a página, e a tela em `/graphs` mostra os 12 gráficos, com as chamadas atendidas pelo
  núcleo em WebAssembly. No iPhone não foi testado.
- Servidor de desenvolvimento com uma cópia de `dados/demo`: as três chamadas da tela
  (`i18nResources`, `getGraphPreferences`, `graphs`) voltam 200, e `getCard` volta 500 (fora
  da lista). Os gráficos aparecem em português, nos dois temas.
- Prova de contraste (`ui/tools/capturas.mjs ... a11y`): agora entra também o texto de dentro
  dos gráficos (250 textos por tema, incluindo os números dos eixos dos SVGs). 0 falhas nos dois
  temas; a menor razão da prova inteira ficou em 4,81:1 no claro e 5,68:1 no escuro.
- Capturas em 1366×768 e 390×844: sem rolagem lateral; no celular, os cartões cabem e a tabela
  da Retenção Verdadeira rola na horizontal.
- Clicar numa barra, no Anki do computador, abre o navegador de cartões (`bridgeCommand`). No
  Ritfer, `ritfer-anki.js` manda o pedido à interface por mensagem, e a interface abre a busca de
  cartões (Baralhos) com a mesma consulta, por exemplo `deck:current "prop:due=0"`.
- `ui/tools/varrer-erros.mjs` percorre as telas (Hoje, estudo, Ler, Baralhos, oclusão, Novo
  cartão, Relatórios com os gráficos e o clique, Ajustes, escuta) e junta erros de console, erros
  da página e pedidos que falharam. Passou sem erro nos três modos: no servidor de
  desenvolvimento (quatro vezes seguidas), no app de produção (pelo WebView2) e no PWA (com uma
  cópia da demonstração importada).
- A varredura achou e corrigiu três problemas que já existiam:
  - a CSP do app bloqueava o `fetch` do pacote de inglês (`connect-src` sem `'self'`: Ler em
    inglês e o vocabulário de Relatórios não carregavam no app), o áudio de `blob:` e `data:`
    (o gravador de fala e a prévia da voz do Google) e a imagem de `blob:` (a prévia do editor
    de oclusão);
  - o servidor de desenvolvimento atende uma conexão por vez e lia sem prazo: uma conexão aberta
    adiantado pelo navegador e nunca usada prendia o servidor, e o Hoje ficava em "Abrindo a
    coleção". Agora a leitura tem prazo de 3 s.

## O que fica para depois

- **0.5 no iPhone:** ver acima.
- **Oráculo no CI** (escopo 17.13): **pronto, falta o repositório.** `oraculo/colecao_sintetica.py` gera uma coleção sem dado pessoal: 400 notas, 800 cartões, 134 revisões vencidas. O oráculo deu IGUAIS nela com SM-2 e com FSRS (230 respostas cada), e o teste das chaves passou nas 7 conferências. O workflow está em `.github/workflows/oraculo.yml`; roda quando houver um repositório no GitHub.
- **Juntar as chaves `ritfer:*` em volta de toda sincronização** (achado do 0.4): vira requisito da camada própria na fase 1.
- **Abrir uma cópia na interface gráfica do Anki 26.11** e sincronizar o Anki do PC com o servidor local: entra quando o servidor for usado de verdade (seção 7 do escopo).

## Como repetir

```powershell
cd C:\dev\ritfer\oraculo
$env:PYTHONIOENCODING = "utf-8"
..\.venv-oraculo\Scripts\python.exe gerar_roteiro.py ..\dados\e04\sm2\oraculo --respostas 300
..\.venv-oraculo\Scripts\python.exe reproduzir.py ..\dados\e04\sm2\oraculo ..\dados\e04\sm2\python
..\.venv-oraculo\Scripts\python.exe comparar.py ..\dados\e04\sm2\oraculo\estado.json ..\dados\e04\sm2\python\estado.json
..\.venv-oraculo\Scripts\python.exe chaves_config.py ..\dados\e1
..\.venv-oraculo\Scripts\python.exe backup_restauracao.py ..\dados\e3 --midia 0
```

Lado Rust (na raiz do repositório, com o Rust no PATH):

```powershell
cargo build -p ritfer-oraculo
cd oraculo
..\.venv-oraculo\Scripts\python.exe rodar_rust.py ..\dados\e04\sm2\oraculo ..\dados\e04\sm2\rust
..\.venv-oraculo\Scripts\python.exe comparar.py ..\dados\e04\sm2\oraculo\estado.json ..\dados\e04\sm2\rust\estado.json
```

O 0.5 (no Git Bash):

```bash
cd /c/dev/ritfer/experimentos/wasm
bash tools/preparar_dependencias.sh
source ./ambiente.sh && cargo build --release
cp target/wasm32-unknown-emscripten/release/ritfer-wasm.js web/ritfer_wasm.js
cp target/wasm32-unknown-emscripten/release/ritfer_wasm.wasm web/
# em terminais separados:
cd ../../oraculo && ../.venv-oraculo/Scripts/python.exe servidor.py ../dados/e05/servidor
../.venv-oraculo/Scripts/python.exe wasm_teste.py preparar ../dados/e05
cd ../experimentos/wasm/web && ../../../.venv-oraculo/Scripts/python.exe retransmissor.py
RITFER_TESTE='C:\dev\ritfer\dados\e05\navegador' ../../../.ferramentas/caddy/caddy.exe run --config Caddyfile
# abrir http://localhost:8443/, depois: python wasm_teste.py conferir ../dados/e05
```

A cópia de partida é `dados\original\collection.anki2`, somente leitura. É uma cópia do arquivo do perfil feita em 14/12, com o mesmo SHA-256 do original.
