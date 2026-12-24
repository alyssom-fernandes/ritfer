<!--
  Ritfer: o teste rápido de vocabulário (a semente das palavras conhecidas).
  Mostra palavras de várias faixas de frequência e algumas palavras inventadas; quem
  marca palavra inventada como conhecida tem a estimativa corrigida para baixo (a ideia do
  LexTALE). O resultado vira uma marca "semente" com a faixa estimada: as N palavras mais
  frequentes passam a contar como "supostas conhecidas" (nunca como aprendidas).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import Icone from "../Icone.svelte";
  import Dica from "../Dica.svelte";
  import { onMount } from "svelte";
  import { marcar, type Conhecimento } from "./conhecidas";
  import type { IdLingua } from "../lingua/linguas";
  import { serve } from "./palavrasDoDia";
  import { dicionario, formas, frequencia } from "./pacote";
  import { PALAVRAS_DO_TESTE } from "./palavrasDoTeste";

  let { onfim }: { onfim: (k: Conhecimento | null) => void } = $props();

  const FAIXAS = [250, 500, 1000, 2000, 3000, 4500, 6500, 9000];
  // palavras inventadas com cara da língua (fora do dicionário e da lista de frequência): o controle
  const INVENTADAS: Record<IdLingua, string[]> = {
    en: ["plimber", "drossle", "quorble", "fendish", "stravel", "mungle", "brintor", "sploven"],
    es: ["plandero", "mostrecer", "cudarra", "ensolvar", "frendido", "galmoso", "pirudar", "tresquín"],
    fr: ["plimoire", "froudet", "engralir", "trossine", "mélandeur", "bourtiser", "clavonne", "splarder"],
    de: ["plimmel", "krampelung", "glonzen", "brunschel", "abtrieseln", "flotterich", "verschnolzen", "dröhmig"],
    ja: ["まろくら", "しぬべる", "かぽたい", "とめがり", "むさろき", "あばしろ", "ねこげる", "ひゃるま"],
  };
  /** as palavras de cada faixa: no inglês, uma lista escolhida; nas outras, as da frequência que servem de vocabulário */
  async function porFaixa(): Promise<Record<number, string[]>> {
    if (lingua.id === "en") return PALAVRAS_DO_TESTE;
    const [freq, d, fs] = await Promise.all([frequencia(), dicionario(), formas()]);
    const out: Record<number, string[]> = Object.fromEntries(FAIXAS.map((f) => [f, []]));
    for (const [w, posto] of freq) {
      const f = FAIXAS.find((x) => posto <= x);
      if (!f) break;
      // uma flexão de outra palavra mede a outra; palavra de uma ou duas letras não mede nada
      if (Object.hasOwn(d, w) && serve(d[w]) && !Object.hasOwn(fs, w) && (lingua.id === "ja" || w.length > 2)) out[f].push(d[w].t ?? w);
    }
    return out;
  }
  interface Item { w: string; faixa: number | null }
  let itens = $state<Item[]>([]);
  let sei = $state(new Set<string>());
  let resultado = $state<number | null>(null);
  let guardando = $state(false);
  let erro = $state("");

  /** `n` da lista, ao acaso, sem repetir */
  function sortear<T>(lista: T[], n: number): T[] {
    const l = [...lista];
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    return l.slice(0, n);
  }
  async function montar() {
    let doTeste: Record<number, string[]>;
    try { doTeste = await porFaixa(); } catch { erro = "O teste precisa das palavras da língua, que ainda não baixaram."; return; }
    resultado = null; erro = "";
    sei = new Set();
    itens = sortear([
      ...FAIXAS.flatMap((f) => sortear(doTeste[f], 5).map((w): Item => ({ w, faixa: f }))),
      ...sortear(INVENTADAS[lingua.id], 6).map((w): Item => ({ w, faixa: null })),
    ], Infinity);
  }
  onMount(() => void montar());

  function alternar(w: string) {
    const s = new Set(sei);
    s.has(w) ? s.delete(w) : s.add(w);
    sei = s;
  }
  function calcular() {
    // a maior faixa em que a pessoa conhece ao menos 4 de 5; cada inventada "conhecida" desce uma faixa
    let faixa = 0;
    for (const f of FAIXAS) {
      const daFaixa = itens.filter((x) => x.faixa === f);
      if (daFaixa.filter((x) => sei.has(x.w)).length >= Math.min(4, daFaixa.length) && daFaixa.length) faixa = f; else break;
    }
    const falsos = itens.filter((x) => x.faixa === null && sei.has(x.w)).length;
    const idx = Math.max(-1, FAIXAS.indexOf(faixa) - falsos);
    resultado = idx >= 0 ? FAIXAS[idx] : 0;
  }
  async function guardar() {
    if (resultado === null) return;
    guardando = true;
    erro = "";
    try { onfim(await marcar([{ t: "semente", faixa: resultado }])); }
    catch (e) { erro = `O resultado não foi guardado: ${(e as Error).message}. Tente de novo.`; }
    finally { guardando = false; }
  }
