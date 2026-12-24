<!--
  Quatro opções em que a errada não encerra: ela diz o que é, sai do caminho, e a pessoa tenta outra.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
  export interface Opcao { t: string; certa?: boolean; /** o que a opção errada é: aparece nela depois do toque */ nota?: string }
</script>

<script lang="ts">
  import { somRetorno } from "../../sons";
  import { anunciar } from "../../anuncio.svelte";
  import { LINGUAS } from "../linguas";
  import type { ApoioLingua } from "../conteudo";

  let { o, ap, naLingua = false, calma = false, rotulo, escolher }: { o: Opcao[]; ap: ApoioLingua; naLingua?: boolean; /** as opções apareceram sozinhas: o toque dos primeiros 500 ms era para as de antes */ calma?: boolean; rotulo: string; escolher: (x: Opcao) => void } = $props();
  const nasceu = performance.now();
  let tentadas = $state<number[]>([]);
  const maior = $derived(Math.max(...o.map((x) => x.t.length * (naLingua ? 1.8 : 1))));
  export function tocar(n: number) {
    const x = o[n];
    if (!x || tentadas.includes(n) || (calma && performance.now() - nasceu < 500)) return;
    if (!x.certa) { tentadas = [...tentadas, n]; somRetorno("quase"); anunciar(`${x.nota ? `Essa é ${x.nota}` : "Não é essa"}. Tente outra`); }
    escolher(x);
  }
</script>

<div class="v-ops curtas quatro" class:grandes={maior <= 4} class:compridas={maior > 13} role="group" aria-label={rotulo}>
  {#each o as x, n (n)}{@const foi = tentadas.includes(n)}<button class:foi aria-disabled={foi} onclick={() => tocar(n)}><kbd>{n + 1}</kbd><span lang={naLingua ? LINGUAS[ap.l].tag : undefined}>{x.t}{#if foi}<small lang="pt-BR">{x.nota ?? "não é"}</small>{/if}</span></button>{/each}
</div>

<style>
  .quatro.quatro.quatro { grid-template-columns: 1fr 1fr; max-width: none; }
  .quatro > button { min-width: 0; min-height: 72px; padding: 8px 10px; font-size: 1.3125rem; line-height: 1.15; hyphens: auto; }
  .quatro.grandes > button { font-size: min(2rem, 10vw); }
  .quatro.compridas > button { font-size: 1.0625rem; }
  .quatro > button:nth-child(1) { border-radius: 20px 6px 6px 6px; }
  .quatro > button:nth-child(2) { border-radius: 6px 20px 6px 6px; }
  .quatro > button:nth-child(3) { border-radius: 6px 6px 6px 20px; }
  .quatro > button:nth-child(4) { border-radius: 6px 6px 20px 6px; }
  .quatro span { min-width: 0; }
  .quatro small { display: block; margin-top: 2px; font-size: 0.875rem; line-height: 1.2; font-weight: 600; letter-spacing: 0; }
  .quatro > .foi { background: none; box-shadow: inset 0 0 0 1px var(--linha); color: var(--grafite); cursor: default; }
  .quatro > .foi:active { transform: none; }
  .quatro kbd { position: absolute; top: 10px; left: 10px; }
  @media (min-width: 68.75em) {
    .quatro.quatro.quatro { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .quatro > button:nth-child(1) { border-radius: 20px 6px 6px 20px; }
    .quatro > button:nth-child(2), .quatro > button:nth-child(3) { border-radius: 6px; }
    .quatro > button:nth-child(4) { border-radius: 6px 20px 20px 6px; }
  }
  @media (max-height: 38.75em), (max-width: 22.5em) { .quatro > button { min-height: 60px; font-size: 1.1875rem; } .quatro.grandes > button { font-size: min(1.6875rem, 8.44vw); } .quatro.compridas > button { font-size: 1rem; } .quatro small { font-size: 0.8125rem; } }
</style>
