<!--
  Consultar: rever os cartões de um baralho sem contar. Mostra a frente, a resposta num toque
  e passa para o próximo; nada é respondido, o agendamento e as estatísticas não mudam. Fica
  separado de Estudar de propósito: reler ajuda menos que tentar lembrar, então não é estudo.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { imersao } from "./imersao.svelte";
  import Icone from "./Icone.svelte";
  import PalcoCartao from "./PalcoCartao.svelte";
  import { nucleo, type Cartao } from "./nucleo";

  let { baralho = "", dids = [], busca = "", titulo = "", voltar = "Matérias", onsair }: {
    baralho?: string;
    /** os ids do baralho e dos que estão dentro dele: um subbaralho ("Frases::Casa") não se acha
     *  pelo nome curto, e o nome pode ter * ou _, que a busca do Anki lê como curinga */
    dids?: number[];
    busca?: string; titulo?: string; voltar?: string; onsair: () => void;
  } = $props();
  let cartoes = $state<Cartao[]>([]);
  let i = $state(0);
  let revelado = $state(false);
  let carregando = $state(true);
  let erro = $state("");

  onMount(() => imersao.entrar());
  onMount(async () => {
    try {
      const consulta = busca
        || (dids.length ? `did:${dids.join(",")} -is:suspended` : `deck:"${baralho.replace(/"/g, '\\"')}" -is:suspended`);
      const r = await nucleo.filaEscuta("busca", 300, consulta);
      cartoes = r.cartoes.map((c) => ({ id: c.id, fila: "revisao", frente: c.frente, verso: c.verso, css: c.css ?? "", rotulos: [], digitar: null }));
    } catch (e) { erro = (e as Error).message; }
    carregando = false;
  });
  function ir(n: number) { i = Math.max(0, Math.min(cartoes.length - 1, i + n)); revelado = false; }
  function embaralhar() {
    const a = [...cartoes];
    for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
    cartoes = a; i = 0; revelado = false;
  }
  function tecla(e: KeyboardEvent) {
    if ((e.target as HTMLElement)?.closest("input, textarea, select")) return;
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!revelado) revelado = true; else ir(1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); ir(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); ir(-1); }
    else if (e.key === "Escape") { e.preventDefault(); onsair(); }
  }
  const atual = $derived(cartoes[i]);
</script>

<svelte:window onkeydown={tecla} />

<div class="v-pagina consultar">
  <button class="v-voltar" onclick={onsair}><Icone nome="voltar" tamanho={20} />{voltar}</button>
  <h1 tabindex="-1" class="v-titulo">{titulo || baralho}</h1>
  <p class="v-intro">Só olhar: não conta como revisão.</p>
  {#if carregando}<p class="v-apoio" aria-busy="true">Abrindo os cartões…</p>
  {:else if erro}<p class="v-erro" role="alert">{erro}</p>
  {:else if !atual}<p class="v-apoio">Este baralho não tem cartões para consultar.</p>
  {:else}
    <div class="anda"><span>{i + 1} de {cartoes.length}{cartoes.length === 300 ? " (os primeiros 300)" : ""}</span><button class="v-elo" onclick={embaralhar} disabled={cartoes.length < 2}>Embaralhar</button></div>
    <div class="mesa">{#key atual.id}<PalcoCartao cartao={atual} {revelado} cheio ontocar={() => (revelado = true)} />{/key}</div>
    {#if !revelado}<button class="v-grande" onclick={() => (revelado = true)}>Mostrar resposta <kbd>Espaço</kbd></button>
    {:else}<button class="v-grande" onclick={() => ir(1)} disabled={i >= cartoes.length - 1}>Próximo <kbd>Espaço</kbd></button>{/if}
    <div class="lados">
      <button class="v-quieto" onclick={() => ir(-1)} disabled={i === 0}>Anterior</button>
      <button class="v-quieto" onclick={() => ir(1)} disabled={i >= cartoes.length - 1 || revelado}>Pular</button>
    </div>
  {/if}
</div>

<style>
  .anda { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; font-size: 0.9375rem; color: var(--grafite); }
  .mesa { height: clamp(260px, calc(100dvh - 480px), 460px); margin: 6px 0 18px; }
  /* por cima da sombra do cartão */
  .mesa ~ * { position: relative; z-index: 1; }
  .lados { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; max-width: 360px; }
  @media (max-width: 45em) { .lados { max-width: none; } }
</style>
