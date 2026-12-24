<!--
  Destaques que voltam: as frases marcadas no leitor voltam espaçadas, com uma palavra escondida.
  Escrever a palavra é opcional (dá para só pensar e revelar). Lembrou ou não: a escada de dias
  sobe ou recomeça. Fila própria, fora do FSRS e dos cartões.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import EmKana from "../lingua/EmKana.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Mesa from "./Mesa.svelte";
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { destaques, gravacaoDe, lacuna, removerDestaque, responderDestaque, vencidos, type Destaque } from "./destaques";
  import { ouvirFala } from "../lingua/tocador";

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

  const tocar = async () => { const d = atual; if (d) await ouvirFala(await gravacaoDe(d), d.frase); };
  function revelar() { revelado = true; void tocar(); }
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
    <p class="v-traducao" aria-busy="true">Abrindo…</p>
  {:else if !atual}
    <div class="v-vazio"><i></i>
      <h2 class="v-pergunta">{fila.length ? "Pronto por hoje" : total ? "Nenhuma frase volta hoje" : "Nenhuma frase destacada"}</h2>
      <p class="v-explica">{#if total}Você tem {total} {total === 1 ? "frase destacada" : "frases destacadas"}. {/if}No leitor, toque numa palavra, abra “Mais sobre a palavra” e use “Destacar a frase” para reencontrar a frase aqui.</p>
      <button class="v-contorno" onclick={onvoltar}>Voltar</button>
    </div>
  {:else}
    <Mesa retorno={revelado || !buraco ? { estado: !buraco || !escrito.trim() ? "info" : acertou ? "certo" : "quase", titulo: !buraco ? "Você lembrava desta frase?" : acertou ? "Certo" : escrito.trim() ? `Você escreveu “${escrito.trim()}”` : "A palavra que faltava", acao: () => responder(true), rotulo: "Lembrei" } : null}>
      {#snippet frente()}
        {#if buraco}<p class="v-frase" lang={lingua.id}><NaLingua t={buraco.antes} /><span class="buraco">{buraco.palavra[0]}<i style:width="{Math.max(2, buraco.palavra.length - 1) * 0.55}em"></i></span>{buraco.depois}</p>{/if}
        <p class="v-traducao">{atual.fonte}</p>
      {/snippet}
      {#snippet verso()}
        <p class="v-frase" lang={lingua.id}>{#if buraco}{buraco.antes}<b>{buraco.palavra}</b>{buraco.depois}{:else}{atual.frase}{/if}</p>
        <p class="v-traducao">{atual.fonte}</p>
      {/snippet}
      {#snippet pe()}
        <label class="v-campo"><span>Que palavra falta?</span>
          <input bind:this={campo} bind:value={escrito} lang={lingua.id} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" /></label>
        <EmKana l={lingua.id} t={escrito} />
        <button class="v-grande" onclick={revelar}>{escrito.trim() ? "Conferir" : "Mostrar"} <kbd>Enter</kbd></button>
      {/snippet}
      {#snippet extra()}
        <button class="botao" onclick={() => responder(false)}>Não lembrei</button>
        <button class="botao" onclick={() => tocar()}>Ouvir</button>
      {/snippet}
      {#snippet depois()}{#if revelado}<button class="v-quieto" onclick={tirar}>Tirar dos destaques</button>{/if}{/snippet}
    </Mesa>
  {/if}
</Exercicio>

<style>
  .buraco { white-space: nowrap; }
  .buraco i { display: inline-block; height: 1em; margin-left: 2px; border-bottom: 3px solid var(--dobra); vertical-align: baseline; }
  .v-frase b { font-weight: 800; text-decoration: underline; text-decoration-color: var(--grifo); text-decoration-thickness: 3px; text-underline-offset: 6px; }
</style>
