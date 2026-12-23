<!--
  Shadowing de uma frase: ouvir na velocidade escolhida (sem mudar o tom), repetir em ciclo com
  uma pausa do tamanho da frase para você falar junto, gravar e comparar a sua gravação com o
  modelo. Guarda a primeira tentativa e as duas mais recentes (para ouvir a evolução). Sem nota
  automática: o retorno é ouvir.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import Icone from "../Icone.svelte";
  import { onDestroy, onMount } from "svelte";
  import { GRAVACAO_NAO_GUARDADA, MICROFONE_FECHADO, microfone, temGravador, tocarGravacao, type Gravacao as Rec } from "../voz";
  import { gravacoes, guardarGravacao, registrar, type Gravacao } from "./armazem";
  import { ouvirFala } from "../lingua/tocador";
  import { esperar, parar } from "./audio";
  import Entendeu from "./Entendeu.svelte";

  let { texto, a, chave, tocarModelo }: {
    texto: string; /** a chave da gravação da fala */ a?: string; chave: string;
    /** quem toca o modelo (por exemplo, um trecho de vídeo); sem isto, usa o arquivo ou a voz do sistema */
    tocarModelo?: (velocidade: number) => Promise<void>;
  } = $props();

  let velocidade = $state(1);
  let gravando = $state<Rec | null>(null);
  let tentativas = $state<Gravacao[]>([]);
  let ciclo = $state(false);
  let semAudio = $state(false);
  /** a gravação que acabou de sair, para "O que a máquina entendeu" */
  let ultima = $state<Blob | null>(null);

  const mic = microfone();
  let avisoVoz = $state("");
  onMount(async () => { tentativas = await gravacoes(chave); });
  onDestroy(() => { ciclo = false; mic.soltar(); });

  async function modelo(): Promise<number> {
    const t0 = performance.now();
    if (tocarModelo) await tocarModelo(velocidade);
    else semAudio = !(await ouvirFala(a, texto, velocidade));
    return performance.now() - t0;
  }
  /** três vezes: o modelo e uma pausa do mesmo tamanho para você repetir junto */
  async function emCiclo() {
    ciclo = true;
    for (let n = 0; n < 3 && ciclo; n++) {
      const ms = await modelo();
      if (!ciclo) break;
      await esperar(Math.max(1200, ms * 1.1));
    }
    ciclo = false;
  }
  function pararCiclo() { ciclo = false; parar(); }
  async function alternarGravacao() {
    if (gravando) {
      const g = gravando;
      gravando = null;
      const blob = await g.parar();
      ultima = blob;
      // a prática conta mesmo se guardar a gravação falhar (armazenamento cheio, por exemplo)
      await guardarGravacao({ chave, tipo: "shadowing", blob }).catch(() => (avisoVoz = GRAVACAO_NAO_GUARDADA));
      await registrar({ tipo: "shadowing", item: chave, ok: true });
      tentativas = await gravacoes(chave);
    } else {
      parar();
      avisoVoz = "";
      try { gravando = (await mic.gravar()) ?? gravando; } catch { avisoVoz = MICROFONE_FECHADO; }
    }
  }
  async function compararUltima() {
    const ult = tentativas.at(-1);
    if (!ult) return;
    await tocarGravacao(ult.blob);
    await esperar(400);
    await modelo();
  }
  const quando = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
</script>

<div class="shadow" role="group" aria-label="Repetir em voz alta">
  {#if temGravador()}
    <button class="v-contorno" class:v-gravando={!!gravando} onclick={alternarGravacao} aria-pressed={!!gravando}>{#if gravando}<i class="v-parar"></i>Parar e guardar{:else}<Icone nome="microfone" tamanho={22} />Gravar a minha voz{/if}</button>
  {/if}
  {#if avisoVoz}<p class="v-traducao" role="alert">{avisoVoz}</p>{#if ultima && avisoVoz === GRAVACAO_NAO_GUARDADA}<button class="botao" onclick={() => tocarGravacao(ultima!)}>Ouvir a gravação</button>{/if}{/if}
  <div class="v-par">
    <button class="botao" onclick={modelo}><Icone nome="som" tamanho={20} />Modelo</button>
    {#if ciclo}
      <button class="botao" onclick={pararCiclo}>Parar</button>
    {:else}
      <button class="botao" onclick={emCiclo} title="Toca 3 vezes, com uma pausa para você repetir junto">Repetir 3 vezes</button>
    {/if}
  </div>
  <div class="v-seg" role="radiogroup" aria-label="Velocidade do modelo">
    {#each [0.7, 0.85, 1] as v (v)}
      <button role="radio" aria-checked={velocidade === v} onclick={() => (velocidade = v)}>{v === 1 ? "Normal" : `${v.toLocaleString("pt-BR")}×`}</button>
    {/each}
  </div>
  <Entendeu audio={ultima} esperado={texto} />
  {#if semAudio}<p class="v-credito">Este aparelho não tem voz em {lingua.nome} para esta frase.</p>{/if}
  {#if tentativas.length}
    <p class="v-rot">Suas gravações</p>
    <div class="gravadas">
      {#each tentativas as t, n (t.id)}
        <button class="botao pequeno" onclick={() => tocarGravacao(t.blob)}>{n === 0 && tentativas.length > 1 ? "Primeira" : "Gravação"}, {quando(t.em)}</button>
      {/each}
      <button class="botao pequeno" onclick={compararUltima}>A última e o modelo</button>
    </div>
  {/if}
</div>

<style>
  .shadow { display: grid; gap: 10px; }
  .shadow .v-seg { margin: 0; }
  .gravadas { display: flex; flex-wrap: wrap; gap: 8px; }
  @media (min-width: 45em) { .shadow .v-seg { max-width: 360px; } }
</style>
