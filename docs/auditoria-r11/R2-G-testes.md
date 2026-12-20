# R2-G: testes de regressão (20/12/2026)

## 1. O que foi feito
- **`ui/tools/regressao.mjs` (novo).** `node tools/regressao.mjs [URL do PWA] [URL do dev]` (padrões `http://127.0.0.1:8788` e `http://127.0.0.1:5173`). Um item por linha (`ok` ou `FALHOU` com o motivo), resumo no fim, código 1 se algo falhar. `RITFER_SO=dados` ou `RITFER_SO=ui` roda só uma parte; `RITFER_COL_BASE` troca a pasta da coleção de teste. Cada teste usa um perfil novo de navegador, fechado e apagado no fim (a pasta temporária também).
  - Dados do PWA (adaptado de `testar-dados.cjs`): C1 (corrida da gravação) **mais o controle com a ordem antiga, que precisa perder revisão**, senão o item falha por "o teste não pega mais o defeito"; C2a (conexão derrubada) e C2b (cota cheia, faixa e "Tentar salvar"); C3 (leitura inicial falhando: tela de falha, sem "Começar do zero", IndexedDB intacto, e reabertura normal); E3 (estudar 3 cartões, recarregar, as 3 revisões continuam no IndexedDB). As contagens vêm do SQLite (`node:sqlite`).
  - Interface, em 390×844 e 1440×900: Hoje sem erro de console; estudo (mostra e responde); cada seção de Ajustes pelo menu; Relatórios; "Gráficos completos do Anki"; Inglês (Ler, Praticar, Trilha); Ajuda. Cada tela confere também erro de console e rolagem lateral. Itens que repetem uma vez se o Vite recarregar a página no meio (edição de outro pacote).
- **`ui/tools/varrer-erros.mjs` atualizado** para a interface nova: sem `#aba-anki/#aba-pratica/#aba-resumo`; "Gráficos completos do Anki" é o `<details>`; Ajustes percorre o menu de seções e só então procura `#t-habito` em "Objetivo e metas"; o navegador é achado por `readdir` (não mais `-1248` fixo); `.graficos iframe.pronto` virou `iframe.pronto` (a classe `.graficos` sumiu).

## 2. Resultado
`node tools/regressao.mjs` (2 min 50 s): **25 de 25 itens ok**, código 0.
Antes da última rodada houve falhas que eram do teste ou do meio-termo da obra, todas tratadas: seletor `.graficos` que sumiu; botão de voltar de Ajustes que mudou de `.voltar` para `.voltar-pagina` (pacote A/D); texto novo da tela de falha ("Não deu para ler os dados deste aparelho", pacote B); no celular o h2 da seção de Ajustes fica oculto (o título vai para a barra de cima); recarga do Vite por edição alheia (500 e "Execution context destroyed").
`node tools/varrer-erros.mjs http://127.0.0.1:5173/`: tudo passa e o clique no gráfico leva à busca, **exceto** `[praticar: Escrever] esperava ao menos 3 marcas, vieram 2`. Não vem das mudanças de ferramentas: é conteúdo/regras da prática (pacote E, `lib/pratica/*`, que está em edição); registrar para a revisão.

## 3. Fora
Não testei o app Windows (cdp) nem o PWA publicado fora do build local 8788. A bateria não confere estados de falha da sincronização.

## 4. Pedidos a outros pacotes
- E: conferir o `Escrever` (2 marcas em vez de 3 para a frase de teste de `varrer-erros`).
- B/A: manter `.faixa-falha` (com um botão) e a tela de falha com o texto "Não deu para ler..." (ou "não abriu/falha/erro") e sem "Começar do zero", ou avisar para o teste mudar.
- B/D: manter o módulo do núcleo exposto por `window.RitferNucleo` com `FS`, `IDBFS` e `_ritfer_enviar/_ritfer_receber`: os testes de dados dependem disso.

## 5. Riscos
Os testes de dados dependem de internos do Emscripten (`IDBFS.dbs`, `getRemoteSet`, `reconcile`); se B trocar o mecanismo de gravação, o controle da ordem antiga pode falhar (sinal intencional: reescrever). Seletores estáveis usados: `data-tela`, `nav[aria-label='Seções dos ajustes']`, `role=tab`, títulos h1, `iframe.pronto`, `.comecar`, `.palco iframe`.
