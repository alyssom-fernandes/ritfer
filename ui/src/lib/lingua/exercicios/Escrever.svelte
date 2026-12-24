<!--
  O quadro de escrita: um traço de cada vez, por cima do desenho do KanjiVG ou de memória. A ordem se vê em
  movimento (ou numerada, para quem prefere menos movimento). Dedo, caneta e mouse; fora do quadro a página
  rola normalmente. O que vale como traço certo está em escrita.ts.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { anunciar } from "../../anuncio.svelte";
  import { FOLGA, julgar, pontosDoTraco, QUADRO, comprimento, type Ponto } from "./escrita";
  import { semMovimento } from "./tela";

  let { tracos, nome, guia, aoPronto }: {
    tracos: string[];
    /** a letra, para o leitor de tela */
    nome: string;
    /** com o desenho por baixo; sem ele, é de memória */
    guia: boolean;
    aoPronto: (fora: number) => void;
  } = $props();

  const linhas = $derived(tracos.map(pontosDoTraco));
  // os sons combinados têm duas letras, uma ao lado da outra
  const largura = $derived(Math.max(...linhas.flat().map((p) => p[0])) > QUADRO + 4 ? QUADRO + 88 : QUADRO);
  let i = $state(0), fora = 0, seguidos = $state(0), risco = $state.raw<Ponto[]>([]), recado = $state(""), ordem = $state(0), quieto = $state(false);
  let svg = $state<SVGSVGElement>(), dedo = -1, relogio: ReturnType<typeof setTimeout> | undefined;
  const pronto = $derived(i >= tracos.length);
  /** depois de dois riscos fora, o traço da vez aparece mesmo de memória */
  const ajuda = $derived(!pronto && (guia || seguidos > 1));
  const texto = $derived(pronto ? "Pronto" : recado || `${guia ? "" : "De memória: "}${guia ? "Traço" : "traço"} ${i + 1} de ${tracos.length}`);
  const passo = (k: number) => 260 + comprimento(linhas[k]) * 5;

  onMount(() => { if (untrack(() => guia)) verOrdem(); return () => clearTimeout(relogio); });
  /** mostra os traços que faltam, um depois do outro */
  export function verOrdem() {
    if (pronto) return;
    clearTimeout(relogio); risco = [];
    quieto = semMovimento(); ordem++;
    if (!quieto) relogio = setTimeout(() => (ordem = 0), linhas.slice(i).reduce((s, _l, k) => s + passo(i + k), 500));
  }
  const espera = (k: number) => linhas.slice(i, k).reduce((s, _l, q) => s + passo(i + q), 0);

  function ponto(e: PointerEvent): Ponto { const r = svg!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * largura, ((e.clientY - r.top) / r.height) * QUADRO]; }
  function desce(e: PointerEvent) {
    if (pronto || dedo >= 0 || e.button > 0) return;
    clearTimeout(relogio); ordem = 0; recado = "";
    dedo = e.pointerId;
    try { svg!.setPointerCapture(dedo); } catch { /* o ponteiro já subiu */ }
    risco = [ponto(e)];
  }
  function anda(e: PointerEvent) {
    if (e.pointerId !== dedo) return;
    const juntos = e.getCoalescedEvents?.() ?? [];
    risco = [...risco, ...(juntos.length ? juntos : [e]).map(ponto)];
  }
  function sobe(e: PointerEvent) {
    if (e.pointerId !== dedo) return;
    dedo = -1;
    const feito = risco;
    risco = [];
    if (e.type === "pointercancel" || feito.length < 2) return;
    const j = julgar(feito, linhas, i, guia ? FOLGA.guia : FOLGA.livre);
    if (j === "certo") {
      i++; seguidos = 0; recado = "";
      if (i >= tracos.length) { anunciar("Letra pronta"); relogio = setTimeout(() => aoPronto(fora), 620); }
      return;
    }
    fora++; seguidos++;
    recado = j === "contrario" ? "Este traço vai no outro sentido" : j === "depois" ? "Esse traço vem depois" : ajuda ? "Comece no ponto e siga o traço" : "Ainda não. Tente de novo";
    anunciar(recado);
    if (seguidos > 1 && !semMovimento()) { ordem++; relogio = setTimeout(() => (ordem = 0), passo(i) + 300); }
  }
  const caminho = (l: Ponto[]) => l.map((p, k) => `${k ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  /** depois de errar, só o traço da vez; a pedido, todos os que faltam */
  const mostrados = $derived(ordem ? (seguidos > 1 ? [i] : tracos.map((_t, k) => k).filter((k) => k >= i)) : []);
</script>

<div class="escrever" class:dupla={largura > QUADRO}>
  <svg bind:this={svg} viewBox="0 0 {largura} {QUADRO}" role="img" aria-label="Quadro para escrever {nome}, traço {Math.min(i + 1, tracos.length)} de {tracos.length}" onpointerdown={desce} onpointermove={anda} onpointerup={sobe} onpointercancel={sobe}>
    <path class="cruz" d="M{largura / 2},4V{QUADRO - 4}{largura > QUADRO ? "" : `M4,${QUADRO / 2}H${QUADRO - 4}`}" />
    {#each tracos as d, k (k)}{#if k >= i && (guia || (ajuda && k === i))}<path class="guia" {d} />{/if}{/each}
    {#each tracos as d, k (k)}{#if k < i}<path class="feito" {d} />{/if}{/each}
    {#if ordem}{#key ordem}{#each mostrados as k (k)}
      {#if quieto}<text class="numero" x={Math.max(5, Math.min(largura - 5, linhas[k][0][0] - 4))} y={Math.max(9, linhas[k][0][1] - 3)}>{k + 1}</text>
      {:else}<path class="mostra" d={tracos[k]} pathLength="1" style:animation-delay="{espera(k)}ms" style:animation-duration="{passo(k) - 120}ms" />{/if}
    {/each}{/key}{/if}
    {#if ajuda && !risco.length}<circle class="inicio" cx={linhas[i][0][0]} cy={linhas[i][0][1]} r="4.4" />{/if}
    {#if risco.length}<path class="risco" d={caminho(risco)} />{/if}
  </svg>
  <p class="recado" class:fora={!!recado}>{texto}</p>
</div>

<style>
  .escrever { --lado: clamp(190px, calc(var(--alto, 100dvh) - 350px - var(--aviso, 0px)), 330px); width: 100%; display: grid; justify-items: center; gap: 10px; }
  svg { width: min(100%, var(--lado)); height: auto; display: block; border-radius: 16px; background: var(--superficie); touch-action: none; cursor: crosshair; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .dupla svg { width: min(100%, calc(var(--lado) * 1.7)); }
  path { fill: none; stroke: var(--tinta); stroke-width: 6; stroke-linecap: round; stroke-linejoin: round; }
  .cruz { stroke: var(--linha); stroke-width: 0.8; stroke-dasharray: 3 4; }
  .guia { stroke: color-mix(in srgb, var(--tinta) 30%, var(--superficie)); }
  .mostra { stroke: var(--dobra); stroke-dasharray: 1 2; stroke-dashoffset: 1; opacity: 0; animation: tracar 400ms linear forwards; }
  .risco { stroke: var(--dobra); }
  .inicio { fill: var(--dobra); stroke: var(--superficie); stroke-width: 1.6; }
  .numero { fill: var(--dobra); font-size: 0.6875rem; font-weight: 760; }
  .recado { margin: 0; min-height: 1.3em; font-size: 1rem; line-height: 1.3; font-weight: 600; color: var(--grafite); text-align: center; }
  .recado.fora { color: var(--tinta); }
  @keyframes tracar { 0% { opacity: 1; stroke-dashoffset: 1; } 100% { opacity: 1; stroke-dashoffset: 0; } }
  /* no computador o cartão tem altura certa (Mesa.svelte): o quadro fica dentro dela, com o recado */
  @media (min-width: 68.75em) { .escrever.escrever { --lado: calc(min(clamp(300px, 56dvh, 900px), 620px) - 116px); } }
  @media (max-height: 43.75em) { .escrever { --lado: clamp(180px, calc(var(--alto, 100dvh) - 330px - var(--aviso, 0px)), 330px); gap: 6px; } }
</style>
