<!-- O texto de onde os cartões saem: o que já virou cartão fica marcado, e tocar numa palavra a esconde (vira lacuna). Com o
     mouse, arrastar escolhe um trecho. No teclado é um ponto só de parada: as setas andam pelas palavras, Enter esconde.
     Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import { PALAVRA, palavraEm, pedacos, trechosDe, type Item, type Trecho } from "./lote";
  let { texto, itens, foco = null, ontocar, onitem }: {
    texto: string; itens: Item[];
    /** o cartão em que a pessoa está, na lista */
    foco?: number | null;
    ontocar: (t: Trecho) => void;
    onitem?: (id: number) => void;
  } = $props();
  let caixa = $state<HTMLElement>();
  let cursor = $state<Trecho | null>(null);
  let solto = $state<{ t: Trecho; x: number; y: number } | null>(null);
  const linhas = $derived.by(() => { let em = 0; return texto.split("\n").map((t) => { const l = { ini: em, t }; em += t.length + 1; return l; }); });
  const usados = $derived(itens.filter((i) => i.marcado && i.fim > i.ini).map((i) => ({ a: i.ini, b: i.fim, id: i.id })));
  const lacs = $derived(itens.filter((i) => i.marcado).flatMap((i) => trechosDe(texto, i) ?? []));
  const dito = $derived(cursor ? texto.slice(cursor.a, cursor.b) + (lacs.some((l) => l.a <= cursor!.a && l.b >= cursor!.b) ? ", escondida" : "") : "");

  /** a posição no texto de um ponto da tela ou de uma ponta da seleção */
  function posicao(no: Node | null, onde: number): number | null {
    const s = (no instanceof Element ? no : no?.parentElement)?.closest<HTMLElement>("[data-a]");
    return s && caixa?.contains(s) ? Number(s.dataset.a) + (no instanceof Text ? onde : 0) : null;
  }
  function noPonto(x: number, y: number): number | null {
    const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
    const p = d.caretPositionFromPoint?.(x, y);
    if (p) return posicao(p.offsetNode, p.offset);
    const r = d.caretRangeFromPoint?.(x, y);
    return r ? posicao(r.startContainer, r.startOffset) : null;
  }
  function clicar(e: MouseEvent) {
    const s = getSelection();
    if (s && !s.isCollapsed && caixa?.contains(s.anchorNode)) {
      const a = posicao(s.anchorNode, s.anchorOffset), b = posicao(s.focusNode, s.focusOffset);
      if (a !== null && b !== null && a !== b) {
        const ini = Math.min(a, b), t = texto.slice(ini, Math.max(a, b)), cheio = { a: ini + t.length - t.trimStart().length, b: ini + t.trimEnd().length };
        // de uma frase só: um trecho de várias linhas não é uma lacuna
        if (cheio.b > cheio.a && !texto.slice(cheio.a, cheio.b).includes("\n")) { const r = s.getRangeAt(0).getBoundingClientRect(), c = caixa!.getBoundingClientRect(); solto = { t: cheio, x: Math.max(0, r.left - c.left), y: r.bottom - c.top + caixa!.scrollTop + 6 }; }
        return;
      }
    }
    solto = null;
    if ((e.target as Element).closest("button")) return;
    const em = noPonto(e.clientX, e.clientY);
    const p = em === null ? null : palavraEm(texto, em);
    if (p) { cursor = null; ontocar(p); }
  }
  function esconder() { if (!solto) return; ontocar(solto.t); solto = null; getSelection()?.removeAllRanges(); }

  const palavras = $derived([...texto.matchAll(PALAVRA)].map((m) => ({ a: m.index, b: m.index + m[0].length })));
  function tecla(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || !palavras.length) return;
    const k = cursor ? palavras.findIndex((p) => p.a === cursor!.a) : -1;
    let para = -1;
    if (e.key === "ArrowRight") para = Math.min(palavras.length - 1, k + 1);
    else if (e.key === "ArrowLeft") para = Math.max(0, k - 1);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      // a frase seguinte ou a anterior, pelo começo dela
      const passo = e.key === "ArrowDown" ? 1 : -1; para = Math.max(0, k);
      do para += passo; while (palavras[para] && palavras[para - 1] && !/[.!?:;\n]/.test(texto.slice(palavras[para - 1].b, palavras[para].a)));
      para = Math.min(palavras.length - 1, Math.max(0, para));
    } else if ((e.key === "Enter" || e.key === " ") && cursor) { e.preventDefault(); ontocar(cursor); return; }
    if (para < 0) return;
    e.preventDefault();
    cursor = palavras[para];
    requestAnimationFrame(() => caixa?.querySelector(".cursor")?.scrollIntoView({ block: "nearest" }));
  }
  // o cartão em que se mexe leva o texto até o trecho dele
  $effect(() => {
    const id = foco;
    if (id === null) return;
    caixa?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
<div class="fonte" bind:this={caixa} role="group" tabindex="0" aria-label="O texto. As setas andam pelas palavras e Enter esconde uma."
  onclick={clicar} onkeydown={tecla} onfocus={(e) => { if (e.currentTarget.matches(":focus-visible")) cursor ??= palavras[0] ?? null; }} onblur={() => (cursor = null)}>
  {#each linhas as l (l.ini)}
    {#if l.t.trim()}<p>{#each pedacos(l.ini, l.t, usados, lacs, cursor) as p (p.a)}<span data-a={p.a} data-id={p.id} class:usado={p.id !== null} class:atual={p.id !== null && p.id === foco} class:lac={p.lacuna} class:cursor={p.cursor}>{p.t}</span>{/each}</p>{:else}<br />{/if}
  {/each}
  {#if solto}<button type="button" class="esconder" style:left="{solto.x}px" style:top="{solto.y}px" onclick={esconder}>Esconder este trecho</button>{/if}
  <span class="so-leitor" aria-live="polite">{dito}</span>
</div>

<style>
  .fonte { position: relative; flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 4px 26px 26px; font-size: 1.0625rem; line-height: 1.75; cursor: pointer; outline-offset: -3px; }
  p { margin: 0; content-visibility: auto; contain-intrinsic-size: auto 60px; overflow-wrap: anywhere; white-space: pre-wrap; tab-size: 6; color: var(--grafite); }
  br { display: block; content: ""; height: 14px; }
  .usado { color: var(--tinta); text-decoration: underline; text-decoration-color: var(--linha-forte); text-decoration-thickness: 1.5px; text-underline-offset: 6px; }
  .atual { text-decoration-color: var(--ritmo); text-decoration-thickness: 2.5px; }
  .lac { padding: 1px 0; border-radius: 4px; background: var(--marca-suave); box-shadow: 0 0 0 1.5px var(--marca-suave); color: var(--tinta); text-decoration: none; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .cursor { outline: 2px solid var(--foco); outline-offset: 1px; border-radius: 4px; }
  .esconder { position: absolute; z-index: 3; min-height: 44px; padding: 0 14px; border: 0; border-radius: 11px; background: var(--marca); color: var(--marca-tinta); font: 700 0.9375rem/1 var(--fonte); white-space: nowrap; box-shadow: 0 8px 22px rgb(0 0 0 / 0.3); cursor: pointer; }
</style>
