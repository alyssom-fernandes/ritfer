<!--
  O fim de uma sessão, em três formas:
  - pausa: uma matéria acabou e há outras hoje. O monte dela está batido; os das outras esperam ao lado;
  - dia: não falta nada em matéria nenhuma. A imagem é o dia: um cartão por resposta, torto conforme a nota;
  - sessao: acabou esta (o plano de atrasados, um baralho só) e o dia continua, sem outra matéria à espera.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import Monte from "./Monte.svelte";
  import { caber } from "./caber";
  import type { Bloco } from "./respostas";
  let { forma, titulo, sub = "", montes = [], blocos = [], amanha = "", amanhaDiz = "Volta amanhã", children, botoes }: {
    forma: "pausa" | "dia" | "sessao";
    titulo: string;
    sub?: string;
    /** a pausa: a matéria que acabou e as que faltam */
    montes?: { id: string; nome: string; n: number; feito: boolean }[];
    blocos?: Bloco[];
    /** uma pergunta que volta amanhã */
    amanha?: string; amanhaDiz?: string;
    /** o placar e o que mais houver a dizer */
    children?: Snippet;
    botoes: Snippet;
  } = $props();

  // a inclinação de cada cartão no monte do dia, em graus: o que foi difícil ficou torto
  const TORTO = [0, 1.5, 0.7, 0.2, 0] as const;
  const total = $derived(blocos.reduce((s, b) => s + b.notas.length, 0));
  /** no máximo 90 tiras: num dia grande, cada tira vale mais de um cartão, e a pior nota aparece */
  const tiras = $derived.by(() => {
    const cada = Math.max(1, Math.ceil(total / 90));
    let k = 0;
    return blocos.map((b) => ({ id: b.id, l: Array.from({ length: Math.ceil(b.notas.length / cada) }, (_, i) => ({ k: k++, nota: Math.min(...b.notas.slice(i * cada, (i + 1) * cada)) })) }));
  });
  const quantas = $derived(tiras.reduce((s, b) => s + b.l.length, 0));
  const alto = $derived(Math.max(1, ...montes.map((m) => m.n)));
</script>

