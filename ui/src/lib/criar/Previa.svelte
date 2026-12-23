<!-- O cartão de verdade, ao lado do que se escreve: o mesmo palco do estudo (PalcoCartao), que se atualiza ao digitar e
     vira junto com o campo em que a pessoa está. O cartão novo é desenhado por baixo e só então troca, sem piscar.
     Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { sons, ehVideo } from "../cartao";
  import Icone from "../Icone.svelte";
  import type { Cartao } from "../nucleo";
  import PalcoCartao from "../PalcoCartao.svelte";
  import { urlDaMidia } from "./midia";
  import type { CartaoPrevia } from "./previa";

  let { cartoes, css, revelado = $bindable(false), pe = "", nomes, vazio, acao }: {
    cartoes: CartaoPrevia[]; css: string; revelado?: boolean; pe?: string;
    /** como chamar cada cartão, quando são vários */
    nomes?: (c: CartaoPrevia, i: number) => string;
    /** o que dizer num lado ainda em branco */
    vazio: { frente: string; verso: string };
    /** mais um botão, na linha de "Ver a resposta" */
    acao?: Snippet;
  } = $props();

  let qual = $state(0);
  const i = $derived(Math.min(qual, cartoes.length - 1));
  const c = $derived(cartoes[i]);
  const branco = (html: string) => !html.replace(/<hr id=answer>/g, "").replace(/<(?!img|video)[^>]+>|&nbsp;|\s/gi, "");
  const fraco = (t: string) => `<span style="opacity:.62;font-weight:520">${t}</span>`;
  const alvo = $derived.by((): Cartao => {
    const semVerso = branco(c.verso.split("<hr id=answer>").at(-1) ?? "");
    return { id: 0, fila: "revisao", css, rotulos: [], digitar: null, ord: c.ord,
      frente: branco(c.frente) ? fraco(vazio.frente) : c.frente,
      verso: branco(c.verso) ? `<hr id=answer>${fraco(vazio.verso)}` : semVerso && c.verso.includes("<hr id=answer>") ? c.verso + fraco(vazio.verso) : c.verso };
  });

  // ---- dois lugares: o que se vê e o que está sendo desenhado
  interface Lugar { v: number; cartao: Cartao }
  let caixa = $state<HTMLElement>();
  let lugares = $state.raw<(Lugar | null)[]>([null, null]);
  let visto = $state(0);
  let vez = 0, mostrada = "", relogio: ReturnType<typeof setTimeout> | undefined, quadro = 0;
  function desenhar(cartao: Cartao) {
    const chave = cartao.frente + "\u0000" + cartao.verso + "\u0000" + cartao.css;
    if (chave === mostrada) return;
    mostrada = chave;
    const primeiro = !lugares[visto], em = primeiro ? visto : 1 - visto, v = ++vez;
    lugares = lugares.map((l, k) => (k === em ? { v, cartao } : l));
    if (primeiro) return;
    const desde = performance.now();
    cancelAnimationFrame(quadro);
    const olhar = () => {
      if (v !== vez) return;
      const prontos = caixa?.querySelectorAll(`[data-lugar="${em}"] .quadro.aparece`).length ?? 0;
      if (prontos < 2 && performance.now() - desde < 1500) { quadro = requestAnimationFrame(olhar); return; }
      visto = em;
      lugares = lugares.map((l, k) => (k === em ? l : null));
    };
    quadro = requestAnimationFrame(olhar);
  }
  let primeira = true;
  $effect(() => {
    const cartao = alvo;
    clearTimeout(relogio);
    relogio = setTimeout(() => { primeira = false; desenhar(cartao); }, primeira ? 0 : 140);
  });
  onMount(() => () => { clearTimeout(relogio); cancelAnimationFrame(quadro); tocando?.pause(); });

  const somDaqui = $derived(sons(revelado ? c.verso : c.frente).filter((n) => !ehVideo(n)));
  let tocando: HTMLAudioElement | null = null;
  function ouvir() { tocando?.pause(); const n = somDaqui.at(-1); if (n) { tocando = new Audio(urlDaMidia(n)); void tocando.play().catch(() => {}); } }
</script>

<section class="previa-cartao" aria-label="Como o cartão fica">
  <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
  <div class="mesa" bind:this={caixa} onclick={() => (revelado = !revelado)}>
    {#each lugares as l, k (k)}
      {#if l}<div class="lugar" class:fora={k !== visto} data-lugar={k} inert={k !== visto}>
        {#key l.v}<PalcoCartao cartao={l.cartao} {revelado} cheio teto={52} {pe} ontocar={() => (revelado = true)} />{/key}
      </div>{/if}
    {/each}
  </div>
  <div class="pe-da-mesa">
    {@render acao?.()}
    {#if cartoes.length > 1}
      <div class="quais" role="group" aria-label="Cartões que vão nascer">
        {#each cartoes as x, k (x.ord)}<button type="button" aria-pressed={k === i} onclick={() => (qual = k)}>{nomes?.(x, k) ?? k + 1}</button>{/each}
      </div>
    {:else if c.digitar && !revelado}<p>No estudo, a resposta é digitada.</p>{/if}
    {#if somDaqui.length}<button type="button" class="vira" onclick={ouvir}><Icone nome="som" tamanho={18} />Ouvir</button>{/if}
    <button type="button" class="vira" aria-pressed={revelado} onclick={() => (revelado = !revelado)}>{revelado ? "Ver a pergunta" : "Ver a resposta"}</button>
  </div>
</section>

<style>
  .previa-cartao { min-height: 0; display: flex; flex-direction: column; gap: 12px; }
  .mesa { flex: 1; position: relative; min-height: 260px; cursor: pointer; }
  .lugar { position: absolute; inset: 0; }
  .lugar.fora { opacity: 0; pointer-events: none; }
  .pe-da-mesa { min-height: 44px; display: flex; align-items: center; gap: 8px; }
  p { margin: 0; font-size: 0.90625rem; color: var(--grafite); }
  .quais { display: flex; gap: 4px; min-width: 0; overflow: auto; scrollbar-width: none; }
  .quais button { flex: none; min-width: 40px; min-height: 40px; padding: 0 12px; border: 0; border-radius: 10px; background: var(--superficie-2); color: var(--tinta); font-size: 0.9375rem; font-weight: 640; cursor: pointer; }
  .quais [aria-pressed="true"] { background: var(--marca); color: var(--marca-tinta); }
  .vira { flex: none; min-height: 44px; display: flex; align-items: center; gap: 7px; padding: 0 6px; border: 0; border-radius: 10px; background: none; color: var(--grafite); font-size: 0.9375rem; font-weight: 640; cursor: pointer; }
  .vira:last-child { margin-left: auto; }
  .vira:hover { color: var(--tinta); }
  @media (pointer: coarse) { .quais button { min-width: 44px; min-height: 44px; } }
</style>
