# 03: código das telas de estudo e de coleção

Agente 03, 19/12/2026. Escopo: `App.svelte`, `Inicio`, `Estudo`, `Baralhos`, `Dados`, `Ajuda` e os componentes e `.ts` que eles usam.

## Resumo

- Dois achados altos: um cartão cuja imagem tem `%` no nome deixa o estudo em branco e trava o baralho (confirmado); e um cartão suspenso não tem como voltar no Ritfer.
- Seis achados médios mudam o estudo do dia a dia, e cinco deles foram confirmados no app. A sessão de um baralho termina com cartões ainda em aprendizado. No iPhone não há como desfazer na tela de fim. O Ctrl+Z não funciona com o campo de digitar focado. O Consultar de um subbaralho vem vazio. O tempo do resumo congela. Abrir Metas regrava o hábito e pode apagar uma mudança feita em outro aparelho.
- Os demais são médios e baixos, lidos no código: o lembrete do Windows usa o dia em UTC, o Estudar agora dá uma mensagem errada quando só há cartões novos, o desfazer falha em silêncio, há corridas no gravador e no Começar, e a sequência de áudio para no primeiro arquivo que falha.

Contagem: 2 altos, 8 médios, 6 baixos.

## Achados

### 1. Imagem com `%` no nome deixa o estudo em branco e trava o baralho
- **Gravidade:** alto
- **Onde:** `ui/src/lib/cartao.ts:26` (e 50, 52, 95), chamado por `PalcoCartao.svelte:28-36`
- **Cenário:** um cartão tem `<img src="50% off.jpg">`. Isso acontece em decks antigos, compartilhados ou importados, que gravam o nome cru sem codificar o `%`. Ao abrir o baralho, `decodeURIComponent("50% off.jpg")` lança `URIError`, e o `$derived` do HTML quebra o palco. A tela de estudo fica só com o topo, sem cartão e sem botões. O cartão continua primeiro na fila, então o baralho (ou o Recuperação) não anda mais.
- **Evidência:** no PWA (8788), com uma cópia da coleção, criei esse cartão pelo Novo cartão e abri o baralho: apareceu `ERRO-PAGINA URIError: URI malformed` e a tela ficou vazia (`dados/capturas/r11/03-cartao-por-cento.png`). No dev, `documento('<img src="50% off.jpg">', …)` lança `URIError`.
- **Correção sugerida:** em `cartao.ts`, criar `const decod = (s) => { try { return decodeURIComponent(s) } catch { return s } }` e usá-la nas quatro chamadas. Vale também pôr um `<svelte:boundary>` em volta do `PalcoCartao` no `Estudo.svelte`, com uma mensagem e as ações Adiar e Editar, para que um cartão defeituoso nunca trave a sessão.
- **Confiança:** confirmado por teste.

### 2. Cartão suspenso não volta: não existe "reativar" no app
- **Gravidade:** alto
- **Onde:** `Estudo.svelte:452` (tecla S), `:621` e `:668`; `Baralhos.svelte:169` (atalho "Suspensos")
- **Cenário:** um toque em "Suspender", ou um S apertado sem querer, suspende o cartão. Depois que a sessão fecha, não há como reativar: a busca "Suspensos" só abre o editor da nota, e o núcleo não tem pedido para tirar a suspensão. Os textos prometem "não volta até você reativar" e "(Baralhos, Suspensos)". No iPhone, que é o uso principal, o cartão fica fora das revisões para sempre, a menos que se use o Anki do computador. No Anki, suspender fica no `@` e se desfaz pelo navegador de cartões.
- **Evidência:** `grep -i "reativ|unsuspend|restore_buried"` em `ui/src` e `crates/ritfer-core/src` só acha textos e o uso interno em `nota_idioma.rs:190`. Não há pedido exposto.
- **Correção sugerida:** criar o pedido `reativar` no `lib.rs`, chamando `restore_buried_and_suspended_cards`, e pôr um botão "Reativar" nos resultados da busca em `Baralhos.svelte`, ao menos quando `i.estado === "suspenso"`. Vale também trocar a tecla S por `@`, como no Anki, ou pedir confirmação.
- **Confiança:** lido no código (a ausência foi conferida por busca).

