<!--
  Tocar: a palavra (ou a frase) vem em partes, e a resposta é tocar nelas: a sílaba forte, as letras mudas, onde
  as palavras se ligam. Com uma parte certa só, o toque responde; com várias, um botão confere.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Mesa from "../../pratica/Mesa.svelte";
  import Icone from "../../Icone.svelte";
  import { lingua } from "../atual.svelte";
  import { LINGUAS } from "../linguas";
  import TextoLingua from "../TextoLingua.svelte";
  import Som from "./Som.svelte";
  import { fatias, type ItemTocar } from "./rodada";
  import { entre, teclado, type PropsTela } from "./tela";

  let { ap, x, como, rotulo, ouvir, aoResponder, seguir }: PropsTela<ItemTocar> = $props();
  let marcadas = $state<number[]>([]), pronto = $state(false), ouviu = false;

  const alvo = $derived(x.palavra ?? x.f ?? ""), partes = $derived(fatias(alvo, x.partes)), varias = $derived(x.certas.length > 1);
  const tag = $derived((LINGUAS[ap.l] ?? lingua.ficha).tag);
  const escrito = (l: number[]) => [...l].sort((a, b) => a - b).map((n) => x.partes[n].trim()).join(" · ");
  const ok = $derived(marcadas.length === x.certas.length && marcadas.every((n) => x.certas.includes(n)));
  const faltou = $derived(x.certas.filter((n) => !marcadas.includes(n)).length), sobrou = $derived(marcadas.filter((n) => !x.certas.includes(n)).length);
  const titulo = $derived(ok ? "Certo" : !varias ? `Você tocou em ${entre(escrito(marcadas))}` : faltou && sobrou ? "Umas sim, outras não" : faltou ? (faltou === 1 ? "Faltou uma" : `Faltaram ${faltou}`) : sobrou === 1 ? "Uma sobrou" : `${sobrou} sobraram`);
  const longa = $derived(alvo.length > 14);
  // a chave da palavra sozinha é `ap`; sem frase, é a do próprio item
  const tocar = (sozinho = false) => void ouvir(x.palavra && x.f ? x.ap : x.a, alvo, sozinho);

  function responder() {
    pronto = true;
    aoResponder({ ok, escolhida: escrito(marcadas), certa: escrito(x.certas), ...(ouviu ? { detalhe: { ouviu: true } } : {}) });
    tocar(true);
  }
  function parte(n: number) {
    if (pronto || n >= x.partes.length) return;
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

<Mesa retorno={pronto ? { estado: ok ? "certo" : "quase", titulo, anuncio: `${ok ? "" : `A resposta é ${escrito(x.certas)}. `}${x.e}`, acao: seguir, rotulo } : null}>
  {#snippet topo()}<p class="px-como">{como}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente px-toca" tabindex="-1">
      <div class="partes" class:longa class:soltas={partes.length > 5} role="group" aria-label={alvo} lang={tag}>
        {#each partes as p, n (n)}<button data-parte class:espaco={p.espaco} aria-pressed={varias ? marcadas.includes(n) : undefined} onclick={() => parte(n)}>{p.t}{#if n < 9}<kbd>{n + 1}</kbd>{/if}</button>{/each}
      </div>
      {#if x.palavra}<p class="v-traducao">{x.pt}</p>{/if}
      <button class="px-ouve" onclick={antes}><Icone nome="som" tamanho={22} />Ouvir</button>
    </div>
  {/snippet}
  {#snippet verso()}
    <div class="px">
      <p class="v-frase px-palavra" class:media={longa} lang={tag}><span class="so-leitor">{alvo}</span><span aria-hidden="true">{#each partes as p, n (n)}{p.espaco ? " " : ""}<span class:forte={x.certas.includes(n)}>{p.t}</span>{/each}</span></p>
      <p class="v-traducao">{x.pt}</p>
      <p class="px-porque">{x.e}</p>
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
  .partes button { flex: 1 1 auto; max-width: 128px; min-width: 44px; min-height: 88px; padding: 6px 9px; display: grid; place-content: center; justify-items: center; gap: 4px; border: 0; border-radius: 6px; background: var(--superficie-2); color: var(--tinta); font: inherit; font-size: 36px; line-height: 1.1; font-weight: 720; font-stretch: 108%; letter-spacing: -0.02em; cursor: pointer; transition: transform 90ms, background var(--d-toque), color var(--d-toque); }
  /* letras soltas podem ocupar duas linhas: ficam todas do mesmo tamanho */
  .soltas button { flex-grow: 0; }
  .partes button:first-child { border-top-left-radius: 20px; border-bottom-left-radius: 20px; }
  .partes button:last-child { border-top-right-radius: 20px; border-bottom-right-radius: 20px; }
  .partes button:active { transform: scale(0.97); }
  .partes [aria-pressed="true"] { background: var(--marca); color: var(--marca-tinta); }
  .partes [aria-pressed="true"] kbd { color: inherit; border-color: currentColor; }
  .partes .espaco { margin-left: 8px; }
  .longa button { flex-grow: 0; max-width: none; min-height: 56px; font-size: 24px; }
  @media (hover: hover) { .partes button:not([aria-pressed="true"]):hover { background: color-mix(in srgb, var(--tinta) 24%, var(--frente)); } }
  .partes kbd { letter-spacing: 0; font-stretch: 100%; color: inherit; border-color: color-mix(in srgb, currentColor 40%, transparent); }
  @media (pointer: coarse), (max-width: 45em) { .partes kbd { display: none; } }
  .forte { font-weight: 850; border-bottom: 4px solid var(--grifo); }
  .px-palavra span:not(.forte, .so-leitor, [aria-hidden]) { color: var(--grafite); }
  .exemplo { width: 100%; min-height: 48px; padding: 10px 14px; display: flex; align-items: center; gap: 12px; border: 0; border-radius: 13px; background: var(--superficie); color: var(--tinta); font: inherit; font-size: 16px; font-weight: 620; line-height: 1.35; text-align: left; cursor: pointer; }
  .exemplo :global(.icone) { flex: none; color: var(--grafite); }
  @media (hover: hover) { .exemplo:hover { background: var(--superficie-2); } }
  @media (max-width: 25.9375em) { .partes button { padding-inline: 6px; font-size: 32px; } .longa button { font-size: 22px; } }
  @media (max-width: 22.5em) { .partes button { padding-inline: 4px; font-size: 27px; min-height: 68px; } .longa button { font-size: 20px; min-height: 48px; } }
</style>
