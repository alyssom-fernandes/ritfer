<!--
  Montar: a frase se faz com peças. Tocar numa peça leva ao fim da frase; tocar nela na frase devolve, e o lugar
  dela no banco fica guardado. "-lo" cola na peça de antes. Lugares marcados (casas) aparecem vazios até a peça
  chegar. Vale qualquer das respostas do item.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { tick } from "svelte";
  import { flip } from "svelte/animate";
  import Mesa from "../../pratica/Mesa.svelte";
  import { compararVarias } from "../comparar";
  import { tokensDe } from "../conteudo";
  import { LINGUAS } from "../linguas";
  import TextoLingua from "../TextoLingua.svelte";
  import Frase from "./Frase.svelte";
  import Som from "./Som.svelte";
  import { erroDeMontar, juntar, pecasDaResposta, trechos, type ItemMontar } from "./rodada";
  import { semMovimento, teclado, type PropsTela } from "./tela";

  let { ap, x, como, rotulo, ouvir, aoResponder, seguir }: PropsTela<ItemMontar> = $props();
  /** as peças na frase, pelo número delas no banco */
  let frase = $state<number[]>([]), veredito = $state.raw<{ ok: boolean; r: string } | null>(null);
  let banco = $state<HTMLElement>(), linha = $state<HTMLElement>(), conferir = $state<HTMLButtonElement>();

  const tag = $derived(LINGUAS[ap.l].tag), partida = $derived(x.f ? trechos(x.f) : null);
  const montada = $derived(juntar(ap.l, frase.map((n) => x.pecas[n])));
  const casas = $derived((x.casas ?? []).map((c) => (c < 0 ? pecasDaResposta(x.pecas, x.r[0]) + c : c)));
  /** os lugares ainda vazios que aparecem: até a última casa marcada */
  const vazios = $derived(Array.from({ length: Math.max(0, Math.max(-1, ...casas) + 1 - frase.length) }, (_, k) => k + frase.length));
  // no verso, fica marcado o que a frase de partida não tinha
  const novas = $derived.by((): [number, number][] => {
    if (!partida || !veredito) return [];
    // a palavra do trecho trocado não conta: em "la película" → "La quiero ver", o la é outro
    let fica = "", de = 0;
    for (const [a, b] of partida.marcas) { fica += partida.t.slice(de, a); de = b; }
    const antes = new Set(tokensDe(ap, fica + partida.t.slice(de)).map((k) => k.t.toLowerCase())), l: [number, number][] = [];
    let p = 0;
    for (const k of tokensDe(ap, veredito.r)) { if (k.palavra && !antes.has(k.t.toLowerCase())) l.push([p, p + k.t.length]); p += k.t.length; }
    return l;
  });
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
  async function por(n: number, teclou = false) {
    if (veredito || n >= x.pecas.length || frase.includes(n)) return;
    const de = noBanco(n)?.getBoundingClientRect();
    frase = [...frase, n];
    await tick();
    voa(de, naFrase(n));
    // quem anda com Tab segue para a próxima peça livre, e não volta ao começo da página
    if (teclou) (banco?.querySelector<HTMLElement>("button:not(:disabled)") ?? conferir)?.focus();
  }
  async function tirar(k: number, teclou = false) {
    const n = frase[k];
    if (veredito || n === undefined) return;
    const de = naFrase(n)?.getBoundingClientRect();
    frase = frase.filter((_, q) => q !== k);
    await tick();
    voa(de, noBanco(n));
    if (teclou) noBanco(n)?.focus();
  }
  function responder() {
    if (veredito || !frase.length) return;
    const pecas = frase.map((n) => x.pecas[n]), c = compararVarias(ap.l, x.r, montada, { cortes: ap.cortes, leituraDe: ap.leituraDe });
    veredito = { ok: c.certo, r: c.certo ? c.resposta : x.r[0] };
    aoResponder({ ok: c.certo, escolhida: montada, certa: veredito.r, ...(c.certo ? {} : { detalhe: { erro: erroDeMontar(ap.l, pecas, x.r) } }) });
    tocar(true);
  }
  const titulo = $derived(!veredito ? "" : veredito.ok ? "Certo" : erroDeMontar(ap.l, frase.map((n) => x.pecas[n]), x.r) === "ordem" ? "A ordem é outra" : "Quase: compare as peças");
  function tecla(e: KeyboardEvent) {
    if (veredito) teclado(e, { espaco: () => tocar(), enter: seguir });
    else teclado(e, { numero: (n) => void por(n), enter: frase.length ? responder : undefined, apagar: () => void tirar(frase.length - 1) });
  }
