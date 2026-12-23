# Baralhos prontos

Matérias que a pessoa põe na coleção com um toque: capitais, bandeiras, Constituição, anatomia. Só dado livre, com a origem de cada coisa registrada. Depois de postos, são cartões comuns: dá para editar, mover, apagar e levar para o Anki.

## Onde fica cada coisa

| O quê | Onde |
|---|---|
| Fonte de um baralho | `conteudo/materias/<id>/baralho.json` |
| Imagens dele | `conteudo/materias/<id>/midia/` e `midia.json` (origem de cada uma) |
| Como foi feito | `conteudo/materias/<id>/fazer.mjs` ou `.py`: baixa os dados e escreve o `baralho.json` |
| Conferência | `node conteudo/ferramentas/conferir-baralhos.mjs [id…]` |
| Montagem | `node conteudo/ferramentas/montar-baralhos.mjs` → `ui/public/baralhos/` (um arquivo por baralho, baixado só quando a pessoa pede) |
| Entrada na coleção | `baralho_pronto`, no núcleo: um passo só no desfazer |

## `baralho.json`

```json
{
  "id": "capitais",
  "nome": "Capitais do mundo",
  "resumo": "Os 195 países e as capitais, nos dois sentidos.",
  "area": "Geografia",
  "amostra": "br",
  "capa": "capa.webp",
  "fontes": [{ "nome": "Wikidata", "url": "https://www.wikidata.org/", "licenca": "CC0 1.0", "em": "2026-12-23" }],
  "cartoes": [
    { "k": "br", "a": "América do Sul", "tipo": "invertido", "frente": "Brasil", "verso": "Brasília" }
  ]
}
```

- `id`: minúsculas, sem acento, com hífen. `nome`: até 28 letras, o nome da matéria na lista. `resumo`: até 12 palavras.
- `amostra`: a chave do cartão que aparece na vitrine; a frente dele tem até 90 letras. `capa`: a imagem da vitrine, só quando a amostra tem imagem (na pasta da matéria, 240 px no lado maior, até 12 KB).
- `a`: o assunto, que vira um baralho dentro da matéria (de 3 a 12 por matéria; menos de 40 cartões podem ficar sem).
- `k`: a chave do cartão, que **nunca muda**: é por ela que uma versão nova do baralho reconhece o que a pessoa já tem.
- A ordem da lista é a ordem de estudo: do mais comum e mais fácil para o mais raro.

### Tipos

| `tipo` | Campos | Quando |
|---|---|---|
| `basico` | `frente`, `verso` | pergunta e resposta |
| `invertido` | `frente`, `verso` | vale nos dois sentidos (país e capital); os dois lados têm de fazer sentido sozinhos |
| `lacuna` | `texto` com `{{c1::parte}}`, `extra`? | texto de lei, definição; uma lacuna por cartão, no que se cobra |
| `digitar` | `frente`, `verso` | resposta curta que se escreve (símbolo, sigla) |
| `imagem` | `imagem`, `mascaras`, `cabecalho`?, `extra`? | partes escondidas; cada máscara é um cartão |

`basico` aceita `"imagem": "arquivo.png"`, que entra acima do texto da frente, e `extra`, uma linha menor embaixo da resposta. `digitar` e `invertido` não têm `extra`: ele viraria parte da resposta. Máscara: `{ "x": 0.12, "y": 0.30, "w": 0.18, "h": 0.05, "r": "fêmur" }`, em frações da imagem, tapando só o rótulo; `r` diz o que está embaixo (serve à conferência e ao leitor de tela).

Marcação permitida: `<b> <i> <sub> <sup> <br> <ul> <li>` e fórmula entre `\(` e `\)`.

## Régua do cartão

1. Um fato por cartão. A frente se entende sozinha, sem "neste artigo" nem "o mesmo".
2. A resposta cabe numa linha sempre que der (até 60 letras; o limite é 200). Lista de mais de quatro itens vira vários cartões.
3. Português do Brasil, com acento. Nome próprio na forma usada no Brasil (Moscou, Teerã, Botsuana).
4. Nada de pergunta com duas respostas certas. Quando há mais de uma capital, a frente diz qual ("sede do governo").
5. Número e data só com fonte. O que muda com o tempo (governante, população) fica de fora ou diz a data.
6. Lei: o texto literal em vigor, com o número do artigo no `extra` e a data da consulta em `fontes`. A lacuna fica no termo que decide a questão (prazo, órgão, quórum), nunca numa palavra qualquer.

## Imagens

- Só domínio público, CC0, CC BY ou CC BY-SA, conferida **uma a uma** na página do arquivo. Nada de uso não comercial (NC), de "sem derivados" (ND) nem de "uso legítimo" (fair use).
- `midia.json`: `[{ "arquivo", "titulo", "origem" (a página do arquivo), "autor", "licenca", "licenca_url", "mudou"? (reduzida, traduzida), "em" (dia da conferência) }]`.
- Tamanho: 640 px no lado maior (bandeira, 320 px de largura), PNG com paleta ou WebP; até 60 KB cada uma e 4 MB por baralho. Esquema com rótulo: 1200 px, para a letra se ler no celular.
- O texto dentro da imagem está em português. Rótulo em outra língua se troca antes (nos SVG, no próprio texto).

## O que a conferência cobra

Chaves e frentes sem repetição, limites de tamanho, marcação permitida, imagem existente e registrada, licença da lista, fonte com data, assuntos dentro do limite, máscara dentro da imagem e sem cobrir outra. Além dela, cada baralho passa pela amostra: 100 cartões sorteados com semente fixa, julgados pelas IAs sem saber a origem e conferidos na fonte; até 2 erros de forma e nenhum de fato.
