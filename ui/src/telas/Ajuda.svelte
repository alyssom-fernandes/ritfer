<!--
  Ritfer: Ajuda. As dúvidas comuns por tema, cada uma fechada até ser aberta, com uma busca,
  e os atalhos de teclado no fim. Substitui a visita guiada.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Icone from "../lib/Icone.svelte";
  import Atalhos from "../lib/Atalhos.svelte";

  let { onir }: { onir?: (area: "inicio" | "ler" | "baralhos" | "relatorios" | "dados", secao?: string) => void } = $props();

  /** `chaves`: outras palavras com que se procura isto; `teclas`: a resposta traz a lista de atalhos */
  type Item = { p: string; r: string; chaves?: string; teclas?: boolean; ir?: { rotulo: string; area: "inicio" | "ler" | "baralhos" | "relatorios" | "dados"; secao?: string } };
  const GRUPOS: { tema: string; itens: Item[] }[] = [
    { tema: "Começar", itens: [
      { p: "O que é o Ritfer?", r: "Um app de cartões de memória compatível com o Anki: usa o mesmo núcleo, abre a mesma coleção e sincroniza com o AnkiWeb. Por cima, tem leitura e prática de línguas, cada uma com textos, exercícios e dicionário." },
      { p: "Como eu estudo?", r: "Em Hoje, toque em Começar. A sessão traz os cartões que voltam hoje, os que ficaram para trás e alguns novos, uma matéria por vez.", ir: { rotulo: "Ir para Hoje", area: "inicio" } },
      { p: "O que significam De novo, Difícil, Bom e Fácil?", r: "De novo: não lembrou, o cartão volta logo. Difícil: lembrou com esforço. Bom: lembrou. Fácil: lembrou sem esforço, o intervalo cresce mais. Se preferir, Ajustes, Estudo troca para dois botões (não lembrei e lembrei).", ir: { rotulo: "Abrir Ajustes, Estudo", area: "dados", secao: "estudo" } },
      { p: "Posso estudar um baralho só?", r: "Pode. Em Hoje, toque na matéria. Para um baralho dentro dela, abra Matérias, toque no baralho e em Estudar agora." },
      { p: "Dá para aumentar a letra dos cartões?", r: "Dá. Em Ajustes, Aparência, o Tamanho vai de 80% a 150% e vale para todos os cartões deste aparelho. Ali também fica Usar a letra do Ritfer: desligada, os cartões com o visual padrão do Anki ficam com a letra do próprio modelo, como no Anki.", ir: { rotulo: "Abrir Aparência", area: "dados", secao: "aparencia" } },
      { p: "Como funciona a sequência de dias?", r: "Um cartão ou um exercício de língua faz o dia contar, e o foguinho acende. Cada 7 dias de estudo guardam uma folga, até 2: um dia sem estudo gasta uma. Sem folga, estudar no dia seguinte mantém a sequência, uma vez a cada 30 dias. O recorde e o total de dias estudados nunca zeram. Cada marco dá um título, que fica mesmo quando a sequência recomeça: Faísca (3 dias seguidos), Chama (7), Labareda (14), Fogueira (30), Forja (100), Farol (180), Sol (365), Estrela (500) e Constelação (1.000).", ir: { rotulo: "Ir para Progresso", area: "relatorios" } },
      { p: "Juntei muitos atrasados. Preciso fazer tudo hoje?", chaves: "plano recuperar acumulado prazo", r: "Não. Quando os atrasados são muitos, Hoje oferece um plano: terminar em alguns dias ou estudar alguns minutos por dia. O plano só existe se você escolher, e dá para mudar. A data de ficar em dia sai do seu ritmo: é uma estimativa.", ir: { rotulo: "Ir para Hoje", area: "inicio" } },
      { p: "Posso descansar num dia fixo da semana?", r: "Pode. Em Ajustes, Metas e sequência, marque os dias de descanso: eles não contam nem quebram a sequência, de hoje em diante. Se quiser, o Ritfer também marca menos revisões nesses dias, em todas as predefinições (são os dias leves do Anki).", ir: { rotulo: "Abrir Metas e sequência", area: "dados", secao: "metas" } },
      { p: "Dá para ser lembrado à noite no iPhone?", r: "Dá, no Ritfer instalado na tela de início: em Ajustes, Lembretes, Lembrete à noite. O aviso chega na hora escolhida só nos dias sem estudo, um por dia, e para depois de 7 dias seguidos sem estudo. Para isso, um servidor do Ritfer guarda o endereço de aviso do aparelho, a hora, o fuso e a data do último dia com estudo; nada dos cartões. Desligar apaga o registro, e sem uso por 60 dias ele some sozinho.", ir: { rotulo: "Abrir Lembretes", area: "dados", secao: "lembretes" } },
      { p: "Tenho prova. Dá para estudar tudo de uma vez?", chaves: "prova concurso limite novos por dia hoje liberar data", r: "Dá. Os cartões novos entram aos poucos, com um limite por dia em cada baralho. Quando o limite segura algum, Hoje diz quantos esperam e libera com um toque, só naquele dia. O Ritfer ainda não tem uma data de prova para dividir o estudo até lá.", ir: { rotulo: "Ir para Hoje", area: "inicio" } },
      { p: "Quais são os atalhos de teclado?", chaves: "atalho teclas tecla computador", teclas: true, r: "Em qualquer tela, a tecla ? mostra esta lista." },
    ] },
    { tema: "Sincronização", itens: [
      { p: "Como ligo a sincronização?", r: "Em Ajustes, Conta e sincronização, entre com a sua conta do AnkiWeb (a mesma do Anki e do AnkiDroid). A senha não fica gravada: o aparelho guarda só a chave de sessão.", ir: { rotulo: "Abrir a Conta", area: "dados", secao: "conta" } },
      { p: "Preciso sincronizar toda vez?", r: "Não. Com a conta ligada, o Ritfer sincroniza sozinho alguns segundos depois de abrir, quando a internet volta, ao sair do estudo e ao voltar depois de um tempo fora. Enquanto sincroniza, o app espera por ela; por isso ela nunca roda no meio do estudo. O botão Sincronizar agora fica para quando você quiser forçar." },
      { p: "O que é a sincronização completa (um lado substitui o outro)?", r: "Às vezes o AnkiWeb não consegue juntar as mudanças dos dois lados: na primeira vez, ou depois de uma mudança na estrutura da coleção. Aí um lado inteiro substitui o outro. Quando um dos lados está vazio, o Ritfer escolhe sozinho; quando os dois têm dados, ele diz o que muda e pergunta qual fica. Antes de qualquer troca, guarda um backup deste aparelho." },
      { p: "A prática das línguas sincroniza?", r: "Não: exercícios, erros e palavras guardadas ficam neste aparelho. Só os números dos dias com prática vão com a coleção, para a semana e a sequência serem as mesmas nos aparelhos. Para levar a prática a outro aparelho, use Exportar toda a prática, em Progresso, na parte da prática, e importe no outro.", ir: { rotulo: "Ir para Progresso", area: "relatorios" } },
    ] },
    { tema: "Cartões e baralhos", itens: [
      { p: "Como crio um cartão?", chaves: "criar novo adicionar imagem lacuna", r: "No + da barra de baixo; no computador, em Criar ou na tecla N. Para esconder partes de uma imagem, use Cartão com imagem, em Matérias." },
      { p: "Fiz algo sem querer. Como desfaço?", chaves: "desfazer voltar atrás ctrl z apaguei excluí errado", r: "Toque em Desfazer no aviso que aparece depois da ação. No computador, Ctrl Z desfaz a última ação em qualquer tela: responder, mover, suspender, excluir ou importar." },
      { p: "Onde mudo quantos cartões novos por dia?", chaves: "novos por dia limite diário quantidade máximo opções", r: "Em Matérias, toque no baralho e em Opções. O número vale para os próximos dias; para hoje só, use o que aparece em Hoje quando há cartões esperando.", ir: { rotulo: "Ir para Matérias", area: "baralhos" } },
      { p: "Dá para renomear, mover ou excluir um baralho?", chaves: "renomear nome mover apagar excluir baralho organizar", r: "Dá. Em Matérias, toque no baralho: as três ações ficam ali. Excluir leva os cartões junto, e dá para desfazer.", ir: { rotulo: "Ir para Matérias", area: "baralhos" } },
      { p: "Como trago uma planilha ou um baralho de outra pessoa?", chaves: "importar planilha csv excel apkg colpkg arquivo lista", r: "Em Ajustes, Dados e backups, Importar. A planilha (CSV ou texto) mostra uma prévia antes de entrar, e um baralho .apkg se junta aos seus.", ir: { rotulo: "Abrir Dados e backups", area: "dados", secao: "dados" } },
      { p: "Como mando um baralho para alguém?", chaves: "exportar compartilhar enviar apkg txt baralho colega", r: "Em Matérias, toque no baralho e em Exportar: sai um arquivo que o Anki e o Ritfer abrem. A coleção inteira sai em Ajustes, Dados e backups.", ir: { rotulo: "Ir para Matérias", area: "baralhos" } },
      { p: "Posso mudar o tipo de nota, os campos ou o modelo?", chaves: "tipo de nota modelo campo campos html css template", r: "Ainda não aqui. O Ritfer usa os tipos que vieram do Anki do jeito que estão. Para criar campos ou mexer no modelo, mude no Anki do computador e sincronize." },
      { p: "Como acho um cartão?", chaves: "buscar procurar pesquisar", r: "Na lupa do alto; no computador, em Buscar ou na tecla B. Escreva uma palavra do cartão. Quem vem do Anki pode usar a busca dele, como deck:Frases ou tag:verbo.", ir: { rotulo: "Ir para Matérias", area: "baralhos" } },
      { p: "O que é o FSRS e como ligo?", chaves: "retenção algoritmo agendamento otimizar opções avançadas", r: "É um jeito de marcar o dia de cada cartão que aprende com as suas respostas. Para ligar ou ajustar: Matérias, toque num baralho, Opções, Todas as opções do Anki, FSRS. Vale para todos os baralhos.", ir: { rotulo: "Ir para Matérias", area: "baralhos" } },
      { p: "Quanto eu deveria lembrar?", r: "Perto de 90 em cada 100 cartões. Bem acima disso, você revisa mais do que precisa; abaixo de 85, vale rever os cartões que mais escapam. O seu número fica no alto de Progresso.", ir: { rotulo: "Ir para Progresso", area: "relatorios" } },
      { p: "Um cartão vive dando errado. O que faço?", r: "Progresso mostra os que mais escapam. Costuma ser o cartão: frase longa, duas palavras novas, sentido ambíguo. Reescreva (E no estudo edita) ou suspenda os que não valem o custo." },
    ] },
    { tema: "Línguas", itens: [
      { p: "Como estudo outra língua?", chaves: "espanhol francês alemão japonês inglês trocar baixar pacote idioma", r: "Em Matérias, toque em Nova matéria e escolha a língua. O pacote dela, com textos, exercícios e dicionário, fica no aparelho; o tamanho aparece antes de baixar. Dá para ter mais de uma, e cada uma guarda o próprio progresso.", ir: { rotulo: "Ir para a leitura", area: "ler" } },
      { p: "O que querem dizer A1, A2, B1 e B2?", chaves: "nível iniciante básico intermediário avançado", r: "São os níveis de língua mais usados no mundo: A1 é iniciante, A2 básico, B1 intermediário e B2 avançado. Não sabe o seu? Na aba Ler, o teste de palavras diz que textos combinam com você.", ir: { rotulo: "Ir para a leitura", area: "ler" } },
      { p: "O que é a porcentagem em cada texto?", r: "Ela aparece depois do teste de palavras ou quando os seus cartões já bastam para estimar. É a parte das palavras do texto que o app estima que você já sabe, pelos seus cartões, pelo teste e pelas palavras marcadas como já sei. Perto de 95%, a leitura flui; abaixo de 90%, pede consultas." },
      { p: "Como transformo uma palavra do texto em cartão?", r: "No leitor, toque na palavra para ver o significado e em Criar o cartão: a frase do texto vai junto. O aviso diz se ela aparece no estudo de hoje." },
      { p: "A prática mexe nas minhas revisões?", r: "Não. Os exercícios de Praticar ficam fora do baralho; os erros voltam até você acertar três vezes seguidas." },
      { p: "Para que serve a Trilha?", r: "Mostra o que você já consegue fazer na língua, capacidade por capacidade, com o domínio medido pelos exercícios. Dá para começar por qualquer uma." },
    ] },
    { tema: "Dados e aparelhos", itens: [
      { p: "Onde ficam os meus dados?", r: "Neste aparelho. O Ritfer não tem conta, anúncio nem rastreador, e seus cartões não vão para servidor do Ritfer. Só sai alguma coisa quando você sincroniza, usa a IA com a sua chave, liga a voz do Google, liga o lembrete à noite ou abre um link." , ir: { rotulo: "Ver Privacidade", area: "dados", secao: "privacidade" } },
      { p: "Como faço backup?", r: "Em Ajustes, Dados e backups, Criar backup agora. O Ritfer também guarda um sozinho antes de trocar a coleção, e mantém os mais recentes.", ir: { rotulo: "Abrir Dados e backups", area: "dados", secao: "dados" } },
      { p: "Se eu voltar para o Anki, perco o meu histórico?", r: "Não. Em Ajustes, Dados e backups, Levar para o Anki gera um arquivo .colpkg com os cartões, todas as revisões, o agendamento e a mídia. No Anki do computador, Arquivo, Importar: a coleção de lá é trocada por esta (o Anki guarda um backup da anterior). Quem usa os dois ao mesmo tempo liga a sincronização com o AnkiWeb, que junta os dois lados.", ir: { rotulo: "Abrir Dados e backups", area: "dados", secao: "dados" } },
      { p: "Funciona sem internet?", r: "Funciona: os cartões, a leitura e a prática ficam no aparelho, e as revisões sobem quando a conexão volta. Os textos e exercícios de uma língua ficam no aparelho quando você a escolhe; o áudio dela se baixa à parte, em Ajustes, Voz e áudio.", ir: { rotulo: "Abrir Voz e áudio", area: "dados", secao: "voz" } },
      { p: "Como instalo no iPhone?", r: "No Safari, abra o Ritfer, toque em Compartilhar e em Adicionar à Tela de Início. Instalado, o app abre em tela cheia e o Safari não apaga os dados dele por falta de uso (o que faz com sites não instalados depois de 7 dias)." },
    ] },
  ];

  const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  let busca = $state("");
  const visiveis = $derived.by(() => {
    // todas as palavras, em qualquer ordem; o plural acha o singular ("atalhos", "atalho")
    const q = semAcento(busca).split(/[^\p{L}\d]+/u).filter(Boolean).map((x) => (x.length > 4 ? x.replace(/s$/, "") : x));
    if (!q.length) return GRUPOS;
    const nota = (i: Item) => { const t = semAcento(`${i.p} ${i.chaves ?? ""}`); return q.every((x) => t.includes(x)) ? 2 : q.every((x) => `${t} ${semAcento(i.r)}`.includes(x)) ? 1 : 0; };
    // quem fala disso na pergunta vem antes de quem só cita na resposta
    return GRUPOS.map((g) => ({ ...g, melhor: Math.max(...g.itens.map(nota)), itens: g.itens.filter((i) => nota(i)).sort((a, b) => nota(b) - nota(a)) }))
      .filter((g) => g.itens.length).sort((a, b) => b.melhor - a.melhor);
  });
