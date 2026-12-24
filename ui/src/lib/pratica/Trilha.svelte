<!--
  A Trilha: as capacidades da língua em ordem ("pedir comida e bebida", "contar o meu dia"…), por nível. A de agora
  é um cartão com a lição pronta; tocar em outra põe o cartão no lugar dela, e nada fica trancado. No computador, os
  exercícios e o texto da capacidade escolhida ficam ao lado. A peça de cada uma só enche com prova: 80% de acerto
  nas últimas tentativas de cada exercício.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Dica from "../Dica.svelte";
  import { appConhece, cobertura, conhecimento, type Conhecimento } from "../idioma/conhecidas";
  import { lingua } from "../lingua/atual.svelte";
  import { textos } from "../lingua/conteudo";
  import NaLingua from "../lingua/NaLingua.svelte";
  import { teclado } from "../lingua/exercicios/tela";
  import { registrarMarco } from "../marcos";
  import { capacidades, NIVEIS, NOME_NIVEL, type Capacidade, type Nivel, type Passo } from "./conteudo";
  import { feito, PONTOS, type EstadoPasso } from "./dominio";
  import { corridoDe } from "./leitura";
  import type { Bloco } from "./licao";
  import { licaoDeAgora, passadoDe, type LicaoDeAgora } from "./licaoDeAgora";
  import { destinoDoPasso, nomeDoPasso, nomesDosPassos, passoNaLingua, TIPO } from "./passos";

  let { onabrir }: { onabrir: (ex: string, arg?: string) => void } = $props();
  type Texto = Awaited<ReturnType<typeof textos>>[number];
  let caps = $state.raw<Capacidade[]>([]), estados = $state.raw<Map<string, EstadoPasso[]>>(new Map()), nomes = $state.raw<Map<string, string>>(new Map());
  let lista = $state.raw<Texto[]>([]), saber = $state.raw<Conhecimento | null>(null), agora = $state.raw<LicaoDeAgora | null>(null);
  let aberta = $state<string | null>(null), abertos = $state<Partial<Record<Nivel, boolean>>>({}), erro = $state(""), mudou = $state(false), escolhendo = $state(false);
  const larga = matchMedia("(min-width: 68.75em)");
  let aoLado = $state(larga.matches);

  const CHAVE = "ritfer:trilha-onde";
  function guardada(): { aberta: string; altura: number; escolhendo?: boolean } | null { try { return JSON.parse(sessionStorage.getItem(CHAVE) ?? "null"); } catch { return null; } }
  onMount(() => {
    const troca = () => (aoLado = larga.matches);
    larga.addEventListener("change", troca);
    void abrir();
    return () => larga.removeEventListener("change", troca);
  });
  async function abrir() {
    try {
      const cs = await capacidades(), [ns, h, tx] = await Promise.all([nomesDosPassos(), passadoDe(cs), textos(lingua.id)]);
      const l = await licaoDeAgora(h), g = guardada();
      nomes = ns; estados = h.estados; lista = tx; agora = l;
      // marco real: a primeira vez que cada capacidade aparece com todos os exercícios feitos
      for (const c of cs) if (firme(c)) registrarMarco(`capacidade:${c.id}`, `Capacidade concluída: ${c.titulo}`);
      const qual = cs.find((c) => c.id === g?.aberta) ?? l?.capacidade ?? cs[0];
      aberta = qual?.id ?? null; abertos = qual ? { [qual.nivel]: true } : {};
      caps = cs; escolhendo = !!g?.escolhendo;
      await tick();
      // de volta de um exercício, a mesma altura; senão, o cartão da lição à vista
      if (g) { sessionStorage.removeItem(CHAVE); scrollTo(0, g.altura); }
      else { const e = document.querySelector(".licao"), b = e?.getBoundingClientRect(); if (b && b.bottom > innerHeight - 70) e!.scrollIntoView({ block: "center" }); }
      saber = await conhecimento().catch(() => null);
    } catch (e) { erro = (e as Error).message; }
  }
  const de = (c: Capacidade) => estados.get(c.id) ?? [];
  const firme = (c: Capacidade) => c.passos.length > 0 && c.passos.every((_, k) => feito(de(c)[k]));
  const comecou = (c: Capacidade) => de(c).some((e) => e && e !== "nao-iniciado");
  const niveis = $derived(NIVEIS.map((n) => ({ n, caps: caps.filter((c) => c.nivel === n) })).filter((x) => x.caps.length));
  const escolhida = $derived(caps.find((c) => c.id === aberta) ?? null);

  const guardar = () => { try { sessionStorage.setItem(CHAVE, JSON.stringify({ aberta, altura: scrollY, escolhendo })); } catch { /* volta ao topo */ } };
  function comecar(c: Capacidade) { guardar(); onabrir("pronta", c.id); }
  function abrirPasso(p: Passo, c: Capacidade) { guardar(); onabrir(...destinoDoPasso(p, c)); }
  /** O cartão muda de lugar, mas a linha tocada não sai de debaixo do dedo. */
  async function escolher(c: Capacidade, linha: HTMLElement) {
    const antes = linha.getBoundingClientRect().top;
    mudou = true; aberta = c.id; escolhendo = false;
    await tick();
    const e = document.querySelector<HTMLElement>(".licao");
    if (!e) return;
    scrollBy(0, e.getBoundingClientRect().top - antes);
    const b = e.getBoundingClientRect(), pe = innerHeight - (aoLado ? 24 : 96);
    if (b.bottom > pe) scrollBy({ top: Math.min(b.bottom - pe, b.top - 70), behavior: "smooth" });
    e.querySelector<HTMLElement>(".v-ir")?.focus({ preventScroll: true });
  }
  /** as setas andam pelas capacidades à vista */
  function andar(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const l = [...document.querySelectorAll<HTMLElement>(".caminho .nivel, .caminho .linha, .caminho .v-ir")], i = l.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault(); l[Math.min(l.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))].focus();
  }

  // no japonês, enquanto houver letra nova, a lição começa por elas
  const PARTES: { nome: string; blocos: Bloco[] }[] = $derived([...(agora?.letras ? [{ nome: "Letras", blocos: ["aquecer", "letras"] as Bloco[] }, { nome: "Ouvir", blocos: ["ouvir"] as Bloco[] }] : [{ nome: "Ouvir", blocos: ["aquecer", "ouvir"] as Bloco[] }]), { nome: "Montar", blocos: ["montar"] }, { nome: "Completar", blocos: ["notar"] }, { nome: "Falar", blocos: ["falar", "fechar"] }]);
  /** a lição que ficou pela metade hoje, se for a desta capacidade */
  const meia = $derived(agora?.passo && agora.capacidade.id === aberta ? agora : null);
  const parteDeAgora = $derived(meia ? PARTES.findIndex((p) => p.blocos.includes(meia.bloco!)) : -1);
  const tempo = $derived(`Cerca de ${agora?.minutos ?? 5} min`);
  const rotulo = (p: Passo) => nomeDoPasso(p, nomes);
  const ESTADO: Record<EstadoPasso, string> = { dominado: "dominado", proficiente: "firme", familiar: "quase lá", tentou: "começado", "nao-iniciado": "" };
  const cheio = (e: EstadoPasso | undefined) => (e === "tentou" ? 25 : PONTOS[e ?? "nao-iniciado"]);
  /** o texto da capacidade: o primeiro que ainda não foi lido */
  const paraLer = $derived.by(() => {
    if (!escolhida) return null;
    const l = escolhida.passos.map((p, k) => ({ p, e: de(escolhida)[k] })).filter((x) => x.p.tipo === "texto"), x = l.find((y) => !feito(y.e)) ?? l[0];
    const t = x && lista.find((y) => x.p.tipo === "texto" && y.id === x.p.id);
    if (!t) return null;
    const corrido = corridoDe(t).replace(/\s+/g, " "), trecho = corrido.length <= 130 ? corrido : `${corrido.slice(0, 130).replace(/[\s,;:]+\S*$/, "")}…`;
    return { p: x.p, t, trecho, pct: saber && appConhece(saber) ? Math.round(cobertura(corrido, saber).pct) : null };
  });
  const exercicios = $derived(escolhida ? escolhida.passos.map((p, k) => ({ p, e: de(escolhida)[k] })).filter((x) => !(aoLado && x.p === paraLer?.p)) : []);
