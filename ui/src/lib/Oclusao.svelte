<!--
  Ritfer: criar uma nota de oclusão de imagem (o tipo "Image Occlusion" do Anki).
  Escolha a imagem e desenhe cada máscara (uma máscara = um cartão) com o retângulo, a elipse
  ou o polígono; o núcleo cria a nota pelo serviço do próprio Anki, no mesmo formato que o
  editor do Anki grava, e ela funciona igual no Anki do computador.
  Teclas: R, E e P trocam a ferramenta; no polígono, cada clique põe um ponto, e Enter, um
  clique duplo ou um clique no primeiro ponto fecham a forma; Esc desiste do polígono;
  Delete apaga a última máscara.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { nucleo } from "./nucleo";
  import Icone from "./Icone.svelte";
  import Dica from "./Dica.svelte";

  let { onvoltar }: { onvoltar: () => void } = $props();
  type Forma = "rect" | "ellipse" | "polygon";
  interface Mascara { forma: Forma; left: number; top: number; width: number; height: number; pontos?: [number, number][] }
  let arquivo = $state<File | null>(null);
  let url = $state("");
  let mascaras = $state<Mascara[]>([]);
  let ferramenta = $state<Forma>("rect");
  let desenhando = $state<Mascara | null>(null);
  let poligono = $state<[number, number][]>([]); // pontos do polígono em andamento
  let cursor = $state<[number, number] | null>(null);
  let inicio = { x: 0, y: 0 };
  let caixa = $state<HTMLDivElement>();
  let proporcao = $state(1); // altura / largura da imagem, para o polígono não deformar
  let larguraNatural = $state(0);
  // a caixa: a imagem no tamanho natural, ampliada até 880 px se for pequena, sem passar da
  // largura da área nem da altura disponível (--alto-imagem: a janela menos o cabeçalho; no
  // celular, 60 % da tela, para as ferramentas e o botão caberem junto); a imagem ocupa a caixa
  // inteira (máscaras alinhadas)
  const larguraCaixa = $derived(larguraNatural ? `min(100%, ${Math.max(larguraNatural, 880)}px, calc(var(--alto-imagem) / ${proporcao}))` : "100%");
  let cabecalho = $state("");
  let extra = $state("");
  let baralho = $state((() => { try { return localStorage.getItem("ritfer:oclusao-baralho") ?? "Oclusão de imagem"; } catch { return "Oclusão de imagem"; } })());
  let aviso = $state("");
  let ocupado = $state(false);
  // no toque, a imagem desenha ou rola: com "Rolar", o dedo rola a página por cima dela
  let mover = $state(false);
  // a foto fica na memória enquanto a URL existir: ao sair da tela, ela é liberada
  $effect(() => {
    const u = url;
    return () => { if (u) URL.revokeObjectURL(u); };
  });

  const FERRAMENTAS: { id: Forma; nome: string; tecla: string }[] = [
    { id: "rect", nome: "Retângulo", tecla: "R" },
    { id: "ellipse", nome: "Elipse", tecla: "E" },
    { id: "polygon", nome: "Polígono", tecla: "P" },
  ];

  function escolher(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    arquivo = f; // a URL anterior é liberada pelo $effect acima, ao trocar
    url = URL.createObjectURL(f);
    mascaras = [];
    poligono = [];
    aviso = "";
  }
  function pos(e: PointerEvent | MouseEvent): [number, number] {
    const r = caixa!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  }
  function caixaDe(pts: [number, number][]): Mascara {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const left = Math.min(...xs), top = Math.min(...ys);
    return { forma: "polygon", left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top, pontos: pts };
  }
  function fecharPoligono() {
    if (poligono.length >= 3) mascaras = [...mascaras, caixaDe(poligono)];
    poligono = [];
  }
  function baixo(e: PointerEvent) {
    if (!caixa || e.button !== 0 || mover) return;
    const p = pos(e);
    if (ferramenta === "polygon") {
      // perto do primeiro ponto (12 px) fecha a forma
      const r = caixa.getBoundingClientRect();
      if (poligono.length >= 3 && Math.hypot((p[0] - poligono[0][0]) * r.width, (p[1] - poligono[0][1]) * r.height) < 12) return fecharPoligono();
      poligono = [...poligono, p];
      return;
    }
    caixa.setPointerCapture(e.pointerId);
    inicio = { x: p[0], y: p[1] };
    desenhando = { forma: ferramenta, left: p[0], top: p[1], width: 0, height: 0 };
  }
  function move(e: PointerEvent) {
    if (ferramenta === "polygon" && poligono.length) cursor = pos(e);
    if (!desenhando) return;
    const [x, y] = pos(e);
    desenhando = { forma: ferramenta, left: Math.min(inicio.x, x), top: Math.min(inicio.y, y), width: Math.abs(x - inicio.x), height: Math.abs(y - inicio.y) };
  }
  function cima() {
    if (desenhando && desenhando.width > 0.01 && desenhando.height > 0.01) mascaras = [...mascaras, desenhando];
    desenhando = null;
  }
  function tecla(e: KeyboardEvent) {
    if (!url || (e.target as HTMLElement).closest("input, textarea, select")) return;
    const k = e.key.toLowerCase();
    if (k === "r" || k === "e" || k === "p") { ferramenta = k === "r" ? "rect" : k === "e" ? "ellipse" : "polygon"; poligono = []; }
    else if (e.key === "Enter" && poligono.length) { e.preventDefault(); fecharPoligono(); }
    else if (e.key === "Escape" && poligono.length) { e.preventDefault(); poligono = []; }
    else if ((e.key === "Delete" || e.key === "Backspace") && mascaras.length && !poligono.length) { e.preventDefault(); mascaras = mascaras.slice(0, -1); }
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
      try { localStorage.setItem("ritfer:oclusao-baralho", baralho.trim()); } catch { /* vale só agora */ }
      aviso = `Nota criada: ${r.cartoes} ${r.cartoes > 1 ? "cartões" : "cartão"} no baralho "${baralho.trim()}".`;
      mascaras = [];
    } catch (e) {
      aviso = `A nota não foi criada: ${(e as Error).message}`;
    } finally {
      ocupado = false;
    }
  }
  const pts = (p: [number, number][]) => p.map(([x, y]) => `${x * 100},${y * 100 * proporcao}`).join(" ");
