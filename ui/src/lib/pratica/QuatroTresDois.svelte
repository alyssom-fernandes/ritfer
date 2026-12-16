<!--
  4/3/2 (Paul Nation): falar sobre o mesmo tema três vezes seguidas, com cada vez menos tempo
  (4, 3 e 2 minutos; ou a versão curta, 2, 1,5 e 1). Repetir o mesmo conteúdo com pressa crescente
  treina fluência: as palavras já foram encontradas na primeira vez e saem mais rápido nas outras.
  Cada rodada pode ser gravada; no fim, ouvir a primeira e a última lado a lado. Fora do FSRS.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Retorno from "./Retorno.svelte";
  import QuisDizer from "./QuisDizer.svelte";
  import { embaralhar, perguntas, type Pergunta } from "./conteudo";
  import { registrar, somarTempo } from "./armazem";
  import { gravar, temGravador, tocarGravacao, type Gravacao } from "../voz";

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
  onDestroy(() => { clearInterval(relogio); void rec?.parar(); });

  function outroTema() { tema = temas.shift() ?? tema; }

  async function comecarRodada(n: number) {
    rodada = n;
    resta = tempos[n];
    inicio = Date.now();
    if (comGravador) { try { rec = await gravar(); } catch { rec = null; } }
    clearInterval(relogio);
    relogio = setInterval(() => { resta--; if (resta <= 0) void terminarRodada(); }, 1000);
  }

  async function terminarRodada() {
    clearInterval(relogio);
    const blob = rec ? await rec.parar().catch(() => null) : null;
    rec = null;
    gravacoes = [...gravacoes, blob];
    await somarTempo("fala", Date.now() - inicio);
    if (rodada < 2) { rodada = rodada + 0.5; } // pausa entre rodadas (meia rodada = intervalo)
    else {
      rodada = 3;
      if (tema) await registrar({ tipo: "fala", item: `432:${tema.id}`, ok: true, novo: true, detalhe: { modo: "4/3/2", curto } });
    }
  }

  function recomecar() { gravacoes = []; rodada = -1; outroTema(); }
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const proxima = $derived(Math.ceil(rodada));
</script>

<Exercicio titulo="4/3/2" {onvoltar} progresso={rodada >= 0 && rodada < 3 ? `${Math.floor(rodada) + 1} de 3` : ""}
  dica="Fale sobre o mesmo tema três vezes seguidas, cada vez com menos tempo. Na segunda e na terceira vez as palavras já estão à mão e saem mais rápido: é treino de fluência, não de vocabulário novo. Não pare para corrigir; anote depois o que faltou.">
  {#if !tema}
    <p class="aviso" aria-busy="true">Escolhendo um tema…</p>
  {:else}
    <section class="bloco cartao-ex">
      <p class="tema" lang="en">{tema.en}</p>
      <p class="pt">{tema.pt}</p>
      {#if rodada === -1}
        <label class="opcao"><input type="checkbox" bind:checked={curto} /> Versão curta (2, 1½ e 1 minuto)</label>
        <p class="ajuda">{curto ? "2:00, depois 1:30, depois 1:00." : "4:00, depois 3:00, depois 2:00."} {comGravador ? "Cada rodada é gravada neste aparelho." : "Este aparelho não grava: fale assim mesmo, o relógio conta."}</p>
        <div class="linha">
          <button class="botao principal" onclick={() => comecarRodada(0)}>Começar a 1ª rodada</button>
          <button class="botao" onclick={outroTema}>Outro tema</button>
        </div>
      {:else if rodada === 0 || rodada === 1 || rodada === 2}
        <p class="relogio" role="timer" aria-live="off">{mmss(resta)}</p>
        <p class="ajuda">Rodada {rodada + 1}: fale sem parar. {rodada > 0 ? "Mesmo conteúdo, mais rápido." : "Diga tudo o que conseguir."}</p>
        <button class="botao principal" onclick={terminarRodada}>Terminar a rodada</button>
      {:else if rodada < 3}
        <p class="ajuda">Respire. Na próxima rodada, o mesmo tema em {mmss(tempos[proxima])}.</p>
        <button class="botao principal" onclick={() => comecarRodada(proxima)}>Começar a {proxima + 1}ª rodada</button>
      {:else}
        <Retorno estado="certo" titulo="As três rodadas feitas" acao={recomecar} rotuloAcao="Outro tema" atalho="">
          <p>Compare a primeira com a última: quantas pausas sumiram, o que você disse mais rápido.</p>
          {#snippet extra()}
            {#each gravacoes as g, k (k)}{#if g}<button class="botao" onclick={() => tocarGravacao(g)}>Ouvir a {k + 1}ª</button>{/if}{/each}
          {/snippet}
        </Retorno>
        <QuisDizer fonte="4/3/2" />
      {/if}
    </section>
  {/if}
</Exercicio>

<style>
  .cartao-ex { gap: var(--e3); }
  .tema { font-size: var(--t2); font-weight: 650; margin: 0; line-height: 1.3; }
  .pt { color: var(--grafite); margin: 0; }
  .ajuda { color: var(--grafite); margin: 0; }
  .relogio { font-size: clamp(3rem, 12vw, 5rem); font-weight: 800; font-variant-numeric: tabular-nums; margin: 0; line-height: 1; }
  .linha { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .opcao { display: flex; gap: var(--e2); align-items: center; }
  .botao { justify-self: start; }
  .aviso { color: var(--grafite); }
</style>
