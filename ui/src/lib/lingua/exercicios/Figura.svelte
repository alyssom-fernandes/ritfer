<!--
  O que se conta, desenhado: três gatos, dez maçãs, o sexto andar. Desenhos chapados, na cor do texto.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  let { figura }: { figura: [string, number] } = $props();
  const que = $derived(figura[0]), n = $derived(figura[1]);
  /** cada desenho num quadro de 24 × 24; `v` são os vazados, na cor do cartão */
  const D: Record<string, { p: string; v?: string }> = {
    maca: { p: "M12 7c-2-2-8-2-8 4.5 0 5 3.5 10 6 10 .8 0 1.2-.5 2-.5s1.2.5 2 .5c2.5 0 6-5 6-10C20 5 14 5 12 7zM11 6c0-2 1-4 3.5-4.500C15 4 13.5 5.8 11 6z" },
    pessoa: { p: "M12 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 22v-4a6.5 6.5 0 0 1 6.5-6.500h2a6.5 6.5 0 0 1 6.5 6.500v4z" },
    ovo: { p: "M12 2c4 0 7.5 6.5 7.5 11.500a7.5 7.5 0 0 1-15 0C4.5 8.5 8 2 12 2z" },
    lapis: { p: "M9 1.500h6V16l-3 6.500L9 16z", v: "M9 5h6M9 16h6" },
    folha: { p: "M5 2h9.500L19 6.500V22H5z", v: "M8 10h8M8 13.500h8M8 17h5" },
    gato: { p: "M4 2.5 9 6h6l5-3.500V14a8 7.5 0 0 1-16 0z", v: "M8.5 11v2M15.5 11v2M10.5 16.500l1.5 1 1.5-1" },
    livro: { p: "M4 3.500A2 2 0 0 1 6 1.500h14V22H6a2 2 0 0 1-2-2z", v: "M7 18.500h13M9.5 6.500h7" },
    xicara: { p: "M3 6h14v2h1.500a3.7 3.7 0 0 1 0 7.500h-2A6 6 0 0 1 11 19H9a6 6 0 0 1-6-6zM2 20.500h16V22H2z", v: "M17.2 10v3.500h1a1.7 1.7 0 0 0 0-3.500z" },
    telefone: { p: "M8 1.500h8a2 2 0 0 1 2 2v17a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-17a2 2 0 0 1 2-2z", v: "M8.5 5.500h7M8.5 17.500h7" },
    carro: { p: "M5.5 6h11l3 5.5 2.5 1V18h-2.500a2.5 2.5 0 0 1-5 0h-5a2.5 2.5 0 0 1-5 0H2v-6z", v: "M7 8.5 5.5 11.500H17l-1.7-3zM11.3 8.500v3" },
  };
  const NOMES: Record<string, string> = { maca: "maçã", pessoa: "pessoa", ovo: "ovo", lapis: "lápis", folha: "folha de papel", gato: "gato", livro: "livro", xicara: "xícara", telefone: "ligação", carro: "carro" };
  const colunas = $derived(Math.min(5, n)), linhas = $derived(Math.ceil(n / 5)), andares = $derived(Math.max(4, n + 1));
  const rotulo = $derived(que === "andar" ? `Um prédio com o andar ${n} marcado` : que === "vela" ? `Um bolo com ${n} ${n === 1 ? "vela" : "velas"}` : `Desenho para contar: ${NOMES[que] ?? que}`);
</script>

{#if que === "andar"}
  <svg class="alta" viewBox="0 0 64 {andares * 11 + 3}" role="img" aria-label={rotulo}>
    {#each { length: andares } as _, k (k)}{@const y = (andares - 1 - k) * 11 + 1}<rect class={k + 1 === n ? "marcado" : "andar"} x="8" {y} width="48" height="9.5" rx="1.5" />{/each}
    <path class="chao" d="M1 {andares * 11 + 1.5}H63" />
  </svg>
{:else if que === "vela"}
  <svg class="alta" viewBox="0 0 96 50" role="img" aria-label={rotulo}>
    {#each { length: n } as _, k (k)}{@const x = 48 + (k - (n - 1) / 2) * 9}<path d="M{x - 1.7} 13h3.400v14h-3.400z" /><path class="chama" d="M{x} 3c2.5 3.5 2.5 7 0 7s-2.5-3.5 0-7z" />{/each}
    <path d="M10 26h76a4 4 0 0 1 4 4v14H6V30a4 4 0 0 1 4-4zM2 45.500h92V49H2z" /><path class="vazado" d="M6 36q7 5 14 0t14 0 14 0 14 0 14 0 14 0" />
  </svg>
{:else if D[que]}
  <svg style:--c={colunas} style:--l={linhas} viewBox="0 0 {colunas * 28 - 4} {linhas * 28 - 4}" role="img" aria-label={rotulo}>
    {#each { length: n } as _, k (k)}<g transform="translate({(k % 5) * 28} {Math.floor(k / 5) * 28})"><path d={D[que].p} />{#if D[que].v}<path class="vazado" d={D[que].v} />{/if}</g>{/each}
  </svg>
{/if}

<style>
  svg { --um: 46px; display: block; width: min(100%, calc(var(--c) * var(--um))); height: auto; overflow: visible; }
  .alta { width: auto; height: 104px; max-width: 100%; }
  path, .andar { fill: var(--tinta); }
  .andar { fill: color-mix(in srgb, var(--tinta) 30%, var(--frente)); }
  .marcado, .chama { fill: var(--dobra); }
  .chao { stroke: var(--tinta); stroke-width: 2; stroke-linecap: round; }
  .vazado { fill: none; stroke: var(--frente); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  @media (min-width: 68.75em) { svg { --um: 58px; } .alta { height: 128px; } }
  @media (max-height: 38.75em), (max-width: 22.5em) { svg { --um: 32px; } .alta { height: 66px; } }
</style>
