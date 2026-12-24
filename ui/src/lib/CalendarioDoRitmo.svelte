<!--
  O calendário do ritmo: o mesmo ano da linha do ritmo, numa grade de dias (uma coluna por
  semana, de domingo a sábado), como o Review Heatmap do Anki. Cinco tons do acento pela
  quantidade de revisões do dia, relativa ao maior dia do ano; hoje ganha um contorno em tinta.
  Em telas estreitas a grade mostra as últimas 26 semanas, para os dias não ficarem miúdos; quem estuda há pouco vê só
  as semanas desde que começou (nove, no mínimo): meio ano de quadrados vazios não diz nada.
  Teclado: a grade recebe foco (Tab); as setas para os lados andam uma semana, para cima e
  para baixo um dia, Home vai ao primeiro dia e End a hoje. O dia escolhido é anunciado.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { dataDoDia } from "./diaDoAnki";
  import type { DiaHistorico } from "./nucleo";
  import { letra } from "./letra.svelte";

  let { dias, diasSemEstudar }: { dias: DiaHistorico[]; diasSemEstudar: number | null } = $props();

  // os dias aparecem só na primeira abertura do dia, como a linha do ritmo
  const hoje = dataDoDia();
  const desenhar = (() => {
    try {
      const primeira = localStorage.getItem("ritfer:calendario-desenhado") !== hoje.toDateString();
      localStorage.setItem("ritfer:calendario-desenhado", hoje.toDateString());
      return primeira;
    } catch {
      return true;
    }
  })();

  // a da janela serve de palpite: nascer com o ano inteiro e trocar para meio ano desenhava a grade duas vezes
  let largura = $state(Math.min(800, document.documentElement.clientWidth - 40));
  const desdeOComeco = $derived(Math.ceil((Math.max(0, ...dias.filter((d) => d.revisoes > 0).map((d) => d.dias_atras)) + 1) / 7) + 2);
  const semanas = $derived(Math.max(9, Math.min(largura < 560 ? 26 : 53, desdeOComeco)));
  // os quadrados aparecem um a um só na primeira vez: a grade que muda de tamanho não se redesenha
  let quieto = $state(!desenhar);
  onMount(() => { const t = setTimeout(() => (quieto = true), 1500); return () => clearTimeout(t); });

  const CEL = 12; // lado do dia
  const PASSO = 15; // dia + vão
  // o rótulo acompanha a letra do aparelho até onde o quadrado comporta
  const maior = $derived(Math.min(1.4, Math.max(1, letra.aparelho)));
  const ESQ = $derived(30 * maior); // rótulos dos dias da semana
  const TOPO = $derived(20 * maior); // rótulos dos meses

  const formatoDia = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const formatoMes = new Intl.DateTimeFormat("pt-BR", { month: "short" });

  const porAtras = $derived.by(() => {
    const m = new Map<number, number>();
    for (const d of dias) m.set(d.dias_atras, d.revisoes);
    return m;
  });

  // a grade termina na semana de hoje; a última coluna vai de domingo até hoje
  const celulas = $derived.by(() => {
    const total = (semanas - 1) * 7 + hoje.getDay() + 1;
    const lista: { atras: number; col: number; lin: number; n: number; data: Date }[] = [];
    for (let i = 0; i < total; i++) {
      const atras = total - 1 - i;
      const data = new Date(hoje);
      data.setDate(hoje.getDate() - atras);
      lista.push({ atras, col: Math.floor(i / 7), lin: i % 7, n: porAtras.get(atras) ?? 0, data });
    }
    return lista;
  });
  const maximo = $derived(Math.max(1, ...celulas.map((c) => c.n)));
  function nivel(n: number) {
    if (n === 0) return 0;
    const r = n / maximo;
    return r <= 0.15 ? 1 : r <= 0.4 ? 2 : r <= 0.7 ? 3 : 4;
  }

  const meses = $derived.by(() => {
    const marcas: { col: number; rotulo: string }[] = [];
    let ultimo = -1;
    for (const c of celulas) {
      if (c.data.getDate() <= 7 && c.lin === 0 && c.data.getMonth() !== ultimo) {
        ultimo = c.data.getMonth();
        if (c.col <= semanas - 3) marcas.push({ col: c.col, rotulo: formatoMes.format(c.data).replace(".", "") });
      }
    }
    return marcas;
  });

  const estudados = $derived(celulas.filter((c) => c.n > 0).length);
  const pausa = $derived(diasSemEstudar !== null && diasSemEstudar >= 7 ? diasSemEstudar : 0);

  let foco = $state<number | null>(null); // índice em celulas
  function tecla(e: KeyboardEvent) {
    const passo: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
    const ultimo = celulas.length - 1;
    let novo: number | null = null;
    if (e.key in passo) novo = (foco ?? ultimo) + passo[e.key];
    else if (e.key === "Home") novo = 0;
    else if (e.key === "End") novo = ultimo;
    if (novo === null) return;
    e.preventDefault();
    foco = Math.max(0, Math.min(ultimo, novo));
  }
  const focada = $derived(foco === null ? null : celulas[foco] ?? null);
  const descricao = $derived.by(() => {
    if (!focada) return "";
    const quando = focada.atras === 0 ? `hoje, ${formatoDia.format(focada.data)}` : formatoDia.format(focada.data);
    return focada.n ? `${focada.n} ${focada.n === 1 ? "revisão" : "revisões"} em ${quando}` : `Nenhuma revisão em ${quando}`;
  });
  const DIAS_SEMANA = ["", "seg", "", "qua", "", "sex", ""];

  // o ponteiro escolhe o dia pela posição (sem depender de acertar o quadrado, entre os vãos)
  let svg: SVGSVGElement;
  function mover(e: PointerEvent) {
    const r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) * (ESQ + semanas * PASSO)) / r.width - ESQ;
    const y = ((e.clientY - r.top) * (TOPO + 7 * PASSO)) / r.height - TOPO;
    if (x < 0 || y < 0) { foco = null; return; }
    const i = Math.floor(x / PASSO) * 7 + Math.min(6, Math.floor(y / PASSO));
    foco = i < celulas.length ? i : null;
  }
  // os rótulos ficam em 11 px de tela (vezes a letra do aparelho), qualquer que seja a largura da grade
  /** com poucas semanas, o quadrado não cresce além do que tem no ano inteiro; com meses de história, a grade enche a página */
  const cheio = $derived((ESQ + semanas * PASSO) * (semanas >= 30 ? 1.9 : 1.25));
  const escala = $derived((ESQ + semanas * PASSO) / Math.max(1, Math.min(largura, cheio)));
