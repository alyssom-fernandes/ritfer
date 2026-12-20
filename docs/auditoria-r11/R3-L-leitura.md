# Rodada 3, pacote L: leitura (20/12/2026)

## 1. O que fiz

**"Colar e ler" e o `#ler=` (08, capacidade 10 e recomendação 5; trilha de produto, item 3)**
- `ui/src/lib/idioma/textoDeFora.ts` (novo). Faz três coisas:
  - lê `#ler=` e decodifica o texto; o `+` vira espaço;
  - se a codificação vier quebrada, aproveita o que der e avisa;
  - prepara o texto: arruma as quebras de linha e aplica o limite de 20 mil caracteres. Acima dele, corta no fim de uma frase e avisa.
- `ui/src/App.svelte`: um bloco próprio, marcado "pacote L", mais o import e as props do `<Ingles>`.
  - O fragmento é lido ao iniciar e a cada `hashchange`, e sai da barra na hora (`history.replaceState`).
  - O texto só abre no leitor com a tela Hoje ou outra área; no estudo, na falha e nas boas-vindas, ele espera.
- `ui/src/telas/Ingles.svelte`: com o texto de fora, abre na aba Ler.
- `ui/src/telas/Ler.svelte`:
  - abre o texto já, antes do pacote; o aviso de entrada aparece no leitor e no campo de colar;
  - o botão **Colar e ler** usa `navigator.clipboard.readText`; sem permissão ou sem texto, abre o campo;
  - o texto colado à mão passa pelo mesmo limite.

**Atalho do iOS:** está em `docs/idioma.md`, seção "Mandar um texto de outro app para o Ler". O atalho A abre o endereço; o atalho B copia o texto para usar com "Colar e ler". Também há um favorito para o computador.

**Palavras do dia (08, capacidade 19; trilha, item 7)**
- `ui/src/lib/idioma/palavrasDoDia.ts` (novo): escolhe as 5 palavras mais frequentes ainda "nova".
  - Ficam de fora os nomes do Tatoeba, as palavras gramaticais e as palavras sem tradução.
  - A lista vale o dia inteiro, guardada no `localStorage`; **Mais 5** pede outras.
- `ui/src/lib/idioma/PalavrasDoDia.svelte` (novo). Cada palavra mostra:
  - o significado e a frase mais fácil do acervo, que é a primeira de `candidatas()`;
  - **Criar o cartão** num toque, com a mesma nota, o mesmo baralho, o mesmo nível e o mesmo áudio do Google da fábrica, mais a etiqueta `fonte::palavras-do-dia`;
  - **Outra frase**, que abre a fábrica e volta para a lista;
  - **Já sei**.
- Entradas no Ler:
  - no celular, o botão "Palavras do dia" nos atalhos;
  - no computador, um bloco ao lado da biblioteca.

## 2. Testes

Rodei um script Playwright em 390×844 e 1440×900, no Vite 5173: **24 de 24 OK**.

| Caso | Resultado |
|---|---|
| Texto curto | abre no leitor; o endereço fica sem `#` |
| Acentos, aspas curvas e emoji (😀, 🇧🇷), com o app já aberto | o texto aparece certo; o endereço fica limpo |
| 30 mil caracteres | abre 19.970 caracteres com o aviso "O texto tinha 30 mil caracteres. Abri o começo (até 20 mil)." |
| `#ler=` vazio | abre o campo de colar com o aviso "Nenhum texto chegou" |
| `%E` no fim do link | aproveita o texto e avisa |
| Colar e ler | abre o texto copiado |
| Palavras do dia | 5 palavras; criar o cartão num toque deu "Cartão criado ✓"; ao reabrir, a mesma lista |
| O texto vai a algum servidor? | nenhum pedido levou o texto |
| Erros de página | nenhum |

- `svelte-check`: 0 erros e nenhum aviso nos meus arquivos.
- Capturas: `dados/capturas/r11/R3-L-{390,1440}-{curto,acentos,longo,vazio,palavras}.png`, mais `R3-L-390-palavras-criado.png` e `R3-L-1440-biblioteca.png`.
- **Efeito na coleção de teste:** o teste criou pelo menos 1 nota com a etiqueta `fonte::palavras-do-dia`.

## 3. Ficou de fora

- **O teste no iPhone.** Pela leitura, o "Abrir URLs" do Atalho deve abrir o **Safari**, e não o app da Tela de Início, que tem outros dados. Por isso existe o atalho B. A ação **Codificar URL** pode ter outro nome no iOS em português.
- **Atalho "Estudar no Ritfer":** não foi pedido nesta rodada.

## 4. Pedidos a outros pacotes

Nenhum.

## 5. Riscos para a revisão

- **O efeito do App que entrega o texto chama `irPara` dentro de um `$effect`.** Ele roda uma vez só, mas convém conferir.
- **Recarga do Vite no meio do teste:** uma vez, a página recarregou depois de o hash ser lido, e o texto se perdeu. Isso é do ambiente de desenvolvimento, mas confirme no build do PWA.
- **Sem o teste de vocabulário, as palavras do dia começam pelas óbvias** (know, want). A tela sugere o teste.