### 3. A sessão de um baralho acaba com cartões ainda em aprendizado
- **Gravidade:** médio
- **Onde:** `Estudo.svelte:152` (`metaFeita`), com a meta vinda de `Baralhos.svelte:86` e `Inicio.svelte:187`
- **Cenário:** a meta de um baralho é o número de cartões do momento (novos + aprendendo + revisar). Cada "De novo" conta uma batida, mas o cartão volta. No baralho Estresse (6 novos), respondi De novo 6 vezes: apareceu "Sessão concluída." com 6 cartões ainda em aprendizado. O Anki continua até a fila do baralho esvaziar. Depois de "Continuar estudando", o placar mostra "12 de 6".
- **Evidência:** saída do teste: `{"fim":"Sessão concluída.","placar":"6 de 6","contagens":"0 novos 6 aprendendo 0 revisar"}`; captura `dados/capturas/r11/03-fim-com-aprendendo.png`.
- **Correção sugerida:** em `Estudo.svelte`, com `origem === "baralho"`, não usar a meta como fim (fica só `acabou`), ou só concluir quando `contagens.aprendizado === 0`.
- **Confiança:** confirmado por teste (PWA, cópia da coleção).

### 4. No iPhone não dá para desfazer a última resposta
- **Gravidade:** médio
- **Onde:** `Estudo.svelte:509-565` (tela de fim sem Desfazer) e `:650-655`
- **Cenário:** o último cartão leva um toque errado e o estudo vai para a tela de fim, que não tem o botão Desfazer: ele só existe na área dos controles. No computador o Ctrl+Z ainda funciona, mas no celular não há teclado. Fora do estudo também não há desfazer, e o `feitos` some ao desmontar a tela.
- **Evidência:** o bloco `{#if metaFeita || acabou}` não tem botão de desfazer; só a tecla trata `Ctrl+Z` antes do teste de fim (`:439-441`).
- **Correção sugerida:** pôr na tela de fim um "Desfazer a última resposta" quando `feitos.length > 0`.
- **Confiança:** lido no código.

### 5. Ctrl+Z não desfaz a resposta quando o próximo cartão é de digitar
- **Gravidade:** médio
- **Onde:** `Estudo.svelte:438` e `:583-596`
- **Cenário:** você responde um cartão e o seguinte é de resposta digitada. O campo recebe o foco sozinho, e a tecla global ignora tudo o que nasce num input. O Ctrl+Z vai para o campo de texto e a resposta anterior não é desfeita. No Anki, o desfazer vale também com o campo de digitar.
- **Evidência:** teste no PWA: `D Ctrl+Z com campo focado: placar 4 de 6 -> 4 de 6`.
- **Correção sugerida:** no `onkeydown` do campo de digitar, tratar `Ctrl+Z` quando o campo estiver vazio (`digitado === ""`): `preventDefault()` e `desfazer()`.
- **Confiança:** confirmado por teste.

### 6. Consultar um subbaralho não acha nenhum cartão
- **Gravidade:** médio
- **Onde:** `Consultar.svelte:26`, aberto por `Baralhos.svelte:313` com `b.nome`
- **Cenário:** `b.nome` é só o nome da folha da árvore (`DeckTreeNode.name`, por exemplo "Casa"). A busca vira `deck:"Casa"`, que no Anki só casa com um baralho de primeiro nível. Consultar "Frases::Casa" mostra "Este baralho não tem cartões para consultar." Se existir outro baralho de primeiro nível com o mesmo nome, mostra os cartões dele.
- **Evidência:** pelo núcleo, `deck:"Casa"` → 0 cartões e `deck:"Frases::Casa"` → 300. Na tela: `dados/capturas/r11/03-consultar-subbaralho.png`.
- **Correção sugerida:** `Baralhos.svelte` precisa do caminho completo do baralho, montado na árvore (como faz `NovoCartao.svelte:43-49`), ou o Consultar pode buscar por `did:<id>`.
- **Confiança:** confirmado por teste.

### 7. Abrir Ajustes > Objetivo e metas regrava o hábito com mtime novo
- **Gravidade:** médio
- **Onde:** `lib/Habito.svelte:22-37`
- **Cenário:** ao montar, o `onMount` lê o hábito e liga `carregado`. O `$effect` então roda com o valor recém-lido e chama `gravarHabito`, e o núcleo carimba um `mtime` novo. Na junção por chave da sincronização vence o maior mtime (`sync.rs:165-166`). Se você mudou a meta no PC e, antes de o iPhone sincronizar, abre Metas no iPhone, o valor antigo do iPhone ganha e apaga a mudança do PC. A gravação também marca a coleção como modificada sem motivo.
- **Evidência:** com `config_ler ritfer:habito`, o mtime foi de `1797455022823` para `1797729581716` só por abrir a seção, e o valor continuou igual (`valor igual: true`).
- **Correção sugerida:** guardar um `gravado = JSON.stringify(...)` após a leitura e só gravar quando o texto mudar, como `Inicio.svelte:155-167` faz com o plano.
- **Confiança:** confirmado por teste (o efeito na sincronização foi lido no código).

