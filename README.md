# Ritfer

App de estudo aberto, com cartões de repetição espaçada para qualquer matéria e cinco línguas para quem fala português do Brasil: inglês, espanhol, francês, alemão e japonês. Por baixo está o núcleo do próprio Anki (rslib 26.11, sem modificação); por cima, uma interface nova. A coleção é a do Anki: abre, sincroniza e volta para ele.

Funciona no navegador e instalado no iPhone (PWA, com o núcleo em WebAssembly) e no Windows (Tauri). Os cartões ficam no aparelho.

## O que há aqui

| Pasta | O quê |
|---|---|
| `crates/ritfer-core` | o contrato entre a interface e o núcleo do Anki |
| `anki-upstream` | o Anki oficial, como submódulo fixado na tag 26.11 |
| `ui` | a interface (Svelte 5 e TypeScript) e os testes de tela (`ui/tools`) |
| `experimentos/wasm`, `casca` | o núcleo no navegador, o app do Windows e a publicação |
| `conteudo` | os textos, as frases, os exercícios e as matérias prontas, com os programas que os montam |
| `oraculo`, `crates/ritfer-oraculo` | os testes que comparam o Ritfer com o Anki de verdade |

## Documentos

- [Arquitetura](docs/ARQUITETURA.md), com os comandos de compilação
- [Compatibilidade com o Anki](docs/COMPATIBILIDADE.md)
- [Sincronização](docs/SYNC.md) e [segurança](docs/SEGURANCA.md)
- [Pacote de língua](docs/pacote-de-lingua.md) e [matérias prontas](docs/baralhos-prontos.md)

## Licença

O código é [GNU AGPL-3.0-or-later](LICENSE). Textos, frases, áudios e imagens têm cada um a sua licença, com a origem, na tela "Fontes e licenças" do app. O Ritfer não é afiliado ao Anki nem à Ankitects.
