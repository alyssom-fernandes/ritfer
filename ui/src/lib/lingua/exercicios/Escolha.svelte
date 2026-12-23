<!--
  Escolha: uma frase com lacuna, uma palavra marcada ou uma situação, e de duas a quatro opções. O verso traz a
  frase certa, a tradução, o porquê e, nos falsos amigos, a palavra que a pessoa queria dizer.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Mesa from "../../pratica/Mesa.svelte";
  import Icone from "../../Icone.svelte";
  import TextoLingua from "../TextoLingua.svelte";
  import Figura from "./Figura.svelte";
  import Frase from "./Frase.svelte";
  import Opcoes from "./Opcoes.svelte";
  import Som from "./Som.svelte";
  import BotaoOuvir from "../../pratica/BotaoOuvir.svelte";
  import type { ModosEscolha, ModosJapones } from "../conteudo";
  import { LINGUAS } from "../linguas";
  import { fraseDe, NADA, opcoesEmPortugues, type ItemEscolhaP } from "./rodada";
  import { entre, teclado, type PropsTela } from "./tela";

  let { ap, x, como, rotulo, verPt = false, ouvir, aoResponder, seguir }: PropsTela<ItemEscolhaP & ModosEscolha & ModosJapones> = $props();
  let marcada = $state<number | null>(null), traduz = $state(false);
  onMount(() => { traduz = verPt; if (x.ouvido) tocar(); else if (x.ouveAntes) tocar(true); });

  const lacuna = $derived(!!x.f?.includes("___")), emPt = $derived(opcoesEmPortugues(x)), frase = $derived(fraseDe(x));
  const ok = $derived(marcada === x.c), dita = $derived(marcada === null ? "" : x.o[marcada] === NADA ? "nada" : x.o[marcada]);
  /** ouvir antes só quando não entrega a resposta */
  const podeOuvir = $derived((!!x.f && !lacuna) || !!x.prova || !!x.ouvido || !!x.ouveAntes);
  /** a pergunta feita na língua, que a frase com lacuna responde */
  const conversa = $derived(x.emPt === false && x.f ? x.pergunta : undefined);
  // na tradução, o sentido da palavra marcada fica à vista
  const pedacos = $derived.by(() => {
    const i = emPt && x.palavra ? x.pt.toLowerCase().indexOf(x.o[x.c].toLowerCase()) : -1, n = x.o[x.c].length;
    return i < 0 ? [x.pt, "", ""] : [x.pt.slice(0, i), x.pt.slice(i, i + n), x.pt.slice(i + n)];
  });
  const tocar = (sozinho = false) => void ouvir(x.a, frase, sozinho);
  function escolher(n: number) {
    if (marcada !== null || n >= x.o.length) return;
    marcada = n;
    aoResponder({ ok: n === x.c, escolhida: x.o[n], certa: x.o[x.c] });
    tocar(true);
  }
  function tecla(e: KeyboardEvent) {
    if (marcada === null) teclado(e, { numero: escolher, espaco: podeOuvir ? () => tocar() : undefined });
    else teclado(e, { espaco: () => tocar(), enter: seguir });
  }
</script>

<svelte:window onkeydown={tecla} />

