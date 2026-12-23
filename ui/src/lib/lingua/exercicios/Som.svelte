<!-- Ritfer: ouvir de novo, ao lado do botão que segue adiante. O Espaço faz o mesmo. -->
<!-- Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import Icone from "../../Icone.svelte";
  let { ontocar, rotulo = "Ouvir" }: { ontocar: () => void; rotulo?: string } = $props();
</script>

<button class="px-som" onclick={ontocar} aria-label={rotulo} title="{rotulo} (Espaço)"><Icone nome="som" tamanho={26} /></button>

<style>
  .px-som { width: 62px; height: 62px; display: grid; place-items: center; border: 0; border-radius: 15px; background: var(--superficie-2); color: var(--tinta); cursor: pointer; transition: transform 90ms; }
  .px-som:active { transform: scale(0.96); }
  @media (hover: hover) { .px-som:hover { background: color-mix(in srgb, var(--tinta) 10%, var(--superficie-2)); } }
</style>
