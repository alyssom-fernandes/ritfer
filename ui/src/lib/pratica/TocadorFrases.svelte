<!--
  O tocador de um texto frase a frase: ouvir tudo, ouvir uma frase (para no fim dela),
  voltar uma frase e mudar a velocidade sem mudar o tom. Sem áudio gravado, usa a voz do
  sistema em inglês, se houver. Conta o tempo de escuta.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import Icone from "../Icone.svelte";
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
  /** "Maria: Hi." abre a fala de alguém */
  const FALA = /^[A-Z][A-Za-z.]*(?: [A-Z][a-z]+)?: /;
  const paragrafos = $derived.by(() => {
    const ps: { f: FraseTexto; k: number }[][] = [];
    frases.forEach((f, k) => { (ps[f.p] ??= []).push({ f, k }); });
    return ps.filter(Boolean);
  });
</script>

<div class="tocador" role="group" aria-label="Ouvir o texto">
  {#if !semAudio}
  <div class="controles">
    <button class="play" onclick={() => (tocandoTudo ? pausar() : tudo())} aria-label={tocandoTudo ? "Pausar" : atual > 0 ? "Continuar a ouvir" : "Ouvir o texto"}><Icone nome={tocandoTudo ? "pausar" : "tocar"} tamanho={24} /></button>
    <span class="onde">{atual < 0 ? "Ouvir o texto" : `Frase ${atual + 1} de ${frases.length}`}</span>
    <button onclick={() => uma(Math.max(0, atual - (tocandoTudo ? 1 : 0)))} disabled={atual < 0} aria-label="Repetir a frase" title="Repetir a frase"><Icone nome="desfazer" tamanho={22} /></button>
    <button onclick={() => uma(Math.min(frases.length - 1, atual + 1))} aria-label="Próxima frase" title="Próxima frase"><Icone nome="seta" tamanho={22} /></button>
    <button class="vel" onclick={() => (velocidade = [1, 1.15, 0.75, 0.9][([1, 1.15, 0.75, 0.9].indexOf(velocidade) + 1) % 4])} aria-label="Velocidade {velocidade.toLocaleString('pt-BR')} vezes. Trocar">{velocidade.toLocaleString("pt-BR")}×</button>
  </div>
  {:else}<p class="aviso">Este texto não tem áudio gravado, e este aparelho não tem voz em inglês para lê-lo.</p>{/if}
  {#if mostrarTexto}
    <div class="texto" lang="en">
      {#each paragrafos as par, n (n)}
        <p>{#each par as { f, k }, n (k)}{#if n && FALA.test(f.t)}<br />{/if}<button class="frase" class:agora={atual === k} onclick={() => uma(k)}>{f.t}</button>{" "}{/each}</p>
      {/each}
    </div>
  {/if}
</div>

<style>
  .tocador { display: grid; gap: var(--e3); }
  .controles { display: flex; align-items: center; gap: 6px; }
  .controles button { min-width: 44px; height: 44px; display: grid; place-items: center; padding: 0 6px; border: 0; border-radius: var(--r-controle); background: none; color: var(--grafite); font: inherit; font-weight: 640; cursor: pointer; }
  .controles button:disabled { color: var(--linha-forte); cursor: default; }
  .controles .play { width: 52px; height: 52px; border-radius: 13px; background: var(--marca); color: var(--marca-tinta); }
  .onde { flex: 1; padding-left: 6px; font-size: 15px; color: var(--grafite); }
  .aviso { color: var(--grafite); margin: 0; font-size: var(--t-1); }
  .texto { font-size: var(--t1); line-height: 1.75; max-width: 70ch; }
  .texto p { margin: 0 0 var(--e3); }
  .frase { font: inherit; color: inherit; background: none; border: 0; padding: 1px 2px; margin: 0 -2px; border-radius: 4px; cursor: pointer; text-align: left; display: inline; }
  .frase:hover { background: var(--ritmo-suave); }
  .frase.agora { background: var(--marca-suave); box-shadow: 0 0 0 2px var(--marca-suave); }
</style>