</script>

<div class="v-pagina semente">
  <button class="v-voltar" onclick={() => onfim(null)}><Icone nome="voltar" tamanho={20} />Ler</button>
  {#if resultado === null}
    <h1 tabindex="-1" class="com-dica">Quais você conhece? <Dica rotulo="Por que há palavras que não existem" texto="Algumas palavras da lista não existem: elas servem para calibrar o resultado. Marque só o que você sabe mesmo." /></h1>
    <p class="v-intro">Toque só nas palavras que você sabe o que significam.</p>
    <div class="v-fichas" lang={lingua.id}>
      {#each itens as it (it.w)}
        <button aria-pressed={sei.has(it.w)} onclick={() => alternar(it.w)}>{it.w}</button>
      {/each}
    </div>
    <div class="pe"><button class="v-grande" onclick={calcular} disabled={!itens.length}>{sei.size ? `Conheço ${sei.size} ${sei.size === 1 ? "palavra" : "palavras"}` : "Não conheço nenhuma"}</button></div>
  {:else}
    <!-- a resposta do teste é um verso, como em todo o app -->
    <section class="verso">
      {#if resultado}<h1 tabindex="-1"><small>Cerca de</small><span class="n">{resultado.toLocaleString("pt-BR")}</span></h1>
        <p class="diz">das palavras mais comuns do {lingua.nome} você já deve conhecer.</p>
      {:else}<h1 tabindex="-1">Você está começando</h1>
        <p class="diz">O app vai contar só o que estiver nos seus cartões.</p>{/if}
    </section>
    <p class="v-apoio">É uma estimativa, usada para ordenar frases e textos. Nada conta como aprendido por causa dela, e o “Já sei” ajusta palavra por palavra.</p>
    {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
    <div class="acoes">
      <button class="v-grande" onclick={guardar} disabled={guardando}>Usar este resultado</button>
      <button class="v-quieto" onclick={montar}>Refazer o teste</button>
    </div>
  {/if}
</div>

<style>
  .v-fichas { padding-bottom: 14px; }
  .v-fichas button { min-height: 48px; font-size: 1.0625rem; }
  .pe { position: sticky; bottom: 0; margin: 0 calc(-1 * var(--beira)); padding: 12px var(--beira) calc(12px + env(safe-area-inset-bottom)); background: var(--papel); }
  .verso { position: relative; overflow: hidden; min-height: min(340px, 44dvh); margin: 6px 0 18px; padding: 28px 28px 28px 50px; display: flex; flex-direction: column; justify-content: center; border-radius: 22px; background: var(--verso); color: var(--verso-texto); box-shadow: var(--sombra-cartao); }
  .verso::after { content: ""; position: absolute; inset: 0; background: var(--lombada); clip-path: polygon(0 0, 8px 0, 17px 100%, 0 100%); }
  .verso h1 { margin: 0 0 12px; font-size: min(2.0625rem, 10.31vw); line-height: 1.06; font-weight: 760; font-stretch: 112%; letter-spacing: -0.024em; text-wrap: balance; }
  .verso small { display: block; font-size: 1.25rem; font-weight: 640; letter-spacing: 0; }
  .semente .n { display: block; margin-bottom: 8px; font-size: clamp(min(4rem, 20vw), 20vw, 6rem); line-height: 0.95; letter-spacing: -0.04em; }
  .diz { margin: 0; font-size: 1.25rem; line-height: 1.35; font-weight: 640; text-wrap: balance; }
  .acoes { display: grid; gap: 4px; margin-top: 22px; }
</style>
