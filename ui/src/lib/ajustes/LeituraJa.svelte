<!--
  Ajustes, Línguas: a ajuda de leitura em cima das palavras do japonês e que letras a pessoa já lê. Só aparece com o
  japonês no aparelho. A frase de amostra muda na hora.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import type { ApoioLingua } from "../lingua/conteudo";
  import type { Le } from "../lingua/letras";
  import { letrasJa, type Ajuda } from "../lingua/letrasJa.svelte";
  import { instalado } from "../lingua/pacotes";
  import TextoLingua from "../lingua/TextoLingua.svelte";

  let tem = $state(false);
  onMount(() => void instalado("ja").then(async (m) => { if (m) { await letrasJa.carregar(); tem = true; } }).catch(() => {}));
  const T = "私はコーヒーを飲みます。";
  const A = { l: "ja", cortes: { [T]: "私[わたし]|は|コーヒー|を|飲[の]みます>飲む|。" } } as unknown as ApoioLingua;
  const NOTA: Record<Ajuda, string> = {
    "aos-poucos": "Letras latinas, até você ler o kana da palavra.",
    kana: "Kana em cima dos kanji.",
    nada: "O texto como está no Japão.",
  };
</script>

{#if tem}
  <section class="bloco leitura-ja" aria-labelledby="t-leitura-ja">
    <h2 id="t-leitura-ja">Leitura do japonês</h2>
    <p class="amostra-ja" aria-hidden="true"><TextoLingua a={A} t={T} /></p>
    <h3 class="titulo-lista">Em cima das palavras</h3>
    <div class="v-seg" role="radiogroup" aria-label="Em cima das palavras">{#each [["aos-poucos", "Latinas"], ["kana", "Kana"], ["nada", "Nada"]] as [v, rot] (v)}<button role="radio" aria-checked={letrasJa.ajuda === v} onclick={() => letrasJa.escolherAjuda(v as Ajuda)}>{rot}</button>{/each}</div>
    <p class="nota">{NOTA[letrasJa.ajuda]}</p>
    <h3 class="titulo-lista">O que você já lê</h3>
    <div class="v-seg" role="radiogroup" aria-label="O que você já lê">{#each [["nada", "Nada"], ["hiragana", "Hiragana"], ["kana", "Os dois"]] as [v, rot] (v)}<button role="radio" aria-checked={(letrasJa.le ?? "nada") === v} onclick={() => letrasJa.dizer(v as Le)}>{rot}</button>{/each}</div>
    <p class="nota">Os dois: hiragana e katakana. A lição pula o que você já lê.</p>
  </section>
{/if}

<style>
  .leitura-ja p.amostra-ja { margin: 0 0 16px !important; min-height: 3.2rem; color: var(--tinta) !important; font-size: min(1.75rem, 8.75vw) !important; line-height: 1.9 !important; font-weight: 640; }
  .leitura-ja .v-seg { max-width: 460px; }
</style>
