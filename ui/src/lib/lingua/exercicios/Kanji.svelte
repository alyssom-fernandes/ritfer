<!--
  Um kanji, sempre dentro de uma palavra: o sentido, a leitura e o lugar dele numa frase. Escrever fica no
  verso, para quem quiser.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { tick, untrack } from "svelte";
  import Mesa from "../../pratica/Mesa.svelte";
  import { somRetorno } from "../../sons";
  import { anunciar } from "../../anuncio.svelte";
  import type { ItemEscrita } from "../conteudo";
  import { LINGUAS } from "../linguas";
  import TextoLingua from "../TextoLingua.svelte";
  import Escrever from "./Escrever.svelte";
  import Frase from "./Frase.svelte";
  import Som from "./Som.svelte";
  import Tentar, { type Opcao } from "./Tentar.svelte";
  import { misturar } from "./rodada";
  import { entre, teclado, type PropsTela } from "./tela";

  let { ap, x, rotulo, nova = true, ouvir, aoResponder, seguir }: PropsTela<ItemEscrita> & { /** primeira vez: a leitura vem em cima, como apresentação; depois, só no verso */ nova?: boolean } = $props();
  type Passo = "sentido" | "leitura" | "achar" | "fim" | "escrever";
  let passo = $state<Passo>("sentido"), errada = $state<string | null>(null), tentadas = $state<number[]>([]), respondida = false, guia = $state(true);
  let quadro = $state<Escrever>(), opcoes = $state<Tentar>();
  const tag = $derived(LINGUAS[ap.l].tag), partes = $derived(x.partes ?? []);
  const sorte = (certa: string, outras: string[]): Opcao[] => misturar([{ t: certa, certa: true }, ...outras.map((t) => ({ t }))], Math.random);
  const sentidos = untrack(() => sorte(x.pt, x.sentidos ?? [])), leituras = untrack(() => sorte(x.palavra.k ?? x.som, x.leituras ?? []));

  const tocarPalavra = (sozinho = false) => ouvir(x.a, x.palavra.t, sozinho);
  const tocarFrase = (sozinho = false) => (x.f ? ouvir(x.af, x.f, sozinho) : tocarPalavra(sozinho));
  function ir(p: Passo) {
    passo = p;
    if (p !== "fim") void tick().then(() => document.querySelector<HTMLElement>(".v-ex .px-frente")?.focus({ preventScroll: true }));
  }
  function escolher(o: Opcao) {
    if (!o.certa) { errada ??= o.t; return; }
    if (passo === "sentido") return ir("leitura");
    void tocarPalavra(true); ir("achar");
  }
  function achar(n: number) {
    if (n >= partes.length || tentadas.includes(n)) return;
    if (n !== x.certa) { errada ??= partes[n].replace(/[。、？！]/g, ""); tentadas = [...tentadas, n]; somRetorno("quase"); anunciar("Não é aí. Tente outra parte"); return; }
    if (!respondida) { respondida = true; aoResponder({ ok: !errada, escolhida: errada ?? x.sinal, certa: x.sinal }); }
    ir("fim"); void tocarFrase(true);
  }
  function escrito() { if (guia) { guia = false; } else { guia = true; ir("fim"); } }
  function tecla(e: KeyboardEvent) {
    if (passo === "fim") teclado(e, { espaco: () => void tocarFrase(), enter: seguir });
    else if (passo === "escrever") teclado(e, { espaco: () => quadro?.verOrdem(), enter: () => ir("fim") });
    else if (passo === "achar") teclado(e, { numero: achar });
    else teclado(e, { numero: (n) => opcoes?.tocar(n) });
  }
  const TITULO = $derived({ sentido: "O que quer dizer?", leitura: "Como se lê?", achar: `Onde está ${entre(x.pt)}?`, escrever: guia ? `Escreva ${x.sinal} por cima` : "Agora escreva de memória", fim: "Um kanji em uma palavra" }[passo]);
</script>

<svelte:window onkeydown={tecla} />

