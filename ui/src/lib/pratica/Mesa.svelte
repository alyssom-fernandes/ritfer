<!--
  A mesa do exercício: um cartão grande e, no pé, a ação. A pergunta é a frente; a resposta é o
  verso, que desliza da direita e cobre a frente, como no estudo (PalcoCartao.svelte). O cartão
  ocupa a altura que sobra; com o teclado aberto, ele encolhe e o campo continua à vista.
  O retorno (certo, quase, info) tem ícone, frase e som; a próxima ação recebe o foco.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
  export interface RetornoMesa {
    estado: "certo" | "quase" | "info";
    titulo: string;
    /** o que o leitor de tela ouve depois do título */
    anuncio?: string;
    acao: () => void;
    rotulo?: string;
  }
</script>

<script lang="ts">
  import { tick, untrack, type Snippet } from "svelte";
  import Icone from "../Icone.svelte";
  import Sinal from "./Sinal.svelte";
  import { somRetorno } from "../sons";
  import { anunciar } from "../anuncio.svelte";
  import { movimento } from "../movimento.svelte";

  let { retorno = null, outro = false, frente, verso, pe, extra, topo, depois, tempo = null }: {
    retorno?: RetornoMesa | null;
    /** mostra o verso sem ser resposta: a fala da outra pessoa, num diálogo */
    outro?: boolean;
    frente: Snippet; verso?: Snippet;
    /** o pé enquanto é pergunta */
    pe?: Snippet;
    /** botões secundários depois da resposta */
    extra?: Snippet;
    /** acima do cartão */
    topo?: Snippet;
    /** abaixo de tudo: créditos, repetir em voz alta */
    depois?: Snippet;
    /** de 1 a 0: a faixa do cartão encolhe com o tempo que passa */
    tempo?: number | null;
  } = $props();

  /** A frase curta enche o cartão, como no estudo, e a comprida encolhe (controles.css usa --n). Palavra que não
   *  caiba na linha encolhe a frase, em vez de partir. */
  /** quantas letras latinas a frase ocupa: o kanji e o kana valem quase duas, e a leitura em cima só conta onde alarga a palavra */
  function tamanho(f: HTMLElement) {
    const t = (f.textContent ?? "").trim(), largas = t.match(/[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/g)?.length ?? 0;
    if (!largas) return t.length;
    let base = 0, vaos = 0;
    const w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) if (!w.currentNode.parentElement!.closest(".leitura")) for (const c of w.currentNode.textContent!.trim()) base += c > "\u2fff" ? 1.9 : 1;
    for (const k of f.querySelectorAll<HTMLElement>(".kanji")) vaos += Math.max(0, parseFloat(k.style.marginLeft) || 0) + Math.max(0, parseFloat(k.style.marginRight) || 0);
    return Math.round(base + vaos * 1.9);
  }
  function medida(el: HTMLElement) {
    let largura = 0;
    const ajustar = () => {
      largura = el.clientWidth; delete el.dataset.justa;
      for (const f of el.querySelectorAll<HTMLElement>(".v-frase")) {
        f.style.setProperty("--n", String(tamanho(f)));
        f.style.fontSize = ""; f.style.overflowWrap = "normal"; f.style.removeProperty("--linha-lida");
        if (f.clientWidth && f.scrollWidth > f.clientWidth + 1) f.style.fontSize = `${Math.max(20, Math.floor((parseFloat(getComputedStyle(f).fontSize) * f.clientWidth) / f.scrollWidth))}px`;
        // coube (ou passou menos de um pixel): sem a quebra, para a última letra não ir sozinha à linha de baixo
        if (!f.clientWidth || f.scrollWidth > f.clientWidth + 1) f.style.overflowWrap = "";
      }
      ceder(); guardar();
    };
    /** a altura da frente fica: ao virar, as peças saem do pé, o cartão cresce e a pergunta não pode descer */
    const guardar = () => { if (!el.classList.contains("virado")) el.style.setProperty("--alta", `${el.offsetHeight}px`); };
    /** A frase em japonês tem a linha alta, por causa da leitura em cima, e a letra muda de largura de um aparelho para
     *  outro: se a página passou da tela, ela diminui até caber, sem descer de 20 px. */
    const passa = () => document.documentElement.scrollHeight > innerHeight + 1;
    function ceder() {
      if (!passa()) return;
      for (const f of el.querySelectorAll<HTMLElement>(el.classList.contains("virado") ? ".verso .v-frase" : ".frente .v-frase")) {
        const ja = /[\u3040-\u30ff\u3400-\u9fff]/.test(f.textContent ?? "");
        // as outras já nascem no tamanho certo; só no aparelho mais baixo a pergunta cede às peças
        if (!f.clientWidth || (!ja && innerHeight > 620)) continue;
        const menor = (ja ? 20 : 18) * Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16);
        for (let px = Math.floor(parseFloat(getComputedStyle(f).fontSize)) - 1; px >= menor && passa(); px--) f.style.fontSize = `${px}px`;
        // no aparelho mais baixo as linhas também se aproximam, até onde a leitura ainda não encosta na de cima
        for (let l = 1.8; l >= 1.59 && passa(); l -= 0.1) f.style.setProperty("--linha-lida", l.toFixed(1));
      }
      // por último, o respiro em volta da frase
      if (passa()) el.dataset.justa = "";
    }
    ajustar();
    const o = new MutationObserver(ajustar), r = new ResizeObserver(() => { if (el.clientWidth !== largura) ajustar(); else { ceder(); guardar(); } });
    o.observe(el, { childList: true, subtree: true, characterData: true }); r.observe(el);
    // um aviso que entra em cima do cartão empurra a mesa: a página cresce, e o cartão não
    r.observe(document.body);
    // e o rodapé que cresce (os botões de depois de gravar) também: o corpo tem a altura da tela e não acusa
    for (const irmao of el.parentElement?.children ?? []) if (irmao !== el) r.observe(irmao);
    // um aviso que entra acima da mesa com o cartão já no menor tamanho não muda a altura de nada disto
    const fora = new MutationObserver((l) => { if (l.some((m) => !el.contains(m.target))) requestAnimationFrame(ceder); });
    const tela = el.closest(".v-ex"); if (tela) fora.observe(tela, { childList: true, subtree: true });
    void document.fonts?.ready.then(ajustar);
    return { destroy() { o.disconnect(); r.disconnect(); fora.disconnect(); } };
  }

  let mesa: HTMLElement | undefined;
  /** O cartão respondido sai pela esquerda e o próximo sobe, como no estudo. Quem sai é uma cópia: o exercício troca
   *  na hora, a cópia não recebe toque e o leitor de tela não a vê. */
  function seguir(acao: () => void) {
    if (!mesa) { acao(); return; }
    const cartao = mesa.querySelector<HTMLElement>(":scope > .cartao"), tela = mesa.closest<HTMLElement>(".v-ex") ?? document.body;
    if (movimento.reduzido || !cartao) { acao(); return; }
    tela.querySelector(".mesa.partida")?.remove();
    const r = cartao.getBoundingClientRect(), copia = mesa.cloneNode(false) as HTMLElement;
    copia.classList.add("partida"); copia.inert = true; copia.setAttribute("aria-hidden", "true");
    Object.assign(copia.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    copia.append(cartao.cloneNode(true));
    acao();
    void tick().then(() => {
      const nova = tela.querySelector<HTMLElement>(".mesa:not(.partida) > .cartao");
      // a rodada acabou, ou a mesma pergunta continua: não há próximo para subir
      if (!nova || nova.classList.contains("virado")) return;
      tela.append(copia);
      copia.animate([{ transform: "none", opacity: 1 }, { opacity: 1, offset: 0.67 }, { transform: "translate3d(-86%, 10px, 0) rotate(-9deg)", opacity: 0 }], { duration: 340, easing: "cubic-bezier(0.5, 1, 0.89, 1)" }).finished.catch(() => {}).finally(() => copia.remove());
      nova.animate([{ transform: "translate3d(0, 14px, 0) scale(0.975)", opacity: 0.35 }, {}], { duration: 260, easing: "cubic-bezier(0.2, 0, 0, 1)" });
    });
  }

  // a medida que vale é a do instante em que vira, antes de a tela mudar: a última peça pode ter aberto uma linha agora mesmo
  $effect.pre(() => {
    if (!retorno && !outro) return;
    untrack(() => {
      const c = mesa?.querySelector<HTMLElement>(":scope > .cartao:not(.virado)");
      if (c) c.style.setProperty("--alta", `${c.offsetHeight}px`);
    });
  });

  let botao = $state<HTMLButtonElement>();
  let visto = false;
  $effect(() => {
    const r = retorno;
    if (!r) { visto = false; return; }
    if (visto) return;
    visto = true;
    somRetorno(r.estado === "info" ? "quase" : r.estado);
    anunciar([r.titulo, r.anuncio].filter(Boolean).join(". "));
    void tick().then(() => botao?.focus({ preventScroll: true }));
  });
</script>

<div class="mesa" bind:this={mesa}>
  {#if topo}{@render topo()}{/if}
  <div class="cartao" class:virado={!!retorno || outro} use:medida>
    <div class="lado frente" inert={!!retorno || outro}>{@render frente()}</div>
    <div class="folha" aria-hidden={!retorno && !outro}>
      <div class="lado verso">
        {#if retorno}
          <p class="titulo {retorno.estado}">{#if retorno.estado === "info"}<Icone nome="info" tamanho={24} />{:else}<Sinal certo={retorno.estado === "certo"} />{/if}<span>{retorno.titulo}</span></p>
        {/if}
        {#if (retorno || outro) && verso}{@render verso()}{/if}
      </div>
      <i class="lombada" aria-hidden="true"></i>
      <i class="dobra" aria-hidden="true" style:transform={tempo === null ? undefined : `scaleY(${Math.max(0, tempo)})`}></i>
    </div>
  </div>
  <div class="pe">
    {#if retorno}
      {#if extra}<div class="extra">{@render extra()}</div>{/if}
      <!-- data-segue: o Enter solto (exercicios/tela.ts) passa por aqui, para o cartão sair do mesmo jeito -->
      <button class="v-grande" data-segue bind:this={botao} onclick={() => seguir(retorno.acao)}>{retorno.rotulo ?? "Continuar"} <kbd>Enter</kbd></button>
    {:else if pe}{@render pe()}{/if}
  </div>
  {#if depois}<div class="depois">{@render depois()}</div>{/if}
</div>

<style>
  /* quem estica a mesa é a grade de Exercicio.svelte: com altura em porcentagem, o Safari guardava a de antes do aviso de som e a tela rolava */
  .mesa { display: flex; flex-direction: column; gap: 14px; }
  .cartao { flex: 1 0 auto; min-height: 190px; position: relative; isolation: isolate; display: grid; grid-template-rows: minmax(max-content, 1fr); overflow: hidden; border-radius: 22px; background: var(--frente); box-shadow: var(--sombra-cartao); }
  .cartao > * { grid-area: 1 / 1; min-width: 0; }
  /* o texto nasce no alto, como no cartão do estudo, e a pergunta fica onde está ao virar; o que é um objeto só
     (uma letra, o botão de ouvir) ou se toca fica no meio */
  .lado { min-width: 0; display: flex; flex-direction: column; gap: 16px; }
  .lado:has(> :global(:is(.meio, .px-meio, .pecas, .px-toca, .ouve:first-child:not(.pequeno), .px-frente:has(> .ouve:first-child:not(.pequeno))))) { justify-content: center; }
  /* dentro do cartão as peças comuns (texto, campo, botão) usam as cores da face */
  .frente {
    --tinta: var(--frente-texto); --grafite: color-mix(in srgb, var(--frente-texto) 80%, var(--frente)); --nevoa: color-mix(in srgb, var(--frente-texto) 66%, var(--frente));
    --linha: color-mix(in srgb, var(--frente-texto) 24%, var(--frente)); --campo: color-mix(in srgb, var(--frente-texto) 58%, var(--frente));
    --superficie: color-mix(in srgb, #000 20%, var(--frente)); --superficie-2: color-mix(in srgb, var(--frente-texto) 15%, var(--frente)); --ritmo-suave: color-mix(in srgb, var(--frente-texto) 12%, transparent);
    --marca: var(--ir); --marca-tinta: var(--ir-texto); --ritmo: var(--dobra); --foco: var(--ir);
    margin-right: 26px; padding: 26px 16px 26px 24px; color: var(--tinta);
  }
  .verso {
    --tinta: var(--verso-texto); --grafite: var(--verso-sec); --linha: color-mix(in srgb, var(--verso-texto) 18%, var(--verso)); --superficie: color-mix(in srgb, var(--verso-texto) 6%, var(--verso));
    --superficie-2: color-mix(in srgb, var(--verso-texto) 12%, var(--verso));
    /* quem estica é a grade: com altura em porcentagem, o Safari não deixava o cartão encolher */
    padding: 26px 34px 26px 50px; background: var(--verso); color: var(--tinta);
  }
  :global(.mesa .cartao[data-justa]) { min-height: 130px; }
  :global(.mesa .cartao[data-justa] .lado:is(.frente, .verso)) { padding-block: 6px; gap: 6px; }
  .virado .frente { position: absolute; inset: 0 0 auto; height: var(--alta, 100%); visibility: hidden; transition: visibility 0s 360ms; }
  .mesa:global(.partida) { position: fixed; z-index: 3; display: grid; margin: 0; max-width: none; max-height: none; pointer-events: none; }
  .folha { display: grid; position: relative; z-index: 2; width: calc(100% + 13px); overflow: hidden; clip-path: polygon(0 0, 100% 0, 100% 100%, 13px 100%); transform: translate3d(calc(100% - 39px), 0, 0); pointer-events: none; }
  /* coberta a frente, o fundo passa a ser o do verso: com a tela a 125%, o roxo de baixo vazava num fio em volta */
  .cartao { background-image: linear-gradient(var(--lombada), var(--lombada)); background-repeat: no-repeat; background-size: 0 100%; }
  .virado { background-color: var(--verso); background-size: 5px 100%; transition: background-color 0s 400ms, background-size 0s 400ms; }
  .virado .folha { transform: translate3d(-13px, 0, 0); transition: transform 360ms cubic-bezier(0.32, 0.72, 0, 1); pointer-events: auto; }
  .lombada { position: absolute; inset: 0 auto 0 0; width: 31px; background: var(--lombada); clip-path: polygon(0 0, 20px 0, 30px 100%, 0 100%); }
  .dobra { position: absolute; inset: 0 auto 0 0; width: 28px; background: var(--dobra); transform-origin: 0 100%; transition: transform 1s linear; }
  .virado .dobra { opacity: 0; transition: opacity 180ms linear 40ms; }
  .titulo { margin: 0; display: flex; align-items: flex-start; gap: 9px; font-size: 1.0625rem; line-height: 1.35; font-weight: 700; }
  .titulo :global(.icone) { flex: none; }
  .titulo.certo { color: var(--certo-texto); }
  .titulo.quase { color: var(--quase-texto); }
  /* por cima da sombra do cartão */
  .pe { position: relative; z-index: 1; display: grid; gap: 10px; }
  .extra { display: flex; gap: 8px; }
  .extra :global(.botao) { flex: 1 1 0; min-width: 0; padding-inline: 8px; font-size: 0.9375rem; }
  .depois { display: grid; gap: 14px; padding-top: 4px; }
  @media (min-width: 45em) {
    .mesa { max-width: 620px; width: 100%; margin: 0 auto; }
    .cartao { min-height: 340px; }
    .frente { margin-right: 34px; padding: 36px 28px 36px 40px; }
    .verso { padding: 36px 52px 36px 66px; }
    .extra :global(.botao) { flex: none; padding-inline: 18px; }
  }
  /* no computador, o mesmo palco do estudo: o cartão largo no meio, e tudo cabe sem rolar */
  @media (min-width: 68.75em) {
    .mesa { max-width: clamp(720px, 37.5vw, 1040px); max-height: calc(100dvh - 118px - var(--aviso, 0px)); }
    .cartao { flex: 0 1 min(clamp(300px, 56dvh, 900px), 620px); min-height: max-content; }
    .lado { min-height: 250px; }
    .frente { margin-right: 40px; padding: 40px 34px 40px 52px; }
    .verso { padding: 40px 56px 40px 78px; }
    .pe, .depois { flex: none; }
  }
  @media (min-width: 68.75em) and (max-height: 46em) { .frente, .verso { padding-block: 26px; } .lado { min-height: 220px; } }
  /* tela baixa: menos ar, e o cartão cede antes de o botão sair da vista */
  @media (max-height: 38.75em) and (max-width: 44.99em) {
    .mesa { gap: 8px; }
    .cartao { min-height: 128px; border-radius: 18px; }
    .lado { gap: 10px; }
    .frente { padding: 16px 12px 16px 18px; }
    .verso { padding: 16px 26px 16px 44px; }
  }
  @media (prefers-reduced-motion: reduce) { .virado, .virado .folha, .virado .dobra, .virado .frente, .dobra { transition: none; } }
  :global(.sem-movimento) :is(.folha, .dobra, .frente, .cartao) { transition: none !important; }
</style>
