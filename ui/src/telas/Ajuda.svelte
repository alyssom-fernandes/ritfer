<!--
  Ritfer: Ajuda. As dúvidas comuns por tema, cada uma fechada até ser aberta, com uma busca,
  e os atalhos de teclado no fim. Substitui a visita guiada pela barra do topo.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Atalhos from "../lib/Atalhos.svelte";

  let { onir }: { onir?: (area: "inicio" | "ler" | "baralhos" | "relatorios" | "dados", secao?: string) => void } = $props();

  type Item = { p: string; r: string; ir?: { rotulo: string; area: "inicio" | "ler" | "baralhos" | "relatorios" | "dados"; secao?: string } };
  const GRUPOS: { tema: string; itens: Item[] }[] = [
    { tema: "Começar", itens: [
      { p: "O que é o Ritfer?", r: "Um app de cartões de memória compatível com o Anki: usa o mesmo núcleo, abre a mesma coleção e sincroniza com o AnkiWeb. Por cima, tem leitura e prática de inglês." },
      { p: "Como eu estudo?", r: "Em Hoje, aperte Estudar agora. A Sessão de hoje junta as revisões do dia; quando há muito atraso, ela espalha o atraso por alguns dias, e o cartão mostra a data em que você fica em dia.", ir: { rotulo: "Ir para Hoje", area: "inicio" } },
      { p: "O que significam De novo, Difícil, Bom e Fácil?", r: "De novo: não lembrou, o cartão volta logo. Difícil: lembrou com esforço. Bom: lembrou. Fácil: lembrou sem esforço, o intervalo cresce mais. Se preferir, Ajustes, Estudo troca para dois botões (não lembrei e lembrei).", ir: { rotulo: "Abrir Ajustes, Estudo", area: "dados", secao: "estudo" } },
      { p: "Posso estudar um baralho só?", r: "Pode. Em Hoje, escolha o baralho na lista ao lado da sessão, ou abra Baralhos e clique nele." },
    ] },
    { tema: "Sincronização", itens: [
      { p: "Como ligo a sincronização?", r: "Em Ajustes, Conta e sincronização, entre com a sua conta do AnkiWeb (a mesma do Anki e do AnkiDroid). A senha não fica gravada: o aparelho guarda só a chave de sessão.", ir: { rotulo: "Abrir a Conta", area: "dados", secao: "conta" } },
      { p: "Preciso sincronizar toda vez?", r: "Não. Com a conta ligada, o Ritfer sincroniza sozinho alguns segundos depois de abrir, quando a internet volta, ao sair do estudo e ao voltar depois de um tempo fora. Enquanto sincroniza, o app espera por ela; por isso ela nunca roda no meio do estudo. O botão Sincronizar agora fica para quando você quiser forçar." },
      { p: "O que é a sincronização completa (um lado substitui o outro)?", r: "Às vezes o AnkiWeb não consegue juntar as mudanças dos dois lados: na primeira vez, ou depois de uma mudança na estrutura da coleção. Aí um lado inteiro substitui o outro. Quando um dos lados está vazio, o Ritfer escolhe sozinho; quando os dois têm dados, ele mostra quantos cartões cada um tem e pergunta. Antes de qualquer troca, guarda um backup deste aparelho." },
      { p: "A prática de inglês sincroniza?", r: "Não: exercícios, erros e palavras guardadas ficam neste aparelho. Para levar a outro, use Exportar toda a prática, em Relatórios, Prática de inglês, e importe no outro aparelho.", ir: { rotulo: "Ir para Relatórios", area: "relatorios" } },
    ] },
    { tema: "Cartões e baralhos", itens: [
      { p: "Como crio um cartão?", r: "Novo cartão, na barra do topo (ou Alt N). Para esconder partes de uma imagem, use Cartão com imagem, em Baralhos." },
      { p: "Como acho um cartão?", r: "Na busca de Baralhos. Ela aceita a sintaxe de busca do Anki, como deck:Frases ou tag:verbo.", ir: { rotulo: "Ir para Baralhos", area: "baralhos" } },
      { p: "Onde mudo os limites diários, a retenção e o FSRS?", r: "Nas Opções de cada baralho, em Baralhos. É a mesma tela do Anki do computador, com o simulador de carga e a otimização do FSRS." },
      { p: "Um cartão vive dando errado. O que faço?", r: "Relatórios lista os cartões-problema. Costuma ser o cartão: frase longa, duas palavras novas, sentido ambíguo. Reescreva (E no estudo edita) ou suspenda os que não valem o custo." },
    ] },
    { tema: "Inglês", itens: [
      { p: "O que é a porcentagem em cada texto?", r: "A parte das palavras do texto que o app estima que você já sabe, pelos seus cartões, pelo teste de vocabulário e pelas palavras marcadas como já sei. Perto de 95%, a leitura flui; abaixo de 90%, pede consultas." },
      { p: "Como transformo uma palavra do texto em cartão?", r: "No leitor, toque na palavra para ver o significado e separe as que quer aprender: o app cria um cartão para cada uma." },
      { p: "A prática mexe nas minhas revisões?", r: "Não. Os exercícios de Praticar ficam fora do baralho; os erros voltam até você acertar três vezes seguidas." },
      { p: "Para que serve a Trilha?", r: "Mostra o que você já consegue fazer em inglês, capacidade por capacidade, com o domínio medido pelos exercícios. Dá para começar por qualquer uma." },
    ] },
    { tema: "Dados e aparelhos", itens: [
      { p: "Onde ficam os meus dados?", r: "Neste aparelho. O Ritfer não tem servidor próprio, conta, anúncio nem rastreador. Só sai alguma coisa quando você sincroniza, usa a IA com a sua chave, liga a voz do Google ou abre um link." , ir: { rotulo: "Ver Privacidade", area: "dados", secao: "privacidade" } },
      { p: "Como faço backup?", r: "Em Ajustes, Dados e backups, Criar backup agora. O Ritfer também guarda um sozinho antes de trocar a coleção, e mantém os mais recentes.", ir: { rotulo: "Abrir Dados e backups", area: "dados", secao: "dados" } },
      { p: "Se eu voltar para o Anki, perco o meu histórico?", r: "Não. Em Ajustes, Dados e backups, Levar para o Anki gera um arquivo .colpkg com os cartões, todas as revisões, o agendamento e a mídia. No Anki do computador, Arquivo, Importar: a coleção de lá é trocada por esta (o Anki guarda um backup da anterior). Quem usa os dois ao mesmo tempo liga a sincronização com o AnkiWeb, que junta os dois lados.", ir: { rotulo: "Abrir Dados e backups", area: "dados", secao: "dados" } },
      { p: "Funciona sem internet?", r: "Funciona: os cartões, a leitura e a prática ficam no aparelho, e as revisões sobem quando a conexão volta. O áudio dos exercícios precisa ser baixado antes, em Ajustes, Voz e áudio.", ir: { rotulo: "Abrir Voz e áudio", area: "dados", secao: "voz" } },
      { p: "Como instalo no iPhone?", r: "No Safari, abra o Ritfer, toque em Compartilhar e em Adicionar à Tela de Início. Instalado, o app abre em tela cheia e o Safari não apaga os dados dele por falta de uso (o que faz com sites não instalados depois de 7 dias)." },
    ] },
  ];

  const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  let busca = $state("");
  const visiveis = $derived.by(() => {
    const q = semAcento(busca.trim());
    if (!q) return GRUPOS;
    return GRUPOS.map((g) => ({ ...g, itens: g.itens.filter((i) => semAcento(`${i.p} ${i.r}`).includes(q)) })).filter((g) => g.itens.length);
  });
