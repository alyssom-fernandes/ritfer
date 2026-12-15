<!--
  Ritfer: o teste rápido de vocabulário (a semente das palavras conhecidas).
  Mostra palavras de várias faixas de frequência e algumas palavras inventadas; quem
  marca palavra inventada como conhecida tem a estimativa corrigida para baixo (a ideia do
  LexTALE). O resultado vira uma marca "semente" com a faixa estimada: as N palavras mais
  frequentes passam a contar como "supostas conhecidas" (nunca como aprendidas).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Dica from "../Dica.svelte";
  import { onMount } from "svelte";
  import { marcar, type Conhecimento } from "./conhecidas";
  import { frequencia, dicionario } from "./pacote";

  let { onfim }: { onfim: (k: Conhecimento | null) => void } = $props();

  const FAIXAS = [250, 500, 1000, 2000, 3000, 4500, 6500, 9000];
  // palavras inventadas com cara de inglês (não existem no dicionário; conferido ao montar)
  const INVENTADAS = ["plimber", "drossle", "quorble", "fendish", "stravel", "mungle", "brintor", "sploven"];
  interface Item { w: string; faixa: number | null }
  let itens = $state<Item[]>([]);
  let sei = $state(new Set<string>());
  let resultado = $state<number | null>(null);

  onMount(async () => {
    const [freq, dic] = await Promise.all([frequencia(), dicionario()]);
    const lista = [...freq.keys()];
    const escolhidos: Item[] = [];
    let ini = 0;
    for (const f of FAIXAS) {
      const pool = lista.slice(ini, f).filter((w) => w.length >= 4 && dic[w]);
      for (let n = 0; n < 5 && pool.length; n++) escolhidos.push({ w: pool.splice(Math.floor(Math.random() * pool.length), 1)[0], faixa: f });
      ini = f;
    }
    for (const w of INVENTADAS.filter((w) => !dic[w]).slice(0, 6)) escolhidos.push({ w, faixa: null });
    itens = escolhidos.sort(() => Math.random() - 0.5);
  });

  function alternar(w: string) {
    const s = new Set(sei);
    s.has(w) ? s.delete(w) : s.add(w);
    sei = s;
  }
  function calcular() {
    // a maior faixa em que a pessoa conhece ao menos 4 de 5; cada inventada "conhecida" desce uma faixa
    let faixa = 0;
    for (const f of FAIXAS) {
      const daFaixa = itens.filter((x) => x.faixa === f);
      if (daFaixa.filter((x) => sei.has(x.w)).length >= 4) faixa = f; else break;
    }
    const falsos = itens.filter((x) => x.faixa === null && sei.has(x.w)).length;
    const idx = Math.max(-1, FAIXAS.indexOf(faixa) - falsos);
    resultado = idx >= 0 ? FAIXAS[idx] : 0;
  }
  async function guardar() {
    if (resultado === null) return;
    onfim(await marcar([{ t: "semente", faixa: resultado }]));
  }
</script>

<div class="semente">
  <button class="voltar-pagina" onclick={() => onfim(null)}>‹ Voltar</button>
  <h1 tabindex="-1" class="com-dica">Teste de vocabulário <Dica rotulo="Por que há palavras que não existem" texto="Algumas palavras da lista não existem: elas servem para calibrar o resultado. Seja honesto; leva um minuto." /></h1>
  {#if resultado === null}
    <p class="sub">Toque nas palavras que você <strong>sabe o que significam</strong>.</p>
    <div class="palavras" lang="en">
      {#each itens as it (it.w)}
        <button class:sei={sei.has(it.w)} aria-pressed={sei.has(it.w)} onclick={() => alternar(it.w)}>{it.w}</button>
      {/each}
    </div>
    <button class="primario" onclick={calcular} disabled={!itens.length}>Ver o resultado</button>
  {:else}
    <p class="resultado">
      {#if resultado}
        Você deve conhecer boa parte das <strong>{resultado.toLocaleString("pt-BR")}</strong> palavras mais frequentes do inglês.
      {:else}
        Você está começando: o app vai considerar só o que estiver nos seus cartões.
      {/if}
    </p>
    <p class="nota">É uma estimativa. Essas palavras contam como "supostas conhecidas" para ordenar frases e medir textos; nunca como aprendidas. Você pode refazer o teste quando quiser, e o "já sei" ajusta palavra por palavra.</p>
    <div class="linha">
      <button class="primario" onclick={guardar}>Usar este resultado</button>
      <button onclick={() => { resultado = null; sei = new Set(); }}>Refazer</button>
    </div>
  {/if}
</div>

<style>
  .semente { max-width: 720px; }
  h1 { font-size: var(--t5); margin: var(--e3) 0 var(--e2); }
  .sub, .nota { color: var(--grafite); }
  .nota { font-size: var(--t-1); }
  .linha button, .palavras button {
    font: inherit; border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta);
    padding: 8px 14px; border-radius: var(--r-controle); cursor: pointer;
  }
  .palavras { display: flex; flex-wrap: wrap; gap: var(--e2); margin: var(--e4) 0; }
  .palavras button { border-radius: 999px; font-size: 1.05rem; }
  .palavras button.sei { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); }
  .primario { background: var(--marca) !important; color: var(--marca-tinta) !important; border: 1px solid var(--marca) !important; font: inherit; font-weight: 600; padding: 10px 16px; border-radius: var(--r-controle); cursor: pointer; }
  .primario:disabled { opacity: 0.5; }
  .resultado { font-size: var(--t2); }
  .linha { display: flex; gap: var(--e2); flex-wrap: wrap; }
</style>