### 8. "Tempo" e "Por cartão" do resumo congelam
- **Gravidade:** médio
- **Onde:** `Estudo.svelte:45` (`let tempos: number[] = []`, sem `$state`) e `:169-176`, `:201`
- **Cenário:** `duracao` e `segMedio` são `$derived` de uma variável que não é reativa. Elas ficam com o primeiro valor calculado. Depois de "Continuar estudando", ou de desfazer e responder de novo, o resumo repete o tempo antigo.
- **Evidência:** depois de 6 respostas, o resumo mostrava "Tempo 10 s, Por cartão 1,7 s". Depois de mais 6 respostas, com 1,5 s de pausa cada, mostrava "Respostas 12, Tempo 10 s, Por cartão 1,7 s" (`03-fim-tempo.png`).
- **Correção sugerida:** `let tempos = $state<number[]>([])`.
- **Confiança:** confirmado por teste.

### 9. "Estudar agora" sem revisões vencidas dá uma mensagem errada
- **Gravidade:** médio
- **Onde:** `Plano.svelte:32-41` e `:77`; `Inicio.svelte:191-198`; `plano.rs:46-49`
- **Cenário:** numa coleção só com cartões novos (alguém que acabou de criar os primeiros cartões), o botão principal "Estudar agora" (e o Enter, e a paleta) chama `planoAplicar`. O plano só pega `is:due`, então volta `encerrado`, e a tela diz "Não há mais revisões atrasadas. O baralho Recuperação foi removido." Ninguém tinha atraso nem Recuperação, e os novos não são estudados.
- **Evidência:** `BUSCA = "is:due -is:suspended -is:buried -deck:filtered"`. Com `vencidos = 0`, no modo prazo `cota = ceil(0/dias) = 0`.
- **Correção sugerida:** em `Inicio.svelte`, se `resumo.vencidos === 0`, fazer o botão abrir o baralho atual (ou o primeiro de `paraHoje`) com `estudarBaralho`, ou trocar o texto por "Nada vencido; estudar novos em …".
- **Confiança:** lido no código.

### 10. O lembrete do Windows usa o dia em UTC e some no dia seguinte
- **Gravidade:** médio
- **Onde:** `lib/habito.ts`, `vigiarLembrete` (`agora.toISOString().slice(0, 10)`); o mesmo vale para `Habito.svelte:43` (`hoje`)
- **Cenário:** em Brasília (UTC−3), depois das 21h o `toISOString` já dá a data de amanhã. Com o lembrete às 20h e o app aberto: às 20h a conferência grava o dia D; às 21h grava D+1, e avisa de novo se não houve estudo. No dia D+1, às 20h, a chave já é D+1 e o lembrete não sai.
- **Evidência:** a conta é determinística: `new Date(2026,11,19,21,0).toISOString()` → `"2026-12-20T00:00…"`.
- **Correção sugerida:** usar a data local (`${getFullYear()}-${getMonth()+1}-${getDate()}`) nas duas chamadas.
- **Confiança:** lido no código.

### 11. O desfazer falha em silêncio
- **Gravidade:** baixo
- **Onde:** `Estudo.svelte:408-433`
- **Cenário:** quando `nucleo.desfazer()` volta `ok: false`, nada acontece e nenhuma mensagem aparece. Isso ocorre se a pilha do Anki foi limpa: uma sincronização que começou no Hoje e terminou já no estudo chama `discard_undo_and_study_queues` (`rslib/src/sync/collection/normal.rs:86`), e o mesmo acontece em qualquer erro do núcleo e na virada do dia. O `feitos` continua cheio e o botão segue aceso. Uma exceção não tem `catch` e vira rejeição sem tratamento.
- **Correção sugerida:** tratar o `else` e o `catch` com um aviso, por exemplo "Não há mais o que desfazer (a coleção sincronizou)", e zerar o `feitos`.
- **Confiança:** lido no código.

