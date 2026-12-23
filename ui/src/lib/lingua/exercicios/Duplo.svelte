<!--
  Duplo: primeiro o que completa a frase, depois o porquê, no mesmo cartão. Quem erra a primeira vê a resposta
  e ainda diz o motivo. Só vale com as duas certas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Mesa from "../../pratica/Mesa.svelte";
  import { anunciar } from "../../anuncio.svelte";
  import Frase from "./Frase.svelte";
  import Opcoes from "./Opcoes.svelte";
  import Som from "./Som.svelte";
  import { completa, NADA, type ItemDuplo } from "./rodada";
  import { entre, teclado, type PropsTela } from "./tela";

  let { ap, x, como, rotulo, verPt = false, ouvir, aoResponder, seguir }: PropsTela<ItemDuplo> = $props();
  let um = $state<number | null>(null), dois = $state<number | null>(null), traduz = $state(false), pergunta = $state<HTMLElement>();
  onMount(() => { traduz = verPt; });

  const diz = (o: string) => (o === NADA ? "nada" : entre(o));
  const certo1 = $derived(um === x.c), certo2 = $derived(dois === x.c2), ok = $derived(certo1 && certo2);
  const titulo = $derived(ok ? "Certo" : certo1 ? "A palavra, sim. O motivo é outro" : certo2 ? `O motivo, sim. Aqui é ${diz(x.o[x.c])}` : `Aqui é ${diz(x.o[x.c])}`);
  const tocar = (sozinho = false) => void ouvir(x.a, completa(x.f, x.o[x.c]), sozinho);
  function escolher(n: number) {
    if (um === null) {
      if (n >= x.o.length) return;
      um = n;
      anunciar(`${n === x.c ? "Isso" : "A resposta é"} ${x.o[x.c]}. Por quê?`);
      void tick().then(() => pergunta?.focus({ preventScroll: true }));
    } else if (dois === null && n < x.o2.length) {
      dois = n;
      aoResponder({ ok: um === x.c && n === x.c2, escolhida: `${x.o[um]}, ${x.o2[n]}`, certa: `${x.o[x.c]}, ${x.o2[x.c2]}`, detalhe: { palavra: um === x.c, motivo: n === x.c2, qualMotivo: x.o2[x.c2] } });
      tocar(true);
    }
  }
  function tecla(e: KeyboardEvent) {
    if (dois === null) teclado(e, { numero: escolher });
    else teclado(e, { espaco: () => tocar(), enter: seguir });
  }
</script>

<svelte:window onkeydown={tecla} />

<Mesa retorno={dois === null ? null : { estado: ok ? "certo" : "quase", titulo, anuncio: `${x.o[x.c]}: ${x.o2[x.c2]}. ${x.e}`, acao: seguir, rotulo }}>
  {#snippet topo()}<p class="px-como">{como}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente" tabindex="-1">
      <Frase {ap} f={x.f} aberta={um === null} resposta={x.o[x.c]} />
      {#if um === null}
        {#if traduz}<p class="v-traducao" role="status">{x.pt}</p>{:else}<button class="v-elo" onclick={() => (traduz = true)}>Em português</button>{/if}
      {:else}
        <div class="segunda" tabindex="-1" bind:this={pergunta}>
          <p class="v-traducao">{certo1 ? "Isso." : `Você marcou ${diz(x.o[um])}. Aqui é ${diz(x.o[x.c])}.`}</p>
          <p class="porque">Por quê?</p>
        </div>
      {/if}
    </div>
  {/snippet}
  {#snippet verso()}
    <div class="px">
      <Frase {ap} f={x.f} resposta={x.o[x.c]} />
      <p class="v-traducao">{x.pt}</p>
      <p class="motivo"><span>{x.o2[x.c2]}</span></p>
      <p class="px-porque">{x.e}</p>
    </div>
  {/snippet}
  {#snippet pe()}
    <div class="passo" class:dois={um !== null}>
      {#if um === null}<Opcoes o={x.o} {ap} naLingua rotulo={como} {escolher} />
      {:else}<Opcoes o={x.o2} {ap} naLingua={false} rotulo="Por quê?" {escolher} />{/if}
    </div>
  {/snippet}
  {#snippet extra()}<Som ontocar={() => tocar()} rotulo="Ouvir a frase" />{/snippet}
</Mesa>

<style>
  /* os dois passos têm a mesma altura: o cartão não muda de tamanho quando o motivo entra */
  .passo { display: grid; min-height: 194px; }
  .passo :global(.v-ops) { max-width: none; }
  .passo.dois :global(.v-ops) { grid-template-columns: 1fr; }
  .passo.dois :global(.v-ops > button) { min-height: 62px; font-size: 20px; }
  .segunda { display: grid; gap: 6px; outline: none; }
  .porque { margin: 0; font-size: 22px; line-height: 1.2; font-weight: 740; font-stretch: 107%; }
  .motivo { margin: 0; }
  .motivo span { display: inline-block; padding: 5px 11px; border-radius: 9px; background: var(--superficie-2); font-size: 16px; line-height: 1.3; font-weight: 700; }
  @media (prefers-reduced-motion: no-preference) {
    .segunda, .passo.dois > :global(*) { animation: px-entra 240ms var(--curva-entrada); }
    @keyframes px-entra { from { opacity: 0; transform: translateY(8px); } }
  }
  @media (max-height: 38.75em), (max-width: 22.5em) { .passo { min-height: 164px; } .passo.dois :global(.v-ops > button) { min-height: 52px; font-size: 18px; } }
</style>
