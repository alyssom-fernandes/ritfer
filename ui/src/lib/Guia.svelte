<!--
  Visita guiada, em quatro passos: abre sozinha na primeira vez neste aparelho e volta pelo "Como funciona".
  Cada passo acende uma parte da tela (um anel em volta) e explica em uma ou duas frases o que
  ela faz. Passos cujo alvo não está na tela (outra área, outro tamanho) são pulados.
  Teclas: setas ou Enter avançam, Esc fecha.
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import { prefLocal } from "./botoes";

  let { onfechar }: { onfechar: () => void } = $props();

  // o texto do primeiro passo segue o modo de botões escolhido em Ajustes (dois ou quatro)
  const NOMES = ["De novo", "Difícil", "Bom", "Fácil"];
  const modo = prefLocal();
  const comoResponder = modo.modo === "dois"
    ? `${NOMES[modo.negativo - 1]} (não lembrou) ou ${NOMES[modo.positivo - 1]} (lembrou)`
    : "De novo (não lembrou), Difícil, Bom ou Fácil";
  const PASSOS: { alvo: string; titulo: string; texto: string }[] = [
    { alvo: ".comecar, [data-guia='estudar-agora']", titulo: "Comece por aqui",
      texto: `O Ritfer separa o que vale revisar hoje. Você vê a pergunta, tenta lembrar, mostra a resposta e diz como foi: ${comoResponder}. É isso que marca a próxima revisão.` },
    { alvo: "[data-tela='ler']", titulo: "Inglês",
      texto: "Ler textos do mais fácil para você (toque numa palavra e ela vira cartão), praticar ouvir, gramática e fala fora do baralho, e uma trilha de capacidades." },
    { alvo: "[data-acao='novo']", titulo: "Novo cartão",
      texto: "Uma pergunta na frente, a resposta no verso. Dá para criar de qualquer tela; em Baralhos ficam todos os seus cartões e a busca." },
    { alvo: "[data-tela='dados']", titulo: "Ajustes",
      texto: "Para estudar também no celular, entre com a sua conta do AnkiWeb. Aqui ficam ainda os backups e as vozes." },
  ];

  let i = $state(0);
  let anel = $state<{ x: number; y: number; w: number; h: number } | null>(null);
  let balao: HTMLDivElement;
  let pos = $state({ x: 0, y: 0 });
  let validos = $state<number[]>([]);

  function alvoDe(sel: string): HTMLElement | null {
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) return el;
    }
    return null;
  }

  async function mostrar() {
    const passo = PASSOS[validos[i]];
    const el = passo && alvoDe(passo.alvo);
    if (!el) { anel = null; return; }
    // o alvo vai para o meio da tela (no celular, longe da barra de baixo); a medida espera a rolagem
    const suave = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: suave ? "smooth" : "auto" });
    await new Promise((r) => setTimeout(r, suave ? 420 : 40));
    const r = el.getBoundingClientRect();
    anel = { x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 };
    await tick();
    if (!balao) return;
    const b = balao.getBoundingClientRect();
    const m = 12;
    // ao lado do alvo quando cabe (barra lateral); senão, embaixo ou em cima
    let x = r.right + 16, y = r.top;
    if (x + b.width > innerWidth - m) {
      x = Math.min(Math.max(m, r.left), innerWidth - b.width - m);
      y = r.bottom + 14;
      if (y + b.height > innerHeight - m) y = r.top - b.height - 14;
    }
    pos = { x, y: Math.min(Math.max(m, y), innerHeight - b.height - m) };
    balao?.querySelector<HTMLButtonElement>(".seguir")?.focus();
  }

  onMount(() => {
    validos = PASSOS.map((p, n) => (alvoDe(p.alvo) ? n : -1)).filter((n) => n >= 0);
    mostrar();
    const reposicionar = () => mostrar();
    addEventListener("resize", reposicionar);
    return () => removeEventListener("resize", reposicionar);
  });

  function seguir() {
    if (i >= validos.length - 1) return onfechar();
    i++;
    mostrar();
  }
  function voltar() {
    if (i === 0) return;
    i--;
    mostrar();
  }
  function tecla(e: KeyboardEvent) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onfechar(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); seguir(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); voltar(); }
    else if (e.key === "Tab" && balao) {
      // diálogo modal: o Tab circula só entre os botões do balão
      const bs = [...balao.querySelectorAll<HTMLButtonElement>("button")];
      const i = bs.indexOf(document.activeElement as HTMLButtonElement);
      e.preventDefault();
      bs[(i + (e.shiftKey ? -1 : 1) + bs.length) % bs.length]?.focus();
    }
  }
</script>

<svelte:window onkeydown={tecla} />

<div class="veu" aria-hidden="true" onclick={onfechar}></div>
{#if anel}
  <div class="anel" aria-hidden="true" style:left="{anel.x}px" style:top="{anel.y}px" style:width="{anel.w}px" style:height="{anel.h}px"></div>
{/if}
<div class="balao" bind:this={balao} role="dialog" aria-modal="true" aria-labelledby="t-guia" aria-describedby="d-guia"
  style:left="{pos.x}px" style:top="{pos.y}px">
  {#if validos.length}
    {@const passo = PASSOS[validos[i]]}
    <p class="conta">{i + 1} de {validos.length}</p>
    <h2 id="t-guia">{passo.titulo}</h2>
    <p id="d-guia">{passo.texto}</p>
    <div class="acoes">
      <button class="pular" onclick={onfechar}>Fechar</button>
      {#if i > 0}<button onclick={voltar}>Voltar</button>{/if}
      <button class="seguir" onclick={seguir}>{i >= validos.length - 1 ? "Entendi" : "Próximo"}</button>
    </div>
  {/if}
</div>

<style>
  .veu { position: fixed; inset: 0; background: rgb(12 11 30 / 0.42); backdrop-filter: blur(2px); z-index: 40; }
  .anel {
    position: fixed;
    z-index: 41;
    border-radius: 14px;
    box-shadow: 0 0 0 3px var(--marca), 0 0 0 9999px rgb(12 11 30 / 0.0);
    pointer-events: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    .anel { transition: left var(--d-media) var(--mola), top var(--d-media) var(--mola), width var(--d-media) var(--mola), height var(--d-media) var(--mola); }
    .balao { transition: left var(--d-media) var(--mola), top var(--d-media) var(--mola); }
  }
  .balao {
    position: fixed;
    z-index: 42;
    width: min(340px, calc(100vw - 24px));
    background: var(--superficie);
    color: var(--tinta);
    border-radius: var(--r-palco);
    padding: var(--e5);
    box-shadow: var(--sombra-palco), 0 0 0 1px var(--linha-forte);
    display: grid;
    gap: var(--e2);
  }
  .conta { margin: 0; font-size: var(--t-1); color: var(--grafite); font-weight: 600; }
  h2 { margin: 0; font-size: var(--t2); letter-spacing: -0.012em; line-height: 1.1; }
  p { margin: 0; color: var(--grafite); }
  .acoes { display: flex; gap: var(--e2); justify-content: flex-end; margin-top: var(--e3); }
  .acoes button {
    border: 0;
    border-radius: var(--r-controle);
    padding: 9px 14px;
    font-weight: 650;
    cursor: pointer;
    background: none;
    box-shadow: inset 0 0 0 1px var(--linha-forte);
  }
  .acoes .pular { margin-right: auto; box-shadow: none; color: var(--grafite); padding-left: 0; }
  .acoes .seguir { background: var(--marca); color: var(--marca-tinta); box-shadow: 0 3px 0 var(--marca-sombra); }
</style>
