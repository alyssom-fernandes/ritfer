# Avaliação geral do Ritfer (rodada 10, 16/12/2026)

Pedido do Alyssom: uma avaliação geral da ferramenta, levada às IAs em rodadas focadas por categoria, com pesquisa profunda de métodos de aprendizagem (de inglês principalmente, mas também de outras línguas) e de ferramentas de aprendizagem em geral. Depois, o planejamento e a implantação de tudo que não depender dele.

Este documento é a avaliação feita por mim antes das rodadas, com o estado de 16/12/2026 (commit `270ad8f`). As capturas estão em `dados/capturas/r10` e as pranchas em `dados/capturas/pranchas-r10b`.

## O que o Ritfer é hoje

O Ritfer é um app de flashcards sobre o núcleo do Anki (rslib, tag 26.11), com interface própria em Svelte 5.
- **Formas de usar:** app Windows (Tauri 2), PWA (núcleo em WebAssembly, com IndexedDB) e servidor de desenvolvimento.
- **Coleção:** a mesma do Anki; sincroniza pelo AnkiWeb ou por um servidor próprio.
- **Foco:** um brasileiro aprendendo inglês, com o estudo de qualquer baralho do Anki.

Cinco áreas na barra do topo (no celular, embaixo):
1. **Hoje:** o estado ("Você já estudou hoje"), o ano de estudo (calendário ou linha), a sequência com folgas, a meta mínima, os dias na semana e no mês, a sessão de hoje com o plano de recuperação de atrasos, os baralhos com algo para hoje e outras formas de estudar (escuta e leitura).
2. **Inglês:** abas Ler (biblioteca de 1.186 textos, leitor com palavras pintadas pelo que a pessoa sabe, fábrica de cartões i+1, teste de vocabulário, produção de verbos, ordenar novos), Praticar (20 exercícios) e Trilha (15 capacidades).
3. **Baralhos:** a árvore, a busca com a sintaxe do Anki, a edição, o Consultar e a oclusão de imagem.
4. **Relatórios:** Resumo (retenção real, horas, notas, carga futura, problemas), Prática e Gráficos do Anki (as telas web do próprio Anki).
5. **Ajustes:** conta e sincronização, backups, coleção, botões de resposta, voz dos cartões, voz do Google, IA (Groq), hábito e metas, atalhos.

## Avaliação por categoria

### 1. Estrutura e navegação
**Bom:**
- Cinco áreas fixas; o "Estudar agora" está em qualquer tela.
- A busca tem Ctrl K ou /.
- O Novo cartão abre de qualquer tela.
- A ajuda fica atrás do "?", e há uma visita guiada de 4 passos.

**Problemas:**
- A área Inglês cresceu muito (3 abas, 20 exercícios, mais as ferramentas do Ler), e o painel da prática é uma lista longa.
- Não existe um "o que fazer agora" que junte revisão, prática e leitura numa sessão do dia. O Hoje só conhece os cartões.
- Os exercícios abertos pela trilha voltam para o painel da prática, não para a trilha.
- Não há um histórico do que foi feito no dia, juntando cartões, prática e leitura.
- A primeira abertura não pergunta o objetivo nem o nível da pessoa. O nivelamento existe, mas está escondido na prática.

### 2. Design visual e layout
**Bom:**
- Paleta própria em claro e escuro.
- Contraste medido: menor 4,81:1 no claro e 5,68:1 no escuro.
- Títulos em Mona Sans larga, com um esqueleto comum de página (cabeçalho, corpo e painel à direita).

**Problemas:**
- No estudo, no computador, o cartão ocupa só o alto da tela e sobra um vazio grande.
- Os exercícios usam blocos e botões genéricos e pouca hierarquia. A pergunta, a resposta e o retorno têm o mesmo peso visual.
- O retorno de acerto e erro é só texto colorido: sem ícone, sem cor de fundo, sem som.
- A correção do ditado mistura numa linha a palavra digitada (riscada) e a certa. Fica difícil de ler quando há muitos erros.
- Os cards do painel da prática são todos iguais: não mostram progresso, último uso nem recomendação.
- O aviso de que falta voz em inglês aparece até no fim da sessão de estudo.
- O leitor mostra "Ajustar a leitura" e o aviso de áudio antes do texto, empurrando o texto para baixo no celular.

### 3. Animações e microinterações
**Bom:**
- No estudo: o cartão entra e sai deslizando e o compasso marca cada resposta, com um som opcional por nota.
- O realce da área ativa desliza na barra.
- O movimento reduzido é respeitado em 10 componentes.

