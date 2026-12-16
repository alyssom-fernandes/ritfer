<!--
  Tradução reversa: a frase aparece em português; a pessoa escreve em inglês e compara com a frase
  original (a de onde a tradução veio). Não existe uma única resposta certa: a comparação mostra o
  que coincidiu e o que foi diferente, e a pessoa decide se a dela também serve. É a fase ativa do
  Assimil e o "do português de volta" que as IAs recomendaram. Frases do ditado (Tatoeba).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Retorno from "./Retorno.svelte";
  import { audio, ditado, embaralhar, type FraseDitado } from "./conteudo";
  import { comparar, type Resultado } from "./comparar";
  import { registrar } from "./armazem";
  import { ouvir, parar } from "./audio";

  let { onvoltar }: { onvoltar: () => void } = $props();
  let nivel = $state(1);
  let fila = $state<FraseDitado[]>([]);
  let todas: FraseDitado[] = [];
  let i = $state(0);
  let escrito = $state("");
  let resultado = $state<Resultado | null>(null);
  let campo = $state<HTMLTextAreaElement>();

  onMount(async () => { todas = await ditado(); comecar(1); });
  async function comecar(n: number) {
    nivel = n; i = 0; escrito = ""; resultado = null;
    fila = embaralhar(todas.filter((f) => f.nivel === n && f.pt)).slice(0, 10);
    await tick(); campo?.focus();
  }
  const atual = $derived(fila[i]);
  async function conferir() {
    if (!atual || resultado || !escrito.trim()) return;
    resultado = await comparar(atual.en, escrito);
    await registrar({ tipo: "escada", item: `reversa:${atual.id}`, ok: resultado.certo, novo: true, detalhe: { modo: "reversa", nivel } });
    void ouvir(audio.ditado(atual.id), atual.en);
  }
  async function proximo() { parar(); i++; escrito = ""; resultado = null; await tick(); campo?.focus(); }
  function tecla(e: KeyboardEvent) {
    if (e.key !== "Enter" || e.shiftKey) return;
    if (!resultado) { e.preventDefault(); void conferir(); }
  }
  const NIVEIS = ["Fácil", "Médio", "Difícil", "Mais difícil"];
</script>

<Exercicio titulo="Do português de volta" {onvoltar} progresso={atual ? `${i + 1} de ${fila.length}` : ""}
  dica="A frase está em português; escreva em inglês e compare com a original. Várias respostas podem servir: a comparação mostra o que foi igual e o que foi diferente, e você decide. Escrever antes de ver é o que fixa.">
  <div class="niveis" role="group" aria-label="Nível">
    {#each NIVEIS as r, n (n)}<button class="filtro" aria-pressed={nivel === n + 1} onclick={() => comecar(n + 1)}>{r}</button>{/each}
  </div>
  {#if atual}
    <section class="bloco cartao-ex">
      <p class="pt-grande">{atual.pt}</p>
      <label class="so-leitor" for="reversa-campo">Em inglês</label>
      <textarea id="reversa-campo" bind:this={campo} bind:value={escrito} class="campo" lang="en" rows="2" spellcheck="false" readonly={!!resultado}
        placeholder="Escreva em inglês e aperte Enter" onkeydown={tecla}></textarea>
      {#if !resultado}
        <button class="botao" onclick={conferir} disabled={!escrito.trim()}>Comparar <kbd>Enter</kbd></button>
      {:else}
        <Retorno estado={resultado.certo ? "certo" : "info"} titulo={resultado.certo ? "Igual à original" : `${resultado.acertos} de ${resultado.total} palavras iguais à original`}
          acao={proximo} rotuloAcao="Próxima" anuncio={`A original: ${atual.en}`}>
          <dl class="linhas">
            <dt>A original</dt><dd class="original" lang="en">{atual.en}</dd>
            <dt>A sua</dt><dd class="sua" lang="en">{escrito}</dd>
          </dl>
          {#if !resultado.certo}<p class="nota">Se a sua diz a mesma coisa com outras palavras, ela também serve. Compare a ordem das palavras e as palavrinhas (artigos, preposições).</p>{/if}
          {#snippet extra()}<button class="botao" onclick={() => ouvir(audio.ditado(atual.id), atual.en)}>Ouvir a original</button>{/snippet}
        </Retorno>
        <p class="credito">Tatoeba #{atual.enId} ({atual.enAutor}) e #{atual.ptId} ({atual.ptAutor}), CC BY 2.0 FR</p>
      {/if}
    </section>
  {:else if fila.length}
    <section class="bloco"><p>Rodada feita.</p><button class="botao principal" onclick={() => comecar(nivel)}>Outra rodada</button></section>
  {/if}
</Exercicio>

<style>
  .niveis { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .filtro { font: inherit; font-size: var(--t-1); font-weight: 600; border: 1px solid var(--linha-forte); background: none; color: var(--grafite); border-radius: 999px; padding: 6px 14px; min-height: 36px; cursor: pointer; }
  .filtro[aria-pressed="true"] { background: var(--marca); border-color: var(--marca); color: var(--marca-tinta); }
  .cartao-ex { gap: var(--e3); }
  .pt-grande { font-size: var(--t2); font-weight: 600; margin: 0; line-height: 1.35; }
  .campo { font: inherit; font-size: var(--t1); padding: 12px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); resize: vertical; }
  .linhas { display: grid; grid-template-columns: max-content 1fr; gap: var(--e1) var(--e3); margin: 0; }
  .linhas dt { color: var(--grafite); font-size: var(--t-1); }
  .linhas dd { margin: 0; }
  .original { font-size: var(--t1); font-weight: 650; }
  .sua { color: var(--grafite); }
  .nota, .credito { color: var(--grafite); margin: 0; }
  .credito { font-size: var(--t-1); }
  .botao { justify-self: start; }
  @media (max-width: 32.5em) { .linhas { grid-template-columns: 1fr; } }
</style>
