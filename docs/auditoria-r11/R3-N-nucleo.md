# R3-N: núcleo menor e backups fora da memória (rodada 3, 20/12/2026)

Construtor do pacote N. O dono (Alyssom) pediu e aprovou a tarefa. Só mexi nos arquivos do pacote:
- `experimentos/wasm/{Cargo.toml, src/main.rs, patches/README.md}`, mais os novos `patches/anki_i18n.Cargo.toml` e `tools/preparar_i18n.sh`;
- `crates/ritfer-core/src/dados.rs`;
- `ui/src/lib/wasm.ts`, `ui/src/telas/Dados.svelte` (a seção de backups e o CSS) e a tela de falha de `ui/src/App.svelte`;
- `docs/SYNC.md`.

Nos arquivos compartilhados, só acrescentei, cada coisa no seu bloco:
- em `lib.rs`: o campo `pasta_backups` no `Nucleo`, a linha que o inicia e os pedidos `guardadas` e `guardada_apagar`;
- em `nucleo.ts`: o bloco do pacote N no fim, a importação de `zipDaGuardadaWasm` e o `baixarBackup`, que passou a ler de forma assíncrona.

Recompilei o wasm uma vez (10 min, com o Rust dos outros pacotes como estava às 09:20) e testei num build meu em `127.0.0.1:8790`. Não fiz commit e não publiquei nada.

## 1. O que fiz

| Item | O que mudou | Onde |
|---|---|---|
| **02-M1: traduções só em pt-BR e inglês** | O build do wasm usa uma cópia do crate `anki_i18n` ao lado de uma pasta `ftl` podada: os modelos em inglês (`core` e `qt`) e só o `pt-BR`. O código do Anki vai sem mudança, porque o `gather.rs` lê `../../ftl` a partir do crate e só acha o que está lá. A cópia é feita por `tools/preparar_i18n.sh`, com o `Cargo.toml` sem a herança do workspace (`patches/anki_i18n.Cargo.toml`, com as mesmas versões e features). O `[patch."file:///C:/dev/ritfer/anki-upstream/rslib/i18n"]` a põe no lugar do original só no wasm. O `Cargo.lock` não mudou, e o app do computador continua com todas as línguas. | `experimentos/wasm/Cargo.toml`, `tools/preparar_i18n.sh`, `patches/anki_i18n.Cargo.toml`, `patches/README.md` |
| **01-C4 inteiro: backups fora da memória** | O núcleo tem `com_pasta_backups`, e o PWA grava os backups em `/backups`, uma pasta só da memória, fora do IDBFS. Depois de cada pedido que deixa um backup lá (manual, antes da completa, antes de restaurar, antes de importar), `wasm.ts` o grava no banco próprio `ritfer-backups` (store `lista` com nome, data e tamanho; store `arquivos` com o `.colpkg` como Blob, na mesma transação) e o apaga da memória, passando os bytes ao Blob sem cópia extra. A abertura não lê esse banco. `backups` e `backup_apagar` são atendidos em `wasm.ts`. Em `backup_restaurar`, o arquivo volta a `/backups` só durante a restauração. A poda (5 mais novos, até 256 MB, com o mais novo e a origem da restauração protegidos) agora roda no banco. | `dados.rs`, `lib.rs` (campo), `main.rs`, `wasm.ts` (bloco "backups fora da memória") |
| **Migração dos backups que já existem** | Antes de o núcleo carregar, `migrarBackupsAntigos` lê as chaves `/dados/app/backups/*` direto do IndexedDB `/dados`, uma por vez: grava no banco novo e só depois apaga do antigo. Os backups não passam pela memória do núcleo. Quando não sobra nenhum, uma marca em `localStorage` evita reabrir o `/dados` nas próximas aberturas. Se um não couber, fica onde estava: o IDBFS o carrega, ele aparece na lista e pode ser baixado e restaurado, e `recolherBackups` tenta de novo (uma vez por sessão, para não copiar 20 MB a cada pedido). | `wasm.ts` |
| **Backup que não coube** | Se a gravação no banco falhar, o backup fica na memória e aparece na lista; "Criar backup agora" mostra o aviso. Se o banco nem abrir, a lista mostra os backups que estão na memória em vez de "Nenhum backup". | `wasm.ts` |
| **Baixar um backup em dois toques** | A leitura agora é assíncrona, e o iPhone só abre a folha de compartilhar dentro de um toque. Por isso "Baixar" lê ("Lendo…") e "Salvar o arquivo" entrega, como no Levar para o Anki. `nucleo.lerBackup(nome)` é novo. | `Dados.svelte`, `nucleo.ts` |
| **Limpeza do `collection.anki2.nao-abriu-*`** | Novos pedidos `guardadas` (cada coleção guardada de lado, com carimbo, data, bytes e arquivos) e `guardada_apagar {carimbo}` (só apaga nomes com `.nao-abriu-`, com o carimbo validado). Em Ajustes, Dados e backups: "Coleção que não abriu", com a data até os segundos, o tamanho, "Baixar" (no PWA, um `.zip` montado dentro do toque) e "Apagar", que pede confirmação ("Apagar mesmo", o que sai e "Não dá para desfazer"). Também em `guardar_de_lado`: duas falhas no mesmo segundo ganham `-2` em vez de a segunda renomear por cima da primeira. | `dados.rs`, `lib.rs`, `nucleo.ts`, `wasm.ts`, `Dados.svelte` |
| **Tela de falha com motivo e segundos** | A lista diz "Do mais novo para o mais antigo". Cada backup mostra a hora com segundos, o motivo ("Criado por você", "Antes da sincronização completa", "Antes de restaurar", "Antes de importar") e a marca "mais recente" no primeiro. O motivo vem de `motivoDoBackup`, agora em `nucleo.ts`, que Ajustes também usa e que passou a conhecer o "antes-de-importar" do pacote I. | `App.svelte`, `nucleo.ts` |
| **Os `.primario` de Ajustes (pendência do R2)** | O `button:not(.botao)` apagava o fundo dos botões primários, e o texto claro sumia no fundo claro. Virou `button.primario`. | `Dados.svelte` |
| Miúdos | `registrarServiceWorker` não quebra quando o registro volta vazio. `mb()` mostra "menos de 0,1 MB" em vez de "0,0 MB". | `wasm.ts`, `Dados.svelte` |
| **docs/SYNC.md** | A seção "Backups" descreve o PWA fora da memória, o banco próprio, o limite, a migração, o backup que não coube, a coleção guardada de lado e a tela de falha. A tabela de testes ganhou os testes novos. | `docs/SYNC.md` |

