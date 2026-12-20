# R3-F: fala, "O que a máquina entendeu" (rodada 3, 20/12/2026)

## 1. O que fiz

Trilha de produto, item 4 (08, capacidade 16 e recomendação 2).

| O quê | Arquivos |
|---|---|
| Envio da gravação ao Whisper da Groq: `POST https://api.groq.com/openai/v1/audio/transcriptions`, multipart com `file`, `model=whisper-large-v3-turbo`, `language=en`, `response_format=json` e `temperature=0`. O formato foi conferido na documentação pública (console.groq.com/docs/speech-to-text e /docs/errors). Usa a chave que já existe (`lerChaveIa`, `temChaveIa` de `idioma/ia.ts`, só importados). A frase esperada **não** vai junto: como `prompt`, ela puxaria a transcrição para o "certo". A extensão do arquivo segue o tipo do gravador: webm no Chrome, mp4 no Safari. | novo `ui/src/lib/pratica/entendeu.ts` |
| Erros em português: sem chave; áudio vazio (menos de 1.000 bytes, nem sai do aparelho); sem rede ou prazo de 30 s esgotado ("Sem conexão com a Groq"); 401 e 403 (chave recusada); 429 (limite de uso); 413 (gravação grande demais); 400 e 422 (não conseguiu ler o áudio); 5xx (fora do ar); JSON fora do formato; texto vazio ("A máquina não ouviu fala nesta gravação"). Há o botão "Tentar de novo". | `entendeu.ts`, `Entendeu.svelte` |
| O componente: a frase esperada como foi escrita, com sublinhado ondulado nas palavras que a máquina não reconheceu (o `title` diz o que ela ouviu). Embaixo, "A máquina entendeu", com o texto. Não há nota nem contagem: a legenda diz "Não é nota: ouça a sua gravação nesse ponto". O alinhamento usa o `comparar.ts` do ditado, em que a troca por homófono ("grafia") conta como entendida. As operações voltam da frase normalizada para as palavras originais, com a caixa e as contrações como estavam. Gravações seguidas: só vale a resposta da última. | novo `ui/src/lib/pratica/Entendeu.svelte` |
| Aviso na primeira vez: "Ver o que a máquina entendeu?", dizendo que a gravação sai do aparelho e vai para a Groq, com "Enviar" e "Agora não". Depois de aceito (`localStorage["ritfer:fala-groq"]`), cada gravação é enviada sozinha. | `Entendeu.svelte`, `entendeu.ts` |
| No shadowing (`ShadowingFrase`, usado no Ditado, nas Legendas e nos Pares), com a frase como esperada. | `ShadowingFrase.svelte` |
| Na fala livre (pergunta, foto e recontar), só o texto, porque não há frase esperada. Há também "Usar este texto em 'Escrever o que eu disse'", que abre essa caixa já preenchida: aí entram as regras locais e o "Corrigir com IA". | `FalaLivre.svelte` |
| Privacidade em Ajustes: linha nova "O que a máquina entendeu", dizendo que a gravação de voz vai para o Groq (Whisper) e só depois do aviso aceito. Com o envio ligado, aparece o botão "Desligar o envio", que faz o aviso voltar. A linha fica num componente meu para mexer o mínimo em `Dados.svelte`. | novo `ui/src/lib/pratica/EnvioFala.svelte`; `Dados.svelte`: **uma linha de import** (linha 23, fora da seção Privacidade, necessária) e `<EnvioFala />` dentro da lista da Privacidade |

Só aparece com a chave configurada e fora do app do Windows. Explico o motivo em 3.

## 2. Como testei

