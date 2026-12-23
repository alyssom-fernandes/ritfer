<!--
  O áudio como objeto do exercício: um botão redondo no meio do cartão. É o que faz um exercício de
  ouvir ser reconhecido de longe. "pequeno" divide o cartão com uma frase.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Icone from "../Icone.svelte";
  let { ontocar, ondevagar, rotulo = "Ouvir de novo", pequeno = false, tocando = false }: {
    ontocar: () => void; ondevagar?: () => void; rotulo?: string; pequeno?: boolean; tocando?: boolean;
  } = $props();
</script>

<div class="ouve" class:pequeno>
  <button class="bola" onclick={ontocar} disabled={tocando} aria-label={rotulo} title="{rotulo} (Espaço)">{#if tocando}<i class="v-vira"></i>{:else}<Icone nome="som" tamanho={pequeno ? 26 : 46} />{/if}</button>
  <span class="lado">
    <span class="rotulo" aria-hidden="true">{tocando ? "Tocando…" : rotulo}</span>
    {#if ondevagar}<button class="v-elo" onclick={ondevagar}>Devagar</button>{/if}
  </span>
</div>

<style>
  .ouve { display: grid; justify-items: center; gap: 14px; text-align: center; }
  .bola { width: 116px; height: 116px; display: grid; place-items: center; border: 0; border-radius: 50%; background: var(--marca); color: var(--marca-tinta); cursor: pointer; transition: transform 90ms; }
  .bola:active { transform: scale(0.96); }
  .bola :global(.v-vira) { width: 26px; height: 38px; border-radius: 6px; }
  .lado { display: grid; justify-items: center; gap: 2px; }
  .rotulo { font-size: 1.0625rem; font-weight: 660; }
  .pequeno { grid-template-columns: auto 1fr; justify-items: start; align-items: center; text-align: left; }
  .pequeno .bola { width: 60px; height: 60px; }
  .pequeno .bola :global(.v-vira) { width: 15px; height: 22px; border-radius: 4px; }
  .pequeno .lado { grid-auto-flow: column; align-items: center; justify-content: start; gap: 18px; }
  @media (max-height: 560px) { .ouve:not(.pequeno) .bola { width: 84px; height: 84px; } }
</style>
