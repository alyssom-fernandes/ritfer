# Rodada 2: verificação final (20/12/2026)

Commits b6feda6 (onda 1) e a1b0788 (onda 2) sobre d5a281b. Revisei o diff nos arquivos de risco (dados.rs, sync.rs, lib.rs, main.rs do wasm, wasm.ts, sw.js, publicar-pwa.mjs, App.svelte, Estudo.svelte, PalcoCartao.svelte, cartao.ts, tokens.css, Dados.svelte). Testei no build 8788 (núcleo `ritfer_wasm.1617fa6ff617`), com perfil próprio e uma cópia da coleção de teste em que só 3 revisões ficaram ativas, para chegar ao fim da sessão. A atualização entre versões foi testada com duas cópias do build numa porta minha (8795). Não rodei cargo nem svelte-check.

**Veredito: publicável.** Não achei nada que bloqueie. Os seis fluxos pedidos funcionaram de ponta a ponta. Ficam quatro pontos importantes para corrigir logo, nenhum com perda de dados confirmada.

## Bloqueia a publicação

Nada.

## Importante, mas não bloqueia

1. **A versão nova pode entrar no meio de uma sincronização.**
   - **Onde:** `ui/src/App.svelte:122` (`aoEsconder`) e `:484` (botão "Atualizar"); `ui/src/lib/wasm.ts` (`aplicarVersaoNova`).
   - **Cenário:** o dono abre o app no Hoje e a sincronização automática começa 4 s depois. Se ele sai do app (ou toca em "Atualizar") enquanto ela roda, `aplicarVersaoNova` grava, ativa o service worker novo e recarrega a página. A conversa com o AnkiWeb é cortada no meio. O rslib costuma tolerar isso (a próxima sincronização refaz), mas pode acabar pedindo uma sincronização completa.
   - **Correção:** em `aoEsconder`, acrescentar `&& !sincronizando`. No botão, desabilitar ou adiar enquanto `sincronizando`. Ou, em `aplicarVersaoNova`, esperar a fila do núcleo esvaziar.
   - **Confiança:** lida no código, não reproduzida (não há servidor de teste).
2. **01-C4 só foi mitigado.**
   - **Onde:** `experimentos/wasm/src/main.rs:64` e `crates/ritfer-core/src/dados.rs:116`.
   - **O que mudou:** os backups com mídia continuam no IDBFS e vão inteiros para a memória a cada abertura. Agora são no máximo 5 e 256 MB somados.
   - **O que falta:** o mais novo fica sempre, mesmo que passe do teto. Com uma coleção de 300 MB, ficam 1 ou 2 backups, mais a coleção e a mídia na RAM do iPhone.
   - **Correção (rodada 3):** guardar os backups fora do IDBFS (um store próprio, como Blob) e não carregá-los na abertura. O R2-A já registrou isso.
3. **A coleção "que não abriu" fica no aparelho para sempre.**
   - **Onde:** `dados.rs:281` (`guardar_de_lado`).
   - **Cenário:** depois da restauração pela tela de falha, `/dados/colecao/collection.anki2.nao-abriu-<carimbo>` fica no IndexedDB e vai para a memória a cada abertura. Nenhuma tela mostra esse arquivo nem deixa apagá-lo. A cada nova falha, outro se acumula.
   - **Correção:** em Ajustes > Dados, listar "Coleção guardada de lado (data, tamanho)" com Baixar e Apagar. Também dá para levá-la para a pasta de backups.
   - **Confiança:** confirmado por teste (o arquivo ficou lá depois de recarregar).
4. **Os backups da tela de falha não se distinguem.**
   - **Onde:** `App.svelte`, a lista `.backups-falha`.
   - **Cenário:** só aparecem o dia e a hora até o minuto, sem o motivo ("manual", "antes de restaurar", "antes da completa"). Vários backups do mesmo minuto ficam iguais (captura `R2-verif-falha-lista.png`). Quem está numa falha não sabe qual escolher. A ordem (do mais novo para o mais antigo) não está dita.
   - **Correção:** mostrar o motivo, como em Dados, e marcar o primeiro como "mais recente".

## Testes no PWA (8788 e 8795)

| Fluxo | Resultado |
|---|---|
| "Salvando…/Salvo" no fim da sessão (plano, 2 respostas) | A linha passou de "Salvando…" para "Salvo no aparelho." em ~17 ms. Depois de recarregar, a resposta estava gravada: o revlog passou de 4.975 para 4.976, conferido no SQLite tirado do aparelho. Captura `R2-verif-fim-sessao.png`. |
| Limite de 5 backups | Com 5 backups, mais 7 "Criar backup agora": ficaram os 5 mais novos. A tela diz "5 backups ocupam 1,2 MB". Captura `R2-verif-backups-5.png`. |
| "Levar para o Anki" | Baixou `ritfer-…-anki.colpkg` sem criar backup (5 antes e 5 depois) e sem deixar nada em `/tmp`. Dentro do arquivo: `collection.anki21b` com 4.976 revisões e 806 cartões, igual ao aparelho. |
| Apagar um backup | Com confirmação "Apagar mesmo", ficaram 4 de 5, com o aviso "Backup apagado (0,2 MB liberados)". Depois de recarregar, continuavam 4. |
| Restaurar pela tela de falha | Escrevi lixo no `collection.anki2` e recarreguei. Apareceu "A coleção deste aparelho não abriu.", com "Restaurar um backup" e "Baixar os dados". Restaurei: a página recarregou, abriu no Hoje e a coleção ficou aberta, com 4.976 revisões. A ruim ficou como `collection.anki2.nao-abriu-…`. Depois de outra recarga, tudo continuava lá. Capturas `R2-verif-falha.png`, `R2-verif-falha-lista.png` e `R2-verif-depois-restaurar.png`. |
| Atualização v1 → v2 (porta 8795) | O service worker da v1 instalou e o app abriu offline. Com a v2 no servidor, `reg.update()` baixou a versão nova, que ficou esperando: a página continuou na v1, com "Versão nova pronta. Atualizar". Depois de tocar, a página recarregou na v2, só o cache da v2 sobrou e o aviso sumiu. O núcleo veio pelo nome com resumo. Captura `R2-verif-versao-nova.png`. |

