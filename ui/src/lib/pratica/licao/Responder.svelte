<!--
  Responder na lição pronta: a pergunta na frente, a pessoa responde em voz alta (ou por escrito, se agora não pode
  falar) e o cartão vira para mostrar um jeito de responder. Gravar é opcional, e ninguém dá nota.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import Icone from "../../Icone.svelte";
  import type { ApoioLingua } from "../../lingua/conteudo";
  import { teclado } from "../../lingua/exercicios/tela";
  import EmKana from "../../lingua/EmKana.svelte";
  import { LINGUAS } from "../../lingua/linguas";
  import { paraKana } from "../../lingua/romaji";
  import TextoLingua from "../../lingua/TextoLingua.svelte";
  import { ouvirFala } from "../../lingua/tocador";
  import { MICROFONE_FECHADO, microfone, temGravador, tocarGravacao, type Gravacao } from "../../voz";
  import { guardarGravacao } from "../armazem";
  import { parar } from "../audio";
  import type { Pergunta } from "../conteudo";
  import Mesa from "../Mesa.svelte";
  import { semSom } from "../semSom.svelte";

  let { ap, p, escrever, aoResponder, seguir }: { ap: ApoioLingua; p: Pergunta; escrever: boolean; aoResponder: (ok: boolean, gravou: boolean) => void; seguir: () => void } = $props();
  const mic = microfone(), grava = temGravador(), tag = $derived(LINGUAS[ap.l].tag);
  let rec = $state.raw<Gravacao | null>(null), minha = $state.raw<Blob | null>(null), aviso = $state(""), pt = $state(false), comeco = $state(false), virou = $state(false), escrito = $state("");
  onMount(() => void tocar(p.a, p.t, true));
  onDestroy(() => { mic.soltar(); parar(); });
  async function tocar(chave: string | undefined, texto: string, sozinho = false) { parar(); const soou = await ouvirFala(chave, texto, 1, ap.l).catch(() => false); if (!soou && sozinho) semSom.limpar(); }
  async function gravar() {
    if (rec) {
      const g = rec; rec = null; minha = await g.parar();
      void guardarGravacao({ chave: `fala:${p.id}`, tipo: "fala", blob: minha }).catch(() => {});
      return;
    }
    parar(); aviso = "";
    try { rec = (await mic.gravar()) ?? rec; } catch { aviso = MICROFONE_FECHADO; }
  }
  function virar(ok: boolean) {
    if (virou) return;
    mic.soltar(); rec = null; virou = true;
    aoResponder(ok, !!minha);
    void tocar(p.am, p.modelo, true);
  }
  function tecla(e: KeyboardEvent) { if (!virou && !escrever) teclado(e, { espaco: () => void (grava ? gravar() : tocar(p.a, p.t)), enter: rec ? undefined : () => virar(true) }); }
</script>

<svelte:window onkeydown={tecla} />

<Mesa retorno={virou ? { estado: "info", titulo: "Um jeito de responder", anuncio: p.modelo, acao: seguir } : null}>
  {#snippet topo()}<p class="px-como">{escrever ? "Responda por escrito" : "Responda em voz alta"}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente" tabindex="-1">
      <p class="v-frase" lang={tag}><TextoLingua a={ap} t={p.t} /></p>
      {#if pt}<p class="v-traducao">{p.pt}</p>{/if}
      {#if comeco && p.ajuda}<p class="v-traducao">Um começo: <b lang={tag}><TextoLingua a={ap} t={p.ajuda} /></b></p>{/if}
      <div class="ajudas">
        <button class="px-ouve" onclick={() => void tocar(p.a, p.t)}><Icone nome="som" tamanho={22} />Ouvir</button>
        <button class="v-elo" aria-pressed={pt} onclick={() => (pt = !pt)}>Em português</button>
        {#if p.ajuda}<button class="v-elo" aria-pressed={comeco} onclick={() => (comeco = !comeco)}>Um começo</button>{/if}
      </div>
    </div>
  {/snippet}
  {#snippet verso()}
    <div class="px">
      <p class="v-frase" lang={tag}><TextoLingua a={ap} t={p.modelo} /></p>
      {#if escrito.trim()}<p class="v-traducao">Você escreveu: <span lang={tag}>{ap.l === "ja" ? paraKana(escrito.trim()) : escrito.trim()}</span></p>{/if}
    </div>
  {/snippet}
  {#snippet pe()}
    {#if escrever}
      <form class="escreve" onsubmit={(e) => { e.preventDefault(); if (escrito.trim()) virar(true); }}>
        <!-- svelte-ignore a11y_autofocus -->
        <label class="v-campo"><span>A sua resposta</span><input bind:value={escrito} lang={tag} autocomplete="off" spellcheck="false" enterkeyhint="done" autofocus /></label>
        <EmKana l={ap.l} t={escrito} />
        <div class="v-par"><button type="button" class="v-contorno" onclick={() => virar(false)}>Travei</button><button class="v-grande" disabled={!escrito.trim()}>Comparar</button></div>
      </form>
    {:else}
      {#if grava}
        <button class="v-grava" class:feita={!!minha && !rec} onclick={() => void gravar()} aria-label={rec ? "Parar a gravação" : minha ? "Gravar de novo" : "Gravar a resposta"}>{#if rec}<i class="v-parar"></i>{:else}<Icone nome="microfone" tamanho={36} />{/if}</button>
        <p class="v-grava-rotulo" role="status">{rec ? "Gravando. Toque para parar" : minha ? "Gravar de novo" : "Gravar é opcional"}<kbd aria-hidden="true">Espaço</kbd></p>
        {#if aviso}<p class="v-traducao" role="alert">{aviso}</p>{/if}
      {/if}
      <div class="v-par"><button class="v-contorno" disabled={!!rec} onclick={() => virar(false)}>Travei</button><button class={minha || !grava ? "v-grande" : "v-contorno"} disabled={!!rec} onclick={() => virar(true)}>Já respondi <kbd>Enter</kbd></button></div>
    {/if}
  {/snippet}
  {#snippet extra()}
    <button class="botao" onclick={() => void tocar(p.am, p.modelo)}><Icone nome="som" tamanho={22} />Ouvir</button>
    {#if minha}<button class="botao" onclick={() => { parar(); void tocarGravacao(minha!); }}><Icone nome="tocar" tamanho={18} />Ouvir a minha</button>{/if}
  {/snippet}
</Mesa>

<style>
  .ajudas { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 18px; }
  .escreve { display: grid; gap: 10px; margin: 0; }
</style>