## 2. Como testei

### Tamanho do wasm

Medi com `zlib` do Node: brotli com qualidade 11 e janela 24, e gzip 9.

| | antes (`ritfer_wasm.1617fa6ff617`) | depois (`ritfer_wasm.72b6017386c4`) |
|---|---|---|
| cru | 25.888.358 bytes (25,89 MB) | **10.255.798 bytes (10,26 MB)** |
| brotli 11 | 4,06 MB | **2,85 MB** |
| gzip 9 | 8,30 MB | **4,06 MB** |
| seção `data` | 18,38 MB | 2,69 MB |
| seção `code` | 7,48 MB | 7,54 MB (já com o Rust novo de P e I) |

O `.wasm` antigo estava a 0,3 MB do limite de 25 MiB por arquivo do Cloudflare.

### Abertura e memória com 5 backups

O teste usa a coleção de teste mais 4 arquivos de mídia de 5 MB (ruído aleatório) e 5 backups criados por "Criar backup agora", cada um com 20,2 MB. Os números vêm do mesmo perfil, servido na porta 8790 primeiro com o build publicado (cópia de `ui/dist-pwa`) e depois com o meu:
- "arquivos na memória": soma de tudo o que está no sistema de arquivos da página;
- "privada": memória do processo da página no Windows, com os workers;
- "núcleo pronto": tempo até a leitura do IndexedDB e o carregamento do núcleo.

| | antes | depois |
|---|---|---|
| arquivos na memória | **121,8 MB** (106,1 MB de backups) | **20,6 MB** (só a coleção e a mídia) |
| privada do processo da página | 328–371 MB (3 aberturas) | 213–232 MB (3 aberturas) |
| núcleo pronto | 991–2.419 ms | 578–668 ms |

A queda de memória soma os backups (−101 MB) e o wasm menor. O tempo varia muito nesta máquina, que tinha outras compilações rodando: numa rodada intermediária, o depois foi de 540 a 3.976 ms. Tomo o tempo só como indício.

### Migração de um perfil antigo

O perfil tinha os 5 backups no IDBFS, gravados pelo build publicado. Abri o mesmo perfil no build novo:
- o console registrou "5 backup(s) mudaram para o banco próprio";
- o IndexedDB `/dados` ficou sem nenhuma chave de backup (de 127,8 MB para 21,7 MB);
- o banco `ritfer-backups` ficou com os 5, com os mesmos tamanhos (21.221.994 bytes cada);
- Ajustes mostra "5 backups ocupam 101,2 MB" (captura `R3-N-migracao.png`).

Com falha simulada no banco novo (`QuotaExceededError` ao abrir), nenhum backup se perdeu:
- os 5 continuaram no IDBFS e apareceram na lista, vindos da memória;
- houve uma só tentativa de recolher;
- na abertura seguinte, sem a falha, os 5 mudaram de lugar.

### Fluxos no build novo (perfil migrado)

