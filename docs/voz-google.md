# Voz do Google no cartão

Pedido do autor (15/12/2026): o áudio dos cartões com a voz neural do Google, como o add-on AwesomeTTS do Anki faz, guardado no cartão como mídia (`[sound:...]`), para tocar offline, no Ritfer e no próprio Anki. E nenhuma cobrança, de modo algum.

## Como funciona

1. Em **Dados > Voz do Google**, o usuário guarda a chave da API do Google Cloud (Text-to-Speech). Ela fica só no aparelho (docs/SEGURANCA.md).
2. Escolhe o idioma e a voz. A lista vem da API (listar vozes não é cobrado) e só mostra as famílias que o app sabe travar: Neural2, Chirp 3 HD, WaveNet e Standard. "Ouvir" toca uma frase curta (e conta no uso).
3. Em **Gerar o áudio dos cartões**: tipo de nota, campo lido (o primeiro, a frente, por padrão) e uma busca opcional do Anki. "Contar" mostra quantas notas e quantos caracteres, e se cabe no teto.
4. "Gerar o áudio" pede uma nota por vez; textos repetidos são pedidos uma vez só. Cada MP3 entra na mídia da coleção (`add_media_file` do Anki) com o nome `ritfer-tts-<hash do texto e da voz>.mp3`, e o campo ganha `[sound:...]` no fim (`update_notes` do Anki, com desfazer).
5. As notas que já têm áudio ficam como estão, a menos que se marque "Trocar também o áudio que as notas já têm" (aí os `[sound:]` antigos saem do campo; os arquivos continuam na mídia, e o Anki os aponta em Ferramentas > Verificar mídia).

Só a frente fala, como no Anki: o verso é a resposta.

## A trava (nenhuma cobrança)

O Google dá uma franquia grátis por mês e por família de voz. Os valores na página de preços em 15/12/2026: Neural2 e Chirp 3 HD, 1 milhão de caracteres cada; WaveNet e Standard, 4 milhões juntas. Acima disso, cobra automaticamente (o alerta de orçamento do Google só avisa, não bloqueia). Por isso a trava fica no app (`ui/src/lib/vozGoogle.ts`):

- um contador por família, no mês de faturamento do Google (horário do Pacífico);
- conta em bytes UTF-8, que nunca são menos que os caracteres cobrados;
- cada pedido é reservado no contador **antes** de sair; um pedido que falha também conta;
- acima do teto, recusa e não envia nada. O teto padrão é 80% da franquia; o usuário pode baixá-lo, mas não passar de 90%;
- voz de família sem franquia conhecida (Studio, Polyglot e outras) é recusada.

Limites que o app não cobre: o contador vive no aparelho (outro aparelho, ou apagar os dados do app, começa do zero) e não vê o uso da mesma chave em outros programas. Por isso: uma chave só para o Ritfer, num aparelho só.

A coleção do autor, contada em 15/12/2026 na exportação de Downloads: 1.170 notas Basic; frente com 31.516 caracteres (1.115 já com áudio), verso com 42.050. Gerar só as frentes que faltam são 55 notas.

## Teste sem chave e sem custo

`node ui/tools/google-falso.mjs` sobe um servidor falso da API em 127.0.0.1:27850 (vozes e síntese com um MP3 mudo) e registra quantos caracteres e bytes recebeu. No navegador do Vite: `localStorage["ritfer:tts-url"] = "http://127.0.0.1:27850/"`. No app de desenvolvimento: `RITFER_TTS_URL=http://127.0.0.1:27850/`.

Conferido em 15/12/2026 na coleção de demonstração: 400 notas ganharam áudio em 5 s com 150 pedidos (textos repetidos reaproveitados); o contador do app (4.204) bateu com o que o servidor falso recebeu (4.204 bytes); com teto abaixo do lote, o botão de gerar fica bloqueado; com o teto no limite, o pedido seguinte é recusado antes de sair; o estudo toca o arquivo gerado. Os pedidos do núcleo estão no teste J de `oraculo/nucleo_teste.py`.

O que ainda não foi conferido: a chamada ao Google de verdade (depende da chave do autor) e, no PWA, se a API aceita a chamada direta do navegador (CORS).
