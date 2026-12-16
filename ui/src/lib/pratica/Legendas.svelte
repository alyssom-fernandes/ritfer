<!--
  Vídeo com legenda: abrir um vídeo (ou áudio) do próprio aparelho e a legenda em inglês
  (.srt ou .vtt), e, se quiser, a legenda em português. Frase a frase: repetir só a frase,
  pausar no fim de cada uma, esconder a legenda para treinar a escuta ("entendi" ou "não
  entendi"), tocar numa palavra para ver o significado e guardá-la com a frase, e repetir em
  voz alta por cima do original (dublagem). Os arquivos não saem do aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import ShadowingFrase from "./ShadowingFrase.svelte";
  import { lerLegenda, parDe, type Fala } from "./legendas";
  import { tocarTrecho } from "./audio";
  import { guardarCandidato, registrar, cronometro } from "./armazem";
  import { lema } from "../idioma/conhecidas";
  import { dicionario, tokens, type Verbete } from "../idioma/pacote";

  let { onvoltar }: { onvoltar: () => void } = $props();

  let midia = $state<string | null>(null);
  let nomeMidia = $state("");
  let ehVideo = $state(true);
  let falas = $state<Fala[]>([]);
  let falasPt = $state<Fala[]>([]);
  let el = $state<HTMLMediaElement>();
  let atual = $state(-1);
  let pausarNoFim = $state(true);
  let esconder = $state(false);
  let revelada = $state(new Set<number>());
  let mostrarPt = $state(false);
  let velocidade = $state(1);
  let palavra = $state<{ w: string; lema: string; v: Verbete | null; frase: string } | null>(null);
  let guardadas = $state(new Set<string>());
  let dublar = $state(false);
  let erro = $state("");
  let pararCronometro: (() => void) | null = null;

  async function abrirMidia(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    if (midia) URL.revokeObjectURL(midia);
    midia = URL.createObjectURL(f); nomeMidia = f.name; ehVideo = f.type.startsWith("video") || /\.(mp4|webm|mkv|mov|m4v)$/i.test(f.name);
  }
  async function abrirLegenda(e: Event, pt = false) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    const lidas = lerLegenda(await f.text());
    if (!lidas.length) { erro = `Não achei falas em ${f.name}. O arquivo precisa ser .srt ou .vtt.`; return; }
    erro = "";
    if (pt) { falasPt = lidas; mostrarPt = true; } else { falas = lidas; atual = -1; revelada = new Set(); }
  }
  onDestroy(() => { if (midia) URL.revokeObjectURL(midia); pararCronometro?.(); });

  let tocandoTrecho = false;
  function aoTempo() {
    if (!el || tocandoTrecho) return;
    const t = el.currentTime;
    const k = falas.findIndex((f) => t >= f.inicio && t < f.fim + 0.05);
    if (k >= 0 && k !== atual) { atual = k; void tick().then(() => document.getElementById(`fala-${k}`)?.scrollIntoView({ block: "nearest" })); }
    if (pausarNoFim && atual >= 0 && t >= falas[atual].fim - 0.02 && !el.paused) el.pause();
  }
  async function tocarFala(k: number, vel = velocidade) {
    if (!el || !falas[k]) return;
    atual = k; tocandoTrecho = true; palavra = null;
    await tocarTrecho(el, falas[k].inicio, falas[k].fim + 0.15, vel);
    tocandoTrecho = false;
  }
  function continuar() {
    if (!el) return;
    el.playbackRate = velocidade;
    if (atual >= 0 && el.currentTime >= falas[atual].fim - 0.1 && falas[atual + 1]) el.currentTime = falas[atual + 1].inicio;
    void el.play();
  }
  async function entendeu(k: number, ok: boolean) {
    revelada = new Set([...revelada, k]);
    await registrar({ tipo: "legenda", item: `${nomeMidia}:${k}`, ok, detalhe: { texto: falas[k].texto } });
  }
  async function tocarPalavra(w: string, frase: string) {
    const l = lema(w), d = await dicionario();
    palavra = { w, lema: l, v: d[l] ?? d[w.toLowerCase()] ?? null, frase };
  }
  async function guardar() {
    if (!palavra) return;
    await guardarCandidato({ lema: palavra.lema, forma: palavra.w, frase: palavra.frase, fonte: `Vídeo: ${nomeMidia || "sem nome"}` });
    guardadas = new Set([...guardadas, palavra.lema]);
  }
  function tecla(e: KeyboardEvent) {
    if (!falas.length || (e.target as HTMLElement)?.tagName === "INPUT") return;
    if (e.key === "r" || e.key === "R") { e.preventDefault(); void tocarFala(Math.max(0, atual)); }
    else if (e.key === "ArrowRight") { e.preventDefault(); void tocarFala(Math.min(falas.length - 1, atual + 1)); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); void tocarFala(Math.max(0, atual - 1)); }
    else if (e.key === " ") { e.preventDefault(); if (el?.paused) continuar(); else el?.pause(); }
  }
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo="Vídeo com legenda" {onvoltar}
  dica="Abra um vídeo ou áudio do aparelho e a legenda em inglês (.srt ou .vtt). Atalhos: R repete a frase, ← e → mudam de frase, Espaço toca ou pausa. Nada é enviado para a internet.">
  {#snippet lado()}
    <section class="bloco">
      <h2>Arquivos</h2>
      <label class="botao arquivo">{midia ? "Trocar o vídeo" : "Abrir o vídeo ou áudio"}<input type="file" accept="video/*,audio/*,.mkv" onchange={abrirMidia} /></label>
      <label class="botao arquivo">{falas.length ? "Trocar a legenda" : "Abrir a legenda em inglês"}<input type="file" accept=".srt,.vtt,text/vtt" onchange={(e) => abrirLegenda(e)} /></label>
      <label class="botao arquivo">Legenda em português (opcional)<input type="file" accept=".srt,.vtt,text/vtt" onchange={(e) => abrirLegenda(e, true)} /></label>
      {#if nomeMidia}<p>{nomeMidia}</p>{/if}
      {#if falas.length}<p>{falas.length} falas</p>{/if}
      {#if erro}<p role="alert">{erro}</p>{/if}
    </section>
    {#if palavra}
      <section class="bloco">
        <h2 lang="en">{palavra.lema}</h2>
        {#if palavra.v}
          {#if palavra.v.ipa}<p>{palavra.v.ipa}</p>{/if}
          {#each palavra.v.sentidos.slice(0, 2) as s, n (n)}<p><em>{s.classe}</em> {s.pt.slice(0, 4).join(", ") || s.defs[0]}</p>{/each}
        {:else}<p>Esta palavra não está no dicionário do app.</p>{/if}
        <button class="botao principal" onclick={guardar} disabled={guardadas.has(palavra.lema)}>{guardadas.has(palavra.lema) ? "Guardada ✓" : "Guardar para depois"}</button>
      </section>
    {/if}
  {/snippet}

  {#if midia}
    {#if ehVideo}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={el} src={midia} controls ontimeupdate={aoTempo} onplay={() => (pararCronometro ??= cronometro("video"))} onpause={() => { pararCronometro?.(); pararCronometro = null; }} class="video"></video>
    {:else}
      <audio bind:this={el} src={midia} controls ontimeupdate={aoTempo} onplay={() => (pararCronometro ??= cronometro("escuta"))} onpause={() => { pararCronometro?.(); pararCronometro = null; }}></audio>
    {/if}
  {:else}
    <section class="bloco"><p>Comece abrindo o vídeo (ou áudio) e a legenda em inglês, no painel ao lado. Dá para usar só a legenda com o áudio de um podcast, ou um vídeo seu com a legenda baixada.</p></section>
  {/if}

  {#if falas.length}
    <div class="opcoes">
      <label class="troca"><input type="checkbox" bind:checked={pausarNoFim} /> Pausar no fim de cada frase</label>
      <label class="troca"><input type="checkbox" bind:checked={esconder} /> Esconder a legenda (treinar a escuta)</label>
      {#if falasPt.length}<label class="troca"><input type="checkbox" bind:checked={mostrarPt} /> Português</label>{/if}
      <label class="troca">Velocidade
        <select bind:value={velocidade}>{#each [0.75, 0.9, 1] as v (v)}<option value={v}>{v}×</option>{/each}</select>
      </label>
    </div>
    {#if atual >= 0 && midia}
      <section class="bloco atual" aria-live="polite">
        <div class="acoes">
          <button class="botao" onclick={() => tocarFala(atual)}>Repetir a frase <kbd>R</kbd></button>
          <button class="botao principal" onclick={continuar}>Continuar <kbd>Espaço</kbd></button>
          <button class="botao" onclick={() => (dublar = !dublar)} aria-expanded={dublar}>Repetir em voz alta</button>
        </div>
        {#if dublar}<ShadowingFrase texto={falas[atual].texto} chave={`legenda:${nomeMidia}:${atual}`} tocarModelo={(v) => tocarFala(atual, v)} />{/if}
      </section>
    {/if}
    <ol class="falas">
      {#each falas as f, k (k)}
        <li id="fala-{k}" class:agora={k === atual}>
          <button class="tempo" onclick={() => tocarFala(k)} aria-label="Tocar a fala {k + 1}">{fmt(f.inicio)}</button>
          <div class="txt">
            {#if esconder && !revelada.has(k)}
              <span class="oculta">
                <button class="botao pequeno" onclick={() => entendeu(k, true)}>Entendi</button>
                <button class="botao pequeno" onclick={() => entendeu(k, false)}>Não entendi</button>
              </span>
            {:else}
              <span lang="en">{#each tokens(f.texto) as tk, n (n)}{#if tk.palavra}<button class="w" onclick={() => tocarPalavra(tk.t, f.texto)}>{tk.t}</button>{:else}{tk.t}{/if}{/each}</span>
              {#if mostrarPt && falasPt.length}<span class="pt">{parDe(f, falasPt)?.texto ?? ""}</span>{/if}
            {/if}
          </div>
        </li>
      {/each}
    </ol>
  {/if}
</Exercicio>

<style>
  .arquivo { position: relative; width: 100%; }
  .arquivo input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
  .video { width: 100%; max-height: 52vh; background: #000; border-radius: var(--r-controle); }
  audio { width: 100%; }
  .opcoes { display: flex; flex-wrap: wrap; gap: var(--e2) var(--e4); }
  .troca { display: inline-flex; gap: 6px; align-items: center; color: var(--grafite); }
  select { font: inherit; padding: 4px 8px; border-radius: var(--r-mini); border: 1px solid var(--linha-forte); background: var(--superficie); color: var(--tinta); }
  .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .falas { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; max-height: 60vh; overflow-y: auto; }
  .falas li { display: grid; grid-template-columns: auto 1fr; gap: var(--e3); padding: 6px 8px; border-radius: var(--r-controle); align-items: baseline; }
  .falas li.agora { background: var(--marca-suave); }
  .tempo { font: inherit; font-size: var(--t-1); font-variant-numeric: tabular-nums; color: var(--grafite); background: none; border: 0; cursor: pointer; padding: 2px 4px; }
  .txt { display: grid; gap: 2px; font-size: var(--t1); }
  .w { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
  .w:hover { text-decoration: underline; }
  .pt { color: var(--grafite); font-size: var(--t-1); }
  .oculta { display: flex; gap: var(--e2); }
  .botao.pequeno { padding: 4px 10px; font-size: var(--t-1); }
</style>
