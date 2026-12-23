<!-- Som no cartão: gravar aqui (até um minuto) ou escolher um arquivo. Ouve-se antes de pôr.
     Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import { onMount } from "svelte";
  import Dialogo from "../Dialogo.svelte";
  import Icone from "../Icone.svelte";
  import { emWav, guardarSom } from "./midia";
  let { onpronto, onfechar }: { onpronto: (html: string) => void; onfechar: () => void } = $props();
  const LIMITE = 60;
  let gravador: MediaRecorder | null = null, relogio: ReturnType<typeof setInterval> | undefined;
  let gravando = $state(false), segundos = $state(0), ocupado = $state(false), erro = $state("");
  let som = $state.raw<{ blob: Blob; nome: string; url: string } | null>(null);
  const podeGravar = typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

  function trocar(novo: { blob: Blob; nome: string } | null) {
    if (som) URL.revokeObjectURL(som.url);
    som = novo ? { ...novo, url: URL.createObjectURL(novo.blob) } : null;
  }
  async function gravar() {
    erro = "";
    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({ audio: true }), partes: Blob[] = [];
      gravador = new MediaRecorder(fluxo);
      gravador.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
      gravador.onstop = async () => {
        fluxo.getTracks().forEach((t) => t.stop());
        clearInterval(relogio); gravando = false;
        if (!vivo || !partes.length) return;
        ocupado = true;
        try { trocar({ blob: await emWav(new Blob(partes, { type: partes[0].type })), nome: `gravacao-${Date.now().toString(36)}.wav` }); }
        catch { erro = "A gravação não pôde ser lida. Tente de novo."; }
        ocupado = false;
      };
      gravador.start();
      gravando = true; segundos = 0;
      relogio = setInterval(() => { if (++segundos >= LIMITE) parar(); }, 1000);
    } catch { erro = "O microfone não abriu. Veja a permissão no navegador."; }
  }
  const parar = () => { if (gravador?.state === "recording") gravador.stop(); };
  let vivo = true;
  onMount(() => () => { vivo = false; parar(); clearInterval(relogio); if (som) URL.revokeObjectURL(som.url); });

  function escolher(e: Event & { currentTarget: HTMLInputElement }) {
    const f = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!f) return;
    // .webm e .mp4 são vídeo para o Anki: só entram os que ele toca como som
    if (!/\.(?:mp3|wav|ogg|oga|opus|m4a|aac|flac|3gp)$/i.test(f.name)) { erro = "Escolha um som: MP3, M4A, WAV, OGG ou FLAC."; return; }
    erro = "";
    trocar({ blob: f, nome: f.name });
  }
  async function usar() {
    if (!som || ocupado) return;
    ocupado = true;
    try { onpronto(await guardarSom(som.blob, som.nome)); }
    catch (x) { erro = `O som não foi guardado: ${x instanceof Error ? x.message : x}`; ocupado = false; }
  }
</script>

<Dialogo titulo="Som" {onfechar}>
  {#if som}
    <!-- svelte-ignore a11y_media_has_caption -->
    <audio controls src={som.url}></audio>
    <button type="button" class="v-grande" data-foco disabled={ocupado} onclick={usar}>{ocupado ? "Guardando…" : "Pôr no cartão"}</button>
    <button type="button" class="v-quieto" onclick={() => trocar(null)}>Trocar</button>
  {:else}
    {#if podeGravar}
      <button type="button" class="v-grande" class:v-gravando={gravando} data-foco disabled={ocupado} onclick={gravando ? parar : gravar}>
        {#if gravando}<i class="parar" aria-hidden="true"></i>Parar <time>0:{String(segundos).padStart(2, "0")}</time>{:else}<Icone nome="microfone" tamanho={20} />{ocupado ? "Preparando…" : "Gravar"}{/if}</button>
    {/if}
    <label class="v-contorno v-arquivo">Escolher um arquivo<input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.opus,.flac,.aac" onchange={escolher} disabled={gravando} /></label>
    {#if gravando}<p class="ate">Até um minuto.</p>{/if}
    <button type="button" class="v-quieto" onclick={onfechar}>Cancelar</button>
  {/if}
  {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
</Dialogo>

<style>
  audio { width: 100%; margin: 6px 0 16px; }
  .v-contorno { margin-top: 10px; }
  .parar { width: 14px; height: 14px; border-radius: 3px; background: currentColor; }
  time { font-variant-numeric: tabular-nums; }
  .ate { margin: 12px 0 0 !important; text-align: center; font-size: 0.90625rem; }
  .v-erro { margin: 14px 0 0 !important; color: var(--tinta) !important; }
</style>
