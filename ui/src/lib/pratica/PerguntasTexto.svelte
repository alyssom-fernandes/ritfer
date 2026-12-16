<!--
  As perguntas sobre um texto, uma por vez: lacuna, ordem das frases e "qual frase está no
  texto". Ao terminar, devolve quantas acertou.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { embaralhar } from "./conteudo";
  import type { Pergunta } from "./leitura";

  let { perguntas, onfim }: { perguntas: Pergunta[]; onfim: (acertos: number, total: number) => void } = $props();
  let i = $state(0);
  let acertos = $state(0);
  let resposta = $state<string | null>(null);
  let ordem = $state<number[]>([]);
  let pilha = $state<number[]>([]);
  const atual = $derived(perguntas[i]);
  $effect(() => {
    const p = perguntas[i];
    if (p?.tipo === "ordem") { pilha = embaralhar(p.frases.map((_, k) => k)); ordem = []; }
  });

  function responder(o: string) {
    if (resposta !== null || !atual || atual.tipo === "ordem") return;
    resposta = o;
    if (o === atual.certa) acertos++;
  }
  function pegar(k: number) {
    if (resposta !== null || !atual || atual.tipo !== "ordem") return;
    ordem = [...ordem, k]; pilha = pilha.filter((x) => x !== k);
    if (!pilha.length) { const ok = ordem.every((x, n) => x === n); resposta = ok ? "ok" : "erro"; if (ok) acertos++; }
  }
  function proximo() {
    resposta = null;
    if (i + 1 >= perguntas.length) onfim(acertos, perguntas.length);
    else i++;
  }
</script>

{#if atual}
  <section class="bloco perguntas" aria-live="polite">
    <p class="conta">Pergunta {i + 1} de {perguntas.length}</p>
    {#if atual.tipo === "lacuna"}
      <p class="enunciado">Complete com a palavra do texto:</p>
      <p class="frase" lang="en">{atual.antes} <span class="lacuna">{resposta ? atual.certa : "____"}</span> {atual.depois}</p>
      <div class="ops">{#each atual.opcoes as o (o)}<button class="botao" lang="en" disabled={resposta !== null} class:certa={resposta !== null && o === atual.certa} class:errada={resposta === o && o !== atual.certa} onclick={() => responder(o)}>{o}</button>{/each}</div>
    {:else if atual.tipo === "esta"}
      <p class="enunciado">Qual destas frases está no texto?</p>
      <div class="ops col">{#each atual.opcoes as o (o)}<button class="botao op" lang="en" disabled={resposta !== null} class:certa={resposta !== null && o === atual.certa} class:errada={resposta === o && o !== atual.certa} onclick={() => responder(o)}>{o}</button>{/each}</div>
    {:else}
      <p class="enunciado">Ponha estas frases na ordem do texto:</p>
      <ol class="montadas">{#each ordem as k, n (k)}<li class:certa={resposta !== null && k === n} class:errada={resposta !== null && k !== n} lang="en">{atual.frases[k]}</li>{/each}</ol>
      <div class="ops col">{#each pilha as k (k)}<button class="botao op" lang="en" onclick={() => pegar(k)}>{atual.frases[k]}</button>{/each}</div>
      {#if resposta === "erro"}<ol class="certas" lang="en">{#each atual.frases as f (f)}<li>{f}</li>{/each}</ol>{/if}
    {/if}
    {#if resposta !== null}
      <p class="veredito" class:ok={resposta === "ok" || (atual.tipo !== "ordem" && resposta === atual.certa)}>
        {resposta === "ok" || (atual.tipo !== "ordem" && resposta === atual.certa) ? "Certo." : "Não era essa."}
      </p>
      <button class="botao principal" onclick={proximo}>{i + 1 >= perguntas.length ? "Ver o resultado" : "Próxima"}</button>
    {/if}
  </section>
{/if}

<style>
  .perguntas { gap: var(--e3); }
  .conta { font-variant-numeric: tabular-nums; }
  .enunciado { color: var(--tinta) !important; font-weight: 600; font-size: var(--t0) !important; }
  .frase { font-size: var(--t1); margin: 0; line-height: 1.5; }
  .lacuna { border-bottom: 2px solid var(--marca); padding: 0 6px; font-weight: 700; color: var(--marca); }
  .ops { display: flex; flex-wrap: wrap; gap: var(--e2); }
  .ops.col { display: grid; }
  .op { justify-content: flex-start; text-align: left; }
  .botao:disabled { opacity: 1; }
  .certa { box-shadow: inset 0 0 0 2px var(--nota-3) !important; }
  .errada { box-shadow: inset 0 0 0 2px var(--nota-1) !important; }
  .montadas { margin: 0; padding-left: 1.4em; display: grid; gap: 4px; }
  .montadas li { padding: 4px 8px; border-radius: var(--r-mini); }
  .certas { margin: 0; padding-left: 1.4em; color: var(--grafite); }
  .veredito { font-weight: 650; color: var(--nota-1-texto) !important; font-size: var(--t0) !important; }
  .veredito.ok { color: var(--nota-3-texto) !important; }
  .perguntas > .botao { justify-self: start; }
</style>
