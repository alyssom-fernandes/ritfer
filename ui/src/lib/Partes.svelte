<!--
  A imagem com as partes cobertas: desenhar, escolher, mover, mudar de tamanho e apagar. Serve para
  criar o cartão (Oclusao.svelte) e para editar um que já existe (EditarNota.svelte).
  Arrastar fora de uma parte desenha outra; arrastar uma parte a move; os cantos da escolhida mudam o
  tamanho. No polígono, cada clique põe um ponto, e Enter, um clique duplo ou o primeiro ponto fecham.
  Teclas: R, E e P trocam a forma; setas movem a escolhida (com Shift, de leve); Delete a apaga (sem
  nenhuma escolhida, a última); Ctrl+Z desfaz; Esc desiste do polígono ou solta a escolhida.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Icone from "./Icone.svelte";
  import { caixaDosPontos, MENOR, mover, proximoNumero, redimensionar, type Forma, type Parte } from "./partes";

  let { url, partes = $bindable(), usados }: {
    url: string;
    partes: Parte[];
    /** editando: os números de cartão que já existem ou existiram; a parte nova leva o próximo.
     *  Criando (sem isto), as partes são numeradas em ordem */
    usados?: number[];
  } = $props();

  let ferramenta = $state<Forma>("rect");
  let escolhida = $state<number | null>(null);
  let desenhando = $state<Parte | null>(null);
  let poligono = $state<[number, number][]>([]);
  let cursor = $state<[number, number] | null>(null);
  let gesto: { tipo: "nova" | "mover" | "canto"; x: number; y: number; de?: Parte; canto?: 0 | 1 | 2 | 3; mexeu?: boolean } | null = null;
  let caixa = $state<HTMLDivElement>();
  let proporcao = $state(1); // altura / largura da imagem, para o polígono não deformar
  let larguraNatural = $state(0);
  // a imagem no tamanho natural, ampliada até 880 px se for pequena, sem passar da largura da área
  // nem da altura disponível (--alto-imagem, de quem usa)
  const larguraCaixa = $derived(larguraNatural ? `min(100%, ${Math.max(larguraNatural, 880)}px, calc(var(--alto-imagem, 56dvh) / ${proporcao}))` : "100%");
  // no toque, a imagem desenha ou rola: com "Rolar", o dedo rola a página por cima dela
  let rolar = $state(false);

  const FERRAMENTAS: { id: Forma; nome: string; tecla: string }[] = [
    { id: "rect", nome: "Retângulo", tecla: "R" },
    { id: "ellipse", nome: "Elipse", tecla: "E" },
    { id: "polygon", nome: "Polígono", tecla: "P" },
  ];
  const numero = (p: Parte, i: number) => (usados ? p.n : i + 1);

  // ---- desfazer: cada mudança guarda como estava
  let passado: Parte[][] = [];
  function guardar() { passado.push($state.snapshot(partes) as Parte[]); if (passado.length > 60) passado.shift(); }
  export function desfazer() {
    const antes = passado.pop();
    if (antes) { partes = antes; escolhida = null; }
  }
  function acrescentar(p: Parte) {
    guardar();
    partes = [...partes, { ...p, n: usados ? proximoNumero(partes, usados) : partes.length + 1 }];
    escolhida = partes.length - 1;
  }
  function apagar(i: number) {
    guardar();
    partes = partes.filter((_, j) => j !== i);
    escolhida = null;
  }

  function pos(e: PointerEvent | MouseEvent): [number, number] {
    const r = caixa!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  }
  function fecharPoligono() {
    // o clique duplo põe dois pontos no mesmo lugar: vale um
    const pts = poligono.filter((p, i) => !i || Math.hypot(p[0] - poligono[i - 1][0], p[1] - poligono[i - 1][1]) > 0.004);
    if (pts.length >= 3) acrescentar({ forma: "polygon", n: 0, ...caixaDosPontos(pts), pontos: pts });
    poligono = [];
  }
  /** a parte embaixo do ponto: a de cima da pilha; o texto do Anki não se mexe aqui */
  function embaixo([x, y]: [number, number]): number {
    for (let i = partes.length - 1; i >= 0; i--) { const p = partes[i]; if (p.forma !== "text" && x >= p.left && x <= p.left + p.width && y >= p.top && y <= p.top + p.height) return i; }
    return -1;
  }

  function baixo(e: PointerEvent) {
    if (!caixa || e.button !== 0 || rolar) return;
    const p = pos(e);
    const canto = (e.target as HTMLElement).dataset?.canto;
    if (canto !== undefined && escolhida !== null) {
      gesto = { tipo: "canto", x: p[0], y: p[1], de: $state.snapshot(partes[escolhida]) as Parte, canto: Number(canto) as 0 | 1 | 2 | 3 };
      caixa.setPointerCapture(e.pointerId);
      return;
    }
    const alvo = poligono.length ? -1 : embaixo(p);
    if (alvo >= 0) {
      escolhida = alvo;
      gesto = { tipo: "mover", x: p[0], y: p[1], de: $state.snapshot(partes[alvo]) as Parte };
      caixa.setPointerCapture(e.pointerId);
      return;
    }
    escolhida = null;
    if (ferramenta === "polygon") {
      // perto do primeiro ponto (12 px) fecha a forma
      const r = caixa.getBoundingClientRect();
      if (poligono.length >= 3 && Math.hypot((p[0] - poligono[0][0]) * r.width, (p[1] - poligono[0][1]) * r.height) < 12) return fecharPoligono();
      poligono = [...poligono, p];
      return;
    }
    caixa.setPointerCapture(e.pointerId);
    gesto = { tipo: "nova", x: p[0], y: p[1] };
    desenhando = { forma: ferramenta, n: 0, left: p[0], top: p[1], width: 0, height: 0 };
  }
  function move(e: PointerEvent) {
    if (ferramenta === "polygon" && poligono.length) cursor = pos(e);
    if (!gesto) return;
    const [x, y] = pos(e);
    if (gesto.tipo === "nova") { desenhando = { forma: ferramenta, n: 0, left: Math.min(gesto.x, x), top: Math.min(gesto.y, y), width: Math.abs(x - gesto.x), height: Math.abs(y - gesto.y) }; return; }
    if (escolhida === null) return;
    const r = caixa!.getBoundingClientRect();
    // um toque com o dedo tremendo não é arrasto
    if (!gesto.mexeu && Math.hypot((x - gesto.x) * r.width, (y - gesto.y) * r.height) < 4) return;
    if (!gesto.mexeu) { gesto.mexeu = true; guardar(); }
    partes[escolhida] = gesto.tipo === "mover" ? mover(gesto.de!, x - gesto.x, y - gesto.y) : redimensionar(gesto.de!, gesto.canto!, x, y);
  }
  function cima() {
    if (gesto?.tipo === "nova" && desenhando && desenhando.width > MENOR && desenhando.height > MENOR) acrescentar(desenhando);
    desenhando = null;
    gesto = null;
  }
  function tecla(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]")) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) { if (k === "z" && passado.length && !e.shiftKey) { e.preventDefault(); desfazer(); } return; }
    if (e.altKey) return;
    if (k === "r" || k === "e" || k === "p") { e.preventDefault(); ferramenta = k === "r" ? "rect" : k === "e" ? "ellipse" : "polygon"; poligono = []; rolar = false; }
    else if (e.key === "Enter" && poligono.length) { e.preventDefault(); fecharPoligono(); }
    else if (e.key === "Escape" && (poligono.length || escolhida !== null)) { e.preventDefault(); poligono = []; escolhida = null; }
    else if ((e.key === "Delete" || e.key === "Backspace") && partes.length && !poligono.length) { e.preventDefault(); apagar(escolhida ?? partes.length - 1); }
    else if (escolhida !== null && e.key.startsWith("Arrow")) {
      e.preventDefault();
      const d = e.shiftKey ? 0.002 : 0.01;
      if (!e.repeat) guardar();
      partes[escolhida] = mover(partes[escolhida], e.key === "ArrowLeft" ? -d : e.key === "ArrowRight" ? d : 0, e.key === "ArrowUp" ? -d : e.key === "ArrowDown" ? d : 0);
    }
  }
  /** Enter num nome vai para o próximo, em vez de criar os cartões */
  function proxima(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    e.currentTarget.closest("li")?.nextElementSibling?.querySelector("input")?.focus();
  }
  const pts = (p: [number, number][]) => p.map(([x, y]) => `${x * 100},${y * 100 * proporcao}`).join(" ");
