<!--
  Ajustes: hábito e metas. A meta mínima do dia, o plano por data (prova ou entrevista), o
  lembrete do app no Windows e a lista de atalhos de teclado.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Dica from "./Dica.svelte";
  import Atalhos from "./Atalhos.svelte";
  import { avisar, contaDoPlano, ehApp, gravarHabito, gravarLembrete, HABITO_PADRAO, lerHabito, lerLembrete, type Habito } from "./habito";
  import { nucleo } from "./nucleo";

  let h = $state<Habito>({ ...HABITO_PADRAO });
  let carregado = false;
  let baralhos = $state<string[]>([]);
  let conta = $state<{ dias: number; novos: number; porDia: number } | null>(null);
  let lembrete = $state(lerLembrete());
  let testeErro = $state("");
  let testeOk = $state(false);

  onMount(async () => {
    h = await lerHabito();
    carregado = true;
    const b = await nucleo.baralhos().catch(() => null);
    const nomes: string[] = [];
    const andar = (xs: { nome: string; filtrado: boolean; filhos: typeof xs }[]) => xs.forEach((x) => { if (!x.filtrado) nomes.push(x.nome); andar(x.filhos); });
    if (b) andar(b.baralhos);
    baralhos = nomes;
  });
  let tempo: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const v = $state.snapshot(h);
    if (!carregado) return;
    clearTimeout(tempo);
    tempo = setTimeout(async () => { await gravarHabito(v); conta = await contaDoPlano(v).catch(() => null); }, 400);
  });
  $effect(() => gravarLembrete($state.snapshot(lembrete)));
  async function testar() {
    testeErro = ""; testeOk = false;
    try { await avisar("Ritfer", "Assim aparece o lembrete."); testeOk = true; } catch (e) { testeErro = String(e); }
  }
  const hoje = new Date().toISOString().slice(0, 10);
</script>

<section class="bloco" aria-labelledby="t-habito">
  <h2 id="t-habito" class="com-dica">Hábito e metas <Dica rotulo="Sobre as metas" texto="A meta mínima é pequena de propósito: num dia corrido, ela já faz o dia contar na semana. A meta e o plano por data vão com a coleção e sincronizam." /></h2>
  <label class="campo">Meta mínima do dia
    <span class="linha"><input type="number" min="1" max="500" bind:value={h.meta} /> cartões</span>
  </label>

  <h3 class="titulo-lista">Plano por data</h3>
  <p class="nota">Uma prova, entrevista ou viagem: o app diz quantos cartões novos por dia terminam o baralho a tempo.</p>
  {#if h.data}
    <div class="grade-data">
      <label class="campo">O que é <input bind:value={h.data.oque} placeholder="Entrevista" /></label>
      <label class="campo">Quando <input type="date" min={hoje} bind:value={h.data.quando} /></label>
      <label class="campo">Baralho
        <select bind:value={h.data.baralho}><option value="">Todos</option>{#each baralhos as b (b)}<option value={b}>{b}</option>{/each}</select>
      </label>
    </div>
    {#if conta}
      <p class="conta">{conta.dias === 0 ? "É hoje." : `Faltam ${conta.dias} ${conta.dias === 1 ? "dia" : "dias"}`}{conta.novos ? `: ${conta.porDia} novos por dia terminam os ${conta.novos} que faltam, com folga para revisar no fim.` : ": não há novos para começar nesse baralho."}</p>
    {/if}
    <button class="botao" onclick={() => (h.data = null)}>Tirar o plano por data</button>
  {:else}
    <button class="botao" onclick={() => (h.data = { quando: hoje, oque: "", baralho: "" })}>Marcar uma data</button>
  {/if}

  {#if ehApp()}
    <h3 class="titulo-lista com-dica">Lembrete <Dica rotulo="Como o lembrete funciona" texto="Uma notificação do Windows na hora escolhida, só nos dias em que você ainda não estudou. Funciona com o app aberto, mesmo minimizado. Vale só neste aparelho." /></h3>
    <div class="linha">
      <label class="linha"><input type="checkbox" bind:checked={lembrete.ligado} /> Lembrar às</label>
      <input type="time" bind:value={lembrete.hora} disabled={!lembrete.ligado} aria-label="Hora do lembrete" />
      <button class="botao" onclick={testar}>Testar</button>
    </div>
    {#if testeOk}<p class="nota" role="status">Notificação enviada.</p>{/if}
    {#if testeErro}<p class="nota" role="alert">A notificação não saiu: {testeErro}</p>{/if}
  {/if}

  <details class="atalhos">
    <summary>Atalhos de teclado</summary>
    <Atalhos />
  </details>
</section>

<style>
  .campo { display: grid; gap: 4px; color: var(--grafite); font-size: var(--t-1); }
  .linha { display: flex; gap: var(--e2); align-items: center; flex-wrap: wrap; color: var(--tinta); font-size: var(--t0); }
  input, select { font: inherit; color: var(--tinta); background: var(--papel); border: 1px solid var(--linha-forte); border-radius: var(--r-controle); padding: 6px 10px; }
  input[type="number"] { width: 6em; }
  .titulo-lista { margin: var(--e3) 0 0; font-size: var(--t0); }
  .nota { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .grade-data { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 180px), 1fr)); gap: var(--e2); }
  .conta { margin: 0; color: var(--tinta); }
  .bloco > .botao { justify-self: start; }
  .atalhos { margin-top: var(--e3); }
  .atalhos summary { cursor: pointer; font-weight: 650; margin-bottom: var(--e3); }
</style>
