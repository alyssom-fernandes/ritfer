<!--
  4/3/2 (Paul Nation): falar sobre o mesmo tema três vezes seguidas, com cada vez menos tempo
  (4, 3 e 2 minutos; ou a versão curta, 2, 1,5 e 1). Repetir o mesmo conteúdo com pressa crescente
  treina fluência: as palavras já foram encontradas na primeira vez e saem mais rápido nas outras.
  Cada rodada pode ser gravada; no fim, ouvir a primeira e a última lado a lado. Fora do FSRS.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Mesa from "./Mesa.svelte";
  import Fim from "./Fim.svelte";
  import Icone from "../Icone.svelte";
  import { onDestroy, onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import QuisDizer from "./QuisDizer.svelte";
  import { embaralhar, perguntas, type Pergunta } from "./conteudo";
  import { registrar, somarTempo } from "./armazem";
  import { microfone, temGravador, tocarGravacao, type Gravacao } from "../voz";

  let { onvoltar }: { onvoltar: () => void } = $props();

  let temas: Pergunta[] = [];
  let tema = $state<Pergunta | null>(null);
  let curto = $state(true);
  const tempos = $derived(curto ? [120, 90, 60] : [240, 180, 120]);
  let rodada = $state(-1); // -1 = antes de começar; 0..2 = rodadas; 3 = fim
  let resta = $state(0);
  let relogio: ReturnType<typeof setInterval> | undefined;
  let rec: Gravacao | null = null;
  let gravacoes = $state<(Blob | null)[]>([]);
  let inicio = 0;
  const comGravador = temGravador();

  onMount(async () => {
    temas = embaralhar(await perguntas());
    tema = temas.shift() ?? null;
  });
  const mic = microfone();
  let vivo = true;
  onDestroy(() => { vivo = false; clearInterval(relogio); mic.soltar(); });

  function outroTema() { tema = temas.shift() ?? tema; }

  /** o relógio da volta, do começo; conta pela hora, para a aba em segundo plano não atrasá-lo */
  function ligarRelogio(n: number) {
    clearInterval(relogio);
    resta = tempos[n];
    inicio = Date.now();
    relogio = setInterval(() => {
      resta = Math.max(0, Math.ceil(tempos[n] - (Date.now() - inicio) / 1000));
      if (!resta) void terminarRodada();
    }, 250);
  }
  const falandoAgora = () => rodada === 0 || rodada === 1 || rodada === 2;

  async function comecarRodada(n: number) {
    if (falandoAgora()) return;
    rodada = n;
    // o relógio anda desde já; se o sistema parou para pedir o microfone, ele recomeça na resposta
    ligarRelogio(n);
    if (!comGravador) return;
    const pedido = Date.now();
    const g = await mic.gravar().catch(() => null);
    if (!vivo || rodada !== n) { void g?.parar(); return; }
    rec = g;
    if (Date.now() - pedido > 500) ligarRelogio(n);
  }

  async function terminarRodada() {
    // um segundo "terminar" (toque duplo, ou o relógio junto com o dedo) não fecha a volta seguinte
    if (!falandoAgora()) return;
    clearInterval(relogio);
    const n = rodada, durou = Date.now() - inicio, g = rec;
    rec = null;
    rodada = n < 2 ? n + 0.5 : 3; // meia rodada = a pausa entre duas
    const blob = g ? await g.parar().catch(() => null) : null;
    gravacoes = [...gravacoes, blob];
    await somarTempo("fala", durou);
    if (n === 2) {
      if (tema) await registrar({ tipo: "fala", item: `432:${tema.id}`, ok: true, novo: true, detalhe: { modo: "4/3/2", curto } });
    }
  }

  function recomecar() { gravacoes = []; rodada = -1; outroTema(); }
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const proxima = $derived(Math.ceil(rodada));
</script>

<Exercicio teclas titulo="Falar três vezes" {onvoltar} progresso={rodada >= 0 && rodada < 3 ? `${Math.floor(rodada) + 1} de 3` : ""}
  dica="Fale sobre o mesmo tema três vezes seguidas, cada vez com menos tempo: 2:00, 1:30 e 1:00, ou 4, 3 e 2 minutos (a técnica 4/3/2, de Paul Nation). Na segunda e na terceira vez as palavras já estão à mão e saem mais rápido: é treino de fluência, não de vocabulário novo. Não pare para corrigir; anote depois o que faltou.">
  {#if !tema}
    <p class="v-traducao" aria-busy="true">Escolhendo um tema…</p>
  {:else if rodada === 3}
    <Fim numero="3 vezes" titulo="o mesmo tema, com menos tempo" feitas={[true, true, true]}>
      <p>{gravacoes.some(Boolean) ? "Compare a primeira com a última: quantas pausas sumiram, o que você disse mais rápido." : "Pense na primeira e na última: o que saiu mais rápido?"}</p>
      {#if gravacoes.some(Boolean)}<div class="gravadas">{#each gravacoes as g, k (k)}{#if g}<button class="botao" onclick={() => tocarGravacao(g)}><Icone nome="tocar" tamanho={18} />{k + 1}ª vez</button>{/if}{/each}</div>{/if}
      <QuisDizer fonte="4/3/2" />
      {#snippet acoes()}
        <button class="v-grande" onclick={recomecar}>Outro tema</button>
        <button class="v-quieto" onclick={onvoltar}>Voltar</button>
      {/snippet}
    </Fim>
  {:else}
    {@const falando = rodada === 0 || rodada === 1 || rodada === 2}
    <Mesa tempo={falando ? resta / tempos[rodada] : 1}>
      {#snippet frente()}
        <p class="v-frase" lang={lingua.id}><NaLingua t={tema!.t} /></p>
        <p class="v-traducao">{tema!.pt}</p>
        <p class="relogio" class:parado={!falando} role="timer" aria-live="off">{mmss(falando ? resta : tempos[rodada === -1 ? 0 : proxima])}</p>
        <ol class="tempos" aria-label="As três vezes">{#each tempos as s, k (k)}<li class:feita={k < rodada} class:agora={k === (rodada === -1 ? 0 : Math.ceil(rodada))}><i class="peca" class:feita={k < rodada}></i>{mmss(s)}</li>{/each}</ol>
      {/snippet}
      {#snippet pe()}
        {#if falando}
          <button class="v-grava" onclick={terminarRodada} aria-label="Terminar esta vez"><i class="v-parar"></i></button>
          <p class="v-grava-rotulo">{rodada > 0 ? "O mesmo conteúdo, mais rápido" : "Fale sem parar"}<kbd aria-hidden="true">Espaço</kbd></p>
        {:else}
          <button class="v-grava" onclick={() => comecarRodada(rodada === -1 ? 0 : proxima)} aria-label={rodada === -1 ? "Começar a falar" : `Começar a ${proxima + 1}ª vez`}><Icone nome="microfone" tamanho={36} /></button>
          <p class="v-grava-rotulo">{rodada === -1 ? "Toque e comece a falar" : "Respire. Agora em menos tempo"}<kbd aria-hidden="true">Espaço</kbd></p>
          {#if rodada === -1}
            <div class="v-par"><button class="v-quieto" onclick={outroTema}>Outro tema</button><button class="v-quieto" onclick={() => (curto = !curto)}>{curto ? "Tempos longos" : "Tempos curtos"}</button></div>
          {/if}
        {/if}
      {/snippet}
      {#snippet depois()}{#if rodada === -1}<p class="v-credito centro">{comGravador ? "Cada vez é gravada só neste aparelho." : "Este aparelho não grava: fale assim mesmo, o relógio conta."}</p>{/if}{/snippet}
    </Mesa>
  {/if}
</Exercicio>

<style>
  .relogio { margin: 10px 0 0; font-size: clamp(min(5.25rem, 26.25vw), 27vw, 7.25rem); font-weight: 760; font-stretch: 112%; letter-spacing: -0.05em; line-height: 0.9; }
  .parado { opacity: 0.55; }
  .tempos { list-style: none; margin: 6px 0 0; padding: 0; display: flex; gap: 18px; font-size: 1rem; font-weight: 600; color: var(--grafite); }
  .tempos li { display: flex; align-items: center; gap: 7px; }
  .tempos .agora { color: var(--tinta); font-weight: 760; }
  .tempos .peca { border-color: var(--campo); }
  .tempos .peca.feita { background: var(--dobra); border-color: var(--dobra); transform: none; }
  .gravadas { display: flex; flex-wrap: wrap; gap: 8px; margin: 6px 0; }
  .centro { text-align: center; }
</style>
