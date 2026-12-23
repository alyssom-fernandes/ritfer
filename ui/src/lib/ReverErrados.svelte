<!--
  Rever agora, no fim da sessão, os cartões que a pessoa errou. É só treino: não conta como revisão
  nem muda a data de volta. O que ela ainda não lembrou volta para o fim da fila.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { untrack } from "svelte";
  import PalcoCartao from "./PalcoCartao.svelte";
  import { camada } from "./voltar";
  import type { Cartao } from "./nucleo";
  let { cartoes, onfim }: { cartoes: Cartao[]; /** quantos foram lembrados */ onfim: (lembrados: number) => void } = $props();
  const sair = () => onfim(cartoes.length - fila.length);
  let fila = $state.raw(untrack(() => [...cartoes]));
  let revelado = $state(false);
  let vez = $state(0);
  const atual = $derived(fila[0]);
  $effect(() => camada(sair));
  function responder(lembrei: boolean) {
    const [c, ...resto] = fila;
    fila = lembrei ? resto : [...resto, c];
    revelado = false;
    vez++;
    if (!fila.length) sair();
  }
  function tecla(e: KeyboardEvent) {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === "Escape") { e.preventDefault(); sair(); return; }
    if (!revelado) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); revelado = true; } return; }
    if (e.key === "1") { e.preventDefault(); responder(false); }
    else if (["2", "3", "4", " ", "Enter"].includes(e.key)) { e.preventDefault(); responder(true); }
  }
</script>

<svelte:window onkeydown={tecla} />

<section class="rever" aria-label="Rever os que errei">
  <p class="falta">{fila.length === 1 ? "Falta 1" : `Faltam ${fila.length}`}. Só treino: não conta como revisão.</p>
  {#if atual}
    <div class="lugar">{#key vez}<PalcoCartao cartao={atual} {revelado} cheio ontocar={() => (revelado = true)} />{/key}</div>
    <div class="pe">
      {#if !revelado}<button class="v-grande" onclick={() => (revelado = true)}>Mostrar resposta <kbd>Espaço</kbd></button>
      {:else}<div class="dois"><button class="v-contorno" onclick={() => responder(false)}>Ainda não <kbd>1</kbd></button><button class="v-grande" onclick={() => responder(true)}>Lembrei <kbd>Espaço</kbd></button></div>{/if}
      <button class="v-quieto" onclick={sair}>Parar</button>
    </div>
  {/if}
</section>

<style>
  .rever { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 22px 14px; }
  .falta { margin: 12px 0; font-size: 0.875rem; color: var(--grafite); text-align: center; }
  .lugar { flex: 1; min-height: 240px; display: grid; }
  .lugar > :global(*) { min-width: 0; }
  .pe { flex: none; padding-top: 18px; display: grid; gap: 4px; }
  .dois { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  @media (pointer: coarse), (max-width: 45em) { kbd { display: none; } }
  @media (min-width: 45em) { .lugar { flex: none; height: min(clamp(430px, 54dvh, 560px), calc(100dvh - 290px)); } }
</style>
