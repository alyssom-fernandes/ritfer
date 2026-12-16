<!--
  Tocar as palavras que ouviu, na ordem: treina separar as palavras da fala ligada do inglês.
  É o degrau antes do ditado: as palavras estão ali (mais duas que não estão na frase), e você
  monta a frase na ordem em que ouviu.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { audio, ditado, embaralhar, type FraseDitado } from "./conteudo";
  import { eventos, registrar } from "./armazem";
  import { ouvir, parar } from "./audio";

  let { onvoltar }: { onvoltar: () => void } = $props();

  let todas: FraseDitado[] = [];
  let nivel = $state(0);
  let fila = $state<FraseDitado[]>([]);
  let i = $state(0);
  let blocos = $state<{ w: string; id: number; usado: boolean }[]>([]);
  let montada = $state<{ w: string; id: number }[]>([]);
  let conferido = $state<boolean | null>(null);
  let acertos = $state(0);
  let vistos = new Set<string>();

  const palavrasDe = (f: string) => f.replace(/[.,!?;:"]/g, "").split(/\s+/).filter(Boolean);

  onMount(async () => {
    todas = await ditado();
    vistos = new Set((await eventos({ tipo: "ordem-ouvida" })).map((e) => e.item));
  });

  function comecar(n: number) {
    nivel = n;
    const doNivel = todas.filter((f) => f.nivel === n);
    fila = [...embaralhar(doNivel.filter((f) => !vistos.has(f.id))), ...embaralhar(doNivel.filter((f) => vistos.has(f.id)))].slice(0, 10);
    i = 0; acertos = 0;
    preparar();
  }
  const atual = $derived(fila[i]);
  function preparar() {
    conferido = null; montada = [];
    if (!atual) return;
    const ws = palavrasDe(atual.en);
    // duas palavras de outra frase do mesmo nível, que não estão nesta
    const outras = embaralhar(todas.filter((f) => f.nivel === atual.nivel && f.id !== atual.id)).flatMap((f) => palavrasDe(f.en))
      .filter((w) => !ws.map((x) => x.toLowerCase()).includes(w.toLowerCase())).slice(0, 2);
    blocos = embaralhar([...ws, ...outras]).map((w, id) => ({ w, id, usado: false }));
    void ouvir(audio.ditado(atual.id), atual.en);
  }
  function usar(b: { w: string; id: number; usado: boolean }) {
    if (conferido !== null || b.usado) return;
    b.usado = true;
    montada = [...montada, { w: b.w, id: b.id }];
  }
  function tirar(k: number) {
    if (conferido !== null) return;
    const [m] = montada.splice(k, 1);
    montada = [...montada];
    const b = blocos.find((x) => x.id === m.id);
    if (b) b.usado = false;
  }
  async function conferir() {
    if (!atual) return;
    const certo = montada.map((m) => m.w.toLowerCase()).join(" ") === palavrasDe(atual.en).map((w) => w.toLowerCase()).join(" ");
    conferido = certo;
    if (certo) acertos++;
    await registrar({ tipo: "ordem-ouvida", item: atual.id, ok: certo, novo: !vistos.has(atual.id), detalhe: { nivel } });
    vistos.add(atual.id);
  }
  function proximo() { parar(); i++; preparar(); }
</script>

<Exercicio titulo="Tocar o que ouviu" onvoltar={nivel ? () => { parar(); nivel = 0; } : onvoltar} voltar={nivel ? "Tocar o que ouviu" : "Praticar"}
  progresso={nivel && atual ? `${i + 1} de ${fila.length}` : ""}
  dica="Ouça a frase e toque nas palavras na ordem em que ouviu. Duas palavras não estão na frase. Treina separar as palavras da fala ligada, antes do ditado.">
  {#if !nivel}
    <div class="escolha">
      {#each [1, 2, 3, 4] as n (n)}
        <button class="botao" onclick={() => comecar(n)}>Nível {n}</button>
      {/each}
    </div>
  {:else if atual}
    <section class="bloco cartao-ex">
      <div class="linha">
        <button class="botao principal" onclick={() => ouvir(audio.ditado(atual.id), atual.en)}>Ouvir</button>
        <button class="botao" onclick={() => ouvir(audio.ditado(atual.id), atual.en, 0.75)}>Ouvir devagar</button>
      </div>
      <div class="montada" aria-label="A frase que você montou" aria-live="polite">
        {#each montada as m, k (m.id)}
          <button class="bloco-palavra usado" onclick={() => tirar(k)} lang="en">{m.w}</button>
        {:else}
          <span class="vazio">Toque nas palavras abaixo, na ordem.</span>
        {/each}
      </div>
      <div class="blocos" lang="en">
        {#each blocos as b (b.id)}
          <button class="bloco-palavra" disabled={b.usado || conferido !== null} onclick={() => usar(b)}>{b.w}</button>
        {/each}
      </div>
      {#if conferido === null}
        <button class="botao" onclick={conferir} disabled={!montada.length}>Conferir</button>
      {:else}
        <p class="veredito" class:certo={conferido}>{conferido ? "Certo." : "Era assim:"}</p>
        <p class="frase" lang="en">{atual.en}</p>
        <p class="pt">{atual.pt}</p>
        <button class="botao principal" onclick={proximo}>Próxima</button>
      {/if}
    </section>
  {:else}
    <section class="bloco">
      <h2>{acertos} de {fila.length} na ordem certa</h2>
      <div class="linha"><button class="botao principal" onclick={() => comecar(nivel)}>Outra rodada</button>
        {#if nivel < 4}<button class="botao" onclick={() => comecar(nivel + 1)}>Nível {nivel + 1}</button>{/if}</div>
    </section>
  {/if}
</Exercicio>

<style>
  .escolha, .linha { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .cartao-ex { gap: var(--e3); }
  .montada { min-height: 52px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: var(--e2); border-radius: var(--r-controle); background: var(--papel); box-shadow: inset 0 0 0 1px var(--linha-forte); }
  .vazio { color: var(--grafite); }
  .blocos { display: flex; flex-wrap: wrap; gap: 6px; }
  .bloco-palavra { font: inherit; font-size: var(--t1); padding: 6px 12px; border-radius: var(--r-controle); border: 0; background: var(--superficie); color: var(--tinta); box-shadow: inset 0 0 0 1px var(--linha-forte); cursor: pointer; }
  .bloco-palavra:disabled { opacity: 0.35; cursor: default; }
  .bloco-palavra.usado { background: var(--ritmo-suave); }
  .veredito { font-weight: 650; margin: 0; color: var(--nota-1-texto); }
  .veredito.certo { color: var(--nota-3-texto); }
  .frase { font-size: var(--t1); margin: 0; }
  .pt { color: var(--grafite); margin: 0; }
</style>