Playwright no Vite (http://127.0.0.1:5173), 390×844, tema escuro, com o microfone falso do Chromium (`--use-fake-device-for-media-stream`) e a chave de teste `gsk_teste_local`. `page.route` interceptou **todas** as requisições externas: as da Groq receberam respostas simuladas e o resto foi abortado. Nenhum áudio saiu da máquina. Resultado: 17 de 17 verificações OK.

- Na primeira gravação aparece o aviso, e nada é enviado antes do "Enviar".
- O pedido simulado chegou com `Authorization: Bearer <chave>`, `model=whisper-large-v3-turbo`, `language=en`, arquivo `gravacao.webm` de ~15 KB, e só os campos file, model, language, response_format e temperature.
- O texto aparece, e "Usar este texto" preenche a caixa.
- Erros: 401, 429, rede (abort), texto vazio e 500 mostram a mensagem certa, e "Tentar de novo" reenvia.
- Um Blob vazio dá "A gravação ficou vazia" sem fazer pedido.
- Shadowing no Ditado: com o aviso já aceito, o envio sai sozinho. Exemplos: a frase "I wanted to tell you first." com a máquina devolvendo "I uh to tell you." marca "wanted" e "first."; a frase "Can't you help me?" com "Can't uh help." marca "you" e "me?", e a contração fica como foi escrita. Não houve rolagem lateral.
- Sem a chave, não aparece nada e nada sai.
- Em Privacidade, "Desligar o envio" apaga o aceite e mostra "Desligado".
- `npx svelte-check --threshold warning`: 0 erros. Os 2 avisos estão em `Importar.svelte` e `Baralhos.svelte`, de outros pacotes.
- O teste sofreu com recargas do Vite causadas por edições de outros construtores; precisei de algumas rodadas até uma passar inteira.
- Capturas em `dados/capturas/r11/`: `R3-F-aviso.png`, `R3-F-fala-livre.png`, `R3-F-erro-limite.png`, `R3-F-shadowing.png` e `R3-F-privacidade.png`.

## 3. O que ficou de fora

- **App do Windows (Tauri):** a CSP de `casca/tauri/tauri.conf.json` só permite `connect-src 'self' ipc: http://ipc.localhost`, então o `fetch` à Groq seria bloqueado. Por isso a função fica escondida no Tauri. Para ligar, seria preciso um comando na casca, como o `ia_groq`, que receba os bytes do áudio. A casca não é minha (veja 4).
- **iPhone de verdade:** não testei. Ficam por conferir o `getUserMedia` no PWA instalado e o `audio/mp4` do Safari aceito pela Groq. A documentação lista mp4 e m4a.
- **Alucinação do Whisper no silêncio** (por exemplo "Thank you." numa gravação sem fala): não filtrei. Daria para pedir `verbose_json` e olhar o `no_speech_prob`.
- 4/3/2, "Agora diga as duas" dos pares e o gravador do estudo (citados no 08) não entraram: o pedido era o shadowing e a fala livre. O gravador do estudo nem é deste pacote.

## 4. Pedidos a outros pacotes

- **N (dono de `Dados.svelte`):** acrescentei uma linha de import (`import EnvioFala from "../lib/pratica/EnvioFala.svelte";`, linha 23), fora da seção Privacidade. Ela é necessária para a linha nova dessa seção.
- **Casca do Tauri (sem dono nesta rodada):** se quiserem a função no Windows, criar um comando `ia_groq_audio(chave, bytes, tipo)` e trocar o `fetch` de `entendeu.ts` por ele quando `emTauri`.
- `docs/SEGURANCA.md` (se tiver a lista do que sai do aparelho): acrescentar o áudio da prática enviado à Groq.

## 5. Riscos para a revisão

- O aceite vale para todas as gravações seguintes, até "Desligar o envio". Pela regra de "mais conservador", poderia ser um botão a cada gravação. Escolhi o envio sozinho porque o pedido diz "depois de gravar, vai ao Whisper".
- A cota grátis da Groq cobra no mínimo 10 s por pedido, segundo a documentação. Muitas gravações curtas gastam o limite mais rápido, e aí aparece a mensagem de limite.
- A pontuação grudada fica dentro do sublinhado ("first.").
