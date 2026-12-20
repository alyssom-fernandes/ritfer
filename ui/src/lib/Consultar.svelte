<!--
  Consultar: rever os cartões de um baralho sem contar. Mostra a frente, a resposta num toque
  e passa para o próximo; nada é respondido, o agendamento e as estatísticas não mudam. Fica
  separado de Estudar de propósito: reler ajuda menos que tentar lembrar, então não é estudo.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Dica from "./Dica.svelte";
  import Icone from "./Icone.svelte";
  import PalcoCartao from "./PalcoCartao.svelte";
  import { nucleo, type Cartao } from "./nucleo";

  let { baralho = "", dids = [], busca = "", titulo = "", voltar = "Baralhos", embutido = false, onsair }: {
    baralho?: string;
    /** os ids do baralho e dos que estão dentro dele: um subbaralho ("Frases::Casa") não se acha
     *  pelo nome curto, e o nome pode ter * ou _, que a busca do Anki lê como curinga */
    dids?: number[];
    busca?: string; titulo?: string; voltar?: string; embutido?: boolean; onsair: () => void;
  } = $props();
  let cartoes = $state<Cartao[]>([]);
  let i = $state(0);
  let revelado = $state(false);
  let carregando = $state(true);
  let erro = $state("");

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

<div class={embutido ? "consultar" : "pagina consultar"}>
  <button class="voltar-pagina" onclick={onsair}><Icone nome="voltar" tamanho={18} /> {voltar}</button>
  <header class="pagina-cabeca">
    <div>
      <h1 tabindex="-1" class="com-dica">Consultar: {titulo || baralho} <Dica rotulo="O que é consultar" texto="Rever sem contar: nada é respondido e as datas das revisões não mudam. Para aprender, Estudar (tentar lembrar antes de ver) funciona melhor." /></h1>
      <p class="sub">Não conta como revisão.{#if cartoes.length}{" "}{i + 1} de {cartoes.length}{cartoes.length === 300 ? " (os primeiros 300)" : ""}.{/if}</p>
    </div>
    <div class="pagina-acoes"><button class="botao" onclick={embaralhar} disabled={cartoes.length < 2}>Embaralhar</button></div>
  </header>
  {#if carregando}<p class="nota">Abrindo os cartões…</p>
  {:else if erro}<p role="alert">{erro}</p>
  {:else if !atual}<p class="nota">Este baralho não tem cartões para consultar.</p>
  {:else}
    <div class="palco">
      {#key atual.id}<PalcoCartao cartao={atual} {revelado} />{/key}
    </div>
    <div class="controles">
      <button class="botao" onclick={() => ir(-1)} disabled={i === 0} aria-label="Cartão anterior">‹ Anterior</button>
      {#if !revelado}<button class="botao principal" onclick={() => (revelado = true)}>Mostrar a resposta <kbd>Espaço</kbd></button>
      {:else}<button class="botao principal" onclick={() => ir(1)} disabled={i >= cartoes.length - 1}>Próximo <kbd>Espaço</kbd></button>{/if}
      {#if !revelado}<button class="botao" onclick={() => ir(1)} disabled={i >= cartoes.length - 1} aria-label="Pular para o próximo cartão sem ver a resposta">Pular ›</button>{/if}
    </div>
  {/if}
</div>

<style>
  .nota { color: var(--grafite); }
  .palco { max-width: 760px; }
  .controles { display: flex; gap: var(--e2); flex-wrap: wrap; margin-top: var(--e4); max-width: 760px; justify-content: center; }
  @media (pointer: coarse) { .controles .botao { min-height: 48px; } }
  .botao kbd { font-size: var(--t-1); }
</style>