</script>

<svelte:window onkeydown={tecla} />

<Mesa retorno={veredito ? { estado: veredito.ok ? "certo" : "quase", titulo, anuncio: `${veredito.ok ? "" : `A frase é ${veredito.r} `}${x.e}`, acao: seguir, rotulo } : null}>
  {#snippet topo()}<p class="px-como">{como}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente px-monta" tabindex="-1">
      {#if partida}<Frase {ap} f={partida.t} marcas={partida.marcas} />{:else}<p class="v-frase">{x.pt}</p>{/if}
      <div class="mesa-frase" class:px-ja={ap.l === "ja"} role="group" aria-label="A sua frase" bind:this={linha} lang={tag}>
        <!-- o molde reserva a altura de todas as peças: nada desce quando a segunda linha começa -->
        <div class="molde" aria-hidden="true">{#each x.pecas as p, n (n)}<i class="v-palavra">{p}</i>{/each}</div>
        <div class="linha">
          {#each frase as n, k (n)}
            <button class="v-palavra" class:cola={k > 0 && (x.pecas[n].startsWith("-") || x.pecas[frase[k - 1]].endsWith("-"))} class:casa={casas.includes(k)} data-n={n} animate:flip={{ duration: semMovimento() ? 0 : 180 }}
              onclick={(e) => void tirar(k, e.detail === 0)} aria-label="Tirar {x.pecas[n]}"><TextoLingua a={ap} t={x.pecas[n].replace(/^-|-$/g, "")} /></button>
          {/each}
          {#each vazios as k (k)}<i class="lugar" class:casa={casas.includes(k)}></i>{/each}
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
      {#each x.pecas as p, n (n)}<button class="v-palavra" data-n={n} disabled={frase.includes(n)} onclick={(e) => void por(n, e.detail === 0)}><TextoLingua a={ap} t={p} />{#if n < 9}<kbd>{n + 1}</kbd>{/if}</button>{/each}
    </div>
    <button class="v-grande" bind:this={conferir} disabled={!frase.length} onclick={responder}>Conferir <kbd>Enter</kbd></button>
  {/snippet}
  {#snippet extra()}<Som ontocar={() => tocar()} rotulo="Ouvir a frase" />{/snippet}
</Mesa>

<style>
  .mesa-frase { display: grid; padding-bottom: 12px; border-bottom: 1.5px solid var(--campo); }
  .mesa-frase > * { grid-area: 1 / 1; min-width: 0; display: flex; flex-wrap: wrap; gap: 8px; align-content: flex-start; }
  .molde { visibility: hidden; }
  .molde i { font-style: normal; display: inline-flex; align-items: center; }
  .linha .v-palavra { background: var(--marca); color: var(--marca-tinta); }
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
  @media (max-height: 38.75em), (max-width: 22.5em) {
    .mesa-frase .v-palavra, .banco .v-palavra { min-height: 44px; min-width: 44px; padding: 4px 11px; font-size: 17px; }
    .mesa-frase > *, .banco { gap: 6px; }
    .mesa-frase { padding-bottom: 8px; }
    .linha .cola { margin-left: -6px; padding-left: 2px; }
    .lugar { height: 44px; }
  }
  /* tela baixa: a peça usada sai do banco e abre lugar para a linha que cresce */
  @media (max-height: 38.75em) {
    .molde { display: none; }
    .linha { min-height: 94px; }
    .banco .v-palavra:disabled { display: none; }
  }
</style>
