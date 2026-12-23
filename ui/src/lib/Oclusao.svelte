<!--
  Ritfer: criar um cartão de imagem com partes cobertas (o tipo "Image Occlusion" do Anki). Escolha a
  imagem e cubra as partes (Partes.svelte): cada parte vira um cartão. O núcleo cria pelo serviço do
  próprio Anki, no formato do editor dele. Editar depois é em EditarNota.svelte, com as mesmas peças.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { navegador, nucleo } from "./nucleo";
  import CampoBaralho, { lembrarBaralho, porExtenso, ultimoBaralho } from "./CampoBaralho.svelte";
  import { avisar } from "./desfazer.svelte";
  import Dialogo from "./Dialogo.svelte";
  import Icone from "./Icone.svelte";
  import Partes from "./Partes.svelte";
  import type { Parte } from "./partes";
  import { camada } from "./voltar";
  import Dica from "./Dica.svelte";

  let { onvoltar }: { onvoltar: () => void } = $props();
  let arquivo = $state<File | null>(null);
  let url = $state("");
  let partes = $state<Parte[]>([]);
  let cabecalho = $state("");
  let extra = $state("");
  let baralho = $state(ultimoBaralho());
  let nomes = $state<string[]>([]);
  let erro = $state("");
  let ocupado = $state(false);
  // a foto fica na memória enquanto a URL existir: ao sair da tela, ela é liberada
  $effect(() => {
    const u = url;
    return () => { if (u) URL.revokeObjectURL(u); };
  });
  onMount(() => {
    navegador.opcoesNovoCartao().then((o) => {
      nomes = o.baralhos.map((b) => b.nome);
      if (!nomes.includes(baralho)) baralho = o.baralhos.find((b) => b.id === o.padrao.deck_id)?.nome ?? nomes[0] ?? "Imagens";
    }).catch(() => { baralho ||= "Imagens"; });
  });

  // as partes desenhadas não se perdem num voltar: pergunta antes
  let descartar = $state(false);
  const temPartes = $derived(partes.length > 0);
  $effect(() => (temPartes ? camada(() => { descartar = true; return false; }) : undefined));
  const sair = () => { if (temPartes) descartar = true; else onvoltar(); };

  function escolher(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    arquivo = f; // a URL anterior é liberada pelo $effect acima, ao trocar
    url = URL.createObjectURL(f);
    partes = [];
    erro = "";
  }
  async function base64(f: File): Promise<string> {
    const bytes = new Uint8Array(await f.arrayBuffer());
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  async function criar() {
    if (!arquivo || !partes.length || !baralho.trim()) return;
    ocupado = true;
    erro = "";
    try {
      const nome = arquivo.name.replace(/[^\w.-]+/g, "-").replace(/^\.+/, "") || "imagem.png";
      const mascaras = partes.map((p) => ({ forma: p.forma as "rect" | "ellipse" | "polygon", left: p.left, top: p.top, width: p.width, height: p.height, pontos: p.pontos, nome: p.nome }));
      const r = await nucleo.oclusaoCriar({ nome, dados: await base64(arquivo), mascaras, cabecalho, extra, baralho: baralho.trim(), etiquetas: ["ritfer-oclusao"] });
      lembrarBaralho(baralho.trim());
      if (!nomes.includes(baralho.trim())) nomes = [...nomes, baralho.trim()];
      avisar(`${r.cartoes} ${r.cartoes > 1 ? "cartões criados" : "cartão criado"} em ${porExtenso(baralho.trim())}.`);
      partes = [];
    } catch (e) {
      erro = `Os cartões não foram criados: ${(e as Error).message}`;
    } finally {
      ocupado = false;
    }
  }
</script>

<div class="v-pagina oclusao">
  <button class="v-voltar" onclick={sair}><Icone nome="voltar" tamanho={20} />Matérias</button>
  <h1 tabindex="-1" class="com-dica">Cartão com imagem <Dica rotulo="Como funciona" texto="Esconda partes de uma imagem (um mapa, um esquema, uma foto). Cada parte vira um cartão: você vê a imagem com ela coberta e tenta lembrar o que está embaixo. Funciona igual no Anki do computador." /></h1>
  {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}

  {#if !url}
    <p class="v-intro">Cubra partes de uma imagem. Cada parte coberta vira um cartão.</p>
    <label class="escolher v-arquivo">
      <!-- um exemplo pronto: a casa com os nomes, dois deles cobertos -->
      <svg class="amostra" viewBox="14 38 276 146" aria-hidden="true">
        <path class="traco" d="M96 96 150 48l54 48M108 88v70h84V88M136 158v-36h28v36M118 104h18v18h-18zM164 104h18v18h-18z" />
        <path class="fio" d="M178 72h34M127 122l-46 22M164 142h48" />
        <text x="218" y="77">telhado</text>
        <rect class="coberta" x="20" y="133" width="62" height="25" rx="7" /><text class="n" x="51" y="151">1</text>
        <rect class="coberta" x="217" y="129" width="54" height="25" rx="7" /><text class="n" x="244" y="147">2</text>
      </svg>
      <span class="v-grande">Escolher uma imagem</span>
      <span class="tipos">Foto, mapa ou esquema. PNG, JPG, WebP ou GIF</span>
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onchange={escolher} />
    </label>
  {:else}
    <div class="mesa-imagem">
      <Partes {url} bind:partes />
      <div class="lado">
        <button class="v-grande" onclick={criar} disabled={ocupado || !partes.length || !baralho.trim()}>{ocupado ? "Criando…" : partes.length ? `Criar ${partes.length} ${partes.length > 1 ? "cartões" : "cartão"}` : "Criar os cartões"}</button>
        <label class="v-quieto v-arquivo">Trocar a imagem<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onchange={escolher} /></label>
        <CampoBaralho bind:valor={baralho} {nomes} />
        <div class="v-secoes">
          <details>
            <summary><span>Título e texto do verso<em>{cabecalho || extra ? [cabecalho, extra].filter(Boolean).join(", ") : "Opcional"}</em></span></summary>
            <label class="v-campo"><span>Título na frente</span><input bind:value={cabecalho} /></label>
            <label class="v-campo"><span>Texto no verso</span><input bind:value={extra} /></label>
          </details>
        </div>
      </div>
    </div>
  {/if}
</div>

{#if descartar}
  <Dialogo titulo="Descartar as partes?" onfechar={() => (descartar = false)}>
    <p>Os cartões ainda não foram criados.</p>
    <button class="v-grande" onclick={() => (descartar = false)}>Continuar</button>
    <button class="v-quieto v-perigo" onclick={() => { descartar = false; partes = []; onvoltar(); }}>Descartar</button>
  </Dialogo>
{/if}

<style>
  .oclusao { --alto-imagem: 56dvh; }
  .escolher { position: relative; overflow: hidden; min-height: min(460px, 58dvh); padding: 26px 50px 24px 24px; display: grid; grid-template-rows: 1fr auto auto; gap: 10px; border-radius: 22px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); --marca: var(--ir); --marca-tinta: var(--ir-texto); cursor: pointer; }
  .escolher::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 26px) 0, 100% 0, 100% 100%, calc(100% - 13px) 100%); pointer-events: none; }
  @media (min-width: 45em) { .escolher { max-width: 560px; padding: 34px 74px 34px 40px; } }
  .escolher .v-grande { max-width: none; margin-top: 14px; }
  .tipos { font-size: 0.90625rem; color: color-mix(in srgb, var(--frente-texto) 84%, var(--frente)); }
  .escolher input { height: 100%; }
  .amostra { align-self: center; width: 100%; height: auto; }
  .amostra text { fill: var(--frente-texto); font: 640 1rem var(--fonte); }
  .traco { fill: none; stroke: var(--frente-texto); stroke-width: 4.5; stroke-linejoin: round; stroke-linecap: round; }
  .fio { fill: none; stroke: var(--dobra); stroke-width: 2; stroke-linecap: round; }
  .coberta { fill: var(--dobra); }
  .amostra .n { fill: var(--frente); text-anchor: middle; font-weight: 740; }
  .mesa-imagem { display: grid; gap: 14px; align-content: start; min-width: 0; }
  .lado { display: grid; gap: 6px; align-content: start; }
  .lado :global(.v-campo) { margin: 14px 0 6px; }
  .lado details :global(.v-campo) { margin: 4px 0 16px; }
  @media (min-width: 68.75em) {
    .oclusao { --alto-imagem: calc(100dvh - 280px); }
    .oclusao > :global(.mesa-imagem) { max-width: 1100px; }
    .mesa-imagem { grid-template-columns: minmax(0, 1fr) 320px; gap: 34px; align-items: start; }
  }
</style>
