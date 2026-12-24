<!--
  Uma letra do japonês. Nova: conhecer (e escrever por cima), reconhecer de ouvido, reconhecer à vista,
  escrever de memória. Já vista: começa pelo ouvido. O verso põe a letra dentro de uma palavra.
  A resposta é a do reconhecimento; escrever é treino, não conta e dá para pular.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import Mesa from "../../pratica/Mesa.svelte";
  import BotaoOuvir from "../../pratica/BotaoOuvir.svelte";
  import Icone from "../../Icone.svelte";
  import type { ItemEscrita } from "../conteudo";
  import { LINGUAS } from "../linguas";
  import Escrever from "./Escrever.svelte";
  import Som from "./Som.svelte";
  import Tentar, { type Opcao } from "./Tentar.svelte";
  import { misturar } from "./rodada";
  import { pulo, somDaLetra } from "./pulo.svelte";
  import { entre, teclado, type PropsTela } from "./tela";

  let { ap, x, rotulo, nova = true, volta = false, ouvir, aoResponder, seguir }: PropsTela<ItemEscrita> & { /** primeira vez que a pessoa vê a letra */ nova?: boolean; /** a que errou e voltou: só se reconhece */ volta?: boolean } = $props();
  type Passo = "conhecer" | "ouvir" | "ver" | "memoria" | "fim";
  const alvo = $derived(x.mostra ?? x.sinal), tag = $derived(LINGUAS[ap.l].tag);
  let passo = $state<Passo>(untrack(() => (nova && !volta ? "conhecer" : deOuvidoOuVista()))), errada = $state<Opcao | null>(null), respondida = false;
  /** a pergunta trocou sozinha, sem ninguém tocar: as opções novas esperam o dedo que já estava a caminho */
  let trocou = $state(false);
  let quadro = $state<Escrever>(), opcoes = $state<Tentar>();
  const todas = untrack(() => [{ s: x.mostra ?? x.sinal, r: x.som, certa: true }, ...(x.confunde ?? []).map(([s, r]) => ({ s, r, certa: false }))]);
  const deOuvido: Opcao[] = misturar(todas, Math.random).map((y) => ({ t: y.s, nota: y.r, certa: y.certa }));
  const deVista: Opcao[] = misturar(todas, Math.random).map((y) => ({ t: y.r, nota: y.s, certa: y.certa }));
  const comLetra = $derived(passo === "memoria" || (passo === "conhecer" && !pulo.sim));
  const partida = $derived.by(() => { const i = x.palavra.t.indexOf(x.sinal); return i < 0 ? [x.palavra.t, "", ""] : [x.palavra.t.slice(0, i), x.sinal, x.palavra.t.slice(i + x.sinal.length)]; });

  const notar = async (p: Promise<boolean>) => { const ok = await p; somDaLetra.faltou = !ok; return ok; };
  const tocarLetra = (sozinho = false) => notar(ouvir(x.as, alvo, sozinho));
  const tocarPalavra = (sozinho = false) => notar(ouvir(x.a, x.palavra.t, sozinho));
  function deOuvidoOuVista(): Passo { return somDaLetra.faltou ? "ver" : "ouvir"; }
  onMount(() => void entrar(passo));
  async function entrar(p: Passo) {
    passo = p;
    if (p === "conhecer") void tocarLetra(true);
    // sem voz no aparelho não há o que reconhecer de ouvido: a letra se reconhece à vista
    else if (p === "ouvir") { if (!(await tocarLetra(true)) && passo === "ouvir") { trocou = true; void entrar("ver"); } }
    else if (p === "fim") void tocarPalavra(true);
  }
  function ir(p: Passo) {
    void entrar(p);
    if (p !== "fim") void tick().then(() => document.querySelector<HTMLElement>(".v-ex .px-frente")?.focus({ preventScroll: true }));
  }
  function escolher(o: Opcao) {
    if (!o.certa) { errada ??= o; return; }
    if (passo === "ouvir") return ir("ver");
    if (!respondida) { respondida = true; aoResponder({ ok: !errada, escolhida: errada?.t ?? x.sinal, certa: x.sinal }); }
    ir(pulo.sim || volta ? "fim" : "memoria");
  }
  function pular() { pulo.sim = true; ir(passo === "conhecer" ? deOuvidoOuVista() : "fim"); }
  function escreverAgora() { pulo.sim = false; ir("memoria"); }
  function tecla(e: KeyboardEvent) {
    if (passo === "fim") teclado(e, { espaco: () => void tocarPalavra(), enter: seguir });
    else if (comLetra) teclado(e, { espaco: () => quadro?.verOrdem(), enter: pular });
    else if (passo === "conhecer") teclado(e, { espaco: () => void tocarLetra(), enter: () => ir(deOuvidoOuVista()) });
    else teclado(e, { numero: (n) => opcoes?.tocar(n), espaco: passo === "ouvir" ? () => void tocarLetra() : undefined });
  }
  const TITULO: Record<Passo, string> = { conhecer: "Uma letra nova", ouvir: "Que letra você ouviu?", ver: "Que som é este?", memoria: "Agora escreva de memória", fim: "" };
