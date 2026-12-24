<!--
  Tocar: a palavra (ou a frase) vem em partes, e a resposta é tocar nelas: a sílaba forte, as letras mudas, onde
  as palavras se ligam. Com uma parte certa só, o toque responde; com várias, um botão confere.
  Com `vaos`, o alvo é o vão entre as partes: entre palavras, o arco da ligação; no meio de uma palavra, o corte.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Mesa from "../../pratica/Mesa.svelte";
  import Icone from "../../Icone.svelte";
  import { lingua } from "../atual.svelte";
  import type { VaosTocar } from "../conteudo";
  import { LINGUAS } from "../linguas";
  import TextoLingua from "../TextoLingua.svelte";
  import Som from "./Som.svelte";
  import { fatias, type ItemTocar } from "./rodada";
  import { entre, teclado, type PropsTela } from "./tela";

  let { ap, x, como, rotulo, ouvir, aoResponder, seguir }: PropsTela<ItemTocar & VaosTocar> = $props();
  let marcadas = $state<number[]>([]), pronto = $state(false), ouviu = false;

  const alvo = $derived(x.palavra ?? x.f ?? ""), partes = $derived(fatias(alvo, x.partes)), livres = $derived(x.livres ?? []);
  // com vãos livres, o botão confere: responder no primeiro toque entregaria quantas são
  const varias = $derived(x.certas.length > 1 || !!x.livres);
  const tag = $derived((LINGUAS[ap.l] ?? lingua.ficha).tag);
  const limpa = (n: number) => partes[n].t.replace(/[\s.,;:!?…]+$/u, "");
  const nome = (n: number) => (x.vaos ? `${limpa(n)}${partes[n + 1].espaco ? " " : "|"}${limpa(n + 1)}` : x.partes[n].trim());
  const escrito = (l: number[]) => [...l].sort((a, b) => a - b).map(nome).join(", ");
  const sobras = $derived(marcadas.filter((n) => !x.certas.includes(n) && !livres.includes(n)));
  const faltou = $derived(x.certas.filter((n) => !marcadas.includes(n)).length), sobrou = $derived(sobras.length), ok = $derived(!faltou && !sobrou);
  /** no verso, as palavras ligadas não se separam na quebra de linha; a palavra comprida quebra entre as partes */
  const cadeias = $derived.by(() => { const l: number[][] = []; for (const n of partes.keys()) { if (n && x.certas.includes(n - 1) && partes[n].espaco) l.at(-1)!.push(n); else l.push([n]); } return l; });
  const temElo = (n: number) => x.certas.includes(n) || livres.includes(n) || sobras.includes(n);
  const titulo = $derived(ok ? "Certo" : !varias ? `Você tocou em ${entre(escrito(marcadas))}` : faltou && sobrou ? "Umas sim, outras não" : faltou ? (faltou === 1 ? "Faltou uma" : `Faltaram ${faltou}`) : sobrou === 1 ? "Uma sobrou" : `${sobrou} sobraram`);
  const longa = $derived(alvo.length > 14);
  /** os vãos são cortes dentro de uma palavra, e não ligações entre duas */
  const cortes = $derived(!!x.vaos && !partes.some((p) => p.espaco));
  // a chave da palavra sozinha é `ap`; sem frase, é a do próprio item
  const tocar = (sozinho = false) => void ouvir(x.palavra && x.f ? x.ap : x.a, alvo, sozinho);

  function responder() {
    pronto = true;
    aoResponder({ ok, escolhida: escrito(marcadas), certa: escrito(x.certas), ...(ouviu ? { detalhe: { ouviu: true } } : {}) });
    tocar(true);
  }
  function parte(n: number) {
    if (pronto || n >= x.partes.length - (x.vaos ? 1 : 0)) return;
    if (varias) marcadas = marcadas.includes(n) ? marcadas.filter((k) => k !== n) : [...marcadas, n];
    else { marcadas = [n]; responder(); }
  }
  function antes() { ouviu = true; tocar(); }
  function tecla(e: KeyboardEvent) {
    if (pronto) teclado(e, { espaco: () => tocar(), enter: seguir });
    else teclado(e, { numero: parte, espaco: antes, enter: varias && marcadas.length ? responder : undefined });
  }