## P0 e P1 do 09

| Id | Situação | Base |
|---|---|---|
| 01-C4 backups na RAM, sem apagar | **Parcial** | Agora dá para apagar, o limite é 5 e 256 MB, e "Levar para o Anki" não cria backup (testados). Os backups continuam na memória a cada abertura (item 2 acima). |
| 01-A1 restaurar o mais antigo apaga-o | Resolvido | `criar_backup_protegendo` protege a origem. Teste `restaurar_o_mais_antigo_com_30_backups` em `tests/rodada2.rs`. |
| 03-1 `%` no nome da imagem | Resolvido | `decod()` em `cartao.ts` cai no nome cru. Além disso, o `svelte:boundary` em `Estudo.svelte` mostra "Este cartão não abriu", com Editar e Adiar. Visto só no código e no teste da regressão. |
| 01-A2 núcleo abortado trava a interface | Resolvido na parte de JS | `onAbort` → `pararNucleo` rejeita as pendentes e mostra a faixa "Recarregar". Cancelar e progresso ficam para o P2. |
| 02-A1 interface nova com núcleo velho | Resolvido | O nome do núcleo leva o resumo, vem no `<meta>` e o service worker o precacheia (testado). |
| 02-A2 rede primeiro trava a abertura | Resolvido | A casca e os assets vêm do cache. Testado offline. |
| 02-M3 Praticar e Trilha em branco | Resolvido | `guardavel` não guarda HTML como JS; `{:catch}` e `vite:preloadError` recarregam. Não forcei o erro. |
| 03-2 suspenso não volta | Resolvido | O pedido `reativar` (teste em rodada2.rs) e "Reativar" em Baralhos. |
| 03-3 sessão de baralho acaba com aprendizado | Resolvido | A cota só vale no plano; no baralho, a sessão vai até a fila esvaziar (`Estudo.svelte`, `metaFeita` e `alvo`). |
| 03-4 sem desfazer no fim | Resolvido | O botão "Desfazer a última resposta" aparece na tela de fim (visto no teste). |
| 04-1 gravações da prática não salvas | Resolvido no código | `armazem.ts`. Não testei no iPhone. |
| 04-2 revisor com falsos erros | Resolvido | `regras.ts` e `regras.teste.mjs` (na regressão 25/25). |
| 06-1 dica e links trocam o cartão | Resolvido no código | O clique é tratado em `PalcoCartao.svelte`, mais `base-uri 'none'` e `form-action 'none'`. Não testei no Safari. |
| 07-1 Praticar com 5,6 telas | Resolvido, segundo o R2-E | Praticar e Relatórios ficaram em até 2 telas. A Trilha continua com 2,85. Não remedi. |
| 07-3 alvos < 44 px | Resolvido | Regras em `tokens.css` com `(pointer: coarse)`, `::after` no `Dica` e `.acao-topo` com 44 px. Só leitura; a captura de 390 px está coerente. |
| 09-N1 tela de falha sem saída | Resolvido | Testado de ponta a ponta (acima). |

Contagem: 2 P0 resolvidos e 1 parcial; 13 P1 resolvidos (dos quais 04-1 e 06-1 só no código e 07-1 pelo relatório do construtor).

## Pendências para a rodada 3

- Os itens 1 a 4 de "Importante".
- **01-C4 por inteiro:** backups fora do IDBFS, sem carregar na abertura.
- **No iPhone de verdade, depois de publicar:**
  - "Salvo no aparelho." e a espera do Voltar;
  - o toque para revelar;
  - link e `{{hint}}` no cartão;
  - número no ícone e pedido de permissão;
  - "Atualizar" e a troca ao sair do app;
  - o `.mobile` no CSS do modelo.
- **A primeira atualização a partir da versão que está no ar** (service worker antigo, com rede primeiro). Não testei: precisaria do build antigo. Pela leitura, a página nova chega pela rede, registra o service worker novo, e "Atualizar" aparece só depois da primeira abertura com a interface nova.
- **O `@import` do CSS do modelo via `blob:`** com o tipo `text/css`: o código foi corrigido em `wasm.ts` (`tipoDe`), mas não testei.
- **Pedidos já registrados pelos construtores:**
  - os atalhos `!` e `=` e a bandeira atual na `fila`;
  - o progresso da mídia;
  - a Trilha em 2 telas;
  - imagens remotas opcionais;
  - os `.primario` de Dados.
- **"Enviar" na completa** não junta as chaves do servidor (documentado em SYNC.md).

## O que não consegui verificar

- A sincronização (normal, completa e mídia) e o endereço novo do AnkiWeb: não há servidor de teste. As junções de `sync.rs` estão cobertas só pelos testes de unidade.
- O Safari e o iPhone (tudo foi no Chromium headless).
- A casca Tauri.
