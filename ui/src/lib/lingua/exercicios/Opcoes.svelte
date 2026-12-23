<!--
  As opções do pé: numa fileira quando são curtas (el, la; der, die, das; as partículas), empilhadas quando
  são palavras, e em lista quando são frases.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import type { ApoioLingua } from "../conteudo";
  import { NADA } from "./rodada";
  import TextoLingua from "../TextoLingua.svelte";
  let { o, ap, naLingua, rotulo, escolher }: { o: string[]; ap: ApoioLingua; naLingua: boolean; rotulo: string; escolher: (n: number) => void } = $props();
  const maior = $derived(Math.max(...o.map((x) => x.length * (ap.l === "ja" && naLingua ? 1.8 : 1))));
  const forma = $derived(maior <= 5 || (o.length === 2 && maior <= 11) ? "curtas fila" : maior <= 24 ? "curtas tres" : "frases");
</script>

<div class="v-ops {forma}" class:lado={ap.l === "ja" && o.length === 4 && forma === "curtas tres"} style:--n={o.length} role="group" aria-label={rotulo}>
  {#each o as t, n (n)}<button onclick={() => escolher(n)}><kbd>{n + 1}</kbd>{#if t === NADA}<span>nada</span>{:else if naLingua}<span class:px-ja={ap.l === "ja"}><TextoLingua a={ap} {t} /></span>{:else}<span>{t}</span>{/if}</button>{/each}
</div>

<style>
  /* a largura é a do cartão */
  .v-ops.v-ops.v-ops { max-width: none; }
  .v-ops.fila { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); }
  .v-ops.fila > button { padding-inline: 8px; }
  .v-ops.tres > button { font-size: 1.25rem; padding-block: 8px; }
  /* os quatro contadores: dois a dois no celular, numa fileira só no computador */
  .v-ops.lado.lado.lado.lado.lado { grid-template-columns: 1fr 1fr; }
  .v-ops.lado.lado.lado.lado.lado > button { border-radius: 6px; }
  .v-ops.lado.lado.lado.lado.lado > button:nth-child(1) { border-top-left-radius: 20px; }
  .v-ops.lado.lado.lado.lado.lado > button:nth-child(2) { border-top-right-radius: 20px; }
  .v-ops.lado.lado.lado.lado.lado > button:nth-child(3) { border-bottom-left-radius: 20px; }
  .v-ops.lado.lado.lado.lado.lado > button:nth-child(4) { border-bottom-right-radius: 20px; }
  @media (min-width: 68.75em) {
    .v-ops.lado.lado.lado.lado.lado { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .v-ops.lado.lado.lado.lado.lado > button:nth-child(n) { border-radius: 6px; }
    .v-ops.lado.lado.lado.lado.lado > button:first-child { border-radius: 20px 6px 6px 20px; }
    .v-ops.lado.lado.lado.lado.lado > button:last-child { border-radius: 6px 20px 20px 6px; }
  }
  /* o número fica fora do centro: a palavra é que se lê */
  .v-ops.curtas kbd { position: absolute; left: 14px; }
  .v-ops.fila kbd { top: 12px; left: 12px; }
  @media (max-height: 38.75em), (max-width: 22.5em) {
    .v-ops.fila > button { min-height: 76px; }
    .v-ops.tres > button { min-height: 52px; font-size: 1.125rem; }
    .v-ops.frases { gap: 6px; }
    .v-ops.frases > button { min-height: 50px; padding: 8px 14px; font-size: 1rem; }
  }
</style>
