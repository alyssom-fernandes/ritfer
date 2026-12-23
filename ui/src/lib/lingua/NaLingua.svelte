<!-- Ritfer: uma frase na língua que está na tela. No japonês ela vem com a leitura em cima dos kanji. -->
<!-- Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import { lingua } from "./atual.svelte";
  import { apoioDaTela } from "./apoio.svelte";
  import TextoLingua from "./TextoLingua.svelte";
  let { t }: { t: string } = $props();
</script>
{#if lingua.id === "ja"}<TextoLingua a={apoioDaTela()} {t} />{:else}{t}{/if}
