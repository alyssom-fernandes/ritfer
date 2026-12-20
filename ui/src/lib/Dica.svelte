<!--
  Dica: um "?" discreto ao lado de um rótulo. O texto aparece ao passar o mouse, com o foco do
  teclado ou num toque (no celular não há mouse); some ao sair, com Esc ou num toque fora.
  Só para o que complementa: o que é preciso para usar a tela fica escrito nela.
  Acessível como as dicas do Material 3: o botão aponta para o texto por aria-describedby.
-->
<script lang="ts">
  let { texto, rotulo = "Mais sobre isto" }: { texto: string; rotulo?: string } = $props();

  const id = `dica-${Math.random().toString(36).slice(2, 9)}`;
  let aberta = $state(false);
  let fixa = $state(false); // aberta por clique ou toque: fica até fechar
  let botao: HTMLButtonElement;
  let balao = $state<HTMLSpanElement>();
  let pos = $state({ x: 0, y: 0, acima: false });
  let temporizador: ReturnType<typeof setTimeout> | undefined;

  function posicionar() {
    const r = botao.getBoundingClientRect();
    const largura = Math.min(300, innerWidth - 24);
    let x = r.left + r.width / 2 - largura / 2;
    x = Math.max(12, Math.min(x, innerWidth - largura - 12));
    const altura = balao?.offsetHeight ?? 80;
    // acima do "?" quando cabe; senão ao lado (à esquerda, depois à direita); por último, embaixo.
    // Assim a dica não cobre o número ou o texto que vem logo depois do rótulo que ela explica.
    if (r.top - 8 - altura > 72) { pos = { x, y: r.top - 8 - altura, acima: true }; return; }
    const y = Math.max(72, Math.min(r.top - 6, innerHeight - altura - 8));
    const lb = balao?.offsetWidth ?? largura;
    // à esquerda do rótulo inteiro (não só do "?"), para não cobrir o próprio rótulo
    const rotulo = (botao.closest("h1, h2, h3, .com-dica, label, .nome") as HTMLElement | null)?.getBoundingClientRect() ?? r;
    if (rotulo.left - lb - 10 > 12) { pos = { x: rotulo.left - lb - 10, y, acima: false }; return; }
    if (r.right + lb + 10 < innerWidth - 12) { pos = { x: r.right + 10, y, acima: false }; return; }
    pos = { x, y: r.bottom + 8, acima: false };
  }
  function abrir() {
    clearTimeout(temporizador);
    aberta = true;
    requestAnimationFrame(posicionar);
  }
  function fechar() {
    clearTimeout(temporizador);
    aberta = false;
    fixa = false;
  }
  function entrar() { clearTimeout(temporizador); temporizador = setTimeout(abrir, 250); }
  function sair() { if (fixa) return; clearTimeout(temporizador); temporizador = setTimeout(() => (aberta = false), 120); }
  function clicar(e: MouseEvent) {
    e.stopPropagation();
    if (aberta && fixa) return fechar();
    fixa = true;
    abrir();
  }
  function fora(e: Event) {
    if (aberta && fixa && !botao.contains(e.target as Node) && !balao?.contains(e.target as Node)) fechar();
  }
  function tecla(e: KeyboardEvent) {
    if (aberta && e.key === "Escape") { e.stopPropagation(); fechar(); botao.focus(); }
  }
</script>

<svelte:window onpointerdown={fora} onscroll={() => aberta && posicionar()} onresize={() => aberta && posicionar()} />

<span class="dica">
  <button bind:this={botao} type="button" class="interroga" aria-label={rotulo} aria-describedby={id} aria-expanded={aberta}
    onmouseenter={entrar} onmouseleave={sair} onfocus={abrir} onblur={() => !fixa && fechar()} onclick={clicar} onkeydown={tecla}>
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.3" />
      <path d="M6.2 6.1a1.85 1.85 0 0 1 3.6.6c0 1.2-1.8 1.5-1.8 2.6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
      <circle cx="8" cy="11.6" r="0.8" fill="currentColor" />
    </svg>
  </button>
  <span bind:this={balao} {id} role="tooltip" class="balao" class:aberta class:acima={pos.acima}
    style:left="{pos.x}px" style:top="{pos.y}px" onmouseenter={() => clearTimeout(temporizador)} onmouseleave={sair}>{texto}</span>
</span>

<style>
  .dica { display: inline-flex; vertical-align: middle; position: relative; }
  .interroga {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    margin: -4px 0;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--grafite);
    cursor: help;
    font: inherit;
  }
  .interroga:hover, .interroga[aria-expanded="true"] { color: var(--tinta); background: var(--ritmo-suave); }
  /* toque: o "?" continua com 24 px, mas a área de toque cresce para 44 (um ::after invisível
     em volta), sem empurrar o rótulo ao lado */
  @media (pointer: coarse) {
    .interroga { position: relative; }
    .interroga::after { content: ""; position: absolute; inset: -10px; border-radius: 50%; }
  }
  /* fora da tela até abrir; com display:none o leitor de tela não leria o aria-describedby */
  .balao {
    position: fixed;
    z-index: 60;
    width: max-content;
    max-width: min(300px, calc(100vw - 24px));
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--tinta);
    color: var(--papel);
    font-size: var(--t-1);
    font-weight: 500;
    font-stretch: 100%;
    line-height: 1.45;
    letter-spacing: 0;
    text-align: left;
    white-space: normal;
    pointer-events: none;
    opacity: 0;
    visibility: hidden;
  }
  .balao.aberta { opacity: 1; visibility: visible; pointer-events: auto; }
  @media (prefers-reduced-motion: no-preference) {
    .balao { transition: opacity var(--d-rapida), visibility var(--d-rapida); }
  }
</style>