</script>

<svelte:window onkeydown={tecla} />

{#snippet traco(corte: boolean)}<svg class:corte viewBox={corte ? "0 0 12 36" : "0 0 32 14"} aria-hidden="true">{#each ["leve", "cheio"] as k (k)}<path class={k} pathLength="1" d={corte ? "M6 2V34" : "M3 3C9 13 23 13 29 3"} />{/each}</svg>{/snippet}
{#snippet elo(n: number)}<span class="elo" class:livre={livres.includes(n)} class:sobra={sobras.includes(n)}>{@render traco(!partes[n + 1].espaco)}</span>{/snippet}

<Mesa retorno={pronto ? { estado: ok ? "certo" : "quase", titulo, anuncio: `${ok ? "" : `A resposta é ${escrito(x.certas)}. `}${x.e}`, acao: seguir, rotulo } : null}>
  {#snippet topo()}<p class="px-como">{como}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente px-toca" tabindex="-1">
      {#if x.vaos}
        <div class="fala" role="group" aria-label={alvo} lang={tag}>
          {#each partes as p, n (n)}
            {@const depois = partes[n + 1]}
            <span class="trecho"><span class="palavra">{p.t}</span>{#if depois}<button data-parte class="vao" lang="pt-BR" aria-pressed={varias ? marcadas.includes(n) : undefined} aria-label="{depois.espaco ? 'Ligar' : 'Cortar entre'} {limpa(n)} e {limpa(n + 1)}" onclick={() => parte(n)}><i>{@render traco(!depois.espaco)}</i>{#if n < 9}<kbd aria-hidden="true">{n + 1}</kbd>{/if}</button>{/if}</span>
          {/each}
        </div>
      {:else}<div class="partes" class:longa class:soltas={partes.length > 5} role="group" aria-label={alvo} lang={tag}>
        {#each partes as p, n (n)}<button data-parte class:espaco={p.espaco} aria-pressed={varias ? marcadas.includes(n) : undefined} onclick={() => parte(n)}>{p.t}{#if n < 9}<kbd>{n + 1}</kbd>{/if}</button>{/each}
      </div>{/if}
      {#if x.palavra}<p class="v-traducao">{x.pt}</p>{/if}
      <button class="px-ouve" onclick={antes}><Icone nome="som" tamanho={22} />Ouvir</button>
    </div>
  {/snippet}
  {#snippet verso()}
    <div class="px">
      {#if x.vaos}
        <p class="v-frase dita" lang={tag}><span class="so-leitor">{alvo}</span><span aria-hidden="true">{#each cadeias as c, k (k)}{#if k && partes[c[0]].espaco && !temElo(c[0] - 1)}{" "}{:else if k}<wbr />{/if}<span class="junta">{#each c as n (n)}{partes[n].t}{#if n < partes.length - 1 && temElo(n)}{@render elo(n)}{/if}{/each}</span>{/each}</span></p>
      {:else}<p class="v-frase px-palavra" class:media={longa} lang={tag}><span class="so-leitor">{alvo}</span><span aria-hidden="true">{#each partes as p, n (n)}{#if p.espaco}{" "}{:else if n}<wbr />{/if}<span class:forte={x.certas.includes(n)}>{p.t}</span>{/each}</span></p>{/if}
      <p class="v-traducao">{x.pt}</p>
      <p class="px-porque">{x.e}</p>
      {#if x.vaos && (livres.length || sobrou)}<p class="legenda" aria-hidden="true">{#if sobrou}<span><span class="elo sobra">{@render traco(cortes)}</span>{cortes ? "não se corta" : "não se liga"}</span>{/if}{#if livres.length}<span><span class="elo livre">{@render traco(cortes)}</span>tanto faz</span>{/if}</p>{/if}
      {#if x.palavra && x.f}
        {@const f = x.f}
        <button class="exemplo" onclick={() => void ouvir(x.a, f)} aria-label="Ouvir: {f}"><Icone nome="som" tamanho={22} /><TextoLingua a={ap} t={f} /></button>
      {/if}
    </div>
  {/snippet}
  {#snippet pe()}{#if varias}<button class="v-grande" disabled={!marcadas.length} onclick={responder}>Conferir <kbd>Enter</kbd></button>{/if}{/snippet}
  {#snippet extra()}<Som ontocar={() => tocar()} rotulo={x.palavra ? "Ouvir a palavra" : "Ouvir a frase"} />{/snippet}
</Mesa>

<style>
  .partes { display: flex; flex-wrap: wrap; gap: 4px; }
  /* a palavra cortada: as partes encostam, e só as pontas são redondas, como as opções do pé */
  .partes button { flex: 1 1 auto; max-width: 128px; min-width: 44px; min-height: 88px; padding: 6px 9px; display: grid; place-content: center; justify-items: center; gap: 4px; border: 0; border-radius: 6px; background: var(--superficie-2); color: var(--tinta); font: inherit; font-size: min(2.25rem, 11.25vw); line-height: 1.1; font-weight: 720; font-stretch: 108%; letter-spacing: -0.02em; cursor: pointer; transition: transform 90ms, background var(--d-toque), color var(--d-toque); }
  /* letras soltas podem ocupar duas linhas: ficam todas do mesmo tamanho */
  .soltas button { flex-grow: 0; }
  .partes button:first-child { border-top-left-radius: 20px; border-bottom-left-radius: 20px; }
  .partes button:last-child { border-top-right-radius: 20px; border-bottom-right-radius: 20px; }
  .partes button:active { transform: scale(0.97); }
  .partes [aria-pressed="true"] { background: var(--marca); color: var(--marca-tinta); }
  .partes [aria-pressed="true"] kbd { color: inherit; border-color: currentColor; }
  .partes .espaco { margin-left: 8px; }
  .longa button { flex-grow: 0; max-width: none; min-height: 56px; font-size: 1.5rem; }
  @media (hover: hover) { .partes button:not([aria-pressed="true"]):hover { background: color-mix(in srgb, var(--tinta) 24%, var(--frente)); } }
  .partes kbd { letter-spacing: 0; font-stretch: 100%; color: inherit; border-color: color-mix(in srgb, currentColor 40%, transparent); }
  @media (pointer: coarse), (max-width: 45em) { .partes kbd { display: none; } }
  /* os vãos: a palavra é texto, e o que se toca é a peça entre duas */
  .fala { width: 100%; display: flex; flex-wrap: wrap; row-gap: 4px; font-size: min(1.875rem, 9.38vw); line-height: 1.15; font-weight: 700; font-stretch: 104%; letter-spacing: -0.02em; }
  .trecho { display: inline-flex; align-items: center; max-width: 100%; }
  .palavra { min-width: 14px; text-align: center; white-space: nowrap; }
  .vao { position: relative; flex: none; width: 44px; min-height: 52px; margin-inline: -2px; padding: 0; display: grid; place-items: center; border: 0; background: none; color: var(--tinta); font: inherit; letter-spacing: 0; cursor: pointer; }
  .vao i { width: 32px; height: 44px; padding-bottom: 9px; display: grid; place-items: end center; border-radius: 10px; background: var(--superficie-2); transition: transform 90ms, background var(--d-toque), color var(--d-toque); }
  .vao:active i { transform: scale(0.94); }
  .vao[aria-pressed="true"] i { background: var(--marca); color: var(--marca-tinta); }
  @media (hover: hover) { .vao:not([aria-pressed="true"]):hover i { background: color-mix(in srgb, var(--tinta) 24%, var(--frente)); } }
  .vao i:has(.corte) { padding-bottom: 0; place-items: center; }
  .vao kbd { position: absolute; top: 9px; min-width: 0; padding: 0; border: 0; font-size: 0.8125rem; line-height: 1; color: inherit; }
  .vao[aria-pressed="true"] kbd { color: var(--marca-tinta); }
  @media (pointer: coarse), (max-width: 45em) { .vao kbd { display: none; } }
  svg { display: block; width: 24px; height: 11px; overflow: visible; }
  svg.corte { width: 10px; height: 28px; }
  /* o arco espera, leve, e se fecha de uma palavra à outra quando a pessoa toca */
  path { fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; }
  .leve { stroke-width: 2.4; opacity: 0.62; }
  .cheio { stroke-dasharray: 1 2; stroke-dashoffset: 1.1; transition: stroke-dashoffset var(--d-retorno) var(--curva); }
  .vao[aria-pressed="true"] .cheio, .elo .cheio { stroke-dashoffset: 0; }
  .elo .leve { display: none; }
  .junta { white-space: nowrap; }
  .elo { position: relative; display: inline-block; width: 0.34em; color: var(--grifo); }
  .elo svg { position: absolute; left: 50%; bottom: -0.52em; width: 1.05em; height: 0.46em; transform: translateX(-50%); }
  .elo svg.corte { bottom: -0.2em; width: 0.4em; height: 1.1em; }
  .elo.livre { color: var(--grafite); }
  .elo.livre .cheio { stroke-width: 2.6; stroke-dasharray: 0.01 0.155; }
  .elo.sobra { color: var(--quase-texto); }
  .elo.sobra .cheio { stroke-dasharray: 0.3 0.4 0.3 1; }
  .v-frase.dita.dita { line-height: 1.5; padding-bottom: 0.15em; }
  .legenda { margin: 0; display: flex; flex-wrap: wrap; gap: 2px 18px; font-size: 0.875rem; line-height: 1.4; color: var(--grafite); }
  .legenda .elo { width: 24px; margin-right: 7px; }
  .legenda .elo svg { bottom: 0; width: 24px; height: 11px; }
  .legenda .elo:has(.corte) { width: 8px; margin-right: 6px; }
  .legenda .elo svg.corte { bottom: -4px; width: 7px; height: 20px; }
  .forte { font-weight: 850; border-bottom: 4px solid var(--grifo); }
  .px-palavra span:not(.forte, .so-leitor, [aria-hidden]) { color: var(--grafite); }
  .exemplo { width: 100%; min-height: 48px; padding: 10px 14px; display: flex; align-items: center; gap: 12px; border: 0; border-radius: 13px; background: var(--superficie); color: var(--tinta); font: inherit; font-size: 1rem; font-weight: 620; line-height: 1.35; text-align: left; cursor: pointer; }
  .exemplo :global(.icone) { flex: none; color: var(--grafite); }
  @media (hover: hover) { .exemplo:hover { background: var(--superficie-2); } }
  @media (min-width: 68.75em) { .fala { font-size: 2.5rem; row-gap: 8px; } .vao { min-height: 66px; } .vao i { height: 60px; padding-bottom: 12px; } .vao i:has(.corte) { padding-bottom: 6px; place-items: end center; } }
  @media (max-width: 25.9375em) { .fala { font-size: min(1.6875rem, 8.44vw); } .partes button { padding-inline: 6px; font-size: min(2rem, 10vw); } .longa button { font-size: 1.375rem; } }
  /* tela baixa: errando uma composta comprida, a palavra, a explicação e a frase ainda cabem com o botão */
  @media (max-height: 38.75em) and (max-width: 44.99em) { .v-frase.dita.dita { line-height: 1.34; } .exemplo { min-height: 44px; padding: 8px 12px; gap: 9px; font-size: 0.9375rem; line-height: 1.3; } }
  :global(:root[data-apertada]) .fala { font-size: 1.375rem; row-gap: 2px; }
  :global(:root[data-apertada]) .vao { min-height: 44px; margin-inline: -4px; }
  :global(:root[data-apertada]) .vao i { height: 40px; }
  :global(:root[data-apertada]) .partes button { padding-inline: 4px; font-size: min(1.6875rem, 8.44vw); min-height: 68px; }
  :global(:root[data-apertada]) .longa button { font-size: 1.25rem; min-height: 48px; }
</style>
