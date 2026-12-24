<!--
  Montar: a frase se faz com peças. Tocar numa peça leva ao fim da frase; tocar nela na frase devolve, e o lugar
  dela no banco fica guardado. "-lo" cola na peça de antes. Lugares marcados (casas) aparecem vazios até a peça
  chegar. Vale qualquer das respostas do item. Com `inicio`, essa peça já vem posta e não sai; com `verbo`,
  o infinitivo aparece embaixo da tradução; `destaca` são as palavras marcadas no verso.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { tick, untrack } from "svelte";
  import { flip } from "svelte/animate";
  import Mesa from "../../pratica/Mesa.svelte";
  import { compararVarias } from "../comparar";
  import { tokensDe, type ModosMontar } from "../conteudo";
  import { LINGUAS } from "../linguas";
  import TextoLingua from "../TextoLingua.svelte";
  import Frase from "./Frase.svelte";
  import Som from "./Som.svelte";
  import { erroDeMontar, juntar, pecasDaResposta, trechos, type ItemMontar } from "./rodada";
  import { semMovimento, teclado, type PropsTela } from "./tela";

  let { ap, x, como, rotulo, ouvir, aoResponder, seguir }: PropsTela<ItemMontar & ModosMontar> = $props();
  /** o começo da frase que já vem posto: ocupa o primeiro lugar e não volta ao banco */
  const presa = untrack(() => (x.inicio ? x.pecas.indexOf(x.inicio) : -1)), base = presa < 0 ? 0 : 1;
  /** as peças na frase, pelo número delas no banco */
  let frase = $state<number[]>(base ? [presa] : []), veredito = $state.raw<{ ok: boolean; r: string } | null>(null);
  let banco = $state<HTMLElement>(), linha = $state<HTMLElement>(), conferir = $state<HTMLButtonElement>();

  const tag = $derived(LINGUAS[ap.l].tag), partida = $derived(x.f ? trechos(x.f) : null);
  const montada = $derived(juntar(ap.l, frase.map((n) => x.pecas[n])));
  const casas = $derived((x.casas ?? []).map((c) => (c < 0 ? pecasDaResposta(x.pecas, x.r[0]) + c : c)));
  /** os lugares ainda vazios que aparecem: até a última casa marcada */
  const vazios = $derived(Array.from({ length: Math.max(0, Math.max(-1, ...casas) + 1 - frase.length) }, (_, k) => k + frase.length));
  /** O molde guarda o lugar da frase. Na tela baixa ele conta só as peças da resposta, e não as que sobram: as mais estreitas saem. */
  const sobram = $derived(new Set(x.pecas.map((p, n) => [n, p.length]).sort((a, b) => a[1] - b[1]).slice(0, Math.max(0, x.pecas.length - Math.max(...x.r.map((r) => pecasDaResposta(x.pecas, r))))).map(([n]) => n)));
  // no verso, fica marcado o que a frase de partida não tinha
  const novas = $derived.by((): [number, number][] => {
    if (!veredito) return [];
    if (x.destaca) {
      const lugar = new Map<string, [number, number]>();
      let q = 0;
      for (const k of tokensDe(ap, veredito.r)) { if (k.palavra) lugar.set(k.t.toLowerCase(), [q, q + k.t.length]); q += k.t.length; }
      return x.destaca.flatMap((d) => { const l = lugar.get(d.toLowerCase()); return l ? [l] : []; });
    }
    if (!partida) return [];
    // a palavra do trecho trocado não conta: em "la película" → "La quiero ver", o la é outro
    let fica = "", de = 0;
    for (const [a, b] of partida.marcas) { fica += partida.t.slice(de, a); de = b; }
    const antes = new Set(tokensDe(ap, fica + partida.t.slice(de)).map((k) => k.t.toLowerCase())), l: [number, number][] = [];
    let p = 0;
    for (const k of tokensDe(ap, veredito.r)) { if (k.palavra && !antes.has(k.t.toLowerCase())) l.push([p, p + k.t.length]); p += k.t.length; }
    return l;
  });
  const letras = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
  /** as letras estão certas e na ordem: o que sobrou foi o espaço ("an komme") */
  const partido = $derived(!!veredito && !veredito.ok && x.r.some((r) => letras(r) === letras(montada)));
  const palavras = (s: string) => s.split(/\s+/).map(letras).sort().join(" ");
  /** e o contrário: "aufstehe" numa peça só, onde são duas palavras */
  const colado = $derived(!!x.verbo && !!veredito && !veredito.ok && motivo() === "ordem" && !x.r.some((r) => palavras(r) === palavras(montada)));
  function motivo() { return erroDeMontar(ap.l, frase.map((n) => x.pecas[n]), x.r); }
  const outras = $derived(veredito ? x.r.filter((r) => r !== veredito!.r) : []);
  const tocar = (sozinho = false) => void ouvir(x.ar?.[Math.max(0, x.r.indexOf(veredito?.r ?? x.r[0]))] ?? (veredito && veredito.r !== x.r[0] ? undefined : x.a), veredito?.r ?? x.r[0], sozinho);

  /** A peça vai do lugar onde estava até o novo. */
  function voa(de: DOMRect | undefined, para: Element | null | undefined) {
    if (!de || !para || semMovimento()) return;
    const b = para.getBoundingClientRect();
    para.animate([{ transform: `translate(${de.left - b.left}px, ${de.top - b.top}px)` }, { transform: "none" }], { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }
  const noBanco = (n: number) => banco?.querySelector<HTMLElement>(`[data-n="${n}"]`);
  const naFrase = (n: number) => linha?.querySelector<HTMLElement>(`[data-n="${n}"]`);
  /** Na tela baixa a frase tem duas linhas e rola por dentro: a peça nova fica à vista, e a página não se mexe. */
  function mostra(p: HTMLElement | null | undefined) {
    if (!p || !linha || linha.scrollHeight <= linha.clientHeight) return;
    const a = linha.getBoundingClientRect(), b = p.getBoundingClientRect();
    if (b.bottom > a.bottom - 8) linha.scrollTop += b.bottom - a.bottom + 10;
    else if (b.top < a.top + 4) linha.scrollTop -= a.top + 4 - b.top;
  }
  async function por(n: number, teclou = false) {
    if (veredito || n >= x.pecas.length || frase.includes(n)) return;
    const de = noBanco(n)?.getBoundingClientRect();
    frase = [...frase, n];
    await tick();
    mostra(naFrase(n));
    voa(de, naFrase(n));
    // quem anda com Tab segue para a próxima peça livre, e não volta ao começo da página
    if (teclou) (banco?.querySelector<HTMLElement>("button:not(:disabled)") ?? conferir)?.focus();
  }
  async function tirar(k: number, teclou = false) {
    const n = frase[k];
    if (veredito || n === undefined || k < base) return;
    const de = naFrase(n)?.getBoundingClientRect();
    frase = frase.filter((_, q) => q !== k);
    await tick();
    voa(de, noBanco(n));
    if (teclou) noBanco(n)?.focus();
  }
  function responder() {
    if (veredito || frase.length <= base) return;
    const pecas = frase.map((n) => x.pecas[n]), c = compararVarias(ap.l, x.r, montada, { cortes: ap.cortes, leituraDe: ap.leituraDe });
    veredito = { ok: c.certo, r: c.certo ? c.resposta : x.r[0] };
    aoResponder({ ok: c.certo, escolhida: montada, certa: veredito.r, ...(c.certo ? {} : { detalhe: { erro: erroDeMontar(ap.l, pecas, x.r) } }) });
    tocar(true);
  }
  const titulo = $derived(!veredito ? "" : veredito.ok ? "Certo" : partido ? "Aqui é uma palavra só" : colado ? "Aqui o verbo se separa" : motivo() === "ordem" ? "A ordem é outra" : "Quase: compare as peças");
  function tecla(e: KeyboardEvent) {
    if (veredito) teclado(e, { espaco: () => tocar(), enter: seguir });
    else teclado(e, { numero: (n) => void por(n), enter: frase.length > base ? responder : undefined, apagar: () => void tirar(frase.length - 1) });
  }
</script>

<svelte:window onkeydown={tecla} />

<Mesa retorno={veredito ? { estado: veredito.ok ? "certo" : "quase", titulo, anuncio: `${veredito.ok ? "" : `A frase é ${veredito.r} `}${x.e}`, acao: seguir, rotulo } : null}>
  {#snippet topo()}<p class="px-como">{como}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente px-monta" tabindex="-1">
      {#if partida}<Frase {ap} f={partida.t} marcas={partida.marcas} />{:else}<p class="v-frase">{x.pt}</p>{/if}
      {#if x.verbo}<p class="verbo" lang={tag}><span class="so-leitor" lang="pt-BR">Verbo: </span>{x.verbo}</p>{/if}
      <div class="mesa-frase" class:px-ja={ap.l === "ja"} role="group" aria-label="A sua frase" bind:this={linha} lang={tag}>
        <!-- o molde reserva a altura de todas as peças: nada desce quando a segunda linha começa -->
        <div class="molde" aria-hidden="true">{#each x.pecas as p, n (n)}<i class="v-palavra" class:sobra={sobram.has(n)}>{p}</i>{/each}</div>
        <div class="linha">
          {#if base}<span class="inicio"><TextoLingua a={ap} t={x.pecas[presa]} de={x.r[0]} /></span>{/if}
          {#each frase.slice(base) as n, i (n)}
            {@const k = i + base}
            <button class="v-palavra" class:cola={k > 0 && (x.pecas[n].startsWith("-") || x.pecas[frase[k - 1]].endsWith("-"))} class:casa={casas.includes(k)} data-n={n} animate:flip={{ duration: semMovimento() ? 0 : 180 }}
              onclick={(e) => void tirar(k, e.detail === 0)} aria-label="Tirar {x.pecas[n]}"><TextoLingua a={ap} t={x.pecas[n].replace(/^-|-$/g, "")} de={x.r[0]} /></button>
          {/each}
          {#each vazios as k (k)}<i class="lugar" class:casa={casas.includes(k)} animate:flip={{ duration: semMovimento() ? 0 : 180 }}></i>{/each}
        </div>
      </div>
    </div>
  {/snippet}
  {#snippet verso()}
    {#if veredito}
      <div class="px">
        <Frase {ap} f={veredito.r} marcas={novas} />
        <p class="v-traducao">{x.pt}</p>
        {#if x.e}<p class="px-porque">{x.e}</p>{/if}
        {#if !veredito.ok}<p class="v-credito">Você montou: <span lang={tag}>{montada}</span></p>{/if}
        {#if outras.length}<p class="v-credito">Também vale: {#each outras.slice(0, 2) as r, k (r)}{k ? " ou " : ""}<TextoLingua a={ap} t={r} />{/each}</p>{/if}
      </div>
    {/if}
  {/snippet}
  {#snippet pe()}
    <div class="v-palavras banco" class:px-ja={ap.l === "ja"} role="group" aria-label="Peças" lang={tag} bind:this={banco}>
      {#each x.pecas as p, n (n)}{#if n !== presa}<button class="v-palavra" data-n={n} disabled={frase.includes(n)} onclick={(e) => void por(n, e.detail === 0)}><TextoLingua a={ap} t={p} de={x.r[0]} />{#if n < 9}<kbd>{n + 1}</kbd>{/if}</button>{/if}{/each}
    </div>
    <button class="v-grande" bind:this={conferir} disabled={frase.length <= base} onclick={responder}>Conferir <kbd>Enter</kbd></button>
  {/snippet}
  {#snippet extra()}<Som ontocar={() => tocar()} rotulo="Ouvir a frase" />{/snippet}
</Mesa>

<style>
  .mesa-frase { display: grid; padding-bottom: 12px; border-bottom: 1.5px solid var(--campo); }
  .mesa-frase > * { grid-area: 1 / 1; min-width: 0; display: flex; flex-wrap: wrap; gap: 8px; align-content: flex-start; }
  .molde { visibility: hidden; }
  .molde i { font-style: normal; display: inline-flex; align-items: center; }
  .linha .v-palavra { background: var(--marca); color: var(--marca-tinta); }
  .inicio { min-height: 48px; display: inline-flex; align-items: center; font-size: 1.1875rem; font-weight: 640; }
  .verbo { margin: -6px 0 0; padding: 4px 11px; border-radius: 9px; background: var(--superficie-2); font-size: 1.125rem; line-height: 1.3; font-weight: 700; }
  /* o pronome colado: encosta na peça de antes, como na escrita */
  .linha .cola { margin-left: -8px; padding-left: 2px; border-top-left-radius: 0; border-bottom-left-radius: 0; }
  .linha :global(.v-palavra:has(+ .cola)) { padding-right: 1px; border-top-right-radius: 0; border-bottom-right-radius: 0; }
  .lugar { width: 46px; height: 48px; border-radius: 11px; background: var(--superficie-2); }
  .lugar.casa { width: 76px; background: none; border: 2px dashed var(--dobra); }
  .linha .v-palavra.casa { box-shadow: 0 0 0 2px var(--frente), 0 0 0 4px var(--dobra); }
  .banco { justify-content: center; }
  /* o lugar guardado é vazado, como tudo o que falta; cheio, chamava mais que as peças */
  .banco .v-palavra:disabled { background: none; box-shadow: inset 0 0 0 1.5px var(--linha-forte); }
  .banco .v-palavra:disabled :global(.leitura) { color: transparent; }
  /* o iPhone SE e os menores: a peça tem a altura do dedo, e não mais */
  @media (max-height: 43.75em), (max-width: 22.5em) {
    .mesa-frase .v-palavra, .banco .v-palavra { min-height: 44px; min-width: 44px; padding: 4px 11px; font-size: 1.0625rem; }
    .mesa-frase > *, .banco { gap: 6px; }
    .mesa-frase { padding-bottom: 8px; }
    .molde .sobra { display: none; }
    .linha .cola { margin-left: -6px; padding-left: 2px; }
    .lugar { height: 44px; }
    .inicio { min-height: 44px; font-size: 1.0625rem; }
    .verbo { margin-top: -4px; padding: 2px 9px; font-size: 1rem; }
  }
  /* tela baixa: a frase ocupa duas linhas de peças, no máximo, e rola por dentro; a folga de 4px é do anel da casa */
  @media (max-height: 38.75em) {
    .px-monta > .mesa-frase { box-sizing: border-box; width: calc(100% + 8px); max-height: 108px; margin: -4px -4px 0; padding: 4px 4px 8px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
    .px-monta > .mesa-frase::-webkit-scrollbar { display: none; }
    .molde { max-height: 94px; overflow: hidden; }
  }
</style>
