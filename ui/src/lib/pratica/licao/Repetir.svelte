<!--
  Repetir em voz alta na lição pronta: ouve o modelo, grava, e as duas tocam em seguida. Sem nota: quem compara é o
  ouvido. Sem microfone, basta dizer e seguir.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import Icone from "../../Icone.svelte";
  import type { ApoioLingua } from "../../lingua/conteudo";
  import { teclado } from "../../lingua/exercicios/tela";
  import { LINGUAS } from "../../lingua/linguas";
  import TextoLingua from "../../lingua/TextoLingua.svelte";
  import { ouvirFala } from "../../lingua/tocador";
  import { MICROFONE_FECHADO, microfone, temGravador, tocarGravacao, type Gravacao } from "../../voz";
  import { guardarGravacao } from "../armazem";
  import { esperar, parar } from "../audio";
  import Mesa from "../Mesa.svelte";
  import { semSom } from "../semSom.svelte";
  import type { FalaLicao } from "../licao";

  let { ap, x, chave, aoDizer, seguir, semFalar }: {
    ap: ApoioLingua; x: FalaLicao; /** o nome da gravação no histórico */ chave: string;
    aoDizer: (gravou: boolean) => void; seguir: () => void; /** agora não dá para falar: o bloco vira escrever */ semFalar: () => void;
  } = $props();
  const mic = microfone(), grava = temGravador();
  /** sem o modelo para ouvir, a pessoa lê em voz alta, e os botões de ouvir não têm o que fazer */
  const mudo = $derived(!!semSom.motivo);
  let rec = $state.raw<Gravacao | null>(null), minha = $state.raw<Blob | null>(null), soando = $state<"" | "modelo" | "minha">(""), aviso = $state(""), vez = 0, contou = false;

  onMount(() => void modelo());
  onDestroy(() => { vez++; mic.soltar(); parar(); });
  async function modelo(velocidade = 1) { const v = ++vez; parar(); soando = "modelo"; await ouvirFala(x.a, x.t, velocidade, ap.l).catch(() => false); if (v === vez) soando = ""; }
  /** a da pessoa e, logo depois, o modelo */
  async function asDuas() {
    if (!minha) return;
    const v = ++vez;
    parar(); soando = "minha"; await tocarGravacao(minha); if (v !== vez) return;
    await esperar(300); if (v !== vez) return;
    await modelo();
  }
  function conta(gravou: boolean) { if (!contou) { contou = true; aoDizer(gravou); } }
  async function gravar() {
    if (rec) {
      const g = rec; rec = null;
      minha = await g.parar();
      // guardar é um extra: sem espaço, a lição segue igual
      void guardarGravacao({ chave, tipo: "shadowing", blob: minha }).catch(() => {});
      conta(true);
      void asDuas();
      return;
    }
    vez++; parar(); soando = ""; aviso = "";
    try { rec = (await mic.gravar()) ?? rec; } catch { aviso = MICROFONE_FECHADO; }
  }
  function continuar() { conta(false); seguir(); }
  function tecla(e: KeyboardEvent) { teclado(e, { espaco: () => void (grava ? gravar() : modelo()), enter: rec ? undefined : continuar }); }
</script>

<svelte:window onkeydown={tecla} />

<Mesa>
  {#snippet topo()}<p class="px-como">{mudo ? "Leia em voz alta" : "Ouça e repita em voz alta"}</p>{/snippet}
  {#snippet frente()}
    <div class="px-frente" tabindex="-1">
      <p class="v-frase" lang={LINGUAS[ap.l].tag}><TextoLingua a={ap} t={x.t} /></p>
      <p class="v-traducao">{x.pt}</p>
      {#if !mudo}
        <div class="ouvir">
          <button class="px-ouve" onclick={() => void modelo()}><Icone nome="som" tamanho={22} />Ouvir</button>
          <button class="v-elo" onclick={() => void modelo(0.75)}>Devagar</button>
        </div>
      {/if}
    </div>
  {/snippet}
  {#snippet pe()}
    {#if grava}
      <button class="v-grava" class:feita={!!minha && !rec} onclick={() => void gravar()} aria-label={rec ? "Parar a gravação" : minha ? "Gravar de novo" : "Gravar a sua voz"}>{#if rec}<i class="v-parar"></i>{:else}<Icone nome="microfone" tamanho={36} />{/if}</button>
      <p class="v-grava-rotulo" role="status">{rec ? "Gravando. Toque para parar" : soando === "minha" ? "A sua voz" : soando === "modelo" && minha ? "O modelo" : minha ? "Gravar de novo" : mudo ? "Toque e leia" : "Toque e repita"}<kbd aria-hidden="true">Espaço</kbd></p>
      {#if aviso}<p class="v-traducao" role="alert">{aviso}</p>{/if}
    {/if}
    {#if minha && !rec}
      <div class="v-par"><button class="v-contorno" onclick={() => void asDuas()}>Ouvir as duas</button><button class="v-grande" onclick={continuar}>Continuar <kbd>Enter</kbd></button></div>
    {:else if !rec}
      <div class="v-par"><button class="v-quieto" onclick={semFalar}>Agora não posso falar</button><button class={grava ? "v-contorno" : "v-grande"} onclick={continuar}>Já repeti <kbd>Enter</kbd></button></div>
    {/if}
  {/snippet}
</Mesa>

<style>.ouvir { display: flex; align-items: center; gap: 18px; }</style>
