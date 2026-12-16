<!--
  A linha do ritmo: um ano de revisões, uma batida por dia. Os dias sem estudo
  ficam como uma linha reta, e a pausa atual ganha nome. É o único movimento que
  acontece sem o usuário pedir: as batidas sobem uma vez, da esquerda para a
  direita, quando a tela abre.
  Teclado: a linha recebe foco (Tab); as setas andam um dia, Page Up e Page Down um
  mês, Home vai ao primeiro dia e End a hoje. O dia escolhido é anunciado (aria-live).
-->
<script lang="ts">
  import type { DiaHistorico } from "./nucleo";

  let { dias, diasSemEstudar }: { dias: DiaHistorico[]; diasSemEstudar: number | null } = $props();

  // as batidas sobem só na primeira abertura do dia: é um ritual de entrada, não um efeito repetido
  const hoje = new Date().toDateString();
  const desenhar = (() => {
    try {
      const primeira = localStorage.getItem("ritfer:linha-desenhada") !== hoje;
      localStorage.setItem("ritfer:linha-desenhada", hoje);
      return primeira;
    } catch {
      return true; // sem localStorage: desenha sempre
    }
  })();

  const N = 365;
  const ALTURA = 72;
  const formatoDia = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric" });
  const formatoMes = new Intl.DateTimeFormat("pt-BR", { month: "short" });

  const porDia = $derived.by(() => {
    const v = new Array<number>(N).fill(0);
    for (const d of dias) if (d.dias_atras >= 0 && d.dias_atras < N) v[N - 1 - d.dias_atras] = d.revisoes;
    return v;
  });
  const maximo = $derived(Math.max(1, ...porDia));
  const altura = (n: number) => (n === 0 ? 0 : 6 + (ALTURA - 10) * Math.sqrt(n / maximo));

  // a pausa atual: do último dia com estudo até hoje
  const pausa = $derived(
    diasSemEstudar !== null && diasSemEstudar >= 7 ? Math.min(diasSemEstudar, N - 1) : 0,
  );

  // marcas de mês no eixo
  const meses = $derived.by(() => {
    const hoje = new Date();
    const marcas: { x: number; rotulo: string }[] = [];
    for (let i = 0; i < N; i++) {
      const d = new Date(hoje);
      d.setDate(hoje.getDate() - (N - 1 - i));
      if (d.getDate() === 1) marcas.push({ x: i, rotulo: formatoMes.format(d).replace(".", "") });
    }
    return marcas;
  });

  let foco = $state<number | null>(null);
  let svg: SVGSVGElement;
  function mover(e: PointerEvent) {
    const r = svg.getBoundingClientRect();
    foco = Math.max(0, Math.min(N - 1, Math.floor(((e.clientX - r.left) / r.width) * N)));
  }
  function tecla(e: KeyboardEvent) {
    const passo: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1, PageUp: -30, PageDown: 30 };
    let novo: number | null = null;
    if (e.key in passo) novo = (foco ?? N - 1) + passo[e.key];
    else if (e.key === "Home") novo = 0;
    else if (e.key === "End") novo = N - 1;
    if (novo === null) return;
    e.preventDefault();
    foco = Math.max(0, Math.min(N - 1, novo));
  }
  const falado = $derived.by(() => {
    if (foco === null) return "";
    const n = porDia[foco];
    const quando = foco === N - 1 ? `hoje, ${dataDoFoco}` : dataDoFoco;
    return n ? `${n} ${n === 1 ? "revisão" : "revisões"} em ${quando}` : `Nenhuma revisão em ${quando}`;
  });

  const dataDoFoco = $derived.by(() => {
    if (foco === null) return "";
    const d = new Date();
    d.setDate(d.getDate() - (N - 1 - foco));
    return formatoDia.format(d);
  });
</script>