</script>

<svelte:window onkeydown={(e) => teclado(e, { enter: escolhida && !document.querySelector("dialog[open]") ? () => comecar(escolhida!) : undefined })} />

{#snippet avulsos(c: Capacidade)}
  <ul class="passos">
    {#each exercicios as x, k (k)}
      <li><button onclick={() => abrirPasso(x.p, c)}>
        <i class="gota" class:toda={x.e === "dominado"} style:--p="{cheio(x.e)}%" aria-hidden="true"></i>
        <span><b lang={passoNaLingua(x.p) ? lingua.id : undefined}>{#if passoNaLingua(x.p)}<NaLingua t={rotulo(x.p)} />{:else}{rotulo(x.p)}{/if}</b><small>{TIPO[x.p.tipo]}{x.e && ESTADO[x.e] ? `, ${ESTADO[x.e]}` : ""}</small></span>
      </button></li>
    {/each}
  </ul>
{/snippet}
{#snippet comoConta()}<Dica rotulo="Quando um exercício fica firme" texto="A peça enche com as suas últimas tentativas: um pouco quando você tentou, metade de 60% a 79% de acerto, quase toda com 80% ou mais e inteira quando isso se repete em outro dia. A capacidade fica firme quando todos os exercícios dela ficam." />{/snippet}

<div class="v-pagina trilha" aria-busy={!niveis.length && !erro}>
  <h2 class="so-leitor">Trilha</h2>
  {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
  <div class="lados">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="caminho" onkeydown={andar}>
      {#each niveis as { n, caps: doNivel } (n)}
        {@const firmes = doNivel.filter(firme).length}
        <section>
          <h3><button class="nivel" aria-expanded={!!abertos[n]} onclick={() => (abertos = { ...abertos, [n]: !abertos[n] })}>
            <b>{n}</b><span>{NOME_NIVEL[n]}</span><span class="so-leitor">, {firmes} de {doNivel.length} capacidades firmes</span>
            <i class="fita" aria-hidden="true">{#each doNivel as c (c.id)}<i class="peca" class:cheia={firme(c)} class:meio={!firme(c) && comecou(c)}></i>{/each}</i>
          </button></h3>
          {#if abertos[n]}
            <ol>
              {#each doNivel as c, k (c.id)}
                <li>
                  {#if c.id === aberta}
                    <article class="licao" class:pousa={mudou} aria-labelledby="licao-{c.id}">
                      <h4 id="licao-{c.id}">{c.titulo}</h4>
                      <p>{meia ? `Você parou no ${meia.passo} de ${meia.total}` : firme(c) ? `Já está firme. ${tempo}` : tempo}</p>
                      <ol class="partes" aria-label="O que tem na lição">
                        {#each PARTES as p, j (p.nome)}<li><i class="peca" class:cheia={j < parteDeAgora} class:agora={j === parteDeAgora} aria-hidden="true"></i>{p.nome}</li>{/each}
                      </ol>
                      <button class="v-ir" aria-describedby="licao-{c.id}" onclick={() => comecar(c)}>{meia ? "Continuar a lição" : "Começar a lição"} <kbd>Enter</kbd></button>
                    </article>
                    {#if !aoLado}
                      <details class="escolher" bind:open={escolhendo}><summary>Escolher um exercício</summary>{@render avulsos(c)}</details>
                    {/if}
                  {:else}
                    <button class="linha" class:firme={firme(c)} onclick={(e) => void escolher(c, e.currentTarget)}>
                      <i class="peca" class:cheia={firme(c)} class:meio={!firme(c) && comecou(c)} style:--g="{[9, -7, 12, -10, 6][k % 5]}deg" aria-hidden="true"></i><span>{c.titulo}</span>{#if firme(c)}<span class="so-leitor">, firme</span>{:else if comecou(c)}<span class="so-leitor">, começada</span>{/if}
                    </button>
                  {/if}
                </li>
              {/each}
            </ol>
          {/if}
        </section>
      {/each}
    </div>
    {#if aoLado && escolhida}
      <aside aria-label="Exercícios de “{escolhida.titulo}”">
        <div>
          <h3 class="com-dica">Exercícios {@render comoConta()}</h3>
          {@render avulsos(escolhida)}
        </div>
        {#if paraLer}
          <button class="texto" onclick={() => abrirPasso(paraLer!.p, escolhida!)}>
            <b lang={lingua.id}><NaLingua t={paraLer.t.titulo} /></b>
            <span lang={lingua.id}><NaLingua t={paraLer.trecho} /></span>
            <small>{paraLer.t.n.toLocaleString("pt-BR")} {lingua.id === "ja" ? "letras" : "palavras"}{paraLer.pct === null ? "" : `, você conhece ${paraLer.pct}%`}</small>
          </button>
        {/if}
      </aside>
    {/if}
  </div>
</div>

<style>
  h3, h4, ol, ul { margin: 0; padding: 0; list-style: none; }
  .nivel { width: 100%; min-height: 56px; padding: 0; display: flex; flex-wrap: wrap; align-items: baseline; align-content: center; gap: 0 8px; border: 0; background: none; color: var(--tinta); font: inherit; text-align: left; cursor: pointer; }
  .nivel b { align-self: center; font-size: 1.3125rem; font-weight: 740; font-stretch: 110%; letter-spacing: -0.015em; }
  .nivel span { align-self: center; font-size: 1rem; font-weight: 500; color: var(--grafite); }
  section + section { border-top: 1px solid var(--linha); }
  section:has(ol) { padding-bottom: 14px; }
  .fita { align-self: center; margin-left: auto; display: flex; gap: 4px; }
  .peca { border-color: var(--nevoa); }
  .fita .peca { width: 9px; height: 13px; border-radius: 2.5px; border-width: 1.5px; }
  .meio { border-color: var(--peca); }
  .cheia { background: var(--peca); border-color: var(--peca); }

  .linha { width: 100%; min-height: 50px; padding: 6px 0; display: flex; align-items: center; gap: 16px; border: 0; border-radius: 10px; background: none; color: var(--grafite); font: inherit; font-size: 1.0625rem; line-height: 1.25; font-weight: 600; text-align: left; cursor: pointer; }
  .linha .peca { width: 20px; height: 28px; border-radius: 5px; transform: rotate(var(--g)); transition: transform 180ms var(--mola, ease-out); }
  .linha.firme, .linha:has(.meio) { color: var(--tinta); }
  .linha .cheia { transform: none; }

  .licao { container-type: inline-size; position: relative; margin: 10px 0 12px; padding: 24px 50px 24px 24px; overflow: hidden; border-radius: 18px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); }
  .licao::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 26px) 0, 100% 0, 100% 100%, calc(100% - 13px) 100%); pointer-events: none; }
  .licao h4 { font-size: min(2.0625rem, 10.31vw, 13cqi); line-height: 1.06; font-weight: 750; font-stretch: 110%; letter-spacing: -0.025em; text-wrap: balance; overflow-wrap: anywhere; }
  .licao p { margin: 10px 0 0; font-size: 1rem; line-height: 1.35; color: color-mix(in srgb, var(--frente-texto) 84%, var(--frente)); }
  .partes { margin-top: 22px; display: flex; flex-wrap: wrap; gap: 8px 20px; }
  @media (max-width: 68.74em) { .partes:has(> li:nth-child(5)) { display: grid; grid-template-columns: repeat(3, max-content); gap: 12px 26px; } }
  .partes li { display: grid; gap: 9px; font-size: 0.9375rem; font-weight: 600; }
  .partes .peca { width: 20px; height: 28px; border-radius: 5px; border-color: var(--dobra); }
  .partes .cheia { background: var(--dobra); }
  .partes .agora { background: var(--ir); border-color: var(--ir); transform: rotate(12deg); }
  .v-ir { width: 100%; min-height: 56px; margin-top: 24px; padding: 0 20px; display: flex; align-items: center; justify-content: center; gap: 12px; border: 0; border-radius: 13px; background: var(--ir); color: var(--ir-texto); font: inherit; font-size: 1.125rem; font-weight: 720; cursor: pointer; }
  .v-ir:active { transform: scale(0.985); }
  .v-ir:focus-visible { outline: 3px solid var(--dobra); outline-offset: 3px; }
  .v-ir kbd { display: none; }

  .escolher { margin: 0 0 12px; }
  .escolher summary { min-height: 48px; display: flex; align-items: center; font-size: 1rem; font-weight: 660; color: var(--grafite); cursor: pointer; list-style: none; }
  .escolher summary::-webkit-details-marker { display: none; }
  .escolher summary::after { content: ""; width: 8px; height: 8px; margin: -4px 0 0 10px; border: solid currentColor; border-width: 0 2px 2px 0; transform: rotate(45deg); transition: transform 180ms; }
  .escolher[open] summary::after { margin-top: 4px; transform: rotate(225deg); }

  .passos button { width: 100%; min-height: 56px; padding: 7px 0; display: flex; align-items: center; gap: 14px; border: 0; border-radius: 10px; background: none; color: var(--tinta); font: inherit; text-align: left; cursor: pointer; }
  .passos b { display: block; font-size: 1rem; line-height: 1.28; font-weight: 620; text-wrap: pretty; }
  .passos small, .texto small { display: block; margin-top: 1px; font-size: 0.875rem; color: var(--grafite); }
  .gota { flex: none; width: 13px; height: 18px; border: 1.5px solid var(--grafite); border-radius: 3.5px; background: linear-gradient(var(--grafite), var(--grafite)) 0 100% / 100% var(--p) no-repeat; }
  .gota.toda { background: var(--peca); border-color: var(--peca); }

  @media (hover: hover) {
    .linha:hover, .nivel:hover b, .passos button:hover b { color: var(--tinta); }
    .linha:hover .peca:not(.cheia) { transform: none; border-color: var(--grafite); }
    .linha:hover, .passos button:hover { background: var(--ritmo-suave); box-shadow: -8px 0 0 var(--ritmo-suave), 8px 0 0 var(--ritmo-suave); }
    .texto:hover b { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 5px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .pousa { animation: pousa 220ms cubic-bezier(0.2, 0.8, 0.25, 1); }
    @keyframes pousa { from { transform: translateY(-6px) scale(0.985); opacity: 0.4; } }
  }
  :global(:root[data-apertada]) .licao { padding: 20px 42px 20px 18px; }
  :global(:root[data-apertada]) .licao h4 { font-size: min(1.75rem, 8.75vw); }
  :global(:root[data-apertada]) .partes { gap: 8px 13px; }
  :global(:root[data-apertada]) .partes li { font-size: 0.875rem; }
  :global(:root[data-apertada]) .fita { gap: 3px; }
  :global(:root[data-apertada]) .fita .peca { width: 7px; height: 10px; }

  /* no computador: o caminho à esquerda e, ao lado, o que a capacidade escolhida tem dentro */
  @media (min-width: 68.75em) {
    .trilha > .lados { max-width: none; display: grid; grid-template-columns: minmax(0, 1.62fr) minmax(300px, 1fr); gap: clamp(36px, 4.6vw, 76px); align-items: start; }
    .nivel { min-height: 48px; }
    .linha { min-height: 44px; padding: 4px 0; font-size: 1.03125rem; }
    .licao { padding: 28px 58px 28px 30px; }
    .licao::after { clip-path: polygon(calc(100% - 28px) 0, 100% 0, 100% 100%, calc(100% - 14px) 100%); }
    .licao h4 { font-size: min(2.5rem, 13cqi); }
    .partes { gap: 8px 20px; }
    .partes li { display: flex; align-items: center; gap: 8px; }
    .partes .peca { width: 18px; height: 25px; }
    .v-ir { width: auto; min-height: 52px; padding: 0 22px; font-size: 1.0625rem; }
    .v-ir kbd { display: inline-block; background: color-mix(in srgb, var(--ir-texto) 12%, transparent); color: inherit; }
    aside { position: sticky; top: 28px; display: grid; gap: 30px; }
    aside h3 { margin-bottom: 6px; font-size: 1.0625rem; font-weight: 700; }
    .passos button { min-height: 50px; padding: 5px 0; }
    .texto { padding: 0; display: grid; gap: 8px; border: 0; background: none; color: var(--tinta); font: inherit; text-align: left; cursor: pointer; }
    .texto b { font-size: 1.0625rem; font-weight: 700; }
    .texto span { font-size: 1.5rem; line-height: 1.36; font-weight: 480; letter-spacing: -0.01em; text-wrap: pretty; }
  }
  /* cabendo, o botão e as partes ficam na mesma linha */
  @media (min-width: 90em) {
    .licao { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; column-gap: 28px; }
    .licao h4, .licao p { grid-column: 1 / -1; }
    .licao h4 { font-size: min(2.75rem, 13cqi); }
    .partes, .partes:has(> li:nth-child(5)) { grid-row: 3; grid-column: 2; margin-top: 26px; display: grid; grid-template-columns: repeat(2, max-content); gap: 6px 22px; }
    .partes:has(> li:nth-child(5)) { grid-template-columns: repeat(3, max-content); }
    .v-ir { grid-row: 3; grid-column: 1; margin-top: 26px; }
    :global(:root[data-letra-grande]) .licao { display: block; }
    :global(:root[data-letra-grande]) .licao .partes { grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), max-content)); }
  }
  /* com folga de sobra, o texto ganha a coluna dele. Os dois mínimos são zero: o caminho enche primeiro, e o resto é do lado */
  @media (min-width: 146em) {
    .trilha > .lados { grid-template-columns: minmax(0, 860px) minmax(0, 1180px); }
    aside { grid-template-columns: minmax(320px, 1fr) minmax(0, 1.2fr); gap: 64px; align-items: start; }
    .texto span { font-size: 1.75rem; }
  }
</style>
