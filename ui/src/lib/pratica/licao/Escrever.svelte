<!--
  Escrever na lição pronta: a palavra que falta na frase, ou a frase inteira que se ouviu.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Icone from "../../Icone.svelte";
  import Frase from "../../lingua/exercicios/Frase.svelte";
  import Som from "../../lingua/exercicios/Som.svelte";
  import type { PropsTela } from "../../lingua/exercicios/tela";
  import EmKana from "../../lingua/EmKana.svelte";
  import TextoLingua from "../../lingua/TextoLingua.svelte";
  import { LINGUAS } from "../../lingua/linguas";
  import { tremer } from "../../movimento.svelte";
  import BotaoOuvir from "../BotaoOuvir.svelte";
  import { compararVarias, longe, type Resultado } from "../comparar";
  import Correcao from "../Correcao.svelte";
  import type { ItemEscrever } from "../licao";
  import Mesa from "../Mesa.svelte";
  import { semSom } from "../semSom.svelte";

  let { ap, x, como, rotulo, ouvir, aoResponder, seguir }: PropsTela<ItemEscrever> = $props();
  let escrito = $state(""), r = $state.raw<(Resultado & { resposta: string }) | null>(null), campo = $state<HTMLInputElement>(), vendo = false;
  const ditado = $derived(x.modo === "ditado");
  /** sem som, o ditado vira memória: a frase aparece, e some quando a pessoa começa a escrever */
  let lendo = $state(false), rever = $state(false);
  $effect(() => { if (ditado && semSom.motivo) lendo = true; });
  /** no ditado vale ter ouvido tudo; na palavra que falta, só ela certa */
  const ok = $derived(!!r && (r.certo || (ditado && r.escuta === 0)));
  const titulo = $derived(!r ? "" : r.certo ? "Certo" : !ditado ? `Você escreveu “${escrito.trim()}”` : longe(r.ops) ? "A frase era esta" : r.escuta === 0 ? `Você ${lendo ? "lembrou de" : "ouviu"} tudo. Faltou só a escrita`
    : r.escuta === 1 ? `Uma palavra ${lendo ? "escapou" : "passou despercebida"}` : `${r.escuta} palavras ${lendo ? "escaparam" : "passaram despercebidas"}`);
  onMount(() => { campo?.focus({ preventScroll: true }); if (ditado) tocar(); });
  const tocar = (sozinho = false) => void ouvir(x.a, x.t, sozinho);

  async function conferir() {
    if (r || vendo || !escrito.trim()) return;
    vendo = true;
    const c = await compararVarias(x.r, escrito, ap.l).finally(() => (vendo = false));
    r = c;
    if (!ok) tremer(campo);
    aoResponder({ ok, escolhida: escrito.trim(), certa: x.r[0], ...(lendo ? { semSom: true } : {}) });
    if (!ditado) tocar(true);
  }
  function tecla(e: KeyboardEvent) { if (e.ctrlKey && e.key === " " && ditado) { e.preventDefault(); tocar(); } }
</script>

<svelte:window onkeydown={tecla} />

<Mesa retorno={r ? { estado: ok ? "certo" : "quase", titulo, anuncio: r.certo ? "" : `A resposta é: ${x.r[0]}`, acao: seguir, rotulo } : null}>
  {#snippet topo()}<p class="px-como">{lendo ? "Leia, guarde e escreva" : como}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente">
      {#if lendo}
        {#if !escrito || rever}<p class="v-frase" lang={LINGUAS[ap.l].tag}><TextoLingua a={ap} t={x.t} /></p>
        {:else}<button type="button" class="px-ouve" onclick={() => { rever = true; campo?.focus({ preventScroll: true }); }}><Icone nome="olho" tamanho={22} />Ver de novo</button>{/if}
      {:else if ditado}<BotaoOuvir ontocar={() => tocar()} />
      {:else}<Frase {ap} f={x.f!} aberta resposta={x.r[0]} /><p class="v-traducao">{x.pt}</p>{/if}
    </div>
  {/snippet}
  {#snippet verso()}
    <div class="px">
      {#if ditado}<Correcao ops={r!.ops} certa={r!.resposta} {escrito} />{:else}<Frase {ap} f={x.f!} resposta={x.r[0]} />{/if}
      <p class="v-traducao">{x.pt}</p>
      {#if x.e}<p class="px-porque">{x.e}</p>{/if}
    </div>
  {/snippet}
  {#snippet pe()}
    <form class="escreve" onsubmit={(e) => { e.preventDefault(); void conferir(); }}>
      <label class="v-campo"><span>{lendo ? "A frase, de memória" : ditado ? "O que você ouviu" : "O que falta"}</span>
        <input bind:this={campo} bind:value={escrito} oninput={() => (rever = false)} lang={LINGUAS[ap.l].tag} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" /></label>
      <EmKana l={ap.l} t={escrito} />
      <button class="v-grande" disabled={!escrito.trim()}>Conferir <kbd>Enter</kbd></button>
    </form>
  {/snippet}
  {#snippet extra()}<Som ontocar={() => tocar()} rotulo="Ouvir a frase" />{/snippet}
</Mesa>

<style>.escreve { display: grid; gap: 10px; margin: 0; }</style>
