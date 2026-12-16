<!--
  Destaques que voltam: as frases marcadas no leitor voltam espaçadas, com uma palavra escondida.
  Escrever a palavra é opcional (dá para só pensar e revelar). Lembrou ou não: a escada de dias
  sobe ou recomeça. Fila própria, fora do FSRS e dos cartões.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Retorno from "./Retorno.svelte";
  import { destaques, lacuna, removerDestaque, responderDestaque, vencidos, type Destaque } from "./destaques";
  import { ouvir } from "./audio";

  let { onvoltar }: { onvoltar: () => void } = $props();
  let fila = $state<Destaque[]>([]);
  let total = $state(0);
  let i = $state(0);
  let escrito = $state("");
  let revelado = $state(false);
  let carregado = $state(false);
  let campo = $state<HTMLInputElement>();

  onMount(async () => {
    [fila, total] = await Promise.all([vencidos(), destaques().then((l) => l.length)]);
    carregado = true;
    await tick(); campo?.focus();
  });
  const atual = $derived(fila[i]);
  const buraco = $derived(atual ? lacuna(atual.frase, atual.vezes) : null);
  const acertou = $derived(!!buraco && escrito.trim().toLowerCase() === buraco.palavra.toLowerCase());

  function revelar() { revelado = true; if (atual?.url || atual) void ouvir(atual.url ?? null, atual.frase); }
  async function responder(lembrou: boolean) {
    if (!atual) return;
    await responderDestaque(atual.id, lembrou);
    i++; escrito = ""; revelado = false;
    await tick(); campo?.focus();
  }
  async function tirar() {
    if (!atual) return;
    await removerDestaque(atual.id);
    fila = fila.filter((d) => d.id !== atual.id); total--; escrito = ""; revelado = false;
  }
  function tecla(e: KeyboardEvent) {
    if (!atual || e.key !== "Enter") return;
    e.preventDefault();
    if (!revelado) revelar();
  }
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo="Destaques que voltam" {onvoltar} progresso={atual ? `${i + 1} de ${fila.length}` : ""}
  dica="As frases que você destacou no leitor voltam em 1, 3, 7, 14, 30, 60 e 120 dias, com uma palavra escondida. Não é cartão: não mexe nas revisões. Lembrou, a próxima volta demora mais; não lembrou, volta amanhã.">
  {#if !carregado}
    <p class="aviso" aria-busy="true">Abrindo…</p>
  {:else if !atual}
    <section class="bloco">
      <p>{total ? `Nenhum destaque para hoje (${total} guardados).` : "Nenhum destaque ainda."} No leitor, toque numa palavra e use <strong>Destacar a frase</strong> para guardar uma frase que você quer reencontrar.</p>
    </section>
  {:else}
    <section class="bloco cartao-ex">
      <p class="fonte">{atual.fonte}</p>
      {#if buraco && !revelado}
        <p class="frase" lang="en">{buraco.antes}<span class="buraco">{buraco.palavra[0]}{"_".repeat(Math.max(2, buraco.palavra.length - 1))}</span>{buraco.depois}</p>
        <label class="so-leitor" for="dest-campo">A palavra que falta</label>
        <input id="dest-campo" bind:this={campo} bind:value={escrito} class="campo" lang="en" autocomplete="off" spellcheck="false" placeholder="A palavra que falta (ou só pense) e Enter" />
        <button class="botao" onclick={revelar}>Mostrar <kbd>Enter</kbd></button>
      {:else}
        <Retorno estado={!buraco ? "info" : acertou ? "certo" : escrito.trim() ? "erro" : "info"}
          titulo={!buraco ? "A frase" : acertou ? "Isso" : escrito.trim() ? `Era "${buraco.palavra}"` : `A palavra: "${buraco.palavra}"`}
          acao={() => responder(true)} rotuloAcao="Lembrei" atalho="">
          <p class="frase" lang="en">{atual.frase}</p>
          {#snippet extra()}
            <button class="botao" onclick={() => responder(false)}>Não lembrei</button>
            <button class="botao" onclick={() => ouvir(atual.url ?? null, atual.frase)}>Ouvir</button>
            <button class="botao discreto" onclick={tirar}>Tirar dos destaques</button>
          {/snippet}
        </Retorno>
      {/if}
    </section>
  {/if}
</Exercicio>

<style>
  .cartao-ex { gap: var(--e3); }
  .fonte { color: var(--grafite); font-size: var(--t-1); margin: 0; }
  .frase { font-size: var(--t2); line-height: 1.4; margin: 0; max-width: none; }
  .buraco { color: var(--ritmo); font-weight: 700; letter-spacing: 0.08em; }
  .campo { font: inherit; font-size: var(--t1); padding: 12px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); }
  .botao { justify-self: start; }
  .discreto { color: var(--grafite); }
  .aviso { color: var(--grafite); }
</style>
