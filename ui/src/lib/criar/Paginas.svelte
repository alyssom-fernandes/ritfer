<!-- As páginas de um PDF, para escolher quais viram cartão. As miniaturas se desenham conforme aparecem.
     Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import type { Pdf } from "./pdf";
  let { pdf, escolhidas = $bindable() }: { pdf: Pdf; escolhidas: number[] } = $props();
  const todas = $derived(Array.from({ length: pdf.paginas }, (_, i) => i + 1));
  let ultima = 0;
  function tocar(n: number, e: MouseEvent) {
    const liga = !escolhidas.includes(n), l = e.shiftKey && ultima ? todas.slice(Math.min(n, ultima) - 1, Math.max(n, ultima)) : [n];
    escolhidas = (liga ? [...new Set([...escolhidas, ...l])] : escolhidas.filter((x) => !l.includes(x))).sort((a, b) => a - b);
    ultima = n;
  }
  /** "1-3, 8" e de volta */
  const escrita = $derived.by(() => { const l: string[] = []; for (let i = 0; i < escolhidas.length; i++) { const a = escolhidas[i]; while (escolhidas[i + 1] === escolhidas[i] + 1) i++; l.push(a === escolhidas[i] ? `${a}` : `${a}-${escolhidas[i]}`); } return l.join(", "); });
  function ler(t: string) {
    const s = new Set<number>();
    for (const m of t.matchAll(/(\d+)(?:\s*(?:-|a|até)\s*(\d+))?/g)) for (let n = Number(m[1]); n <= Math.min(pdf.paginas, Number(m[2] ?? m[1])); n++) if (n > 0) s.add(n);
    escolhidas = [...s].sort((a, b) => a - b);
  }
  let fila: Promise<unknown> = Promise.resolve();
  function miniatura(el: HTMLElement, n: number) {
    const o = new IntersectionObserver(([x]) => {
      if (!x.isIntersecting) return;
      o.disconnect();
      // uma por vez: o aparelho fraco não trava
      fila = fila.then(async () => { if (el.isConnected) el.append(await pdf.desenhar(n, 220)); }).catch(() => {});
    }, { rootMargin: "200px" });
    o.observe(el);
    return { destroy: () => o.disconnect() };
  }
</script>

<div class="linha">
  <div class="v-campo"><label for="pdf-paginas">Páginas</label>
    <input id="pdf-paginas" value={escrita} placeholder="1-3, 8" inputmode="text" autocomplete="off" onchange={(e) => ler(e.currentTarget.value)} /></div>
  <button type="button" class="v-elo" onclick={() => (escolhidas = escolhidas.length === pdf.paginas ? [] : [...todas])}>{escolhidas.length === pdf.paginas ? "Nenhuma" : `Todas as ${pdf.paginas}`}</button>
</div>
<ul>
  {#each todas as n (n)}
    <li><button type="button" aria-pressed={escolhidas.includes(n)} aria-label="Página {n}" onclick={(e) => tocar(n, e)}><span class="folha-pdf" use:miniatura={n}></span><b>{n}</b></button></li>
  {/each}
</ul>

<style>
  .linha { display: flex; align-items: flex-end; gap: 18px; margin-bottom: 18px; }
  .linha .v-campo { width: 190px; margin: 0; }
  label { display: block; margin-bottom: 7px; font-size: 15px; font-weight: 640; }
  .v-elo { min-height: 54px; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(116px, 1fr)); gap: 16px 14px; }
  button { width: 100%; }
  li button { padding: 0; display: grid; gap: 6px; justify-items: center; border: 0; background: none; color: var(--grafite); font-size: 15px; cursor: pointer; }
  li b { font-weight: 660; }
  .folha-pdf { display: block; width: 100%; aspect-ratio: 0.707; overflow: hidden; border-radius: 8px; background: #fff; box-shadow: 0 0 0 1px var(--linha); opacity: 0.72; }
  .folha-pdf :global(canvas) { display: block; width: 100%; height: auto; }
  [aria-pressed="true"] { color: var(--tinta); }
  [aria-pressed="true"] .folha-pdf { opacity: 1; box-shadow: 0 0 0 3px var(--marca); }
  [aria-pressed="true"] b { padding: 0 9px; border-radius: 7px; background: var(--marca); color: var(--marca-tinta); }
</style>
