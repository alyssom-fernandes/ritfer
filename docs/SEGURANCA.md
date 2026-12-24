# Segurança

A seção 8 e o item 17.5 do escopo, detalhados com o que já está no código. Estado em 20/12/2026 (revisto na rodada 2 da auditoria r11; ver `docs/auditoria-r11/05-seguranca-e-privacidade.md`).

## Ameaças que importam

1. **O cartão é código de terceiros.** Um baralho compartilhado traz HTML, CSS e às vezes JavaScript. Já houve CVEs desse tipo no Anki (lista no escopo, 17.5): LaTeX na 24.04, acesso à API interna por baralho compartilhado até a 25.02, servidor HTTP local antes da 25.09.3. A tag 26.11 vem depois de todas essas correções.
2. **Caminhos de arquivo.** Um pedido que aceite caminho pode ler ou gravar fora da coleção.
3. **O servidor.** A sincronização trafega a coleção inteira, e o servidor guarda tudo em disco.
4. **O estado do app.** A interface não pode mexer na configuração do Anki por engano.

## O que já está feito

### O cartão (iframe isolado)

`ui/src/lib/cartao.ts` e `ui/src/lib/PalcoCartao.svelte`:

- o cartão vai num `iframe` com `sandbox="allow-same-origin"`, **sem `allow-scripts`**: nenhum script do cartão roda, nem em `onclick`. O `allow-same-origin` só deixa o app medir a altura;
- a CSP dentro do cartão: `default-src 'none'`; estilos inline permitidos; imagem, áudio e fonte só da origem de mídia;
- o áudio sai do cartão: as marcas `[sound:…]` viram uma lista que o app toca, fora do iframe;
- o cartão não recebe nenhuma ponte, nenhum `postMessage` e nenhum token (17.10).

**Custo:** modelos que dependem de JavaScript aparecem sem o efeito (ver [COMPATIBILIDADE.md](COMPATIBILIDADE.md)).

### A mídia