</script>

<!-- na captura: antes das teclas gerais do app -->
<svelte:window onkeydowncapture={tecla} />

{#snippet desenho(p: Parte, classe: string)}
  {#if p.forma === "polygon" && p.pontos}
    <polygon points={pts(p.pontos)} class={classe} />
  {:else if p.forma === "ellipse"}
    <ellipse cx={(p.left + p.width / 2) * 100} cy={(p.top + p.height / 2) * 100 * proporcao} rx={p.width * 50} ry={p.height * 50 * proporcao} class={classe} />
  {:else if p.forma === "rect"}
    <rect x={p.left * 100} y={p.top * 100 * proporcao} width={p.width * 100} height={p.height * 100 * proporcao} class={classe} />
  {/if}
{/snippet}

<div class="area">
  <div class="v-seg" role="radiogroup" aria-label="Forma da parte coberta">
    {#each FERRAMENTAS as f (f.id)}
      <button type="button" role="radio" aria-checked={ferramenta === f.id && !rolar} onclick={() => { ferramenta = f.id; rolar = false; poligono = []; }} title="{f.nome} ({f.tecla})">{f.nome}</button>
    {/each}
    <button type="button" class="so-toque" role="radio" aria-checked={rolar} onclick={() => { rolar = true; poligono = []; }}>Rolar</button>
  </div>
  <div class="caixa" class:mover={rolar} bind:this={caixa} style:width={larguraCaixa}
    onpointerdown={baixo} onpointermove={move} onpointerup={cima} onpointercancel={() => { desenhando = null; gesto = null; }} ondblclick={() => ferramenta === "polygon" && poligono.length && fecharPoligono()}
    role="application" aria-label="Imagem: arraste para cobrir uma parte ou mover uma que já existe">
    <img src={url} alt="" draggable="false" onload={(e) => { const i = e.currentTarget as HTMLImageElement; proporcao = i.naturalHeight / i.naturalWidth; larguraNatural = i.naturalWidth; }} />
    <svg class="camada" viewBox="0 0 100 {100 * proporcao}" preserveAspectRatio="none" aria-hidden="true">
      {#each partes as p, i (i)}{@render desenho(p, i === escolhida ? "m escolhida" : "m")}{/each}
      {#if desenhando}{@render desenho(desenhando, "m nova")}{/if}
      {#if poligono.length}<polyline points={pts(cursor ? [...poligono, cursor] : poligono)} class="m nova aberta" />{/if}
    </svg>
    {#each partes as p, i (i)}
      <span class="numero" style:left="{p.left * 100}%" style:top="{p.top * 100}%">{numero(p, i)}</span>
    {/each}
    {#if escolhida !== null && partes[escolhida]}
      {@const p = partes[escolhida]}
      {#each [[0, 0], [1, 0], [1, 1], [0, 1]] as [a, b], c (c)}
        <span class="canto" data-canto={c} style:left="{(p.left + p.width * a) * 100}%" style:top="{(p.top + p.height * b) * 100}%" style:cursor={c % 2 ? "nesw-resize" : "nwse-resize"}></span>
      {/each}
    {/if}
    {#each poligono as p, i (i)}
      <span class="ponto" class:primeiro={i === 0} style:left="{p[0] * 100}%" style:top="{p[1] * 100}%"></span>
    {/each}
  </div>
  <p class="v-apoio" aria-live="polite">
    {#if rolar}O dedo rola a página. Escolha uma forma para voltar a desenhar.
    {:else if ferramenta === "polygon" && poligono.length}{poligono.length} {poligono.length === 1 ? "ponto" : "pontos"}. Toque no primeiro para fechar.
    {:else if escolhida !== null}Arraste para mover; pelos cantos, mude o tamanho.
    {:else if ferramenta === "polygon"}Toque para pôr cada ponto.
    {:else}Arraste sobre a imagem para cobrir uma parte.{/if}
  </p>
  {#if partes.length}
    <ul class="mascaras" aria-label="Partes cobertas">
      {#each partes as p, i (i)}
        <li class:e-esta={i === escolhida}>
          <span aria-hidden="true">{numero(p, i)}</span>
          <input value={p.nome ?? ""} placeholder="Nome, para a resposta" aria-label="Nome da parte {numero(p, i)}" autocomplete="off" enterkeyhint="next"
            onfocus={() => (escolhida = i)} oninput={(e) => (partes[i].nome = e.currentTarget.value)} onkeydown={proxima} />
          <button type="button" onclick={() => apagar(i)} aria-label="Apagar a parte {numero(p, i)}"><Icone nome="fechar" tamanho={16} /></button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .area { display: grid; gap: 14px; align-content: start; min-width: 0; }
  .area .v-seg { margin: 0; }
  .so-toque { display: none; }
  @media (pointer: coarse) { .so-toque { display: block; } }
  .mascaras { list-style: none; margin: 0 0 4px; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); gap: 8px; }
  .mascaras li { display: grid; grid-template-columns: 34px minmax(0, 1fr) 44px; align-items: center; min-height: 46px; border-radius: 12px; background: var(--superficie-2); }
  .mascaras span { text-align: center; font-weight: 740; color: var(--grafite); }
  .mascaras input { width: 100%; min-height: 46px; padding: 0; border: 0; outline: 0; background: none; color: var(--tinta); font: inherit; font-weight: 600; }
  .mascaras input::placeholder { color: var(--grafite); font-weight: 520; opacity: 1; }
  .mascaras button { min-height: 46px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 12px; background: none; color: var(--grafite); cursor: pointer; }
  @media (hover: hover) { .mascaras button:hover { color: var(--tinta); } }
  .mascaras .e-esta { box-shadow: 0 0 0 2px var(--marca); }
  .mascaras .e-esta span { color: var(--tinta); }
  .caixa.mover { touch-action: auto; cursor: default; }
  .caixa { position: relative; display: block; max-width: 100%; margin: 0 auto; touch-action: none; cursor: crosshair; user-select: none; border-radius: 10px; overflow: hidden; }
  .caixa img { display: block; width: 100%; height: auto; }
  .camada { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .camada .m { fill: rgb(107 45 92 / 0.86); stroke: #fff; stroke-width: 1.5px; vector-effect: non-scaling-stroke; }
  .camada .m.nova { fill: rgb(107 45 92 / 0.42); stroke: #6b2d5c; stroke-dasharray: 4 3; }
  .camada .m.aberta { fill: none; stroke: #6b2d5c; stroke-width: 2.5px; }
  .numero { position: absolute; transform: translate(4px, 2px); font-size: 0.8125rem; font-weight: 750; color: #fff; pointer-events: none; }
  .ponto { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: #6b2d5c; border: 1.5px solid #fff; pointer-events: none; }
  .ponto.primeiro { width: 16px; height: 16px; margin: -8px 0 0 -8px; background: #fff; border: 3px solid #6b2d5c; }
  .camada .m.escolhida { fill: rgb(107 45 92 / 0.6); stroke: #6b2d5c; stroke-width: 3px; }
  /* o canto: pequeno à vista, com 32 px para o dedo */
  .canto { position: absolute; width: 32px; height: 32px; margin: -16px 0 0 -16px; display: grid; place-items: center; }
  @media (pointer: fine) { .canto { width: 20px; height: 20px; margin: -10px 0 0 -10px; } }
  .canto::after { content: ""; width: 12px; height: 12px; border: 2px solid #6b2d5c; border-radius: 3px; background: #fff; pointer-events: none; }
</style>