</script>

<div class="pagina ajuda">
  <header class="pagina-cabeca">
    <h1 tabindex="-1">Ajuda</h1>
    <input class="busca" type="search" placeholder="Buscar uma dúvida" aria-label="Buscar uma dúvida" bind:value={busca} />
  </header>

  <div class="grupos">
    {#each visiveis as g (g.tema)}
      <section class="bloco" aria-label={g.tema}>
        <h2>{g.tema}</h2>
        {#each g.itens as i (i.p)}
          <details open={!!busca.trim()}>
            <summary>{i.p}</summary>
            <p>{i.r}</p>
            {#if i.ir && onir}<button class="link" onclick={() => onir(i.ir!.area, i.ir!.secao)}>{i.ir.rotulo} →</button>{/if}
          </details>
        {/each}
      </section>
    {/each}
    {#if !visiveis.length}<p class="nada">Nenhuma dúvida com "{busca}".</p>{/if}
  </div>

  {#if !busca.trim()}
    <section class="bloco atalhos" aria-labelledby="t-atalhos">
      <h2 id="t-atalhos">Atalhos de teclado</h2>
      <Atalhos />
    </section>
  {/if}
</div>

<style>
  .busca { font: inherit; color: var(--tinta); background: var(--superficie); border: 1px solid var(--linha-forte); border-radius: var(--r-controle); padding: 10px 14px; width: min(100%, 26rem); }
  .busca:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }
  .grupos { columns: 3 380px; column-gap: var(--e4); }
  .grupos > section { break-inside: avoid; margin: 0 0 var(--e4); padding: var(--e4) var(--e5); }
  h2 { margin: 0 0 var(--e2); font-size: var(--t1); font-weight: var(--peso-titulo); font-stretch: var(--largura-titulo); }
  details { border-top: 1px solid var(--linha); }
  summary { cursor: pointer; padding: 12px 0; font-weight: 560; list-style: none; display: flex; justify-content: space-between; gap: var(--e3); }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: "+"; color: var(--grafite); font-weight: 400; }
  details[open] summary::after { content: "−"; }
  details p { margin: 0 0 var(--e2); color: var(--grafite); max-width: 62ch; }
  .link { margin: 0 0 var(--e3); padding: 0; border: 0; background: none; color: var(--ritmo); font-weight: 600; cursor: pointer; }
  .nada { color: var(--grafite); }
  .atalhos { padding: var(--e4) var(--e5); }
  .atalhos :global(.atalhos) { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: var(--e5); }
  /* no toque não há teclado: a lista de atalhos só alongaria a página no celular */
  @media (hover: none) and (pointer: coarse) { .atalhos { display: none; } }
  @media (pointer: coarse) { .link { min-height: 44px; padding-right: 8px; } summary { min-height: 44px; align-items: center; } }
  @media (max-width: 44.9375em) {
    .grupos > section, .atalhos { padding: var(--e3) var(--e4); }
  }
</style>
