<!--
  Um exercício próprio de uma língua: escolhe a tela pelo motor de cada item, conduz a rodada de oito e, no
  fim, mostra o resultado com o que escapou. Não grava nada: quem usa grava em aoResponder.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import Exercicio from "../../pratica/Exercicio.svelte";
  import Fim from "../../pratica/Fim.svelte";
  import { parar } from "../../pratica/audio";
  import { semSom } from "../../pratica/semSom.svelte";
  import type { ApoioLingua, Nivel, Proprio } from "../conteudo";
  import { ouvirFala } from "../tocador";
  import TextoLingua from "../TextoLingua.svelte";
  import Duplo from "./Duplo.svelte";
  import Escolha from "./Escolha.svelte";
  import Montar from "./Montar.svelte";
  import ParesSom from "./ParesSom.svelte";
  import Tocar from "./Tocar.svelte";
  import { avancar, comecar, escolherItens, fraseDe, itensDe, progresso, responder, sorteio, vezDe, type Item, type Rodada, type Visto } from "./rodada";
  import type { RespostaTela } from "./tela";

  interface Props {
    ap: ApoioLingua; p: Proprio;
    /** o nível da pessoa */
    nivel?: Nivel;
    /** só estes itens, nesta ordem (a lição pronta) */
    so?: string[];
    vistos: Record<string, Visto>;
    aoResponder: (r: { item: string; ok: boolean; escolhida: string; certa: string; detalhe?: Record<string, unknown> }) => void | Promise<void>;
    onvoltar: () => void;
    /** sem ele, a tela mostra o fim da casa */
    aoTerminar?: (r: { certas: number; total: number }) => void;
  }
  let { ap, p, nivel = "A1", so, vistos, aoResponder, onvoltar, aoTerminar }: Props = $props();

  // o pacote pode trazer uma instrução por motor, quando o exercício mistura dois, e a tradução já à vista
  const extra = $derived(p as Proprio & { comoPor?: Record<string, string>; verPt?: boolean });
  const pares = $derived(p.motor === "pares");
  let r = $state.raw<Rodada<Item>>(comecar([])), motivos = $state.raw<string[]>([]), novo: Record<string, Visto> = {};
  const vez = $derived(vezDe(r)), certas = $derived(r.feitas.filter((f) => f.ok).length), erradas = $derived(r.feitas.filter((f) => !f.ok).map((f) => f.item));
  // na última, o errado ainda pode voltar: o rótulo olha a fila depois da resposta
  const rotulo = $derived(r.i + 1 < r.fila.length || aoTerminar ? "Continuar" : "Ver o resultado");

  function nova() {
    const itens = itensDe(p).filter((x): x is Item => x.motor !== "pares");
    r = comecar(escolherItens(itens, { nivel, so, vistos: { ...vistos, ...novo }, acaso: sorteio(Date.now()) }));
    motivos = [];
  }
  untrack(() => { if (!pares) nova(); });
  onMount(() => parar);

  function respondeu(x: RespostaTela) {
    const v = vez;
    if (!v) return;
    r = responder(r, x.ok);
    if (!v.volta) {
      const antes = novo[v.item.id] ?? vistos[v.item.id] ?? { n: 0, certas: 0, em: 0 };
      novo[v.item.id] = { n: antes.n + 1, certas: antes.certas + (x.ok ? 1 : 0), em: Date.now() };
      if (x.detalhe?.motivo === false) motivos = [...motivos, String(x.detalhe.qualMotivo)];
    }
    void aoResponder({ item: v.item.id, ...x, detalhe: { ...x.detalhe, motor: v.item.motor, ...(v.volta ? { volta: true } : {}) } });
  }
  function seguir() {
    parar(); semSom.limpar();
    r = avancar(r);
    if (!vezDe(r)) { if (aoTerminar) aoTerminar({ certas: r.feitas.filter((f) => f.ok).length, total: r.total }); return; }
    // a pergunta nova recebe o foco: o leitor de tela a lê, e o Tab parte dela
    void tick().then(() => document.querySelector<HTMLElement>(".v-ex .px-frente")?.focus({ preventScroll: true }));
  }
  async function ouvir(chave: string | undefined, texto: string, sozinho = false) {
    const ok = await ouvirFala(chave, texto, 1, ap.l).catch(() => false);
    // tocou sem ninguém pedir: se não há som, o exercício segue sem aviso
    if (!ok && sozinho) semSom.limpar();
  }
  const comum = $derived({ ap, rotulo, verPt: extra.verPt, ouvir, aoResponder: respondeu, seguir });
  /** quantas frases cabem no fim sem empurrar os botões para fora */
  const RELER = innerHeight < 620 ? 1 : 3;
  const maisErrou = $derived.by(() => { const c = new Map<string, number>(); for (const m of motivos) c.set(m, (c.get(m) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]; });
</script>

{#if pares}
  <ParesSom {ap} {p} {so} {aoResponder} {onvoltar} {aoTerminar} />
{:else}
  <Exercicio titulo={p.titulo} {onvoltar} progresso={progresso(r)} dica="O que você errar volta depois de três perguntas, e só a primeira resposta conta. No teclado, os números escolhem, Espaço ouve e Enter continua.">
    {#if vez}
      {@const x = vez.item}
      {@const como = extra.comoPor?.[x.motor] ?? p.como}
      {#key r.i}
        {#if x.motor === "escolha"}<Escolha {...comum} {x} {como} />
        {:else if x.motor === "duplo"}<Duplo {...comum} {x} {como} />
        {:else if x.motor === "tocar"}<Tocar {...comum} {x} {como} />
        {:else}<Montar {...comum} {x} {como} />{/if}
      {/key}
    {:else if !r.total}
      <p class="v-explica">Este exercício precisa de uma versão mais nova do Ritfer.</p>
      <button class="v-grande" onclick={onvoltar}>Voltar</button>
    {:else if !aoTerminar}
      <Fim numero="{certas} de {r.total}" titulo={certas === r.total ? "Tudo certo nesta rodada" : certas === 1 ? "certa de primeira" : "certas de primeira"} feitas={r.feitas.map((f) => f.ok)}>
        <i class="px-fim" hidden></i>
        {#if maisErrou && maisErrou[1] > 1}<p>O motivo que mais escapou: {maisErrou[0]}.</p>{/if}
        {#if erradas.length}
          <ul class="px-rever" aria-label="Para ler de novo">{#each erradas.slice(0, RELER) as x (x.id)}<li><span class:px-ja={ap.l === "ja"}><TextoLingua a={ap} t={fraseDe(x)} /></span><small>{x.pt}</small></li>{/each}</ul>
          {#if erradas.length > RELER}<p>E mais {erradas.length - RELER}, que {erradas.length === RELER + 1 ? "volta" : "voltam"} nas próximas rodadas.</p>{/if}
        {/if}
        {#snippet acoes()}
          <button class="v-grande" onclick={nova}>Outra rodada</button>
          <button class="v-quieto" onclick={onvoltar}>Voltar</button>
        {/snippet}
      </Fim>
    {/if}
  </Exercicio>
{/if}

<style>
  /* O que as cinco telas têm em comum. O cartão e o pé são da casa (Mesa.svelte); aqui só o que é destas telas. */
  :global(.px-como) { margin: 0; font-size: 17px; line-height: 1.3; font-weight: 660; font-stretch: 103%; text-wrap: balance; }
  :global(.px-frente) { display: grid; gap: 16px; justify-items: start; outline: none; --px-grifo: var(--dobra); }
  :global(.px-frente > :is(.mesa-frase, .partes)) { width: 100%; }
  :global(.px) { display: grid; gap: 12px; }
  :global(.px-porque) { margin: 0; font-size: 17px; line-height: 1.42; font-weight: 560; text-wrap: pretty; }
  :global(.v-ex .cartao .px-palavra) { font-size: clamp(38px, 12vw, 60px); line-height: 1.12; font-weight: 760; font-stretch: 110%; letter-spacing: -0.03em; }
  :global(.v-ex .cartao .px-palavra.media) { font-size: 28px; line-height: 1.3; }
  /* a leitura do japonês precisa do vão de cima */
  :global(.px-ja), :global(.v-ex .cartao .v-frase.px-ja) { line-height: 1.9; letter-spacing: 0; }
  :global(.px-ouve) { min-height: 46px; margin-left: -2px; padding: 0 16px 0 12px; display: inline-flex; align-items: center; gap: 8px; border: 0; border-radius: 13px; background: var(--superficie-2); color: var(--tinta); font: inherit; font-size: 16px; font-weight: 680; cursor: pointer; }
  @media (hover: hover) { :global(.px-ouve:hover) { background: color-mix(in srgb, var(--tinta) 24%, var(--frente)); } }
  :global(.px .px-ja) { padding-top: 0.2em; }
  /* ouvir de novo e seguir adiante, lado a lado no polegar */
  :global(.mesa .pe:has(> .extra .px-som)) { grid-template-columns: auto minmax(0, 1fr); }
  .px-rever { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 4px; }
  .px-rever li { padding: 11px 16px; display: grid; gap: 1px; border-radius: 6px; background: var(--verso); color: var(--verso-texto); font-size: 17px; line-height: 1.35; font-weight: 640; box-shadow: 0 0 0 1px var(--linha); }
  .px-rever small { font-size: 14.5px; font-weight: 500; color: var(--verso-sec); }
  .px-rever li:first-child { border-top-left-radius: 16px; border-top-right-radius: 16px; }
  .px-rever li:last-child { border-bottom-left-radius: 16px; border-bottom-right-radius: 16px; }
  /* janela baixa: as oito peças numa fileira só, e o cartão cede ao pé */
  @media (max-height: 50em) {
    :global(.v-ex .fim:has(.px-fim) .retas) { grid-template-columns: repeat(8, minmax(0, 32px)); gap: 8px; margin-bottom: 24px; }
    :global(.v-ex .fim:has(.px-fim) .retas i) { border-width: 2px; }
  }
  @media (min-width: 45em) and (max-height: 50em) { :global(.v-ex .mesa:has(.px-frente) .cartao) { min-height: clamp(220px, 100dvh - 446px, 340px); } }
  @media (max-height: 43.75em) {
    :global(.mesa:has(.px-frente)) { gap: 10px; }
    :global(.mesa .frente:has(.px-frente)) { padding-block: 18px; }
    :global(.mesa .verso:has(.px)) { padding-block: 16px; gap: 11px; }
    :global(.px) { gap: 10px; }
    :global(.px-porque) { font-size: 16px; }
  }
  /* celular pequeno: tudo cabe sem rolar */
  @media (max-height: 38.75em), (max-width: 22.5em) {
    :global(.mesa .frente:has(.px-frente)) { padding: 14px 12px 14px 18px; }
    :global(.mesa .verso:has(.px)) { padding: 14px 26px 14px 38px; gap: 8px; }
    :global(.mesa .verso:has(.px) .titulo) { font-size: 16px; }
    :global(.px-frente) { gap: 10px; }
    :global(.px) { gap: 8px; }
    :global(.v-ex .cartao .px-frase), :global(.v-ex .cartao .px-frente .v-frase) { font-size: 21px; }
    :global(.v-ex .cartao .px .v-traducao), :global(.px-porque) { font-size: 15px; line-height: 1.36; }
    :global(.px-como) { font-size: 16px; }
    :global(.px .px-ja) { padding-top: 0; line-height: 1.75; }
    /* o que a pessoa montou fica; as outras respostas aceitas só aparecem onde há altura */
    :global(.px .v-credito ~ .v-credito) { display: none; }
  }
</style>
