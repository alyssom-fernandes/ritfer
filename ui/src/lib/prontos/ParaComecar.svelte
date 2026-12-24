<!--
  Ritfer: as matérias prontas que a pessoa ainda não tem, embaixo das dela, na tela larga. Vazadas, como tudo que ainda não
  começou. Só com poucas matérias: quem já tem muitas não precisa da vitrine o tempo todo. Sem internet, não aparece.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { navegador } from "../nucleo";
  import { vitrine, type Pronto } from "./prontos";
  import Vitrine from "./Vitrine.svelte";
  let { onver }: { onver: (p: Pronto) => void } = $props();
  let lista = $state.raw<Pronto[]>([]);
  onMount(async () => {
    const [l, t] = await Promise.all([vitrine().catch(() => []), navegador.prontosTem().catch(() => null)]);
    if (t) lista = l.filter((p) => !(p.id in t.tem));
  });
</script>

{#if lista.length}<section class="para-comecar"><Vitrine {lista} tem={{}} titulo="Prontas para começar" vazadas {onver} /></section>{/if}

<style>
  .para-comecar { margin-top: 44px; animation: chega var(--d-media) ease-out; }
  @keyframes chega { from { opacity: 0; } }
</style>
