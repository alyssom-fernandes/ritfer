<!--
  Escrever na lição pronta: a palavra que falta na frase, ou a frase inteira que se ouviu.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Frase from "../../lingua/exercicios/Frase.svelte";
  import Som from "../../lingua/exercicios/Som.svelte";
  import type { PropsTela } from "../../lingua/exercicios/tela";
  import { LINGUAS } from "../../lingua/linguas";
  import { tremer } from "../../movimento.svelte";
  import BotaoOuvir from "../BotaoOuvir.svelte";
  import { compararVarias, type Resultado } from "../comparar";
  import Correcao from "../Correcao.svelte";
  import type { ItemEscrever } from "../licao";
  import Mesa from "../Mesa.svelte";
  import { semSom } from "../semSom.svelte";

  let { ap, x, como, rotulo, ouvir, aoResponder, seguir }: PropsTela<ItemEscrever> = $props();
  let escrito = $state(""), r = $state.raw<(Resultado & { resposta: string }) | null>(null), campo = $state<HTMLInputElement>(), vendo = false;
  const ditado = $derived(x.modo === "ditado");
  /** no ditado vale ter ouvido tudo; na palavra que falta, só ela certa */
  const ok = $derived(!!r && (r.certo || (ditado && r.escuta === 0)));
  const titulo = $derived(!r ? "" : r.certo ? "Certo" : !ditado ? `Você escreveu “${escrito.trim()}”` : r.escuta === 0 ? "Você ouviu tudo. Faltou só a escrita"
    : r.escuta === 1 ? "Uma palavra passou despercebida" : `${r.escuta} palavras passaram despercebidas`);
  onMount(() => { campo?.focus({ preventScroll: true }); if (ditado) tocar(); });
  const tocar = (sozinho = false) => void ouvir(x.a, x.t, sozinho);

  async function conferir() {
    if (r || vendo || !escrito.trim() || (ditado && semSom.motivo)) return;
    vendo = true;
    const c = await compararVarias(x.r, escrito, ap.l).finally(() => (vendo = false));
    r = c;
    if (!ok) tremer(campo);
    aoResponder({ ok, escolhida: escrito.trim(), certa: x.r[0] });
    if (!ditado) tocar(true);
  }
  function tecla(e: KeyboardEvent) { if (e.ctrlKey && e.key === " " && ditado) { e.preventDefault(); tocar(); } }
</script>

<svelte:window onkeydown={tecla} />

<Mesa retorno={r ? { estado: ok ? "certo" : "quase", titulo, anuncio: r.certo ? "" : `A resposta é: ${x.r[0]}`, acao: seguir, rotulo } : null}>
  {#snippet topo()}<p class="px-como">{como}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente">
      {#if ditado}<BotaoOuvir ontocar={() => tocar()} />
      {:else}<Frase {ap} f={x.f!} aberta resposta={x.r[0]} /><p class="v-traducao">{x.pt}</p>{/if}
    </div>
  {/snippet}
  {#snippet verso()}
    <div class="px">
      {#if ditado}<Correcao ops={r!.ops} />{:else}<Frase {ap} f={x.f!} resposta={x.r[0]} />{/if}
      <p class="v-traducao">{x.pt}</p>
      {#if x.e}<p class="px-porque">{x.e}</p>{/if}
    </div>
  {/snippet}
  {#snippet pe()}
    <form class="escreve" onsubmit={(e) => { e.preventDefault(); void conferir(); }}>
      <label class="v-campo"><span>{ditado ? "O que você ouviu" : "O que falta"}</span>
        <input bind:this={campo} bind:value={escrito} lang={LINGUAS[ap.l].tag} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" /></label>
      <button class="v-grande" disabled={!escrito.trim()}>Conferir <kbd>Enter</kbd></button>
    </form>
  {/snippet}
  {#snippet extra()}<Som ontocar={() => tocar()} rotulo="Ouvir a frase" />{/snippet}
</Mesa>

<style>.escreve { display: grid; gap: 10px; margin: 0; }</style>