</script>

<svelte:window onkeydown={tecla} />

<div class="v-pagina oclusao">
  <button class="v-voltar" onclick={onvoltar}><Icone nome="voltar" tamanho={20} />Baralhos</button>
  <h1 tabindex="-1" class="com-dica">Cartão com imagem <Dica rotulo="Como funciona" texto="Esconda partes de uma imagem (um mapa, um esquema, uma foto). Cada máscara vira um cartão: você vê a imagem com aquela parte coberta e tenta lembrar o que está embaixo. A nota usa o tipo do próprio Anki (oclusão de imagem) e funciona igual no Anki do computador." /></h1>
  {#if aviso}<p class="feito" role="status">{aviso}</p>{/if}

  {#if !url}
    <p class="v-intro">Cubra partes de uma imagem. Cada parte coberta vira um cartão.</p>
    <label class="escolher v-arquivo">
      <!-- um exemplo pronto: a casa com os nomes, dois deles cobertos -->
      <svg class="amostra" viewBox="14 38 262 146" aria-hidden="true">
        <path class="traco" d="M96 96 150 48l54 48M108 88v70h84V88M136 158v-36h28v36M118 104h18v18h-18zM164 104h18v18h-18z" />
        <path class="fio" d="M178 72h34M127 122l-46 22M164 142h48" />
        <text x="218" y="77">roof</text>
        <rect class="coberta" x="20" y="133" width="62" height="25" rx="7" /><text class="n" x="51" y="151">1</text>
        <rect class="coberta" x="217" y="129" width="54" height="25" rx="7" /><text class="n" x="244" y="147">2</text>
      </svg>
      <span class="v-grande">Escolher uma imagem</span>
      <span class="tipos">Foto, mapa ou esquema. PNG, JPG, WebP ou GIF</span>
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onchange={escolher} />
    </label>
  {:else}
    <div class="mesa-imagem">
      <div class="area">
        <div class="v-seg" role="radiogroup" aria-label="Forma da máscara">
          {#each FERRAMENTAS as f (f.id)}
            <button role="radio" aria-checked={ferramenta === f.id && !mover} onclick={() => { ferramenta = f.id; mover = false; poligono = []; }} title="{f.nome} ({f.tecla})">{f.nome}</button>
          {/each}
          <button class="so-toque" role="radio" aria-checked={mover} onclick={() => { mover = true; poligono = []; }}>Rolar</button>
        </div>
        <div class="caixa" class:poligono={ferramenta === "polygon"} class:mover bind:this={caixa} style:width={larguraCaixa}
          onpointerdown={baixo} onpointermove={move} onpointerup={cima} onpointercancel={() => (desenhando = null)} ondblclick={() => ferramenta === "polygon" && fecharPoligono()}
          role="application" aria-label="Imagem: desenhe uma máscara com a ferramenta {FERRAMENTAS.find((f) => f.id === ferramenta)?.nome}">
          <img src={url} alt="" draggable="false" onload={(e) => { const i = e.currentTarget as HTMLImageElement; proporcao = i.naturalHeight / i.naturalWidth; larguraNatural = i.naturalWidth; }} />
          <svg class="camada" viewBox="0 0 100 {100 * proporcao}" preserveAspectRatio="none" aria-hidden="true">
            {#each mascaras as m, i (i)}
              {#if m.forma === "polygon" && m.pontos}
                <polygon points={pts(m.pontos)} class="m" />
              {:else if m.forma === "ellipse"}
                <ellipse cx={(m.left + m.width / 2) * 100} cy={(m.top + m.height / 2) * 100 * proporcao} rx={m.width * 50} ry={m.height * 50 * proporcao} class="m" />
              {:else}
                <rect x={m.left * 100} y={m.top * 100 * proporcao} width={m.width * 100} height={m.height * 100 * proporcao} class="m" />
              {/if}
            {/each}
            {#if desenhando}
              {#if desenhando.forma === "ellipse"}
                <ellipse cx={(desenhando.left + desenhando.width / 2) * 100} cy={(desenhando.top + desenhando.height / 2) * 100 * proporcao} rx={desenhando.width * 50} ry={desenhando.height * 50 * proporcao} class="m nova" />
              {:else}
                <rect x={desenhando.left * 100} y={desenhando.top * 100 * proporcao} width={desenhando.width * 100} height={desenhando.height * 100 * proporcao} class="m nova" />
              {/if}
            {/if}
            {#if poligono.length}
              <polyline points={pts(cursor ? [...poligono, cursor] : poligono)} class="m nova aberta" />
            {/if}
          </svg>
          {#each mascaras as m, i (i)}
            <span class="numero" style:left="{m.left * 100}%" style:top="{m.top * 100}%">{i + 1}</span>
          {/each}
          {#each poligono as p, i (i)}
            <span class="ponto" class:primeiro={i === 0} style:left="{p[0] * 100}%" style:top="{p[1] * 100}%"></span>
          {/each}
        </div>
        <p class="v-apoio" aria-live="polite">
          {#if mover}O dedo rola a página. Escolha uma forma para voltar a desenhar.
          {:else if ferramenta === "polygon"}{poligono.length ? `${poligono.length} pontos. Toque no primeiro para fechar.` : "Toque para pôr cada ponto."}
          {:else}Arraste sobre a imagem para cobrir uma parte.{/if}
        </p>
      </div>
      <div class="lado">
        {#if mascaras.length}
          <ul class="mascaras" aria-label="Partes cobertas">
            {#each mascaras as m, i (i)}<li><button onclick={() => (mascaras = mascaras.filter((_, j) => j !== i))} aria-label="Descobrir a parte {i + 1} ({m.forma === "rect" ? "retângulo" : m.forma === "ellipse" ? "elipse" : "polígono"})">{i + 1}<Icone nome="fechar" tamanho={16} /></button></li>{/each}
          </ul>
        {/if}
        <button class="v-grande" onclick={criar} disabled={ocupado || !mascaras.length || !baralho.trim()}>{ocupado ? "Criando…" : mascaras.length ? `Criar ${mascaras.length} ${mascaras.length > 1 ? "cartões" : "cartão"}` : "Criar os cartões"}</button>
        <label class="v-quieto v-arquivo">Trocar a imagem<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onchange={escolher} /></label>
        <label class="v-campo"><span>Baralho</span><input bind:value={baralho} /></label>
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

<style>
  .oclusao { --alto-imagem: 56dvh; }
  .escolher { position: relative; overflow: hidden; min-height: min(460px, 58dvh); padding: 26px 50px 24px 24px; display: grid; grid-template-rows: 1fr auto auto; gap: 10px; border-radius: 22px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); --marca: var(--ir); --marca-tinta: var(--ir-texto); cursor: pointer; }
  .escolher::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 26px) 0, 100% 0, 100% 100%, calc(100% - 13px) 100%); pointer-events: none; }
  @media (min-width: 45em) { .escolher { max-width: 560px; padding: 34px 74px 34px 40px; } }
  .escolher .v-grande { max-width: none; margin-top: 14px; }
  .tipos { font-size: 14.5px; color: color-mix(in srgb, var(--frente-texto) 84%, var(--frente)); }
  .escolher input { height: 100%; }
  .amostra { align-self: center; width: 100%; height: auto; }
  .amostra text { fill: var(--frente-texto); font: 640 16px var(--fonte); }
  .traco { fill: none; stroke: var(--frente-texto); stroke-width: 4.5; stroke-linejoin: round; stroke-linecap: round; }
  .fio { fill: none; stroke: var(--dobra); stroke-width: 2; stroke-linecap: round; }
  .coberta { fill: var(--dobra); }
  .amostra .n { fill: var(--frente); text-anchor: middle; font-weight: 740; }
  .feito { margin: 0 0 18px; font-size: 16px; font-weight: 660; }
  .mesa-imagem, .area { display: grid; gap: 14px; align-content: start; min-width: 0; }
  .area .v-seg { margin: 0; }
  .so-toque { display: none; }
  @media (pointer: coarse) { .so-toque { display: block; } }
  .mascaras { list-style: none; margin: 0 0 4px; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
  .mascaras button { min-width: 62px; min-height: 46px; padding: 0 10px 0 15px; display: flex; align-items: center; justify-content: space-between; gap: 8px; border: 0; border-radius: 12px; background: var(--frente); color: var(--frente-texto); font: inherit; font-weight: 720; cursor: pointer; }
  .lado { display: grid; gap: 6px; align-content: start; }
  .lado .v-campo { margin: 14px 0 6px; }
  .lado details .v-campo { margin: 4px 0 16px; }
  /* as máscaras têm as cores do Anki: é assim que o cartão vai aparecer */
  .caixa.mover { touch-action: auto; cursor: default; }
  .caixa { position: relative; display: block; max-width: 100%; margin: 0 auto; touch-action: none; cursor: crosshair; user-select: none; border-radius: 10px; overflow: hidden; }
  .caixa img { display: block; width: 100%; height: auto; }
  .camada { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .camada .m { fill: rgb(255 142 142 / 0.88); stroke: #212121; stroke-width: 1px; vector-effect: non-scaling-stroke; }
  .camada .m.nova { fill: rgb(255 142 142 / 0.45); stroke-dasharray: 4 3; }
  .camada .m.aberta { fill: none; stroke: #ff3d3d; stroke-width: 2px; }
  .numero { position: absolute; transform: translate(4px, 2px); font-size: 13px; font-weight: 750; color: #212121; pointer-events: none; }
  .ponto { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: #ff3d3d; border: 1.5px solid #fff; pointer-events: none; }
  .ponto.primeiro { width: 16px; height: 16px; margin: -8px 0 0 -8px; background: #fff; border: 3px solid #ff3d3d; }
  @media (min-width: 68.75em) {
    .oclusao { --alto-imagem: calc(100dvh - 280px); }
    .oclusao > :global(.mesa-imagem) { max-width: 1100px; }
    .mesa-imagem { grid-template-columns: minmax(0, 1fr) 320px; gap: 34px; align-items: start; }
  }
</style>
