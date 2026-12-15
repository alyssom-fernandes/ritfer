<!--
  Ritfer: criar uma nota de oclusão de imagem (o tipo "Image Occlusion" do Anki).
  Escolha a imagem, arraste para desenhar cada máscara (uma máscara = um cartão), e o
  núcleo cria a nota pelo serviço do próprio Anki, compatível com o Anki do computador.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { nucleo } from "./nucleo";

  let { onvoltar }: { onvoltar: () => void } = $props();
  interface Mascara { left: number; top: number; width: number; height: number }
  let arquivo = $state<File | null>(null);
  let url = $state("");
  let mascaras = $state<Mascara[]>([]);
  let desenhando = $state<Mascara | null>(null);
  let inicio = { x: 0, y: 0 };
  let caixa = $state<HTMLDivElement>();
  let cabecalho = $state("");
  let extra = $state("");
  let baralho = $state(localStorage.getItem("ritfer:oclusao-baralho") ?? "Oclusão de imagem");
  let aviso = $state("");
  let ocupado = $state(false);

  function escolher(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    if (url) URL.revokeObjectURL(url);
    arquivo = f;
    url = URL.createObjectURL(f);
    mascaras = [];
    aviso = "";
  }
  function pos(e: PointerEvent) {
    const r = caixa!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  }
  function baixo(e: PointerEvent) {
    if (!caixa || e.button !== 0) return;
    caixa.setPointerCapture(e.pointerId);
    inicio = pos(e);
    desenhando = { left: inicio.x, top: inicio.y, width: 0, height: 0 };
  }
  function move(e: PointerEvent) {
    if (!desenhando) return;
    const p = pos(e);
    desenhando = { left: Math.min(inicio.x, p.x), top: Math.min(inicio.y, p.y), width: Math.abs(p.x - inicio.x), height: Math.abs(p.y - inicio.y) };
  }
  function cima() {
    if (desenhando && desenhando.width > 0.01 && desenhando.height > 0.01) mascaras = [...mascaras, desenhando];
    desenhando = null;
  }
  async function base64(f: File): Promise<string> {
    const bytes = new Uint8Array(await f.arrayBuffer());
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  async function criar() {
    if (!arquivo || !mascaras.length || !baralho.trim()) return;
    ocupado = true;
    aviso = "";
    try {
      const nome = arquivo.name.replace(/[^\w.-]+/g, "-").replace(/^\.+/, "") || "imagem.png";
      const r = await nucleo.oclusaoCriar({ nome, dados: await base64(arquivo), mascaras, cabecalho, extra, baralho: baralho.trim(), etiquetas: ["ritfer-oclusao"] });
      localStorage.setItem("ritfer:oclusao-baralho", baralho.trim());
      aviso = `Nota criada: ${r.cartoes} cartão${r.cartoes > 1 ? "ões" : ""} no baralho "${baralho.trim()}".`;
      mascaras = [];
    } catch (e) {
      aviso = `Não consegui criar: ${(e as Error).message}`;
    } finally {
      ocupado = false;
    }
  }
</script>

<div class="oclusao">
  <button class="voltar" onclick={onvoltar}>‹ Voltar</button>
  <h1>Oclusão de imagem</h1>
  <p class="sub">Esconda partes de uma imagem (um mapa, um diagrama, um esquema) e estude uma de cada vez. Cada máscara vira um cartão. A nota usa o tipo do próprio Anki e funciona igual no Anki do computador.</p>
  <label class="arquivo">Imagem <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onchange={escolher} /></label>

  {#if url}
    <p class="nota">Arraste sobre a imagem para desenhar cada máscara. {mascaras.length ? `${mascaras.length} máscara${mascaras.length > 1 ? "s" : ""}.` : ""}</p>
    <div class="caixa" bind:this={caixa} onpointerdown={baixo} onpointermove={move} onpointerup={cima} role="application" aria-label="Imagem: arraste para desenhar uma máscara">
      <img src={url} alt="" draggable="false" />
      {#each mascaras as m, i (i)}
        <div class="m" style:left="{m.left * 100}%" style:top="{m.top * 100}%" style:width="{m.width * 100}%" style:height="{m.height * 100}%">
          <span>{i + 1}</span>
          <button onpointerdown={(e) => e.stopPropagation()} onclick={() => (mascaras = mascaras.filter((_, j) => j !== i))} aria-label="Apagar a máscara {i + 1}">×</button>
        </div>
      {/each}
      {#if desenhando}
        <div class="m nova" style:left="{desenhando.left * 100}%" style:top="{desenhando.top * 100}%" style:width="{desenhando.width * 100}%" style:height="{desenhando.height * 100}%"></div>
      {/if}
    </div>
    <label>Cabeçalho (aparece na frente) <input bind:value={cabecalho} /></label>
    <label>Verso extra (aparece na resposta) <input bind:value={extra} /></label>
    <label>Baralho <input bind:value={baralho} /></label>
    <button class="primario" onclick={criar} disabled={ocupado || !mascaras.length || !baralho.trim()}>{ocupado ? "Criando…" : "Criar a nota"}</button>
  {/if}
  {#if aviso}<p class="aviso" role="status">{aviso}</p>{/if}
</div>

<style>
  .oclusao { max-width: 900px; margin: 0 auto; padding: var(--e5) var(--e4) var(--e6); }
  h1 { font-size: var(--t5); margin: var(--e3) 0 var(--e2); }
  .sub, .nota { color: var(--grafite); max-width: 70ch; }
  .nota { font-size: var(--t-1); }
  button, input { font: inherit; }
  .voltar, .primario { border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta); border-radius: var(--r-controle); padding: 8px 14px; cursor: pointer; }
  .primario { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); font-weight: 600; margin-top: var(--e3); }
  .primario:disabled { opacity: 0.5; }
  label { display: grid; gap: 4px; font-size: var(--t-1); color: var(--grafite); margin-top: var(--e3); }
  label input:not([type="file"]) { color: var(--tinta); background: var(--superficie); border: 1px solid var(--linha); border-radius: var(--r-controle); padding: 8px 10px; }
  .caixa { position: relative; display: inline-block; max-width: 100%; touch-action: none; cursor: crosshair; user-select: none; margin-top: var(--e2); }
  .caixa img { display: block; max-width: 100%; max-height: 70vh; }
  .m { position: absolute; background: rgb(255 142 142 / 0.85); border: 1px solid #212121; box-sizing: border-box; }
  .m.nova { background: rgb(255 142 142 / 0.45); border-style: dashed; }
  .m span { position: absolute; left: 4px; top: 2px; font-size: 12px; font-weight: 700; color: #212121; }
  .m button { position: absolute; right: 2px; top: 2px; border: 0; background: #212121; color: #fff; width: 20px; height: 20px; border-radius: 50%; line-height: 1; cursor: pointer; padding: 0; }
  .aviso { border-left: 3px solid var(--marca); padding-left: var(--e2); }
</style>