<figure class="linha" class:quieta={!desenhar}>
  <!-- foco e setas num grupo, com o dia anunciado pela região aria-live logo abaixo -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="teclado"
    tabindex="0"
    role="group"
    aria-roledescription="linha do tempo"
    aria-label="Revisões por dia no último ano. Use as setas para andar pelos dias."
    onkeydown={tecla}
    onfocus={() => { if (foco === null) foco = N - 1; }}
    onblur={() => (foco = null)}
  >
  <svg
    bind:this={svg}
    viewBox="0 0 {N} {ALTURA + 18}"
    preserveAspectRatio="none"
    role="img"
    aria-label="Revisões por dia nos últimos 365 dias, no máximo {maximo} num dia{pausa ? `; ${pausa} dias sem estudar até hoje` : ''}"
    onpointermove={mover}
    onpointerleave={() => (foco = null)}
  >
    <line class="base" x1="0" x2={N} y1={ALTURA} y2={ALTURA} />
    {#if pausa}
      <line class="silencio" x1={N - 1 - pausa + 1} x2={N - 1} y1={ALTURA} y2={ALTURA} />
    {/if}
    {#each porDia as n, i (i)}
      {#if n > 0}
        <rect
          class="batida"
          class:focada={foco === i}
          x={i + 0.18}
          y={ALTURA - altura(n)}
          width="0.64"
          height={altura(n)}
          rx="0.32"
          style:--atraso="{Math.round((i / N) * 700)}ms"
        />
      {/if}
    {/each}
    {#each meses as m (m.x)}
      <line class="mes" x1={m.x} x2={m.x} y1={ALTURA + 3} y2={ALTURA + 6} />
    {/each}
    {#if foco !== null}
      <line class="cursor" x1={foco + 0.5} x2={foco + 0.5} y1="0" y2={ALTURA} />
    {/if}
  </svg>
  </div>
  <p class="so-leitor" aria-live="polite">{falado}</p>
  <div class="meses" aria-hidden="true">
    {#each meses as m (m.x)}
      <span style:left="{(m.x / N) * 100}%">{m.rotulo}</span>
    {/each}
  </div>
  <span class="hoje" aria-hidden="true"><span class="pulso"></span></span>
  {#if pausa}
    <figcaption class="nome-pausa" style:left="{((N - 1 - pausa / 2) / N) * 100}%">
      {pausa} dias de pausa
    </figcaption>
  {/if}
  <div class="dica" aria-hidden="true">
    {#if foco === null}
      {#if maximo > 1}<span class="escala">até <strong>{maximo}</strong> revisões por dia</span>{/if}
    {:else}
      {#if porDia[foco]}
        <strong>{porDia[foco]}</strong> {porDia[foco] === 1 ? "revisão" : "revisões"} em {dataDoFoco}
      {:else}
        Nenhuma revisão em {dataDoFoco}
      {/if}
    {/if}
  </div>
</figure>

<style>
  /* a leitura do dia (em cima, à direita) tem a sua faixa: não cobre o que vem antes da linha */
  .linha {
    position: relative;
    margin: 0;
    padding-top: 22px;
    padding-bottom: 22px;
  }
  .teclado { border-radius: var(--r-mini); }
  .teclado:focus-visible { outline: 2px solid var(--foco); outline-offset: 6px; }
  svg {
    display: block;
    width: 100%;
    height: 110px;
    overflow: visible;
    cursor: crosshair;
  }
  .base { stroke: var(--linha-forte); stroke-width: 1; vector-effect: non-scaling-stroke; }
  .silencio {
    stroke: var(--grafite);
    stroke-width: 1.5;
    stroke-dasharray: 1 6;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
    opacity: 0.55;
  }
  .batida {
    fill: var(--tinta);
    opacity: 0.78;
    transform-box: fill-box;
    transform-origin: bottom;
    animation: sobe var(--d-lenta) var(--mola) both;
    animation-delay: var(--atraso);
  }
  .batida.focada { fill: var(--tinta); opacity: 1; }
  .quieta .batida { animation: none; }
  @keyframes sobe { from { transform: scaleY(0); } to { transform: scaleY(1); } }
  .mes { stroke: var(--linha-forte); vector-effect: non-scaling-stroke; }
  .cursor { stroke: var(--tinta); stroke-width: 1; vector-effect: non-scaling-stroke; opacity: 0.5; }
  .meses {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 16px;
    font-size: var(--t-1);
    color: var(--grafite);
  }
  .meses span { position: absolute; transform: translateX(-2px); }
  .hoje {
    position: absolute;
    right: -4px;
    top: calc(22px + 110px * 72 / 90 - 4px);
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--marca);
    box-shadow: 0 0 0 1.5px var(--tinta);
  }
  .pulso {
    position: absolute;
    inset: -5px;
    border-radius: 50%;
    border: 1.5px solid var(--tinta);
    animation: pulso 2.4s var(--mola) infinite;
  }
  @keyframes pulso { 0% { transform: scale(0.4); opacity: 0.9; } 100% { transform: scale(1.8); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .pulso { animation: none; opacity: 0; } }
  @media (max-width: 56.25em) { svg { height: 88px; } .hoje { top: calc(22px + 88px * 72 / 90 - 4px); } .nome-pausa { top: calc(22px + 88px * 72 / 90 - 30px); } }
  .nome-pausa {
    position: absolute;
    top: calc(22px + 110px * 72 / 90 - 30px);
    transform: translateX(-50%);
    font-size: var(--t-1);
    font-weight: 560;
    color: var(--marca-tinta);
    white-space: nowrap;
    background: var(--marca);
    padding: 1px 8px;
    border-radius: var(--r-mini);
  }
  .dica {
    position: absolute;
    right: 0;
    top: 0;
    font-size: var(--t-1);
    color: var(--grafite);
  }
  .dica .escala { color: var(--grafite); }
  .dica strong { color: var(--tinta); font-weight: 650; }
</style>