### 12. "Começar" sem estado de ocupado
- **Gravidade:** baixo
- **Onde:** `Inicio.svelte:191-206` e `:185-188` (também `Baralhos.svelte:84-87`)
- **Cenário:** a sincronização automática sai 4 s depois de abrir o app e prende o núcleo. Um toque em "Estudar agora" fica sem resposta visível até ela acabar. Quem toca de novo enfileira um segundo `planoAplicar` e um segundo `onestudar`. Um erro em `estudarBaralho` também não aparece.
- **Correção sugerida:** criar `let comecando = $state(false)`, desligar o botão e trocar o texto para "Abrindo…"; pôr um `try/catch` com aviso em `estudarBaralho`.
- **Confiança:** suspeita (lida no código, não reproduzida).

### 13. Um áudio que falha corta o resto da sequência
- **Gravidade:** baixo
- **Onde:** `Estudo.svelte:266-268`
- **Cenário:** um cartão tem `[sound:a.mp3][sound:b.mp3]` e `a.mp3` não existe ou não toca. O `play().catch(() => {})` engole o erro, o `onended` nunca dispara, e nem `b.mp3` nem a leitura `{{tts}}` tocam. O Anki pula o arquivo ausente.
- **Correção sugerida:** `tocando.onerror = proximo` e `.catch(proximo)`. Isso só vale para erros de mídia; com `NotAllowedError` (o iPhone sem gesto), é melhor parar.
- **Confiança:** lido no código.

### 14. Gravador: dois toques abrem dois microfones
- **Gravidade:** baixo
- **Onde:** `Estudo.svelte:313-332`; `voz.ts:186-201`
- **Cenário:** enquanto `gravar()` espera o `getUserMedia`, `gravacao` ainda é `null`. Um segundo toque em G (ou no botão) inicia outra gravação, e a primeira nunca é parada: o microfone fica aberto até fechar o app. O mesmo acontece se a tela sair durante a espera. Ao parar, `tocar(...)` usa o `cartao` do momento, que pode já ser o seguinte.
- **Correção sugerida:** criar uma flag `abrindoMic` e, depois do `await`, conferir se a tela ainda existe; senão, chamar `parar()`.
- **Confiança:** suspeita.

### 15. Oclusão: URL blob não liberada e arrasto preso
- **Gravidade:** baixo
- **Onde:** `lib/Oclusao.svelte:49-51` e `:138`
- **Cenário:** a URL da imagem só é revogada quando se troca a imagem, não ao sair da tela. Fotos grandes ficam na memória até recarregar. Também não há `onpointercancel`: no toque, um cancelamento deixa `desenhando` ativo e o próximo movimento continua a máscara.
- **Correção sugerida:** criar `$effect(() => () => url && URL.revokeObjectURL(url))` e `onpointercancel={() => (desenhando = null)}`.
- **Confiança:** lido no código.

### 16. O aviso de voz manda abrir o Windows também no iPhone
- **Gravidade:** baixo
- **Onde:** `Estudo.svelte:262`
- **Cenário:** "Este aparelho não tem voz para en-US. No Windows: Configurações > Hora e idioma > Fala." aparece em qualquer sistema.
- **Correção sugerida:** escolher o texto pela plataforma (no iOS: Ajustes > Acessibilidade > Conteúdo Falado > Vozes).
- **Confiança:** lido no código.

## O que está bom

- No estudo, `ocupado` é ligado de forma síncrona antes de cada `await`, e os botões ficam desligados: dois toques não respondem duas vezes.
- O tempo com a caixa de edição aberta é descontado do cartão. O teto de tempo por resposta fica com o próprio rslib (`cap_answer_secs`), igual ao Anki.
- `$effect` com limpeza de timers e ouvintes em `PalcoCartao`, `TelaAnki`, `App` e `Dados`. Não achei laço de efeito.
- A busca em `Baralhos` descarta respostas velhas (`pedido`).
- `sincronizarSozinho` não começa durante o estudo.

## O que não consegui verificar

- O gravador e o áudio no iPhone de verdade (itens 13 e 14): o Chromium sem tela não tem microfone.
- O efeito do item 7 numa sincronização real com dois aparelhos (não há conta de teste).
- O lembrete do Windows (item 10) no app Tauri.
- **Efeito colateral do teste:** no servidor de desenvolvimento (coleção compartilhada), 4 cartões do baralho Estresse ficaram em aprendizado com uma resposta "De novo" minha. O Ctrl+Z não os desfez justamente por causa do item 5. Os testes seguintes rodaram numa cópia própria no PWA, num perfil que já foi apagado.
