<!--
  O fim da lição pronta: as peças enchem na frente do cartão e ele vira para o que a pessoa agora consegue dizer.
  Embaixo, até três frases da lição para guardar. Nada espera a festa: os botões já estão lá.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick, type Snippet } from "svelte";
  import { anunciar } from "../../anuncio.svelte";
  import Icone from "../../Icone.svelte";
  import type { ApoioLingua } from "../../lingua/conteudo";
  import { semMovimento } from "../../lingua/exercicios/tela";
  import { LINGUAS } from "../../lingua/linguas";
  import TextoLingua from "../../lingua/TextoLingua.svelte";
  import { somRetorno } from "../../sons";
  import Mesa from "../Mesa.svelte";

  export interface FraseDaLicao { t: string; pt: string; a?: string }
  let { ap, dizer, certas, total, feitas, frases, guardadas, onouvir, onguardar, acoes }: {
    ap: ApoioLingua; /** "Consigo pedir comida e bebida." ou, com muito erro, só o nome da lição */ dizer: string;
    certas: number; total: number; feitas: boolean[]; frases: FraseDaLicao[]; guardadas: Set<string>;
    onouvir: (x: FraseDaLicao) => void; onguardar: (x: FraseDaLicao) => void; acoes: Snippet;
  } = $props();
  let virou = $state(false);
  const conta = $derived(certas === total ? `${total} de ${total}, tudo certo de primeira` : `${certas} de ${total} ${certas === 1 ? "certa" : "certas"} de primeira`);
  onMount(() => {
    somRetorno("fim");
    anunciar(`${dizer} ${conta}.`);
    const t = setTimeout(() => (virou = true), semMovimento() ? 0 : 420 + feitas.length * 60);
    void tick().then(() => document.querySelector<HTMLElement>(".fecho-acoes .v-grande")?.focus({ preventScroll: true }));
    return () => clearTimeout(t);
  });
</script>

<section aria-label="Fim da lição">
  <Mesa outro={virou}>
    {#snippet frente()}
      <div class="pecas" style:--n={Math.ceil(feitas.length / (feitas.length > 7 ? 2 : 1))} aria-hidden="true">{#each feitas as f, k (k)}<i class:feita={f} style:--k={k}></i>{/each}</div>
    {/snippet}
    {#snippet verso()}
      <div class="px"><p class="v-frase">{dizer}</p><p class="v-traducao">{conta}</p></div>
    {/snippet}
    {#snippet depois()}
      {#if frases.length}
        <ul class="levar" aria-label="Frases da lição">
          {#each frases as x (x.t)}
            <li>
              <button class="frase" onclick={() => onouvir(x)} title="Ouvir"><b lang={LINGUAS[ap.l].tag}><TextoLingua a={ap} t={x.t} /></b><small>{x.pt}</small></button>
              <button class="guardar" aria-pressed={guardadas.has(x.t)} onclick={() => onguardar(x)}><Icone nome={guardadas.has(x.t) ? "certo" : "mais"} tamanho={18} />{guardadas.has(x.t) ? "Guardada" : "Guardar"}</button>
            </li>
          {/each}
        </ul>
      {/if}
      <div class="fecho-acoes">{@render acoes()}</div>
    {/snippet}
  </Mesa>
</section>

<style>
  section { min-height: 100%; display: grid; }
  .pecas { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 44px)); gap: 10px; }
  .pecas i { aspect-ratio: 26 / 37; border: 2.5px solid var(--dobra); border-radius: 18%; }
  .pecas .feita { background: var(--dobra); }
  @media (prefers-reduced-motion: no-preference) {
    .pecas .feita { animation: enche 200ms var(--mola) calc(80ms + var(--k) * 60ms) backwards; }
    @keyframes enche { from { background: transparent; transform: scale(0.9); } }
  }
  .levar { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; }
  .levar li { display: flex; align-items: center; gap: 4px; border-radius: 6px; background: var(--superficie-2); }
  .levar li:first-child { border-top-left-radius: 15px; border-top-right-radius: 15px; }
  .levar li:last-child { border-bottom-left-radius: 15px; border-bottom-right-radius: 15px; }
  .levar button { border: 0; background: none; color: var(--tinta); font: inherit; cursor: pointer; }
  .frase { flex: 1; min-width: 0; min-height: 56px; padding: 9px 0 10px 16px; display: grid; align-content: center; gap: 1px; text-align: left; }
  .frase b { font-size: 1.03125rem; line-height: 1.28; font-weight: 660; text-wrap: pretty; }
  .frase small { font-size: 0.875rem; line-height: 1.3; color: var(--grafite); }
  .guardar { flex: none; min-height: 48px; padding: 0 14px 0 8px; display: inline-flex; align-items: center; gap: 6px; font-size: 0.9375rem; font-weight: 660; }
  .guardar[aria-pressed="true"] { color: var(--certo-texto); }
  .fecho-acoes { display: grid; gap: 4px; }
  @media (min-width: 45em) { .fecho-acoes { display: flex; justify-content: center; gap: 10px; margin-top: 6px; } .fecho-acoes :global(button) { width: auto; min-width: 180px; } .fecho-acoes :global(.v-grande) { min-width: 300px; } }
  @media (hover: hover) { .frase:hover b { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; } }
  @media (max-width: 26em) and (max-height: 760px) { .levar li:nth-child(n + 3) { display: none; } }
</style>