<Mesa retorno={passo !== "fim" ? null : { estado: errada ? "quase" : "certo", titulo: errada ? `Você marcou ${entre(errada)}` : "Certo", anuncio: `${x.palavra.k ?? x.som}, ${x.pt}`, acao: seguir, rotulo }}>
  {#snippet topo()}<p class="px-como">{TITULO}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente" class:meio={passo === "escrever"} tabindex="-1">
      {#if passo === "sentido" && nova}<Frase {ap} f={x.palavra.t} classe="px-palavra" />
      {:else if passo === "sentido" || passo === "leitura"}<p class="v-frase px-palavra" lang={tag}>{x.palavra.t}</p>{#if passo === "leitura"}<p class="v-traducao">{x.pt}</p>{/if}
      {:else if passo === "achar"}
        <div class="frase" role="group" aria-label="As partes da frase">
          {#each partes as t, n (n)}{@const foi = tentadas.includes(n)}<button class:foi aria-disabled={foi} data-parte lang={tag} onclick={() => achar(n)}><kbd>{n + 1}</kbd>{t}</button>{/each}
        </div>
      {:else if passo === "escrever"}{#key guia}<Escrever bind:this={quadro} tracos={x.tracos} nome={x.sinal} {guia} aoPronto={escrito} />{/key}{/if}
    </div>
  {/snippet}
  {#snippet verso()}
    <div class="px">
      <div class="cabeca"><Frase {ap} f={x.palavra.t} classe="px-palavra kj" /><p class="v-traducao">{x.pt}</p></div>
      {#if x.f}<div class="uso"><p class="fala px-ja"><TextoLingua a={ap} t={x.f} /></p><p class="v-traducao">{x.fpt}</p></div>{/if}
      {#if x.outra}<p class="outra">Também em <span class="px-ja"><TextoLingua a={ap} t={x.outra.t} /></span>, {x.outra.pt}</p>{/if}
    </div>
  {/snippet}
  {#snippet pe()}
    {#if passo === "escrever"}<div class="dois"><button class="v-contorno" onclick={() => quadro?.verOrdem()}>Ver a ordem</button><button class="v-quieto" onclick={() => ir("fim")}>Voltar à palavra</button></div>
    {:else if passo === "sentido"}<Tentar bind:this={opcoes} o={sentidos} {ap} rotulo={TITULO} {escolher} />
    {:else if passo === "leitura"}<Tentar bind:this={opcoes} o={leituras} {ap} naLingua rotulo={TITULO} {escolher} />
    {:else if passo === "achar"}<p class="v-apoio">Toque na parte da frase.</p>{/if}
  {/snippet}
  {#snippet extra()}<Som ontocar={() => void tocarFrase()} rotulo="Ouvir a frase" /><button class="v-contorno escreva" onclick={() => { guia = true; ir("escrever"); }}>Escrever</button>{/snippet}
</Mesa>

<style>
  .meio { justify-items: center; }
  .frase { width: 100%; display: flex; flex-wrap: wrap; gap: 6px; }
  .frase button { position: relative; min-height: 60px; min-width: 52px; padding: 8px 14px; border: 0; border-radius: 13px; background: var(--superficie-2); color: var(--tinta); font: inherit; font-size: 1.5625rem; font-weight: 640; line-height: 1.2; cursor: pointer; }
  .frase button:active { transform: scale(0.98); }
  .frase .foi { background: none; box-shadow: inset 0 0 0 1px var(--linha); color: var(--grafite); }
  @media (hover: hover) { .frase button:not(.foi):hover { background: color-mix(in srgb, var(--tinta) 24%, var(--frente)); } }
  .frase kbd { margin-right: 8px; color: inherit; border-color: color-mix(in srgb, currentColor 40%, transparent); }
  @media (pointer: coarse), (max-width: 45em) { .frase kbd { display: none; } }
  .cabeca, .uso { display: grid; gap: 2px; }
  .px :global(.px-palavra.kj.kj.kj) { font-size: clamp(min(2.25rem, 11.25vw), calc(var(--alto, 100dvh) * 0.065), 3.5rem); line-height: 1.7; }
  .px-frente :global(.px-palavra.px-palavra.px-palavra.px-palavra) { font-size: clamp(min(2.5rem, 12.5vw), calc(var(--alto, 100dvh) * 0.075), 3.75rem); }
  .fala { margin: 0; font-size: 1.375rem; font-weight: 640; }
  .outra { margin: 0; font-size: 1rem; color: var(--grafite); }
  .outra span { color: var(--tinta); font-size: 1.1875rem; font-weight: 660; }
  .dois { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .dois > button { padding-inline: 8px; }
  .escreva { width: auto; min-height: 62px; }
  @media (max-height: 38.75em), (max-width: 22.5em) { .fala { font-size: 1.1875rem; } .outra { font-size: 0.9375rem; } .outra span { font-size: 1.0625rem; } .frase button { min-height: 52px; font-size: 1.3125rem; padding-inline: 11px; } }
</style>