</script>

<svelte:window onkeydown={tecla} />

<Mesa retorno={passo !== "fim" ? null : { estado: errada ? "quase" : "certo", titulo: errada ? `Você marcou ${entre(errada.t)}` : "Certo", anuncio: `${alvo}, ${x.som}. ${x.palavra.t}, ${x.pt}`, acao: seguir, rotulo }}>
  {#snippet topo()}<p class="px-como">{TITULO[passo] || "Uma letra em uma palavra"}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente meio" tabindex="-1">
      {#if passo === "conhecer"}
        <button class="px-ouve" onclick={() => void tocarLetra()} aria-label="Ouvir {alvo}, {x.som}"><Icone nome="som" tamanho={22} /><b lang={tag}>{alvo}</b> {x.som}</button>
      {/if}
      {#if comLetra}
        {#if passo === "memoria"}<p class="pedido">{x.mostra ? "a letra pequena de " : ""}<b>{x.som}</b>{#if x.dica?.startsWith("Soa igual")}<small>{x.dica}</small>{/if}</p>{/if}
        {#key passo}<Escrever bind:this={quadro} tracos={x.tracos} nome={x.sinal} guia={passo === "conhecer"} aoPronto={() => ir(passo === "conhecer" ? deOuvidoOuVista() : "fim")} />{/key}
      {:else if passo === "conhecer"}<p class="letra" class:palavra={!!x.mostra} lang={tag}>{alvo}</p>
      {:else if passo === "ouvir"}<BotaoOuvir ontocar={() => void tocarLetra()} />
      {:else}<p class="letra" class:palavra={!!x.mostra} lang={tag}>{alvo}</p>{/if}
    </div>
  {/snippet}
  {#snippet verso()}
    <div class="px">
      <div class="juntas"><p class="letra" lang={tag}>{x.sinal}</p>{#if !x.mostra}<p class="som">{x.som}</p>{/if}</div>
      <p class="exemplo" lang={tag}>{partida[0]}<b>{partida[1]}</b>{partida[2]}</p>
      <p class="v-traducao">{x.pt}</p>
      {#if x.dica}<p class="px-porque">{x.dica}</p>{/if}
    </div>
  {/snippet}
  {#snippet pe()}
    {#if comLetra}
      <div class="dois"><button class="v-contorno" onclick={() => quadro?.verOrdem()}>Ver a ordem</button><button class="v-quieto" onclick={pular}>Pular a escrita</button></div>
    {:else if passo === "conhecer"}<button class="v-grande" onclick={() => ir(deOuvidoOuVista())}>Continuar <kbd>Enter</kbd></button>
    {:else if passo !== "fim"}{#key passo}<Tentar bind:this={opcoes} o={passo === "ouvir" ? deOuvido : deVista} {ap} naLingua={passo === "ouvir"} calma={trocou && passo === "ver"} rotulo={TITULO[passo]} {escolher} />{/key}{/if}
  {/snippet}
  {#snippet extra()}<Som ontocar={() => void tocarPalavra()} rotulo="Ouvir a palavra" />{#if pulo.sim || volta}<button class="v-contorno escreva" onclick={escreverAgora}>Escrever</button>{/if}{/snippet}
</Mesa>

<style>
  .meio { justify-items: center; }
  /* no computador, o som fica ao lado do quadro */
  @media (min-width: 68.75em) { .meio:has(:global(.escrever)) { grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); align-items: center; } }
  .letra { margin: 0; font-size: clamp(min(5.5rem, 27.5vw), calc(var(--alto, 100dvh) * 0.17), 9.375rem); line-height: 1.1; font-weight: 600; }
  .letra.palavra { font-size: clamp(min(3.5rem, 17.5vw), calc(var(--alto, 100dvh) * 0.1), 5.75rem); }
  .pedido { margin: 0; font-size: 1.125rem; font-weight: 560; text-align: center; }
  .pedido b { font-size: min(1.75rem, 8.75vw); line-height: 1.1; font-weight: 760; }
  .pedido small { display: block; font-size: 0.875rem; color: var(--grafite); }
  .px-ouve b { font-size: 1.375rem; }
  .juntas { display: flex; align-items: baseline; gap: 14px; }
  .juntas .letra { font-size: clamp(min(3.5rem, 17.5vw), calc(var(--alto, 100dvh) * 0.11), 6.5rem); }
  .som { margin: 0; font-size: min(1.875rem, 9.38vw); font-weight: 720; }
  .exemplo { margin: 0; font-size: min(1.875rem, 9.38vw); line-height: 1.3; font-weight: 600; }
  .exemplo b { font-weight: 800; border-bottom: 3px solid var(--grifo); }
  .exemplo + .v-traducao { margin-top: -8px; }
  .dois { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .dois > button { padding-inline: 8px; }
  .escreva { width: auto; min-height: 62px; }
  @media (max-height: 38.75em), (max-width: 22.5em) { .som, .exemplo { font-size: 1.5625rem; } .pedido b { font-size: 1.5rem; } }
</style>
