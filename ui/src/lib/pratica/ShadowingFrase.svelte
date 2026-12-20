<!--
  Shadowing de uma frase: ouvir na velocidade escolhida (sem mudar o tom), repetir em ciclo com
  uma pausa do tamanho da frase para você falar junto, gravar e comparar a sua gravação com o
  modelo. Guarda a primeira tentativa e as duas mais recentes (para ouvir a evolução). Sem nota
  automática: o retorno é ouvir.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { gravar, temGravador, tocarGravacao, type Gravacao as Rec } from "../voz";
  import { gravacoes, guardarGravacao, registrar, type Gravacao } from "./armazem";
  import { esperar, ouvir, parar } from "./audio";
  import Entendeu from "./Entendeu.svelte";

  let { texto, url = null, chave, tocarModelo }: {
    texto: string; url?: string | null; chave: string;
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

  onMount(async () => { tentativas = await gravacoes(chave); });

  async function modelo(): Promise<number> {
    const t0 = performance.now();
    if (tocarModelo) await tocarModelo(velocidade);
    else semAudio = !(await ouvir(url, texto, velocidade));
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
      const blob = await gravando.parar();
      gravando = null;
      ultima = blob;
      // a prática conta mesmo se guardar a gravação falhar (armazenamento cheio, por exemplo)
      await guardarGravacao({ chave, tipo: "shadowing", blob }).catch(() => {});
      await registrar({ tipo: "shadowing", item: chave, ok: true });
      tentativas = await gravacoes(chave);
    } else {
      parar();
      gravando = await gravar();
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
  <div class="linha">
    <div class="vel" role="radiogroup" aria-label="Velocidade">
      {#each [0.7, 0.85, 1] as v (v)}
        <button role="radio" aria-checked={velocidade === v} class:marcado={velocidade === v} onclick={() => (velocidade = v)}>{v === 1 ? "normal" : `${v}×`}</button>
      {/each}
    </div>
    <button class="botao" onclick={modelo}>Ouvir</button>
    {#if ciclo}
      <button class="botao" onclick={pararCiclo}>Parar</button>
    {:else}
      <button class="botao" onclick={emCiclo} title="Toca 3 vezes, com uma pausa para você repetir junto">Repetir 3 vezes</button>
    {/if}
    {#if temGravador()}
      <button class="botao" class:gravando={!!gravando} onclick={alternarGravacao} aria-pressed={!!gravando}>{gravando ? "Parar e guardar" : "Gravar a minha voz"}</button>
    {/if}
  </div>
  <Entendeu audio={ultima} esperado={texto} />
  {#if semAudio}<p class="nota">Este aparelho não tem voz em inglês para esta frase.</p>{/if}
  {#if tentativas.length}
    <div class="linha tentativas">
      <span class="nota">Suas gravações:</span>
      {#each tentativas as t, n (t.id)}
        <button class="botao pequeno" onclick={() => tocarGravacao(t.blob)}>{n === 0 && tentativas.length > 1 ? "Primeira" : "Gravação"} ({quando(t.em)})</button>
      {/each}
      <button class="botao pequeno" onclick={compararUltima}>A última e depois o modelo</button>
    </div>
  {/if}
</div>

<style>
  .shadow { display: grid; gap: var(--e2); }
  .linha { display: flex; flex-wrap: wrap; gap: var(--e2); align-items: center; }
  .vel { display: inline-flex; border-radius: var(--r-controle); box-shadow: inset 0 0 0 1px var(--linha-forte); overflow: hidden; }
  .vel button { font: inherit; border: 0; background: none; color: var(--tinta); padding: 8px 12px; cursor: pointer; }
  .vel button.marcado { background: var(--marca); color: var(--marca-tinta); }
  .gravando { box-shadow: inset 0 0 0 2px var(--nota-1); }
  .nota { color: var(--grafite); font-size: var(--t-1); margin: 0; }
  .botao.pequeno { padding: 6px 10px; font-size: var(--t-1); }
</style>
