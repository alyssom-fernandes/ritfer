<!--
  Os dias até a prova, cada um com o seu monte: os traços são os do Monte.svelte, e um traço vale sempre o mesmo
  número de cartões, para as alturas se compararem. No fim da linha, a prova é um cartão com a data. Passar o mouse
  ou andar com as setas diz o dia por extenso; sem isso, a linha de cima é a legenda. Com dias demais para a largura,
  a faixa junta por semana (conta.ts).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { juntar, type DiaDaFaixa, type Grupo } from "./conta";
  let { dias, data }: { dias: DiaDaFaixa[]; /** o dia da prova */ data: string } = $props();

  let largura = $state(0), alto = $state(0);
  const grupos = $derived(juntar(dias, largura && largura < 520 ? 28 : largura < 900 ? 42 : 60));
  const doDia = (g: Grupo) => g.revisoes + g.novos + g.final;
  const TRACOS = $derived(alto >= 760 && largura >= 520 ? 24 : 16);
  /** quantos cartões vale um traço */
  const vale = $derived(Math.max(1, Math.ceil(Math.max(1, ...grupos.map(doDia)) / TRACOS)));
  const tracos = (n: number) => (n ? Math.max(1, Math.round(n / vale)) : 0);

  const meio = (d: string) => new Date(`${d}T12:00:00`);
  const longo = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "numeric", month: "short" });
  const curto = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });
  const dizer = (f: Intl.DateTimeFormat, d: string) => f.format(meio(d)).replaceAll(".", "").replaceAll(" de ", " ");
  const nome = (g: Grupo) => (g.de === dias[0]?.data && g.de === g.ate ? "Hoje" : g.de === g.ate ? dizer(longo, g.de) : `${dizer(curto, g.de)} a ${dizer(curto, g.ate)}`);
  const conta = (n: number, um: string, mais: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : mais}`;
  const oQue = (g: Grupo) => [g.final && `${conta(g.final, "cartão", "cartões")} na revisão final`, g.revisoes && conta(g.revisoes, "revisão marcada", "revisões marcadas"), g.novos && conta(g.novos, "novo", "novos")].filter(Boolean).join(", ") || "livre";
  const tem = $derived({ revisoes: grupos.some((g) => g.revisoes), novos: grupos.some((g) => g.novos), final: grupos.some((g) => g.final) });

  let foco = $state<number | null>(null);
  const focado = $derived(foco === null ? null : grupos[foco] ?? null);
  function tecla(e: KeyboardEvent) {
    const u = grupos.length - 1, i = foco ?? 0;
    const novo = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? u : null;
    if (novo === null) return;
    e.preventDefault();
    foco = Math.max(0, Math.min(u, novo));
  }
  let trilho = $state<HTMLElement>();
  /** o dia pela posição do ponteiro: não depende de acertar um traço de 2 px */
  function mover(e: PointerEvent) {
    const r = trilho!.getBoundingClientRect();
    foco = Math.max(0, Math.min(grupos.length - 1, Math.floor(((e.clientX - r.left) / r.width) * grupos.length)));
  }
  const inicioDaReta = $derived(grupos.findIndex((g) => g.naReta));
</script>

<svelte:window bind:innerHeight={alto} />

<figure class="faixa" bind:clientWidth={largura}>
  <figcaption aria-hidden="true">
    {#if focado}<b>{nome(focado)}</b> {oQue(focado)}
    {:else}
      {#if tem.revisoes}<span class="l marcadas">revisões marcadas</span>{/if}
      {#if tem.novos}<span class="l novos">novos</span>{/if}
      {#if tem.final}<span class="l final">revisão final</span>{/if}
    {/if}
  </figcaption>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div class="linha" tabindex="0" role="group" aria-roledescription="gráfico" aria-label="Os dias até a prova. Use as setas para andar por eles."
    onkeydown={tecla} onfocus={(e) => { if (foco === null && e.currentTarget.matches(":focus-visible")) foco = 0; }} onblur={() => (foco = null)}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="dias" bind:this={trilho} style:--n={grupos.length} style:--t={TRACOS} onpointermove={mover} onpointerdown={mover} onpointerleave={() => (foco = null)}>
      {#if inicioDaReta >= 0}<span class="reta" style:grid-column="{inicioDaReta + 1} / -1" aria-hidden="true"></span>{/if}
      {#each grupos as g, i (g.de)}
        <span class="dia" class:foco={foco === i} class:naReta={g.naReta} style:grid-column={i + 1} style:--i={i} aria-hidden="true">
          {#if g.novos}<i class="novos" style:--k={tracos(g.novos)}></i>{/if}
          {#if g.revisoes}<i class="marcadas" style:--k={tracos(g.revisoes)}></i>{/if}
          {#if g.final}<i class="final" style:--k={tracos(g.final)}></i>{/if}
        </span>
      {/each}
    </div>
    <span class="chegada" aria-hidden="true"><b>{meio(data).getDate()}</b>{new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(meio(data)).replace(".", "")}</span>
  </div>
  <p class="embaixo" aria-hidden="true"><span>hoje</span></p>
  <p class="so-leitor" role="status">{focado ? `${nome(focado)}: ${oQue(focado)}` : ""}</p>
  <table class="so-leitor">
    <caption>Os dias até a prova</caption>
    <thead><tr><th scope="col">Dia</th><th scope="col">O que há</th></tr></thead>
    <tbody>{#each grupos as g (g.de)}<tr><th scope="row">{nome(g)}</th><td>{oQue(g)}</td></tr>{/each}</tbody>
  </table>
</figure>

<style>
  .faixa { position: relative; margin: 0; }
  figcaption { min-height: 24px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 18px; margin-bottom: 12px; font-size: 14.5px; line-height: 1.4; color: var(--grafite); font-variant-numeric: tabular-nums; }
  figcaption b { margin-right: -10px; color: var(--tinta); font-weight: 680; }
  /* a legenda é um montinho de três traços ao lado do nome */
  .l::before { content: ""; display: inline-block; width: 14px; height: 10px; margin-right: 7px; background: repeating-linear-gradient(to top, var(--cor) 0 2px, transparent 2px 4px); }
  .marcadas { --cor: var(--campo); }
  .novos { --cor: var(--ritmo); }
  .final { --cor: var(--peca-na-reta); }
  .faixa { --peca-na-reta: var(--marca); }
  .linha { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 10px; border-radius: 10px; outline-offset: 6px; }
  .dias { position: relative; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); align-items: end; height: calc(var(--t) * 6px + 10px); border-bottom: 1.5px solid var(--linha-forte); touch-action: pan-y; }
  .dia { grid-row: 1; height: 100%; display: flex; flex-direction: column; justify-content: end; align-items: center; gap: 4px; padding: 0 clamp(1px, 14%, 7px) 5px; }
  .dia i { flex: none; width: 100%; max-width: 46px; height: calc(var(--k) * 6px - 4px); background: repeating-linear-gradient(to top, var(--cor) 0 2px, transparent 2px 6px); }
  .dia.foco { background: var(--ritmo-suave); }
  .reta { grid-row: 1; align-self: end; height: 3.5px; margin-bottom: -2.5px; border-radius: 2px; background: var(--marca); }
  .chegada { position: relative; width: 58px; height: 76px; display: grid; align-content: center; justify-items: start; padding-left: 11px; margin-bottom: -2px; overflow: hidden; border-radius: 9px; background: var(--frente); color: var(--frente-texto); font-size: 13px; line-height: 1.2; font-weight: 620; transform: rotate(1.5deg); transform-origin: 50% 100%; }
  .chegada::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 12px) 0, 100% 0, 100% 100%, calc(100% - 6px) 100%); }
  .chegada b { font-size: 25px; line-height: 1; font-weight: 740; font-stretch: 108%; letter-spacing: -0.02em; }
  .embaixo { margin: 7px 0 0; font-size: 13.5px; color: var(--grafite); }
  @media (min-width: 68.75em) {
    .linha { gap: 16px; }
    .chegada { width: 82px; height: 108px; padding-left: 16px; border-radius: 12px; font-size: 15px; }
    .chegada b { font-size: 37px; }
    .chegada::after { clip-path: polygon(calc(100% - 17px) 0, 100% 0, 100% 100%, calc(100% - 9px) 100%); }
  }
  @media (prefers-reduced-motion: no-preference) {
    /* os montes pousam da esquerda para a direita, uma vez */
    .dia i { animation: pousa 260ms cubic-bezier(0.2, 0, 0, 1) both; animation-delay: calc(var(--i) * 9ms); }
    @keyframes pousa { from { opacity: 0; transform: translateY(-7px); } }
  }
  @media (forced-colors: active) { .dia i, .l::before { forced-color-adjust: none; } }
</style>