Todos passaram:
- **Baixar:** em dois toques, o arquivo `ritfer-…-121652-manual.colpkg` chegou com 21.221.994 bytes.
- **Restaurar o mais antigo:** a restauração funcionou e entrou "Antes de restaurar". O banco ficou com 6, porque a origem é protegida, e `/backups` ficou vazio.
- **Criar backup:** a poda voltou a 5.
- **Apagar:** com "Apagar mesmo", ficaram 4, com o aviso "Backup apagado (20,2 MB liberados)".
- **Tela de falha:** com lixo no `collection.anki2`, "Restaurar um backup" lista os 4 com hora, segundos, motivo e "mais recente" (captura `R3-N-falha-lista.png`). Restaurar abre o Hoje.
- **Coleção guardada de lado:** Ajustes mostra "Coleção que não abriu", 09:48:22 (captura `R3-N-guardada.png`).
  - "Baixar" entregou o `.zip`.
  - "Apagar" pediu confirmação e apagou.
  - Depois de recarregar, o IndexedDB só tem `collection.anki2` e `-wal`.
- **Perfil novo no build novo:** 5 backups criados foram direto para o banco, e nenhum ficou no IDBFS.

### Regressão, checagens e testes

- `node tools/regressao.mjs http://127.0.0.1:8790 http://127.0.0.1:5173`: na 1ª rodada deu 24 de 25. O C3 falhou: o teste simula a falha na primeira abertura do IndexedDB `/dados`, e essa abertura passou a ser a da migração, que engolia a falha. Com a marca da migração, a migração não reabre o `/dados`. Depois disso, `RITFER_SO=dados` deu **7 de 7**; os 18 itens da interface já tinham passado na 1ª rodada.
- `npx svelte-check --threshold warning`: 0 erros e 0 avisos.
- `cargo test -p ritfer-core --lib dados::` deu 2 de 2 (testes novos: carimbo↔data e nomes guardados de lado). `--test rodada2` deu 11 de 11.
  - Rodei os dois com a máquina livre de outras compilações.
  - Os dois recompilaram o `anki` em modo debug (~1,5 min cada).

## 3. O que ficou de fora

- **02-B5 (pool de pthreads):** a tarefa não pedia, e medir quantas threads a sincronização usa exige um servidor de sincronização, que não há aqui. Com `PTHREAD_POOL_SIZE_STRICT`, um pool pequeno demais falharia na sincronização sem teste que pegue. Não mexi.
- **"Baixar os dados deste aparelho" (tela de falha):** o `.zip` não leva mais os backups, porque eles saíram do IDBFS. Cada backup continua restaurável pela lista da mesma tela, que não tem "Baixar" por backup. Ficou assim para não montar um `.zip` de centenas de MB na memória de um app que já está em falha.
- **Testes no Safari e no iPhone:** nada foi testado lá. Ficam para conferir:
  - Blob no IndexedDB;
  - a folha de compartilhar nos dois toques do "Baixar";
  - a memória real com uma coleção com mídia.
- **O build de produção:** a sessão principal deve recompilar o wasm com o Rust final de todos os pacotes. A pasta `experimentos/wasm/dependencias/anki` já está preparada nesta máquina.

## 4. Pedidos a outros pacotes

Nenhum obrigatório. Ao pacote I (`Importar.svelte`): o backup "antes de importar" já entra no banco próprio sozinho, porque `wasm.ts` recolhe depois de qualquer pedido. Não precisa mudar nada.

## 5. Riscos que a revisão deve olhar

- **O `[patch]` tem caminho absoluto** (`file:///C:/dev/ritfer/...`). Se o repositório mudar de pasta, o Cargo avisa "patch não usado" e o wasm volta a levar as ~70 línguas, sem erro. Num clone novo, rode `bash tools/preparar_i18n.sh` antes do build (`dependencias/` está no `.gitignore`, como os outros patches).
- **Migração antes do núcleo:** é o único código que abre o `/dados` fora do IDBFS para escrever. Ela só apaga uma chave depois de a transação do banco novo terminar, e falhas param o item, sem abortar a abertura. Vale ler `migrarBackupsAntigos` com cuidado.
- **Pico de memória ao criar um backup:** o arquivo fica em `/backups` e o Blob é criado por um instante (2× o tamanho do backup), como antes no export. Ao restaurar, o backup volta inteiro para a memória, como já era.
- **`pedirWasm` intercepta `backups`, `backup_apagar` e `backup_restaurar`.** Quem chamar o núcleo por fora (os testes com `window.__pedir`) não passa por isso. Um backup criado assim fica em `/backups` até o próximo pedido feito pelo app.
- **A marca `ritfer:backups-fora-do-idbfs` no `localStorage`:** se ela ficar e uma versão antiga do app gravar backups de novo no IDBFS, eles são carregados uma vez e levados para o banco por `recolherBackups` logo depois da abertura. Nenhum se perde, mas essa abertura paga a memória.
