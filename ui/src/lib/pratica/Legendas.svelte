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
  import { lingua } from "../lingua/atual.svelte";
  import Icone from "../Icone.svelte";
  import { onDestroy, onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import ShadowingFrase from "./ShadowingFrase.svelte";
  import { lerLegenda, parDe, type Fala } from "./legendas";
  import { tocarTrecho } from "./audio";
  import { cronometro, gravarKv, guardarCandidato, lerKv, registrar } from "./armazem";
  import { lema } from "../idioma/conhecidas";
  import { nomeDaClasse } from "../lingua/classes";
  import { tokens } from "../lingua/texto";
  import { tokensDe } from "../lingua/conteudo";
  import { apoioDaTela } from "../lingua/apoio.svelte";
  import { antesDe, pelaFrase } from "../lingua/sentido";
  import { dicionario, type Verbete } from "../idioma/pacote";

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
    if (falas.length) guardarLegenda();
  }
  async function abrirLegenda(e: Event, pt = false) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    const lidas = lerLegenda(await f.text());
    if (!lidas.length) { erro = `Não achei falas em ${f.name}. O arquivo precisa ser .srt ou .vtt.`; return; }
    erro = "";
    if (pt) { falasPt = lidas; mostrarPt = true; } else { falas = lidas; atual = -1; revelada = new Set(); }
    guardarLegenda();
  }
  // as legendas voltam na próxima vez; o vídeo o navegador não deixa reabrir sozinho, e a tela pede só ele
  interface Guardada { nome: string; falas: Fala[]; falasPt: Fala[] }
  let nomeAntes = $state("");
  function guardarLegenda() { void gravarKv("legenda-ultima", $state.snapshot({ nome: nomeMidia || nomeAntes, falas, falasPt }) as Guardada); }
  onMount(async () => {
    const g = await lerKv<Guardada | null>("legenda-ultima", null);
    if (g && !midia && !falas.length) { falas = g.falas; falasPt = g.falasPt; mostrarPt = g.falasPt.length > 0; nomeAntes = g.nome; }
  });
  onDestroy(() => { if (midia) URL.revokeObjectURL(midia); pararCronometro?.(); });

  let tocandoTrecho = false;
  /** onde parou a fala tocada: com legendas coladas, esse ponto já é da fala seguinte, e quem manda é
   *  a que a pessoa tocou ("Repetir" repetia a próxima) */
  let parouEm = -1;
  function aoTempo() {
    if (!el || tocandoTrecho) return;
    const t = el.currentTime;
    if (el.paused && Math.abs(t - parouEm) < 0.4) return;
    const k = falas.findIndex((f) => t >= f.inicio && t < f.fim + 0.05);
    if (k >= 0 && k !== atual) { atual = k; void tick().then(() => document.getElementById(`fala-${k}`)?.scrollIntoView({ block: "nearest" })); }
    if (pausarNoFim && atual >= 0 && t >= falas[atual].fim - 0.02 && !el.paused) el.pause();
  }
  async function tocarFala(k: number, vel = velocidade) {
    if (!el || !falas[k]) return;
    atual = k; tocandoTrecho = true; palavra = null;
    await tocarTrecho(el, falas[k].inicio, falas[k].fim + 0.15, vel);
    parouEm = el?.currentTime ?? -1;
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
    const v = d[l] ?? d[w.toLowerCase()] ?? null, ts = tokensDe(apoioDaTela(), frase), n = ts.filter((x) => x.palavra).findIndex((x) => x.t === w);
    palavra = { w, lema: l, v: v && pelaFrase(v, { lingua: lingua.id, palavra: w, lema: l, antes: antesDe(ts, n) }), frase };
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

{#snippet arquivos()}
  <ul class="v-linhas">
    <li><label class="v-linha v-arquivo"><span>{midia ? "Trocar o vídeo ou áudio" : "Abrir o vídeo ou áudio"}{#if nomeMidia}<em>{nomeMidia}</em>{:else if nomeAntes}<em>Da última vez: {nomeAntes}</em>{/if}</span><Icone nome={midia ? "certo" : "seta"} tamanho={18} /><input type="file" accept="video/*,audio/*,.mkv" onchange={abrirMidia} /></label></li>
    <li><label class="v-linha v-arquivo"><span>{falas.length ? "Trocar" : "Abrir"} a legenda em {lingua.nome}<em>{falas.length ? `${falas.length} falas` : ".srt ou .vtt"}</em></span><Icone nome={falas.length ? "certo" : "seta"} tamanho={18} /><input type="file" accept=".srt,.vtt,text/vtt" onchange={(e) => abrirLegenda(e)} /></label></li>
    <li><label class="v-linha v-arquivo"><span>Legenda em português<em>{falasPt.length ? `${falasPt.length} falas` : "Opcional"}</em></span><Icone nome={falasPt.length ? "certo" : "seta"} tamanho={18} /><input type="file" accept=".srt,.vtt,text/vtt" onchange={(e) => abrirLegenda(e, true)} /></label></li>
  </ul>
  {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
{/snippet}

{#snippet ajustes()}
  {#if palavra}
    <section class="v-secao">
      <h2 class="palavra" lang={lingua.id}>{palavra.lema}{#if palavra.v?.ipa}{" "}<small>{palavra.v.ipa}</small>{/if}</h2>
      {#if palavra.v}
        {#each palavra.v.sentidos.slice(0, 2) as s, n (n)}<p class="sentido">{s.pt.slice(0, 4).join(", ") || s.defs?.[0]} <small>({nomeDaClasse(s)})</small></p>{/each}
      {:else}<p class="v-traducao">Esta palavra não está no dicionário do app.</p>{/if}
      <button class="v-contorno" onclick={guardar} disabled={guardadas.has(palavra.lema)}>{guardadas.has(palavra.lema) ? "Guardada" : "Guardar para depois"}</button>
    </section>
  {/if}
  <section class="v-secao">
    <h2>Como tocar</h2>
    <div>
      <button class="v-op" role="switch" aria-checked={pausarNoFim} onclick={() => (pausarNoFim = !pausarNoFim)}><span>Pausar no fim de cada frase</span><i class="v-chave"></i></button>
      <button class="v-op" role="switch" aria-checked={esconder} onclick={() => (esconder = !esconder)}><span>Esconder a legenda<em>Para treinar a escuta</em></span><i class="v-chave"></i></button>
      {#if falasPt.length}<button class="v-op" role="switch" aria-checked={mostrarPt} onclick={() => (mostrarPt = !mostrarPt)}><span>Mostrar o português</span><i class="v-chave"></i></button>{/if}
    </div>
    <div class="v-seg" role="radiogroup" aria-label="Velocidade">{#each [0.75, 0.9, 1] as v (v)}<button role="radio" aria-checked={velocidade === v} onclick={() => (velocidade = v)}>{v === 1 ? "Normal" : `${v.toLocaleString("pt-BR")}×`}</button>{/each}</div>
  </section>
  <section class="v-secao"><h2>Arquivos</h2>{@render arquivos()}</section>
{/snippet}

<Exercicio titulo="Vídeo com legenda" {onvoltar} lado={falas.length ? ajustes : undefined}
  dica="Abra um vídeo ou áudio do aparelho e a legenda em {lingua.nome} (.srt ou .vtt). Atalhos: R repete a frase, ← e → mudam de frase, Espaço toca ou pausa. Nada é enviado para a internet.">
  {#if !falas.length}
    <div>
      <h2 class="v-pergunta">Estude com um vídeo seu</h2>
      <p class="v-explica">Abra o vídeo e a legenda: o app toca frase a frase. Serve também um podcast com a transcrição. Nada sai do aparelho.</p>
    </div>
    {@render arquivos()}
  {/if}
  {#if midia}
    {#if ehVideo}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={el} src={midia} controls playsinline ontimeupdate={aoTempo} onplay={() => (pararCronometro ??= cronometro("video"))} onpause={() => { pararCronometro?.(); pararCronometro = null; }} class="video"></video>
    {:else}
      <audio bind:this={el} src={midia} controls ontimeupdate={aoTempo} onplay={() => (pararCronometro ??= cronometro("escuta"))} onpause={() => { pararCronometro?.(); pararCronometro = null; }}></audio>
    {/if}
  {/if}
  {#if atual >= 0 && midia}
    <section class="atual" aria-live="polite">
      <p class="v-frase" lang={lingua.id}>{esconder && !revelada.has(atual) ? "…" : falas[atual].texto}</p>
      <div class="v-par">
        <button class="botao" onclick={() => tocarFala(atual)}>Repetir <kbd>R</kbd></button>
        <button class="botao principal" onclick={continuar}>Continuar <kbd>Espaço</kbd></button>
      </div>
      <button class="v-elo" onclick={() => (dublar = !dublar)} aria-expanded={dublar}>Repetir em voz alta</button>
      {#if dublar}<ShadowingFrase texto={falas[atual].texto} chave={`legenda:${nomeMidia}:${atual}`} tocarModelo={(v) => tocarFala(atual, v)} />{/if}
    </section>
  {/if}
  {#if falas.length}
    <ol class="falas">
      {#each falas as f, k (k)}
        <li id="fala-{k}" class:agora={k === atual}>
          <button class="tempo" onclick={() => tocarFala(k)} disabled={!midia} aria-label="Tocar a fala {k + 1}">{fmt(f.inicio)}</button>
          <div class="txt">
            {#if esconder && !revelada.has(k)}
              <span class="oculta">
                <button class="botao pequeno" onclick={() => entendeu(k, true)}>Entendi</button>
                <button class="botao pequeno" onclick={() => entendeu(k, false)}>Não entendi</button>
              </span>
            {:else}
              <span lang={lingua.id}>{#each tokens(lingua.id, f.texto) as tk, n (n)}{#if tk.palavra}<span class="w" role="button" tabindex="0" onclick={() => tocarPalavra(tk.t, f.texto)} onkeydown={(e) => e.key === "Enter" && tocarPalavra(tk.t, f.texto)}>{tk.t}</span>{:else}{tk.t}{/if}{/each}</span>
              {#if mostrarPt && falasPt.length}<span class="pt">{parDe(f, falasPt)?.texto ?? ""}</span>{/if}
            {/if}
          </div>
        </li>
      {/each}
    </ol>
  {/if}
</Exercicio>

<style>
  label.v-linha > span { flex: 1; min-width: 0; font-weight: 620; overflow-wrap: anywhere; }
  .video { width: 100%; max-height: 52vh; background: #000; border-radius: 13px; }
  audio { width: 100%; }
  .atual { display: grid; gap: 14px; }
  .atual .v-elo { justify-self: start; }
  .falas { list-style: none; margin: 0; padding: 0; max-height: 60vh; overflow-y: auto; }
  .falas li { display: grid; grid-template-columns: 52px 1fr; gap: 6px; padding: 8px 0; border-bottom: 1px solid var(--linha); align-items: start; }
  .falas li.agora { font-weight: 680; }
  .tempo { min-width: 44px; min-height: 44px; padding: 0; border: 0; background: none; color: var(--grafite); font: inherit; font-size: 0.875rem; text-align: left; cursor: pointer; }
  .tempo:disabled { cursor: default; }
  .txt { display: grid; gap: 2px; padding: 9px 0; font-size: 1.125rem; line-height: 1.45; }
  .w { cursor: pointer; }
  .w:hover { text-decoration: underline; text-underline-offset: 4px; }
  .pt { color: var(--grafite); font-size: 0.9375rem; font-weight: 500; }
  .oculta { display: flex; flex-wrap: wrap; gap: 8px; margin: -6px 0; }
  .palavra { font-size: min(1.625rem, 8.13vw); }
  small { font-size: 0.9375rem; font-weight: 500; color: var(--grafite); }
  .sentido { margin: 0; font-size: 1.0625rem; font-weight: 600; }
  @media (min-width: 68.75em) { .v-secao:first-child { padding-top: 0; border: 0; } }
</style>
