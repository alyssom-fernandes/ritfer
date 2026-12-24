<!--
  Tradução reversa: a frase aparece em português; a pessoa escreve em inglês e compara com a frase
  original (a de onde a tradução veio). Não existe uma única resposta certa: a comparação mostra o
  que coincidiu e o que foi diferente, e a pessoa decide se a dela também serve. É a fase ativa do
  Assimil e o "do português de volta" que as IAs recomendaram. Frases do ditado (Tatoeba).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import EmKana from "../lingua/EmKana.svelte";
  import { ouvirFala } from "../lingua/tocador";
  import Mesa from "./Mesa.svelte";
  import Correcao from "./Correcao.svelte";
  import Fim from "./Fim.svelte";
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { creditoDe } from "./credito";
  import { ditado, embaralhar, nivelDe, type FraseDitado } from "./conteudo";
  import { comparar, type Resultado } from "./comparar";
  import { registrar } from "./armazem";
  import { ouvir, parar } from "./audio";
  import { guardarNivel, nivelGuardado } from "./nivel";

  let { onvoltar }: { onvoltar: () => void } = $props();
  let nivel = $state(1);
  let fila = $state<FraseDitado[]>([]);
  let todas: FraseDitado[] = [];
  let i = $state(0);
  let escrito = $state("");
  let resultado = $state<Resultado | null>(null);
  let campo = $state<HTMLTextAreaElement>();

  onMount(async () => { todas = await ditado(); await comecar((await nivelGuardado()) ?? 1); });
  async function comecar(n: number) {
    nivel = n; i = 0; escrito = ""; resultado = null;
    fila = embaralhar(todas.filter((f) => f.nivel === nivelDe(n) && f.pt)).slice(0, 10);
    await tick(); campo?.focus();
  }
  const atual = $derived(fila[i]);
  async function conferir() {
    if (!atual || resultado || !escrito.trim()) return;
    resultado = await comparar(atual.t, escrito);
    await registrar({ tipo: "escada", item: `reversa:${atual.id}`, ok: resultado.certo, novo: true, detalhe: { modo: "reversa", nivel } });
    void ouvirFala(atual.a, atual.t);
  }
  async function proximo() { parar(); i++; escrito = ""; resultado = null; await tick(); campo?.focus(); }
  function tecla(e: KeyboardEvent) {
    if (e.key !== "Enter" || e.shiftKey) return;
    if (!resultado) { e.preventDefault(); void conferir(); }
  }
  const NIVEIS = ["Fácil", "Médio", "Difícil", "Mais difícil"];
</script>

<Exercicio titulo="Do português de volta" {onvoltar} progresso={atual ? `${i + 1} de ${fila.length}` : ""}
  dica="A frase está em português; escreva em {lingua.nome} e compare com a original. Várias respostas podem servir: a comparação mostra o que foi igual e o que foi diferente, e você decide. Escrever antes de ver é o que fixa.">
  {#if atual}
    <Mesa retorno={resultado ? { estado: resultado.certo ? "certo" : "info", titulo: resultado.certo ? "Igual à original" : `${resultado.acertos} de ${resultado.total} palavras iguais`, anuncio: `A original: ${atual.t}`, acao: proximo, rotulo: i + 1 >= fila.length ? "Terminar" : "Próxima frase" } : null}>
      {#snippet topo()}
        {#if i === 0 && !resultado}
          <div class="v-niveis" role="radiogroup" aria-label="Dificuldade">
            {#each NIVEIS as r, n (n)}<button role="radio" aria-checked={nivel === n + 1} onclick={() => { guardarNivel(n + 1); void comecar(n + 1); }}>{r}</button>{/each}
          </div>
        {/if}
      {/snippet}
      {#snippet frente()}<p class="v-frase">{atual.pt}</p>{/snippet}
      {#snippet verso()}
        <Correcao ops={resultado!.ops} certa={atual.t} {escrito} />
        {#if !resultado!.certo}<p class="v-traducao">Se a sua diz a mesma coisa com outras palavras, ela também serve.</p>{/if}
      {/snippet}
      {#snippet pe()}
        <label class="v-campo"><span>Em {lingua.nome}, antes de ver a original</span>
          <textarea class="curto" bind:this={campo} bind:value={escrito} lang={lingua.id} rows="2" autocapitalize="off" spellcheck="false" enterkeyhint="done" onkeydown={tecla}></textarea></label>
        <EmKana l={lingua.id} t={escrito} />
        <button class="v-grande" onclick={conferir} disabled={!escrito.trim()}>Comparar <kbd>Enter</kbd></button>
      {/snippet}
      {#snippet extra()}<button class="botao" onclick={() => ouvirFala(atual.a, atual.t)}>Ouvir a original</button>{/snippet}
      {#snippet depois()}{#if resultado}<p class="v-credito">{creditoDe(atual)}</p>{/if}{/snippet}
    </Mesa>
  {:else if fila.length}
    <Fim numero={String(fila.length)} titulo="frases escritas" certas={fila.length} total={fila.length}>
      <p>Aqui não há placar: várias respostas podem servir.</p>
      {#snippet acoes()}
        <button class="v-grande" onclick={() => comecar(nivel)}>Outra rodada</button>
        {#if nivel < 4}<button class="v-quieto" onclick={() => comecar(nivel + 1)}>Tentar as mais difíceis</button>{/if}
        <button class="v-quieto" onclick={onvoltar}>Voltar</button>
      {/snippet}
    </Fim>
  {/if}
</Exercicio>

<style>
  .v-niveis { margin: -4px 0 0 2px; }
  .v-campo .curto { min-height: 80px; }
</style>
