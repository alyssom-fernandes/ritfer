# Pacote da prática de inglês (Ritfer)

Conteúdo da área Inglês, abas Praticar e Trilha. Cada arquivo tem a licença dos dados de onde veio.

| Arquivo | O que é | Origem | Licença |
|---|---|---|---|
| contrastes.json | 11 pontos de gramática em que o português puxa para o erro, 88 frases | próprio do Ritfer | CC0 1.0 |
| pares.json | 15 contrastes de som (pares mínimos), 93 pares, 169 palavras | próprio do Ritfer | CC0 1.0 |
| dialogos.json | 12 diálogos por objetivo, 89 falas com tradução | próprio do Ritfer | CC0 1.0 |
| roleplays.json | 4 situações com caminhos, 19 nós | próprio do Ritfer | CC0 1.0 |
| sistema.json | 20 frases para transformar, 25 para corrigir, 20 pares "mais natural" | próprio do Ritfer | CC0 1.0 |
| conectada.json | 30 frases de fala rápida, com as reduções | próprio do Ritfer | CC0 1.0 |
| fala.json | 22 perguntas para responder em voz alta | próprio do Ritfer | CC0 1.0 |
| trilha.json | 15 capacidades, 59 passos | próprio do Ritfer | CC0 1.0 |
| ditado.json | 240 frases em 4 níveis de frequência (60 por nível) | [Tatoeba](https://tatoeba.org), escolhidas por `conteudo/ferramentas/ditado.mjs` | [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/); cada frase traz o id e o autor do inglês e da tradução |
| textos-audio.json | as frases de cada texto próprio que tem áudio, na ordem | divisão em frases dos textos do Ritfer | CC0 1.0 |
| audio/ | mp3 mono: pares em 6 vozes, diálogos, situações, fala conectada, perguntas, ditado e os textos próprios frase a frase | gerado no Windows com o [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (modelo e vozes em Apache-2.0) pelo [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT), em `conteudo/ferramentas/vozes.py` | o texto falado segue a licença do arquivo de origem acima |

Vozes usadas: af_heart, af_sarah, am_michael, am_adam (inglês americano) e bf_emma, bm_george (britânico).

Para gerar de novo (pula o que já existe):

```bash
.ferramentas/kokoro/Scripts/python.exe conteudo/ferramentas/vozes.py pares dialogos roleplays conectada fala ditado textos
```