</script>

<figure class="calendario" class:quieto bind:clientWidth={largura}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="teclado"
    tabindex="0"
    role="group"
    aria-roledescription="calendário"
    aria-label="Revisões por dia nas últimas {semanas} semanas. Use as setas para andar pelos dias."
    onkeydown={tecla}
    onfocus={() => { if (foco === null) foco = celulas.length - 1; }}
    onblur={() => (foco = null)}
  >
    <svg
      viewBox="0 0 {ESQ + semanas * PASSO} {TOPO + 7 * PASSO}"
      role="img"
      aria-label="{estudados} dias com estudo nas últimas {semanas} semanas; no máximo {maximo} revisões num dia{pausa ? `; ${pausa} dias sem estudar até hoje` : ''}"
      bind:this={svg}
      onpointermove={mover}
      onpointerleave={() => (foco = null)}
      style:--rotulo="{11 * maior * escala}px"
      style:max-width="{cheio}px"
    >
      {#each meses as m (m.col)}
        <text class="rotulo" x={ESQ + m.col * PASSO} y={13 * maior}>{m.rotulo}</text>
      {/each}
      {#each DIAS_SEMANA as d, i (i)}
        {#if d}<text class="rotulo" x="0" y={TOPO + i * PASSO + CEL - 2}>{d}</text>{/if}
      {/each}
      {#each celulas as c, i (c.atras)}
        <rect
          class="dia n{nivel(c.n)}"
          class:hoje={c.atras === 0}
          class:focado={foco === i}
          x={ESQ + c.col * PASSO}
          y={TOPO + c.lin * PASSO}
          width={CEL}
          height={CEL}
          rx="2.5"
          style:--atraso="{Math.round((c.col / semanas) * 600)}ms"
        />
      {/each}
    </svg>
  </div>
  <p class="so-leitor" aria-live="polite">{descricao}</p>
  <figcaption>
    <span class="dica" aria-hidden="true">
      {#if focada}
        {#if focada.n}<strong>{focada.n}</strong> {focada.n === 1 ? "revisão" : "revisões"} em {formatoDia.format(focada.data)}{:else}Nenhuma revisão em {formatoDia.format(focada.data)}{/if}
      {:else if pausa}
        <span class="pausa">{pausa} dias de pausa</span>
      {:else}
        <!-- o período ao lado do número: embaixo, o Progresso mostra também o total e o mês -->
        <strong>{estudados}</strong> {estudados === 1 ? "dia" : "dias"} com estudo {semanas === 26 ? "nos últimos 6 meses" : semanas === 53 ? "no último ano" : `nas últimas ${semanas} semanas`}
      {/if}
    </span>
    <span class="legenda" aria-hidden="true">
      menos
      {#each [0, 1, 2, 3, 4] as n (n)}<span class="amostra n{n}"></span>{/each}
      mais
    </span>
  </figcaption>
</figure>

<style>
  .calendario { margin: 0; }
  .teclado { border-radius: var(--r-mini); }
  .teclado:focus-visible { outline: 2px solid var(--foco); outline-offset: 6px; }
  svg { display: block; width: 100%; height: auto; overflow: visible; }
  .rotulo { font-size: var(--rotulo); fill: var(--grafite); font-family: var(--fonte); }
  .dia {
    fill: var(--cal-0);
    transform-box: fill-box;
    transform-origin: center;
    animation: aparece var(--d-lenta) var(--mola) both;
    animation-delay: var(--atraso);
  }
  .quieto .dia, :global(.sem-movimento) .dia { animation: none; }
  @media (prefers-reduced-motion: reduce) { .dia { animation: none; } }
  @keyframes aparece { from { opacity: 0; transform: scale(0.4); } to { opacity: 1; transform: none; } }
  .dia.n1 { fill: var(--cal-1); }
  .dia.n2 { fill: var(--cal-2); }
  .dia.n3 { fill: var(--cal-3); }
  .dia.n4 { fill: var(--cal-4); }
  /* hoje: o tom do próprio dia, com um contorno em tinta (com ou sem estudo) */
  .dia.hoje { stroke: var(--tinta); stroke-width: 2; }
  .dia.focado { stroke: var(--tinta); stroke-width: 2; }
  figcaption {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--e2) var(--e5);
    margin-top: var(--e3);
    font-size: var(--t-1);
    color: var(--grafite);
    min-height: 1.6em;
  }
  .dica strong { color: var(--tinta); font-weight: 680; }
  .pausa {
    color: var(--marca-tinta);
    background: var(--marca);
    padding: 1px 8px;
    border-radius: var(--r-mini);
    font-weight: 600;
  }
  .legenda { display: inline-flex; align-items: center; gap: 4px; }
  .amostra { width: 11px; height: 11px; border-radius: 2.5px; background: var(--cal-0); }
  .amostra.n1 { background: var(--cal-1); }
  .amostra.n2 { background: var(--cal-2); }
  .amostra.n3 { background: var(--cal-3); }
  .amostra.n4 { background: var(--cal-4); }
</style>