<section class="fim {forma}" class:poucas={quantas < 12}>
  {#if tiras.length && forma !== "pausa"}
    <div class="o-dia" role="img" aria-label="{total} {total === 1 ? "cartão respondido" : "cartões respondidos"} hoje" style:--passo="{Math.min(12, 360 / Math.max(1, quantas))}ms" style:--quantas={quantas}>
      {#each tiras as b, i (b.id)}
        <div class="leva" style:--tom={i % 3} style:flex-grow={b.l.length}>
          {#each b.l as t (t.k)}<i style:--k={t.k} style:--g="{(t.k % 2 ? 1 : -1) * TORTO[t.nota]}deg"></i>{/each}
        </div>
      {/each}
    </div>
  {/if}
  <div class="corpo-fim">
    <h1 tabindex="-1" use:caber>{titulo}</h1>
    {#if sub}<p class="sub">{sub}</p>{/if}
    {@render children?.()}
    {#if amanha}<div class="amanha"><p>{amanhaDiz}</p><div class="vazado">{amanha}</div></div>{/if}
  </div>
  {#if forma === "pausa" && montes.length}
    <div class="chao" aria-hidden="true">
      {#each montes as m, i (m.id)}
        <div class:pronto={m.feito} class:seguinte={i === 1}>
          <Monte n={Math.max(1, Math.round((m.n / alto) * 24))} max={24} semente={i + 3} feito={m.feito} />
          <b>{m.nome}</b><span>{m.feito ? `${m.n.toLocaleString("pt-BR")} ${m.n === 1 ? "feito" : "feitos"}` : `${m.n.toLocaleString("pt-BR")} ${m.n === 1 ? "cartão" : "cartões"}`}</span>
        </div>
      {/each}
    </div>
  {/if}
  <div class="acoes">{@render botoes()}</div>
</section>

<style>
  .fim { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: auto; }
  .corpo-fim { padding: 26px 20px 8px; }
  h1 { margin: 0; font-size: clamp(min(2.875rem, 14.38vw), 14.6vw, 3.875rem); line-height: 0.98; font-weight: 740; font-stretch: 112%; letter-spacing: -0.03em; text-wrap: balance; overflow-wrap: anywhere; }
  .sub { margin: 14px 0 0; font-size: 1.125rem; line-height: 1.35; color: var(--grafite); text-wrap: pretty; }
  .acoes { position: relative; flex: none; display: grid; gap: 4px; margin-top: auto; padding: 14px 20px 20px; }

  /* o monte do dia: do alto da tela, de borda a borda */
  .o-dia { flex: 0 1 38dvh; min-height: 120px; display: flex; flex-direction: column; gap: 9px; overflow: hidden; margin-top: calc(-1 * env(safe-area-inset-top)); }
  .leva { flex-basis: 0; min-height: 4px; display: flex; flex-direction: column; gap: 2px; }
  .leva i { flex: 1 1 4px; min-height: 1px; background: color-mix(in srgb, var(--peca) calc(100% - var(--tom) * 22%), var(--dobra)); transform: rotate(var(--g)); }
  /* poucas respostas: cada uma é um cartão grosso, e o título vem logo abaixo, sem vão */
  .poucas .o-dia { flex-basis: min(24dvh, var(--quantas) * 32px); min-height: 0; }

  /* os montes assentam na mesma linha, tenha o nome uma linha ou duas */
  .chao { flex: 1; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); grid-template-rows: 1fr auto auto; gap: 0 16px; padding: 24px 20px 20px; min-height: 150px; }
  .chao > div { grid-row: 1 / -1; display: grid; grid-template-rows: subgrid; align-items: start; }
  .chao > div > :global(.monte) { align-self: end; }
  .chao :global(.monte) { --e: clamp(3px, 0.62dvh, 6px); --v: 2.5px; --jog: 4px; margin-bottom: 14px; }
  .chao .seguinte :global(.monte) { --fio: var(--grafite); }
  .chao b { overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; font-size: 1.03125rem; line-height: 1.15; font-weight: 680; font-stretch: 88%; -webkit-hyphens: auto; hyphens: auto; }
  .chao span { margin-top: 3px; }
  .chao span { color: var(--grafite); font-size: 0.875rem; }

  .amanha { margin-top: 26px; }
  .amanha p { margin: 0 0 8px; font-size: 0.9375rem; color: var(--grafite); }
  .vazado { position: relative; overflow: hidden; min-height: 96px; padding: 17px 42px 17px 20px; border: 1.75px solid var(--campo); border-radius: 16px; font-size: 1.375rem; line-height: 1.15; font-weight: 600; letter-spacing: -0.012em; text-wrap: balance; overflow-wrap: anywhere; transform: rotate(-1.2deg); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; }
  .vazado::after { content: ""; position: absolute; top: -4px; bottom: -4px; right: 14px; width: 1.75px; background: var(--campo); transform: rotate(-3.4deg); }

  @media (prefers-reduced-motion: no-preference) {
    /* o dia se monta de uma vez: os cartões caem no lugar, em menos de meio segundo */
    .leva i { animation: cai 260ms calc(var(--k) * var(--passo)) cubic-bezier(0.2, 0, 0, 1) backwards; }
    @keyframes cai { from { transform: translateY(-18px) rotate(calc(var(--g) * 3)); opacity: 0; } }
    .pronto :global(.monte i) { animation: bate 380ms cubic-bezier(0.2, 0, 0, 1) backwards; }
    @keyframes bate { from { transform: translateX(calc(var(--j) * 16px)); background: var(--campo); } }
  }
  /* tela baixa: a imagem cede antes do texto e do botão */
  @media (max-height: 41em) and (max-width: 59.99em) { .o-dia { flex-basis: 22dvh; } .corpo-fim { padding-top: 16px; } h1 { font-size: min(2.625rem, 13.13vw); } .vazado { min-height: 0; -webkit-line-clamp: 2; line-clamp: 2; } }

  @media (min-width: 60em) {
    .acoes { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 30px; margin-top: 0; padding: 0; }
    .pausa, .sessao { width: 100%; max-width: 1240px; margin: 0 auto; padding: 5vh clamp(40px, 4.4vw, 72px) 5vh; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto 1fr; gap: 0; }
    .corpo-fim { padding: 0; }
    h1 { font-size: clamp(3.5rem, min(6.4vw, 12vh), 6.5rem); }
    .sub { margin-top: 20px; font-size: 1.3125rem; }
    .pausa .acoes, .sessao .acoes { grid-row: 2; margin-top: 30px; }
    .chao { grid-row: 3; gap: 0 56px; padding: 32px 0 0; }
    .chao :global(.monte) { --e: clamp(3px, 0.8vh, 9px); --v: 3px; --jog: 9px; margin-bottom: 16px; }
    .chao b { font-size: 1.25rem; font-stretch: 100%; }
    .chao span { font-size: 0.9375rem; }
    .vazado { min-height: 110px; padding: 22px 50px 26px 26px; font-size: 1.5625rem; }
    .amanha { max-width: 440px; margin-top: 44px; }
    /* o dia ocupa a metade direita da tela, de cima a baixo */
    .dia, .sessao { max-width: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); grid-template-rows: 1fr auto; column-gap: clamp(40px, 4.4vw, 72px); }
    .dia .o-dia, .sessao .o-dia { grid-area: 1 / 2 / -1 / 3; margin: 0; gap: 14px; }
    .dia .leva, .sessao .leva { gap: 3px; }
    .poucas .leva i { max-height: 34px; }
    .dia .corpo-fim, .sessao .corpo-fim { grid-area: 1 / 1; align-self: center; padding: 24px 0 24px clamp(40px, 4.4vw, 72px); }
    .dia .acoes, .sessao .acoes { grid-area: 2 / 1; margin: 0; padding: 0 0 56px clamp(40px, 4.4vw, 72px); }
    .dia h1, .sessao h1 { font-size: clamp(3.75rem, 7.2vw, 7.5rem); }
  }
</style>