**Problemas:**
- A prática não tem nenhuma animação: acertar e errar são iguais, sem celebração nem tremida.
- Não há transição entre as abas nem entre os exercícios.
- Não há indicação de carregamento na troca de exercício; a prática agora carrega sob demanda.
- O botão "Gravar" não mostra o nível do microfone.
- O fim de uma rodada de exercício é só um título com a contagem.

### 4. Responsividade, acessibilidade e desempenho
**Bom:**
- O Hoje cabe sem rolagem em 1366×768, 1366×688, 1366×638 e 1280×640.
- O celular tem barra de abas embaixo e nenhum exercício rola para o lado em 390 px.
- Zoom de 200% e fonte de 24 px foram testados.
- O leitor de tela anuncia a resposta e a nota.
- O pacote de abertura tem 363 KB.

**Problemas:**
- Há 13 larguras de quebra diferentes, sem uma escala comum.
- A 125% e 150% de escala do Windows, o Hoje rola (17 e 210 px).
- Os alvos de toque de alguns botões pequenos ficam abaixo de 44 px (os "mini" da prática).
- A prática não anuncia o resultado de cada tentativa ao leitor de tela de forma consistente.
- Os atalhos de teclado da prática variam de exercício para exercício.
- Não há gestos no celular (deslizar para a próxima, por exemplo).

### 5. Núcleo de estudo (cartões e FSRS)
**Bom:**
- FSRS e SM-2 do próprio Anki, com o oráculo batendo 50 de 50.
- Plano de recuperação de atrasos e resposta digitada.
- Oclusão de imagem com as três formas.
- Desfazer em tudo, dica pessoal para cartão difícil, frase nova fora do FSRS (tecla F) e Consultar.

**Problemas:**
- Não há tipo de nota próprio para o inglês com vários cartões: reconhecer, produzir, ouvir e fazer a lacuna a partir da mesma frase.
- O editor de nota é simples: sem formatação rica, sem imagem colada e sem gravação de áudio no campo.
- Não há um modo de estudo intercalado (cartões mais prática).
- As opções do FSRS (retenção desejada, otimizar) não estão claras na interface.
- Não há marcação de cartões "vazamento" (leech) com ação sugerida.

### 6. Inglês e outras línguas
**Bom:** leitor i+1, fábrica com frases do Tatoeba, ditado, pares mínimos, contrastes para brasileiros, shadowing, diálogos, roleplay, legendas, escrita com regras, lição do material da pessoa e conversa por IA (com chave).

**Problemas:**
- **Só inglês:** o pacote de dados, as regras e o conteúdo da prática são só de inglês para brasileiros. Outra pessoa que queira espanhol ou francês não tem nada.
- **Sem fala reconhecida:** a pronúncia não é avaliada automaticamente (por decisão: sem nota automática).
- **Pouco conteúdo de áudio natural:** fora a VOA, o áudio é sintético.
- **Pouco conteúdo de exercícios:** 88 frases de contraste, 65 de sistema e 240 de ditado acabam rápido para quem pratica todo dia.
- **Trilha curta:** são 15 capacidades, até B1.

### 7. Engajamento, hábito e outras pessoas
**Bom:** sequência com folgas, meta mínima, dias na semana e no mês, lembrete no Windows e retrospectiva do ano.

**Problemas:**
- Não há perfis nem contas para outras pessoas no mesmo aparelho, nem compartilhamento de baralhos ou de progresso.
- Não há onboarding por objetivo: viagem, trabalho, prova, conversa.
- A interface está só em português.
- Não há metas semanais de prática (só de cartões) e nada celebra marcos (100 palavras, 10 horas de leitura).

### 8. Relatórios e dados
**Bom:** retenção real com amostra, horas, notas, carga futura e problemas; a aba Prática; os gráficos do Anki; o CSV das palavras.

**Problemas:**
- **Sem previsão do nível:** não há uma estimativa de quando a pessoa chega a B1 ou B2, nem do vocabulário ao longo do tempo (só o número de hoje).
- **Sem exportação da prática:** os eventos e as gravações não saem do aparelho.
- **Prática presa ao aparelho:** os dados da prática não sincronizam entre aparelhos (ficam no IndexedDB).

## O que levar às IAs

As rodadas vão uma categoria por vez, com as pranchas quando a categoria é visual:
1. Estrutura e navegação.
2. Design visual e layout.
3. Animações e microinterações.
4. Responsividade e acessibilidade.
5. Núcleo de estudo.
6. Métodos de aprendizagem de inglês e de outras línguas.
7. Ferramentas de aprendizagem em geral, com a documentação delas.
8. Técnicas e atividades auxiliares.
9. Engajamento e uso por outras pessoas.
10. Relatórios e progresso.
