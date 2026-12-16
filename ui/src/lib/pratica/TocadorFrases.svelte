<!--
  O tocador de um texto frase a frase: ouvir tudo, ouvir uma frase (para no fim dela),
  voltar uma frase e mudar a velocidade sem mudar o tom. Sem áudio gravado, usa a voz do
  sistema em inglês, se houver. Conta o tempo de escuta.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { ouvir, parar, esperar, temVozIngles } from "./audio";
  import { somarTempo } from "./armazem";
  import type { FraseTexto } from "./leitura";

  let { frases, atual = $bindable(-1), mostrarTexto = true, onfim, comecar = false }: {
    frases: FraseTexto[]; atual?: number; mostrarTexto?: boolean; onfim?: () => void; comecar?: boolean;
  } = $props();
  let velocidade = $state(1);
  let tocandoTudo = $state(false);
  let semAudio = $state(false);
  const temArquivo = $derived(frases.some((f) => f.url));
  $effect(() => { if (!temArquivo) void temVozIngles().then((v) => (semAudio = !v)); });

  let geracao = 0;
  async function tocarUma(k: number): Promise<boolean> {
    const f = frases[k];
    if (!f) return false;
    atual = k;
    const t0 = Date.now();
    const ok = await ouvir(f.url, f.t, velocidade);
    void somarTempo("escuta", Date.now() - t0);
    return ok;
  }
  async function tudo(desde = Math.max(0, atual)) {
    const g = ++geracao;
    tocandoTudo = true;
    for (let k = desde; k < frases.length; k++) {
      if (g !== geracao) return;
      const ok = await tocarUma(k);
      if (g !== geracao) return;
      if (!ok) { semAudio = true; break; }
      await esperar(frases[k + 1]?.p !== frases[k].p ? 450 : 150);
    }
    if (g === geracao) { tocandoTudo = false; onfim?.(); }
  }
  function pausar() { geracao++; tocandoTudo = false; parar(); }
  function uma(k: number) { geracao++; tocandoTudo = false; void tocarUma(k); }
  onDestroy(pausar);
  onMount(() => { if (comecar) void tudo(0); });
  const paragrafos = $derived.by(() => {
    const ps: { f: FraseTexto; k: number }[][] = [];
    frases.forEach((f, k) => { (ps[f.p] ??= []).push({ f, k }); });
    return ps.filter(Boolean);
  });
</script>

<div class="tocador" role="group" aria-label="Ouvir o texto">
  {#if !semAudio}
  <div class="controles">
    {#if tocandoTudo}<button class="botao" onclick={pausar}>Pausar</button>
    {:else}<button class="botao principal" onclick={() => tudo()}>{atual > 0 ? "Continuar" : "Ouvir o texto"}</button>{/if}
    <button class="botao" onclick={() => uma(Math.max(0, atual - (tocandoTudo ? 1 : 0)))} disabled={atual < 0} title="Repetir a frase">Repetir a frase</button>
    <button class="botao" onclick={() => uma(Math.min(frases.length - 1, atual + 1))} title="Próxima frase">Próxima</button>
    <div class="vel" role="radiogroup" aria-label="Velocidade">
      {#each [0.75, 0.9, 1, 1.15] as v (v)}
        <button role="radio" aria-checked={velocidade === v} class:marcado={velocidade === v} onclick={() => (velocidade = v)}>{v}×</button>
      {/each}
    </div>
  </div>
  {:else}<p class="aviso">Este texto não tem áudio gravado, e este aparelho não tem voz em inglês para lê-lo.</p>{/if}
  {#if mostrarTexto}
    <div class="texto" lang="en">
      {#each paragrafos as par, n (n)}
        <p>{#each par as { f, k } (k)}<button class="frase" class:agora={atual === k} onclick={() => uma(k)}>{f.t}</button>{" "}{/each}</p>
      {/each}
    </div>
  {/if}
</div>

<style>
  .tocador { display: grid; gap: var(--e3); }
  .controles { display: flex; flex-wrap: wrap; gap: var(--e2); align-items: center; }
  .vel { display: inline-flex; border-radius: var(--r-controle); box-shadow: inset 0 0 0 1px var(--linha-forte); overflow: hidden; }
  .vel button { font: inherit; border: 0; background: none; color: var(--tinta); padding: 8px 10px; cursor: pointer; font-variant-numeric: tabular-nums; }
  .vel button.marcado { background: var(--marca); color: var(--marca-tinta); }
  .aviso { color: var(--grafite); margin: 0; font-size: var(--t-1); }
  .texto { font-size: var(--t1); line-height: 1.75; max-width: 70ch; }
  .texto p { margin: 0 0 var(--e3); }
  .frase { font: inherit; color: inherit; background: none; border: 0; padding: 1px 2px; margin: 0 -2px; border-radius: 4px; cursor: pointer; text-align: left; display: inline; }
  .frase:hover { background: var(--ritmo-suave); }
  .frase.agora { background: var(--marca-suave); box-shadow: 0 0 0 2px var(--marca-suave); }
</style>
