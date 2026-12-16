# Implementação das rodadas 8 e 9 (roteiro de trabalho)

Pedido do Alyssom (15/12/2026): "Pode colocar tudo, faça todos os trabalhos e só pare com tudo concluído e pronto."
Fontes: `docs/pesquisa-rodada-8.md` e `docs/pesquisa-rodada-9.md`. Este arquivo é o roteiro; cada item é marcado quando
estiver feito e verificado.

## Arquitetura

- **Área "Inglês"** (era "Ler em inglês"), com três abas: **Ler**, **Praticar** e **Trilha**. Assim a barra do topo
  continua com cinco áreas, e as ferramentas do idioma ficam juntas.
- **Dados da prática:** `ui/src/lib/pratica/armazem.ts`, um IndexedDB próprio ("ritfer-pratica"), por aparelho:
  eventos de prática (tipo, item, acerto, data), banco de erros, caixa de candidatos, gravações, legendas e tempo de
  leitura/escuta. Nada disso entra no FSRS; só vira cartão quando a pessoa escolhe.
- **Conteúdo próprio** (CC0) em `ui/public/pacotes/en/pratica/`: contrastes gramaticais, diálogos por objetivo,
  roleplays, exercícios de sistema, pares mínimos, frases de fala conectada, trilha de capacidades.
- **Áudio gerado no Windows** (Kokoro, Apache-2.0) para o que precisa de voz em inglês sem depender da voz do sistema
  (o WebView2 do app só tem vozes pt-BR): pares mínimos em várias vozes, diálogos, ditado.

## Itens

### Base
- [x] Armazém local da prática (IndexedDB) e registro de eventos: `ui/src/lib/pratica/armazem.ts`
- [x] Área "Inglês" com as abas Ler, Praticar e Trilha: `ui/src/telas/Ingles.svelte`
- [x] Hub de prática (erros, palavras frágeis, ouvir, falar, ler, escrever, vídeo): `Praticar.svelte`

### Fase 1
- [x] Caixa de candidatos (guardar palavra com a frase; escolher depois; limite e arquivo; deduplicada por lema): `Candidatos.svelte`; Guardar no leitor, nas legendas, nas lições e nos diálogos da IA
- [x] Ditado por frase (diff palavra a palavra, contrações e variantes, erro de escuta × grafia): `Ditado.svelte`, `comparar.ts`
- [x] Contrastes gramaticais para brasileiros (8–10 padrões, explicação, registro de erro): `Contrastes.svelte`, `contrastes.json` (11 pontos, 88 frases)
- [x] "Por que errei?" com regras locais (e IA opcional depois da tentativa): regra e contraste depois da tentativa; `ExplicarIa.svelte`; `regras.ts`
- [x] Reparar o erro com exercício novo (banco de erros → nova tentativa do mesmo padrão): `BancoErros.svelte` → Contrastes ou Transformar e corrigir do mesmo ponto
- [x] Hábito sem culpa: meta pequena, "N de 7 dias esta semana", dias estudados no mês, descanso, resumo da sessão: `Inicio.svelte`, `habito.ts`, `Habito.svelte`; resumo no fim do `Estudo.svelte`
- [x] Consultar (rever sem contar): `ui/src/lib/Consultar.svelte`, botão em Baralhos
- [x] Aviso de novos rápido demais: `Inicio.svelte`
- [x] Ouvir os cartões revisados hoje (escuta): `Escuta.svelte`, modo `hoje` no núcleo
- [x] Teclado: atalhos completos e lista de atalhos: `ui/src/lib/Atalhos.svelte` (Ajustes e tecla ? no estudo); Alt+1..5, Alt+N
- [x] Leitura ajustável (tamanho, espaçamento, largura): `Ler.svelte`, "Ajustar a leitura"
- [x] Exportar as palavras conhecidas (CSV): Relatórios, aba Prática

### Fase 2
- [x] Cartão que começa pelo áudio (opção na fábrica): `Fabrica.svelte`, `fabrica.ts`
- [x] Importador de legendas (.srt/.vtt + áudio/vídeo local; navegar, repetir, velocidade, capturar): `Legendas.svelte`, `legendas.ts`
- [x] Frase-âncora com transferência (frase nova depois da resposta, fora do FSRS): `FraseAncora.svelte` (tecla F no estudo)
- [x] Registro de experimentos e relatório da prática: sorteio do cartão de ouvir na fábrica; `RelatorioPratica.svelte`
- [x] Tocar as palavras que ouviu, na ordem: `OrdemOuvida.svelte`
- [x] Produção em escada (escolher → blocos → digitar): `Escada.svelte`
- [x] Recall graduado em áudio (português → pausa → inglês) na escuta: `Escuta.svelte` (ordem português → inglês; repetição a 2 e 6 cartões)
- [x] Histórias e "rádio" com perguntas de compreensão: `Historias.svelte`, `PerguntasTexto.svelte`, `leitura.ts`
- [x] Toque no verbo: formas/conjugação no dicionário do leitor: `Ler.svelte` (formas.json invertido, filtrado pela frequência)

### Fase 3
- [x] Vozes geradas no Windows (Kokoro) para pares, diálogos e ditado: `conteudo/ferramentas/vozes.py`
- [x] Pares mínimos com várias vozes (HVPT), fora do FSRS: `Pares.svelte`, `pares.json`
- [x] Leitor com áudio por frase (frase destacada, parar no fim, velocidade): `TocadorFrases.svelte` no leitor e nas histórias
- [x] Shadowing simples (loop, velocidade, 3 tentativas) e dublagem de legenda: `ShadowingFrase.svelte`; dublagem em `Legendas.svelte`
- [x] Diálogos por objetivo, desmontados e falados linha a linha: `Dialogos.svelte`, `dialogos.json`
- [x] Nivelamento por habilidade (faixa e incerteza): `Nivelamento.svelte`
- [x] Progresso compreensível (horas, vocabulário, cobertura, domínio por habilidade): `RelatorioPratica.svelte`

### Fase 4
- [x] Escrita curta com regras próprias, diff e banco de erros (correção por IA opcional): `Escrita.svelte`, `regras.ts`
- [x] IA com a chave do usuário: perguntar sobre a frase, reformular, diálogo por objetivo, lição a partir do material: `ConversaIa.svelte`, `ExplicarIa.svelte`, `ia.ts` (`respostaIa`)
- [x] Fala conectada (ditado com reduções): `Ditado.svelte` (modo conectada), `conectada.json`
- [x] Trilha aberta por capacidades e módulos por objetivo: `Trilha.svelte`, `dominio.ts`, `trilha.json`
- [x] Roleplay roteirizado offline: `Roleplay.svelte`, `roleplays.json`
- [x] Exercícios de sistema (transformar, corrigir, escolher a forma natural): `Sistema.svelte`, `sistema.json`
- [x] Produção oral sem modelo (responder, descrever imagem, recontar): `FalaLivre.svelte`, `fala.json`
- [x] Lição a partir do material da pessoa (texto, .txt, .srt, EPUB): `Licao.svelte`, `material.ts`
- [x] Plano por data (prova ou entrevista): `habito.ts`, Ajustes e Hoje
- [x] Retrospectiva do ano: `Retrospectiva.svelte`
- [x] Revisão por tema: `RevisaoTema.svelte`; etiqueta `tema::` na fábrica
- [x] Lembrete no app Windows: `habito.ts`, comando `avisar` em `casca/tauri/src/main.rs`

### Fechamento
- [x] svelte-check, testes do núcleo, oráculo, contraste, varredura de erros nos três modos: números em `docs/idioma.md`
- [x] App Windows e PWA recompilados; documentação; commit
