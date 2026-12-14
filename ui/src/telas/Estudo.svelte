<!--
  Estudo: denso, rápido e previsível (escopo 1 e 17.6). Atalhos escritos nos
  botões, desfazer sempre à mão, nada que role numa tela pequena.
  Teclas: Espaço/Enter mostram a resposta; depois, 1–4 respondem (Espaço = Bom);
  Ctrl+Z desfaz; R toca o áudio de novo; Esc volta para Hoje.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { fly, fade } from "svelte/transition";
  import { cubicOut, quintOut } from "svelte/easing";
  import Compasso from "../lib/Compasso.svelte";
  import PalcoCartao from "../lib/PalcoCartao.svelte";
  import { sons } from "../lib/cartao";
  import { nucleo, urlMidia, type Contagens, type Fila } from "../lib/nucleo";

  let { meta, baralho, onsair }: { meta: number; baralho: string; onsair: () => void } = $props();

  let fila = $state<Fila | null>(null);
  let revelado = $state(false);
  let batidas = $state<number[]>([]);
  let ocupado = $state(false);
  let aviso = $state("");
  let continuar = $state(false);
  let inicioCartao = 0;
  let inicioSessao = performance.now();
  let tocando: HTMLAudioElement | null = null;
  let pressionado = $state<number | null>(null);
  const semMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /**
   * O momento da sessão: a batida sai do botão da nota e voa em arco até a vaga
   * dela no compasso. Só depois a vaga acende. Sem movimento, só acende.
   */
  async function voarBatida(nota: number) {
    if (semMovimento) return;
    const origem = document.querySelector<HTMLElement>(`.nota[data-nota="${nota}"]`);
    const alvo = document.querySelector<HTMLElement>(".compasso .vaga.proxima");
    if (!origem || !alvo) return;
    const a = origem.getBoundingClientRect();
    const b = alvo.getBoundingClientRect();
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2;
    const x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
    const ponto = document.createElement("span");
    ponto.className = "batida-voando";
    ponto.style.background = `var(--nota-${nota})`;
    document.body.append(ponto);
    const meio = { x: (x0 + x1) / 2 + (x1 < x0 ? -40 : 40), y: Math.min(y0, y1) - 60 };
    const anim = ponto.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 0.95 },
        { transform: `translate(${meio.x}px, ${meio.y}px) scale(0.8)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${x1}px, ${y1}px) scale(0.45)`, opacity: 1 },
      ],
      { duration: 460, easing: "cubic-bezier(.22,1,.36,1)" },
    );
    // some no fim da animação, ou por tempo (abas fora da tela congelam animações)
    const remover = () => ponto.remove();
    anim.finished.then(remover, remover);
    setTimeout(remover, 700);
  }

  const NOMES = ["De novo", "Difícil", "Bom", "Fácil"] as const;
  const cartao = $derived(fila?.cartao ?? null);
  const contagens = $derived<Contagens>(fila?.contagens ?? { novos: 0, aprendizado: 0, revisao: 0 });
  const cotaFeita = $derived(meta > 0 && batidas.length >= meta && !continuar);
  const tipo = $derived(
    cartao ? { novo: "Novo", aprendizado: "Aprendendo", revisao: "Revisão" }[cartao.fila] : "",
  );

  async function carregar() {
    fila = await nucleo.fila();
    revelado = false;
    inicioCartao = performance.now();
    if (fila.cartao) tocar(sons(fila.cartao.frente));
  }

  function tocar(lista: string[]) {
    tocando?.pause();
    if (!lista.length) return;
    let i = 0;
    const proximo = () => {
      if (i >= lista.length) return;
      tocando = new Audio(urlMidia(lista[i++]));
      tocando.onended = proximo;
      tocando.play().catch(() => {});
    };
    proximo();
  }

  function revelar() {
    if (!cartao || revelado) return;
    revelado = true;
    const daFrente = new Set(sons(cartao.frente));
    tocar(sons(cartao.verso).filter((s) => !daFrente.has(s)));
  }

  async function responder(nota: 1 | 2 | 3 | 4) {
    if (!cartao || !revelado || ocupado) return;
    ocupado = true;
    try {
      pressionado = nota;
      setTimeout(() => (pressionado = null), 180);
      await nucleo.responder(cartao.id, nota, Math.round(performance.now() - inicioCartao));
      // o voo lê as posições agora e segue sozinho; o próximo cartão não espera por ele
      voarBatida(nota);
      batidas = [...batidas, nota];
      fila = await nucleo.fila();
      revelado = false;
      inicioCartao = performance.now();
      if (fila.cartao) tocar(sons(fila.cartao.frente));
    } catch (e) {
      aviso = `A resposta não foi gravada: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  async function desfazer() {
    if (ocupado || !batidas.length) return;
    ocupado = true;
    try {
      const r = await nucleo.desfazer();
      if (r.ok) {
        batidas = batidas.slice(0, -1);
        await carregar();
        revelado = true;
        aviso = "Resposta desfeita. Responda de novo.";
      }
    } finally {
      ocupado = false;
    }
  }

  function tecla(e: KeyboardEvent) {
    if (e.repeat || e.altKey || e.metaKey) return;
    if (e.ctrlKey) {
      if (e.key.toLowerCase() === "z") { e.preventDefault(); desfazer(); }
      return;
    }
    if (e.key === "Escape") { onsair(); return; }
    if (cotaFeita) return;
    if (e.key === "r" || e.key === "R") { if (cartao) tocar(sons(revelado ? cartao.verso : cartao.frente)); return; }
    if (!revelado && (e.key === " " || e.key === "Enter")) { e.preventDefault(); revelar(); return; }
    if (revelado) {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); responder(3); return; }
      if (["1", "2", "3", "4"].includes(e.key)) responder(Number(e.key) as 1 | 2 | 3 | 4);
    }
  }

  $effect(() => {
    if (!aviso) return;
    const t = setTimeout(() => (aviso = ""), 3200);
    return () => clearTimeout(t);
  });

  onMount(() => {
    carregar();
    return () => tocando?.pause();
  });

  const minutos = $derived(Math.max(1, Math.round((performance.now() - inicioSessao) / 60000)));
</script>

<svelte:window onkeydown={tecla} />

<div class="estudo">
  <header class="topo">
    <button class="voltar" onclick={onsair}><kbd>Esc</kbd> Hoje</button>
    <div class="onde">
      <strong>{baralho}</strong>
      {#if tipo}<span class="tipo {cartao?.fila}">{tipo}</span>{/if}
    </div>
    <div class="contagens tabular" aria-label="Restam {contagens.novos} novos, {contagens.aprendizado} aprendendo, {contagens.revisao} para revisar">
      <span class="c-novo">{contagens.novos}</span>
      <span class="c-aprendizado">{contagens.aprendizado}</span>
      <span class="c-revisao">{contagens.revisao}</span>
    </div>
  </header>

  <div class="progresso">
    <Compasso {meta} {batidas} />
    <span class="placar tabular"><strong>{batidas.length}</strong> de {meta}</span>
  </div>

  <div class="cena">
    {#if cotaFeita}
      <section class="fim" in:fly={{ y: 16, duration: 420, easing: quintOut }}>
        <h1>A cota de hoje está feita.</h1>
        <p>{batidas.length} respostas em cerca de {minutos} min. O plano recalcula amanhã com o que sobrou.</p>
        <div class="acoes">
          <button class="primario" onclick={onsair}>Voltar para Hoje</button>
          <button onclick={() => (continuar = true)}>Continuar estudando</button>
        </div>
      </section>
    {:else if fila && !cartao}
      <section class="fim" in:fade>
        <h1>Nada mais para hoje neste baralho.</h1>
        <p>{batidas.length} respostas nesta sessão.</p>
        <div class="acoes"><button class="primario" onclick={onsair}>Voltar para Hoje</button></div>
      </section>
    {:else if cartao}
      {#key cartao.id}
        <div class="cartao" in:fly={{ y: 28, duration: 460, easing: quintOut, opacity: 0 }} out:fly={{ y: -18, duration: 160, easing: cubicOut, opacity: 0 }}>
          <PalcoCartao {cartao} {revelado} />
        </div>
      {/key}
    {/if}
  </div>

  {#if cartao && !cotaFeita}
    <div class="controles">
      {#if !revelado}
        <button class="mostrar" onclick={revelar} in:fade={{ duration: 120 }}>
          Mostrar resposta <kbd>Espaço</kbd>
        </button>
      {:else}
        <div class="notas" role="group" aria-label="Quão bem você lembrou">
          {#each NOMES as nome, i (nome)}
            <button
              class="nota"
              class:pressionado={pressionado === i + 1}
              data-nota={i + 1}
              style:--cor="var(--nota-{i + 1})"
              style:--i={i}
              disabled={ocupado}
              onclick={() => responder((i + 1) as 1 | 2 | 3 | 4)}
            >
              <span class="nome">{nome}</span>
              <span class="intervalo">{cartao.rotulos[i] ?? ""}</span>
              <kbd>{i + 1}</kbd>
            </button>
          {/each}
        </div>
      {/if}
      <div class="secundarios">
        <button onclick={desfazer} disabled={!batidas.length || ocupado}>Desfazer <kbd>Ctrl Z</kbd></button>
        {#if sons(cartao.frente).length || sons(cartao.verso).length}
          <button onclick={() => tocar(sons(revelado ? cartao.verso : cartao.frente))}>Ouvir de novo <kbd>R</kbd></button>
        {/if}
      </div>
    </div>
  {/if}

  {#if aviso}
    <div class="aviso" role="status" transition:fly={{ y: 8, duration: 200 }}>{aviso}</div>
  {/if}
</div>

<style>
  .estudo {
    max-width: 760px;
    margin: 0 auto;
    padding: var(--e5) var(--e5) var(--e6);
    min-height: calc(100dvh - 57px);
    display: grid;
    grid-template-rows: auto auto 1fr auto;
    gap: var(--e4);
  }
  .topo {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: var(--e4);
  }
  .voltar {
    border: 0;
    background: none;
    padding: 4px 0;
    color: var(--grafite);
    cursor: pointer;
    display: inline-flex;
    gap: var(--e2);
    align-items: center;
  }
  .voltar:hover { color: var(--tinta); }
  .onde { display: flex; align-items: baseline; gap: var(--e3); min-width: 0; }
  .onde strong { font-weight: 620; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tipo { font-size: var(--t-1); font-weight: 560; }
  .tipo.novo { color: var(--c-novo); }
  .tipo.aprendizado { color: var(--c-aprendizado); }
  .tipo.revisao { color: var(--c-revisao); }
  .contagens { display: flex; gap: var(--e3); font-weight: 640; font-stretch: 110%; }
  .c-novo { color: var(--c-novo); }
  .c-aprendizado { color: var(--c-aprendizado); }
  .c-revisao { color: var(--c-revisao); }

  .progresso { display: flex; align-items: center; gap: var(--e4); }
  .progresso :global(.compasso) { flex: 1; }
  .estudo > * { min-width: 0; }
  .placar { color: var(--grafite); font-size: var(--t-1); white-space: nowrap; }
  .placar strong { color: var(--tinta); font-weight: 680; font-size: var(--t0); }

  .cena { display: grid; align-content: center; min-height: 0; position: relative; }
  .cartao { grid-area: 1 / 1; }

  .controles { display: grid; gap: var(--e3); }
  .mostrar {
    width: 100%;
    border: 0;
    border-radius: var(--r-controle);
    padding: 16px;
    background: var(--tinta);
    color: var(--papel);
    font-weight: 620;
    display: inline-flex;
    justify-content: center;
    align-items: center;
    gap: var(--e3);
    cursor: pointer;
    transition: transform var(--d-rapida) var(--mola);
  }
  .mostrar:active { transform: scale(0.99); }
  .mostrar kbd { color: inherit; border-color: color-mix(in srgb, var(--papel) 30%, transparent); }
  .notas { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--e2); }
  .nota {
    position: relative;
    border: 1px solid var(--linha);
    background: var(--superficie);
    border-radius: var(--r-controle);
    padding: 12px 12px 10px;
    display: grid;
    grid-template-columns: 1fr auto;
    grid-template-areas: "nome tecla" "intervalo tecla";
    text-align: left;
    gap: 2px var(--e2);
    cursor: pointer;
    overflow: hidden;
    animation: entra var(--d-media) var(--mola) both;
    animation-delay: calc(var(--i) * 35ms);
    transition: border-color var(--d-rapida), transform var(--d-rapida) var(--mola);
  }
  .nota::before {
    content: "";
    position: absolute;
    inset: 0;
    background: var(--cor);
    opacity: 0;
    transition: opacity var(--d-rapida);
  }
  .nota:hover { border-color: var(--cor); }
  .nota:hover::before { opacity: 0.07; }
  .nota:active, .nota.pressionado { transform: scale(0.97); border-color: var(--cor); }
  .nota.pressionado::before { opacity: 0.14; }
  :global(.batida-voando) {
    position: fixed;
    left: -5px;
    top: -5px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    pointer-events: none;
    z-index: 50;
    box-shadow: 0 0 12px 2px color-mix(in srgb, currentColor 0%, transparent);
  }
  .nota:disabled { cursor: progress; }
  .nome { grid-area: nome; font-weight: 620; position: relative; }
  .intervalo { grid-area: intervalo; color: var(--cor); font-weight: 600; font-stretch: 108%; font-size: var(--t-1); position: relative; }
  .nota kbd { grid-area: tecla; align-self: center; position: relative; }
  @keyframes entra { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

  .secundarios { display: flex; gap: var(--e4); justify-content: center; }
  .secundarios button {
    border: 0;
    background: none;
    color: var(--grafite);
    font-size: var(--t-1);
    display: inline-flex;
    gap: var(--e2);
    align-items: center;
    cursor: pointer;
    padding: 4px;
  }
  .secundarios button:hover:not(:disabled) { color: var(--tinta); }
  .secundarios button:disabled { opacity: 0.4; cursor: default; }

  .fim { text-align: left; max-width: 46ch; }
  .fim h1 { margin: 0 0 var(--e3); font-size: var(--t4); font-weight: 660; font-stretch: 112%; letter-spacing: -0.025em; line-height: 1.08; }
  .fim p { color: var(--grafite); margin: 0 0 var(--e5); }
  .acoes { display: flex; gap: var(--e3); flex-wrap: wrap; }
  .acoes button {
    border: 1px solid var(--linha-forte);
    background: none;
    border-radius: var(--r-controle);
    padding: 11px 16px;
    font-weight: 600;
    cursor: pointer;
  }
  .acoes .primario { background: var(--tinta); color: var(--papel); border-color: transparent; }

  .aviso {
    position: fixed;
    left: 50%;
    bottom: var(--e5);
    transform: translateX(-50%);
    background: var(--tinta);
    color: var(--papel);
    padding: 10px 16px;
    border-radius: 999px;
    font-size: var(--t-1);
    box-shadow: 0 10px 30px -10px rgb(0 0 0 / 0.4);
  }

  @media (max-width: 560px) {
    .estudo { padding: var(--e3) var(--e3) calc(var(--e3) + env(safe-area-inset-bottom)); gap: var(--e3); }
    .notas { gap: 6px; }
    .nota { padding: 10px 8px 8px; grid-template-columns: 1fr; grid-template-areas: "nome" "intervalo"; text-align: center; }
    .nota kbd { display: none; }
    .nome { font-size: var(--t-1); }
    .secundarios kbd, .mostrar kbd, .voltar kbd { display: none; }
  }
</style>
