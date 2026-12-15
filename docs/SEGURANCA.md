# Segurança

A seção 8 e o item 17.5 do escopo, detalhados com o que já está no código. Estado em 14/12/2026.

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
- **Servidor de desenvolvimento**: a mesma regra. Ele ouve só em 127.0.0.1.

### O contrato

- `config_ler` e `config_gravar` só aceitam chaves `ritfer:*`.
- Não há pedido que aceite caminho além de `abrir`, que só as cascas chamam ao iniciar. *Na fase 1, `abrir` sai do contrato exposto à interface.*
- Erros viram `{"erro": …}`; um pedido malformado não derruba o núcleo.

### A janela do Tauri

- A CSP da janela (`casca/tauri/tauri.conf.json`): scripts só do próprio app; imagem e áudio só da própria origem e do protocolo de mídia; nada de rede externa.
- As permissões (`capabilities/padrao.json`): só o núcleo do Tauri e o comando `ritfer`.

### O navegador (plano A)

- O Caddy manda `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: require-corp` (exigidos pelas threads), mais `X-Content-Type-Options: nosniff`.
- O retransmissor WebSocket → TCP só conecta ao servidor de sincronização local; não é um proxy aberto.

### Servidor de sincronização (testes)

Nos experimentos, o servidor ouve só em 127.0.0.1, com usuário e senha de teste.

## Chave da API de voz do Google (15/12/2026)

A geração de áudio com a voz do Google (docs/voz-google.md) usa uma chave da API do Google Cloud que o próprio usuário digita em Dados. O que o app faz com ela:

- Guarda só neste aparelho (localStorage da janela do app), fora da coleção: não vai para o AnkiWeb nem para backups do Anki.
- No app Windows, a chamada ao Google sai do lado Rust (`tts_google`, em `casca/tauri/src/main.rs`), porque a política de conteúdo da janela só deixa a interface falar com o núcleo. A chave vai no cabeçalho `X-Goog-Api-Key`, nunca na URL; só duas rotas passam (lista de vozes e síntese). O endereço falso de teste (`RITFER_TTS_URL`) só vale em compilação de desenvolvimento e só para 127.0.0.1.
- A mensagem de erro mostrada é a do Google, que não repete a chave.

O que fica com o usuário: restringir a chave, no console do Google Cloud, só à API Text-to-Speech, e não usá-la em outros programas (o contador do app só vê o que o app gera).

## O que falta

| Item | Quando |
|---|---|
| Caddy com HTTPS, sync ouvindo só em `localhost`, `PASSWORDS_HASHED`, SSH só por chave | Ao montar a VPS (escopo 3.3) |
| Backup cifrado fora do servidor, com a chave no gerenciador de senhas e uma cópia offline | Fase 1 |
| Origem de mídia separada da origem do app, no PWA | Fase 1 |
| Telas do Anki em iframe: lista de métodos permitidos e bloqueio dos que aceitam caminho (a lista do Cardly está no inventário, C3) | Fase 0.7 |
| Baralhos hostis no CI (HTML, JS, LaTeX e caminhos maliciosos; os pacotes quebrados do Loci) | Quando houver CI |
| MathJax dentro do iframe isolado | Fase 1 |
| Política de dados (LGPD), se o servidor abrir para outras pessoas | Só se abrir |

O que o HTTPS não cobre: ele protege o trânsito, não o disco do servidor. O app não promete criptografia de ponta a ponta.