- **Tauri** (`casca/tauri/src/main.rs`): o protocolo `midia` só entrega **um nome de arquivo**. Ele recusa `/`, `\` e `..`, e confere, depois de resolver o caminho, que o arquivo está dentro da pasta de mídia (17.5c).
- **Acervo no Tauri** (mesmo arquivo): o protocolo `acervo` só entrega o que está em `pacotes` e `baralhos`. Recusa `..`, `\`, `:` e nome que comece com ponto, antes e depois de decodificar o endereço; o teste `acervo_so_entrega_o_que_e_dele` tenta sair da pasta de nove jeitos.
- **Servidor de desenvolvimento**: a mesma regra. Ele ouve só em 127.0.0.1.
- **PWA** (`ui/src/lib/wasm.ts`, `urlMidiaWasm`): a mídia sai do sistema de arquivos da página como URL `blob:`. O nome também tem de ser um nome só: com `/`, `\`, `.` ou `..`, nada é lido (antes, `..%2F..%2Fapp%2Fsincronizacao.json` num cartão lia a chave da sincronização para a memória). As URLs ficam num cache com limite e são liberadas; um arquivo trocado com o mesmo nome ganha URL nova. A origem da mídia no PWA é a do app mais `blob:`.

### O contrato

- `config_ler` e `config_gravar` só aceitam chaves `ritfer:*`.
- Não há pedido que aceite caminho além de `abrir`, que só as cascas chamam ao iniciar. *Na fase 1, `abrir` sai do contrato exposto à interface.*
- Erros viram `{"erro": …}`; um pedido malformado não derruba o núcleo.

### A janela do Tauri

- A CSP da janela (`casca/tauri/tauri.conf.json`): scripts só do próprio app; imagem e áudio só da própria origem e do protocolo de mídia; dados só do próprio app e do protocolo do acervo; nada de rede externa. O Tauri põe sozinho um código (nonce) na regra de scripts, o que fica; na de estilos isso fica desligado (`dangerousDisableAssetCspModification: ["style-src"]`), porque o código anula o `'unsafe-inline'` da própria regra e o cartão, que é um quadro com estilo dentro, saía sem desenho nenhum.
- Os comandos expostos à janela são 7: `ritfer` (o núcleo), `importar_colecao`, `criar_colecao`, `tts_google`, `ia_groq`, `avisar` e `abrir_link` (`main.rs`, `generate_handler!`). Os plugins dialog e notification são usados só pelo lado Rust. A capacidade (`capabilities/padrao.json`) continua só `core:default`: nenhum plugin fica exposto ao JavaScript.

### O PWA publicado (Cloudflare)

- Os cabeçalhos vêm do `casca/cloudflare/pages/_headers` (copiado por `ui/tools/publicar-pwa.mjs`): `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: require-corp` (exigidos pelas threads do núcleo), `Cross-Origin-Resource-Policy: same-origin`, `X-Content-Type-Options: nosniff` e `Referrer-Policy: no-referrer`. Os arquivos com resumo no nome (`/assets/*`, `/anki-web/_app/immutable/*`, o núcleo) são imutáveis no cache; `/`, `/index.html` e `/sw.js` sempre revalidam.
- O service worker (`ui/public/sw.js`) só guarda respostas da própria origem, e nunca guarda HTML no lugar de outro tipo de arquivo (o Cloudflare devolve o `index.html` para um arquivo que não existe). A versão instalada serve a casca e o núcleo do cache, sempre da mesma publicação; uma versão nova só entra quando a interface pede ou quando o app é fechado.
- As telas do Anki (gráficos, opções do baralho) chamam `/_anki/<método>`; o service worker leva o pedido à janela do app, e o núcleo só atende a lista de métodos permitidos (`METODOS_TELAS`, `crates/ritfer-core/src/telas_anki.rs`).
- O retransmissor WebSocket → TCP (`casca/cloudflare/retransmissor/worker.js`) não é um proxy aberto: confere a origem (`Origin` na lista `ORIGENS`) e só conecta a `(sync\d*.)?ankiweb.net:443`, conferindo o destino no começo da conexão TLS (SNI). A conexão é cifrada de ponta a ponta entre o núcleo e o AnkiWeb: o retransmissor não vê a senha nem a coleção.
- **Falta:** CSP, `frame-ancestors` e `Permissions-Policy` no site (05-3). Ficam para quando der para testar no iPhone: uma regra errada deixa o app em branco.
- O lembrete da noite por push (`casca/cloudflare/lembrete/worker.js`, 21/12/2026) é um Worker à parte, que só recebe dados de quem liga o lembrete. Guarda por aparelho o endereço de push (aceita só os serviços de push da Apple, do Google, da Mozilla e da Microsoft, para não virar um disparador de pedidos a qualquer endereço), a hora, o fuso, a hora da virada do dia e as datas do último estudo e do último aviso; nada de cartões, nome ou conta. Confere a origem (`ORIGENS`), cada registro some sozinho depois de 60 dias sem notícia, o teste de envio tem intervalo mínimo de um minuto, e o push vai sem conteúdo, assinado com VAPID (a chave privada fica só no segredo do Worker, `VAPID_PRIVADA`). O número do lembrete vai na coleção (`ritfer:lembrete`) para outro aparelho avisar que houve estudo; quem tiver esse número (só os aparelhos com a coleção) consegue dizer ao servidor que houve estudo, trocar a hora ou o aparelho que recebe, desligar o lembrete ou pedir um aviso de teste. Testes sem rede: `node casca/cloudflare/lembrete/testar.mjs`.

### O servidor de desenvolvimento

`crates/ritfer-core/examples/servidor_dev.rs` ouve só em 127.0.0.1 e só atende quem é desta máquina: o `Host` tem de ser 127.0.0.1 ou localhost, um `Origin`, se vier, tem de ser um desses, e os POST têm de vir como `application/json` (sem isso, uma página qualquer aberta no navegador mandaria pedidos, ou leria as respostas por DNS rebinding). Ele não faz parte do app publicado.

### Servidor de sincronização (testes)

Nos experimentos, o servidor ouve só em 127.0.0.1, com usuário e senha de teste.

## Chave da API de voz do Google (15/12/2026)

A geração de áudio com a voz do Google (docs/voz-google.md) usa uma chave da API do Google Cloud que o próprio usuário digita em Dados. O que o app faz com ela:

- Guarda só neste aparelho (localStorage da janela do app), fora da coleção: não vai para o AnkiWeb nem para backups do Anki.
- No app Windows, a chamada ao Google sai do lado Rust (`tts_google`, em `casca/tauri/src/main.rs`), porque a política de conteúdo da janela só deixa a interface falar com o núcleo. A chave vai no cabeçalho `X-Goog-Api-Key`, nunca na URL; só duas rotas passam (lista de vozes e síntese). O endereço falso de teste (`RITFER_TTS_URL`) só vale em compilação de desenvolvimento e só para 127.0.0.1.
- A mensagem de erro mostrada é a do Google, que não repete a chave.

O que fica com o usuário: restringir a chave, no console do Google Cloud, só à API Text-to-Speech, e não usá-la em outros programas (o contador do app só vê o que o app gera).

## Chave da Groq (IA) e voz do Google no PWA

- A chave da Groq (`ui/src/lib/idioma/ia.ts`) segue a mesma regra da chave do Google: o usuário digita, ela fica só neste aparelho (localStorage), fora da coleção e dos backups. No app Windows, a chamada sai do lado Rust (`ia_groq`); no PWA, sai direto do navegador para `api.groq.com`, com a chave no cabeçalho.
- No PWA, a voz do Google também sai direto do navegador (`ui/src/lib/vozGoogle.ts`) para `texttospeech.googleapis.com`, com a chave no cabeçalho `X-Goog-Api-Key`.
- O que vai para fora, nos dois casos: o texto enviado (a frase, a pergunta) e a chave. Nada da coleção além disso.

## O que falta

| Item | Quando |
|---|---|
| Caddy com HTTPS, sync ouvindo só em `localhost`, `PASSWORDS_HASHED`, SSH só por chave | Ao montar a VPS (escopo 3.3) |
| Backup cifrado fora do servidor, com a chave no gerenciador de senhas e uma cópia offline | Fase 1 |
| Origem de mídia separada da origem do app, no PWA | Fase 1 |
| Baralhos hostis no CI (HTML, JS, LaTeX e caminhos maliciosos; os pacotes quebrados do Loci) | Quando houver CI |
| MathJax dentro do iframe isolado | Fase 1 |
| CSP, `frame-ancestors` e `Permissions-Policy` no site publicado (05-3) | Com o iPhone na mão para testar |
| Retransmissor com limite de duração e de volume por conexão (05-7) | Quando houver uso por outras pessoas |
| Política de dados (LGPD), se o servidor abrir para outras pessoas | Só se abrir |

O que o HTTPS não cobre: ele protege o trânsito, não o disco do servidor. O app não promete criptografia de ponta a ponta.