<Mesa retorno={marcada === null ? null : { estado: ok ? "certo" : "quase", titulo: ok ? "Certo" : dita.length > 24 ? "A que combina é esta" : `Você marcou ${dita === "nada" ? dita : entre(dita)}`, anuncio: `${ok ? "" : `A resposta é ${x.o[x.c] === NADA ? "nada" : x.o[x.c]}. `}${x.e}`, acao: seguir, rotulo }}>
  {#snippet topo()}<p class="px-como">{como}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente" class:duas={!!x.pergunta && !!x.f && !conversa} tabindex="-1">
      {#if conversa}<p class="conversa"><TextoLingua a={ap} t={conversa} /></p>{:else if x.pergunta}<p class="v-frase" class:px-situacao={!x.f} lang={x.emPt === false ? LINGUAS[ap.l].tag : undefined}>{x.pergunta}</p>{/if}
      {#if x.figura}<Figura figura={x.figura} />{/if}
      {#if x.f}<Frase {ap} f={x.f} aberta={lacuna} resposta={lacuna ? x.o[x.c] : undefined} palavra={x.palavra} />
      {:else if x.palavra}<Frase {ap} f={x.palavra} classe="px-palavra" />{/if}
      {#if x.ouvido}<BotaoOuvir ontocar={() => tocar()} />
      {:else if podeOuvir}<button class="px-ouve" onclick={() => tocar()}><Icone nome="som" tamanho={22} />{x.prova ? "Ouvir a fala" : x.ouveAntes ? "Ouvir de novo" : "Ouvir"}</button>{/if}
      {#if lacuna}{#if traduz}<p class="v-traducao" role="status">{x.pt}</p>{:else}<button class="v-elo" onclick={() => (traduz = true)}>Em português</button>{/if}{/if}
    </div>
  {/snippet}
  {#snippet verso()}
    <div class="px">
      {#if conversa}<p class="conversa"><TextoLingua a={ap} t={conversa} /></p>{/if}
      <Frase {ap} f={x.f ?? frase} resposta={lacuna ? x.o[x.c] : undefined} palavra={x.palavra} />
      <p class="v-traducao">{pedacos[0]}{#if pedacos[1]}<b>{pedacos[1]}</b>{/if}{pedacos[2]}</p>
      {#if x.e}<p class="px-porque">{x.e}</p>{/if}
      {#if x.par?.t}
        {@const par = x.par}
        <button class="px-par" onclick={() => void ouvir(par.a, par.f ?? par.t!)} aria-label="Ouvir: {par.f ?? par.t}">
          <Icone nome="som" tamanho={22} />
          <span><small>Para dizer {entre(par.pt ?? "")}</small><b><TextoLingua a={ap} t={par.t!} /></b>{#if par.f}<span class="exemplo"><TextoLingua a={ap} t={par.f} /></span>{/if}</span>
        </button>
      {/if}
    </div>
  {/snippet}
  {#snippet pe()}<Opcoes o={x.o} {ap} naLingua={!emPt} rotulo={como} {escolher} />{/snippet}
  {#snippet extra()}<Som ontocar={() => tocar()} rotulo="Ouvir a frase" />{/snippet}
</Mesa>

<style>
  /* quem pergunta fala mais baixo que a resposta, que é onde a pessoa trabalha */
  .conversa { margin: 0; font-size: 1.25rem; line-height: 1.3; font-weight: 600; color: var(--grafite); text-wrap: balance; }
  .px .conversa { margin-bottom: -6px; font-size: 1.0625rem; }
  @media (min-width: 68.75em) { .conversa { font-size: 1.625rem; } .px .conversa { font-size: 1.3125rem; } }
  .px-par { width: 100%; padding: 12px 14px; display: flex; align-items: flex-start; gap: 12px; border: 0; border-radius: 13px; background: var(--superficie); color: var(--tinta); font: inherit; text-align: left; cursor: pointer; }
  .px-par > span { min-width: 0; display: grid; gap: 1px; }
  .px-par :global(.icone) { flex: none; margin-top: 1px; color: var(--grafite); }
  .px-par small { font-size: 0.875rem; line-height: 1.35; color: var(--grafite); }
  .px-par b { font-size: 1.125rem; line-height: 1.3; font-weight: 740; font-stretch: 105%; }
  .exemplo { font-size: 0.9375rem; line-height: 1.35; }
  @media (hover: hover) { .px-par:hover { background: var(--superficie-2); } }
  .v-traducao b { color: var(--tinta); font-weight: 720; }
  /* iPhone SE: com a segunda palavra no verso, ou pergunta e frase na frente, a letra cede espaço para caber sem rolar */
  @media (max-height: 43.75em) { .px:has(.px-par) > :global(.px-frase.v-frase) { --maior: min(1.875rem, 9.38vw); } .px-frente.duas > :global(.v-frase.v-frase) { --maior: min(1.6875rem, 8.44vw); } .px-par { padding: 9px 12px; } }
  @media (max-height: 38.75em), (max-width: 22.5em) { .conversa { font-size: 1.125rem; } .px .conversa { font-size: 1rem; } .px-par { padding: 8px 10px; gap: 8px; } .px-par b { font-size: 1rem; } .px-par small { font-size: 0.8125rem; } .exemplo { font-size: 0.875rem; } }
</style>