</script>

<div class="v-pagina ajuda">
  <h1 tabindex="-1">Ajuda</h1>
  <input class="v-busca" type="search" placeholder="Buscar uma dúvida" aria-label="Buscar uma dúvida" bind:value={busca} />

  <div class="grupos">
    {#each visiveis as g (g.tema)}
      <section aria-label={g.tema}>
        <h2>{g.tema}</h2>
        <div class="v-secoes">
          {#each g.itens as i (i.p)}
            <details open={!!busca.trim()}>
              <summary><span>{i.p.replace("De novo", "De\u00a0novo")}</span></summary>
              <p>{i.r}</p>
              {#if i.teclas && busca.trim()}<div class="atalhos-na-busca"><Atalhos /></div>{/if}
              {#if i.ir && onir}<button class="v-contorno" onclick={() => onir(i.ir!.area, i.ir!.secao)}>{i.ir.rotulo}<Icone nome="seta" tamanho={18} /></button>{/if}
            </details>
          {/each}
        </div>
      </section>
    {/each}
    {#if !visiveis.length}<p class="v-apoio">Nada com “{busca}”. Tente uma palavra só.</p>{/if}
  </div>

  {#if !busca.trim()}
    <section class="atalhos" aria-labelledby="t-atalhos">
      <h2 id="t-atalhos">Atalhos de teclado</h2>
      <Atalhos />
    </section>
  {/if}
</div>

<style>
  .v-busca { max-width: 460px; }
  .grupos { display: grid; gap: 34px; margin-top: 30px; }
  .ajuda h2 { margin: 0 0 6px; font-size: 24px; line-height: 1.2; font-weight: 740; font-stretch: 109%; letter-spacing: -0.018em; }
  details { padding: 0; }
  summary { text-wrap: balance; }
  details p { margin: 0 0 14px; font-size: 16.5px; line-height: 1.55; color: var(--grafite); text-wrap: pretty; }
  details .v-contorno { width: auto; min-height: 48px; margin-bottom: 18px; padding: 0 18px; font-size: 15.5px; }
  .atalhos-na-busca { margin-bottom: 18px; }
  /* no toque as teclas somem do app todo (tokens.css); aqui a pessoa procurou por elas */
  .atalhos-na-busca :global(kbd) { display: inline-block !important; }
  .atalhos { margin-top: 40px; }
  .atalhos :global(.atalhos) { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 24px; }
  /* no toque não há teclado: a lista de atalhos só alongaria a página no celular */
  @media (hover: none) and (pointer: coarse) { .atalhos { display: none; } }
  @media (min-width: 68.75em) { .ajuda > :is(.grupos, .atalhos) { max-width: 1040px; } .grupos { grid-template-columns: 1fr 1fr; gap: 40px 56px; align-items: start; } }
</style>
