<!--
  Antes da primeira lição de japonês: a pessoa já lê alguma letra? Uma pergunta só, uma vez. A resposta decide que letras a
  lição ensina e se as palavras vêm com letras latinas em cima; dá para mudar em Ajustes, Línguas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import type { Le } from "../letras";
  import { letrasJa } from "../letrasJa.svelte";
  import { teclado } from "./tela";
  let { seguir }: { seguir: () => void } = $props();
  const OPCOES: { le: Le; t: string; sinais: string }[] = [
    { le: "nada", t: "Ainda não", sinais: "Cada lição ensina algumas" },
    { le: "hiragana", t: "Leio hiragana", sinais: "あ い う え お" },
    { le: "kana", t: "Leio hiragana e katakana", sinais: "あ い う ア イ ウ" },
  ];
  function escolher(le: Le) { letrasJa.dizer(le); seguir(); }
</script>

<svelte:window onkeydown={(e) => teclado(e, { numero: (n) => OPCOES[n] && escolher(OPCOES[n].le) })} />

<div class="letras">
  <h2 class="v-pergunta">Você já lê as letras do japonês?</h2>
  <p class="v-apoio">Dá para mudar depois, em Ajustes.</p>
  <ul class="v-linhas">
    {#each OPCOES as o, n (o.le)}<li><button onclick={() => escolher(o.le)}><span>{o.t}<em lang={n ? "ja" : undefined}>{o.sinais}</em></span></button></li>{/each}
  </ul>
</div>

<style>
  .v-apoio { margin: 8px 0 14px; }
  /* na tela larga, três cartões lado a lado: as letras grandes já dizem a resposta */
  @media (min-width: 60em) {
    .letras { width: min(100%, 940px); margin: 7vh auto 0; }
    .v-apoio { margin: 10px 0 30px; }
    .v-linhas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; border: 0; }
    .v-linhas > li { border: 0; }
    .v-linhas > li > button { height: 100%; min-height: 230px; padding: 22px 24px; align-items: stretch; border-radius: 16px; box-shadow: inset 0 0 0 2px var(--campo); }
    .v-linhas span { display: flex; flex-direction: column; font-size: 1.375rem; line-height: 1.2; letter-spacing: -0.01em; }
    .v-linhas em { margin-top: auto; }
    .v-linhas em[lang] { font-size: 1.875rem; font-weight: 600; line-height: 1.35; letter-spacing: 0; text-wrap: balance; color: var(--tinta); }
    @media (hover: hover) { .v-linhas > li > button:hover { background: var(--frente); color: var(--frente-texto); box-shadow: none; } .v-linhas > li > button:hover em { color: inherit; } }
  }
</style>
