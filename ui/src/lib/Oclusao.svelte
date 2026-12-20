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

<div class="pagina oclusao">
  <button class="voltar-pagina" onclick={onvoltar}><Icone nome="voltar" tamanho={18} /> Baralhos</button>
  <header class="pagina-cabeca">
    <h1 tabindex="-1" class="com-dica">Cartão com imagem <Dica rotulo="Como funciona" texto="Esconda partes de uma imagem (um mapa, um esquema, uma foto). Cada máscara vira um cartão: você vê a imagem com aquela parte coberta e tenta lembrar o que está embaixo. A nota usa o tipo do próprio Anki (oclusão de imagem) e funciona igual no Anki do computador." /></h1>
  </header>

  <div class="com-painel">
    <div class="area">
      {#if url}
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
      {:else}
        <label class="vazio">
          <Icone nome="imagem" tamanho={40} />
          <strong>Escolher uma imagem</strong>
          <span>PNG, JPG, WebP ou GIF</span>
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onchange={escolher} />
        </label>
      {/if}
    </div>

    <aside class="painel">
      {#if url}
        <section class="bloco" aria-labelledby="t-ferr-oc">
          <h2 id="t-ferr-oc">Desenhar</h2>
          <div class="ferramentas" role="radiogroup" aria-label="Forma da máscara">
            {#each FERRAMENTAS as f (f.id)}
              <button role="radio" aria-checked={ferramenta === f.id} class:ativa={ferramenta === f.id}
                onclick={() => { ferramenta = f.id; poligono = []; }} title="{f.nome} ({f.tecla})">
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
                  {#if f.id === "rect"}<rect x="2.5" y="4" width="13" height="10" rx="1" />{:else if f.id === "ellipse"}<ellipse cx="9" cy="9" rx="6.5" ry="5" />{:else}<path d="M3 13.5 5 4l7 1.5 3 7-6 2.5Z" />{/if}
                </svg>
                {f.nome}
              </button>
            {/each}
          </div>
          <div class="modo-toque" role="radiogroup" aria-label="O dedo sobre a imagem">
            <button role="radio" aria-checked={!mover} class:ativa={!mover} onclick={() => (mover = false)}>Desenhar</button>
            <button role="radio" aria-checked={mover} class:ativa={mover} onclick={() => { mover = true; poligono = []; }}>Rolar</button>
          </div>
          <p class="estado" aria-live="polite">
            {#if mover}
              O dedo rola a página. Toque em Desenhar para voltar.
            {:else if ferramenta === "polygon"}
              {poligono.length ? `${poligono.length} pontos. Clique no primeiro ponto ou aperte Enter para fechar.` : "Clique para pôr cada ponto."}
            {:else}
              Arraste sobre a imagem.
            {/if}
          </p>
          {#if mascaras.length}
            <ol class="lista">
              {#each mascaras as m, i (i)}
                <li>
                  <span>{i + 1}. {m.forma === "rect" ? "Retângulo" : m.forma === "ellipse" ? "Elipse" : "Polígono"}</span>
                  <button onclick={() => (mascaras = mascaras.filter((_, j) => j !== i))} aria-label="Apagar a máscara {i + 1}"><Icone nome="fechar" tamanho={16} /></button>
                </li>
              {/each}
            </ol>
          {/if}
          <label class="botao trocar">Trocar a imagem <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onchange={escolher} /></label>
        </section>
      {/if}
      <section class="bloco" aria-labelledby="t-nota-oc">
        <h2 id="t-nota-oc">Nota</h2>
        <label>Baralho <input bind:value={baralho} /></label>
        <details class="mais-opcoes">
          <summary>Título e texto extra (opcional)</summary>
          <label>Título na frente <input bind:value={cabecalho} /></label>
          <label>Texto extra no verso <input bind:value={extra} /></label>
        </details>
        <button class="botao principal" onclick={criar} disabled={ocupado || !mascaras.length || !baralho.trim()}>
          {ocupado ? "Criando…" : mascaras.length ? `Criar ${mascaras.length} ${mascaras.length > 1 ? "cartões" : "cartão"}` : "Criar os cartões"}
        </button>
        {#if aviso}<p class="aviso" role="status">{aviso}</p>{/if}
      </section>
    </aside>
  </div>
</div>

<style>
  .area { min-width: 0; }
  .vazio {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: var(--e2);
    min-height: 420px;
    border: 2px dashed var(--linha-forte);
    border-radius: var(--r-palco);
    color: var(--grafite);
    cursor: pointer;
    text-align: center;
  }
  .vazio:hover, .vazio:focus-within { border-color: var(--marca); color: var(--tinta); }
  .vazio strong { font-size: var(--t1); color: var(--tinta); }
  .vazio input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  .vazio:has(input:focus-visible) { outline: 2px solid var(--foco); outline-offset: 2px; }
  .oclusao { --alto-imagem: calc(100dvh - 240px); }
  .caixa.mover { touch-action: auto; cursor: default; }
  .modo-toque { display: none; }
  .caixa { position: relative; display: block; max-width: 100%; touch-action: none; cursor: crosshair; user-select: none; border-radius: var(--r-mini); overflow: hidden; }
  .caixa img { display: block; width: 100%; height: auto; }
  .camada { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .camada .m { fill: rgb(255 142 142 / 0.88); stroke: #212121; stroke-width: 1px; vector-effect: non-scaling-stroke; }
  .camada .m.nova { fill: rgb(255 142 142 / 0.45); stroke-dasharray: 4 3; }
  .camada .m.aberta { fill: none; stroke: #ff3d3d; stroke-width: 2px; }
  .numero { position: absolute; transform: translate(4px, 2px); font-size: 12px; font-weight: 750; color: #212121; pointer-events: none; }
  .ponto { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: #ff3d3d; border: 1.5px solid #fff; pointer-events: none; }
  .ponto.primeiro { width: 16px; height: 16px; margin: -8px 0 0 -8px; background: #fff; border: 3px solid #ff3d3d; }
  .ferramentas { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
  .ferramentas button {
    display: grid; justify-items: center; gap: 4px; padding: 8px 4px; border: 1px solid var(--linha-forte); border-radius: var(--r-controle);
    background: none; color: var(--grafite); font: inherit; font-size: var(--t-1); font-weight: 620; cursor: pointer;
  }
  .ferramentas button:hover { color: var(--tinta); }
  .ferramentas button.ativa { background: var(--marca); border-color: var(--marca); color: var(--marca-tinta); }
  .estado { margin: 0; color: var(--grafite); font-size: var(--t-1); min-height: 2.6em; }
  .lista { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; max-height: 180px; overflow: auto; }
  .lista li { display: flex; align-items: center; justify-content: space-between; font-size: var(--t-1); padding: 2px 0 2px 2px; }
  .lista button { border: 0; background: none; color: var(--grafite); cursor: pointer; padding: 4px; border-radius: var(--r-mini); display: grid; }
  .lista button:hover { color: var(--tinta); background: var(--superficie-2); }
  label { display: grid; gap: 4px; font-size: var(--t-1); color: var(--grafite); font-weight: 560; }
  label input:not([type="file"]) { font: inherit; font-size: var(--t0); color: var(--tinta); background: var(--papel); border: 1px solid var(--linha-forte); border-radius: var(--r-controle); padding: 8px 10px; }
  .trocar { display: inline-flex; justify-self: start; font-size: var(--t0); color: var(--tinta); }
  .trocar input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  .trocar:has(input:focus-visible) { outline: 2px solid var(--foco); outline-offset: 2px; }
  .mais-opcoes summary { cursor: pointer; font-size: var(--t-1); color: var(--grafite); font-weight: 600; }
  .mais-opcoes[open] { display: grid; gap: var(--e2); }
  .aviso { margin: 0; border-left: 3px solid var(--marca); padding-left: var(--e2); color: var(--tinta) !important; }
  @media (pointer: coarse) {
    .ferramentas button { min-height: 52px; }
    .lista button { min-width: 44px; min-height: 44px; place-items: center; margin: -6px 0; }
    .lista li { padding-block: 0; }
    .modo-toque { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; padding: 2px; border-radius: var(--r-controle); box-shadow: inset 0 0 0 1px var(--linha-forte); }
    .modo-toque button { min-height: 44px; border: 0; background: none; border-radius: 10px; font: inherit; font-weight: 620; color: var(--grafite); cursor: pointer; }
    .modo-toque button.ativa { background: var(--tinta); color: var(--papel); }
  }
  /* celular: as ferramentas vêm antes da imagem (é preciso escolher antes de desenhar); a imagem não
     passa de 60 % da tela, para a página ainda rolar pela margem e o botão Criar aparecer */
  @media (max-width: 68.6875em) {
    .oclusao { --alto-imagem: 60dvh; }
    .com-painel { gap: var(--e4); }
    .painel { display: contents; }
    .painel > .bloco:first-child:not(:last-child) { order: -1; }
  }
</style>
