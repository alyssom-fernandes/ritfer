<!--
  Palavras fracas: a frase aparece escrita com lacunas só nas palavrinhas que a fala rápida engole
  (artigos, preposições, auxiliares, pronomes: "a", "to", "have", "them"). A pessoa ouve e preenche.
  É o ditado seletivo: o resto da frase está à vista, a atenção vai toda para o que costuma sumir.
  Frases do ditado (Tatoeba, CC BY 2.0 FR, com o crédito de cada uma) e o áudio gerado delas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Retorno from "./Retorno.svelte";
  import { audio, ditado, embaralhar, type FraseDitado } from "./conteudo";
  import { registrar } from "./armazem";
  import { ouvir, parar } from "./audio";
  import { tremer } from "../movimento.svelte";

  let { onvoltar }: { onvoltar: () => void } = $props();

  const FRACAS = new Set(["a", "an", "the", "to", "of", "in", "on", "at", "for", "from", "with", "and", "but", "or", "is", "are", "was", "were", "am", "be", "been", "has", "have", "had", "do", "does", "did", "can", "could", "will", "would", "should", "him", "her", "them", "us", "it", "you", "your", "his", "there", "that", "some", "as", "than"]);
  interface Peca { t: string; lacuna: boolean }
  let fila = $state<FraseDitado[]>([]);
  let i = $state(0);
  let pecas = $state<Peca[]>([]);
  let respostas = $state<string[]>([]);
  let conferido = $state(false);
  let acertos = $state(0);
  let bloco = $state<HTMLElement>();

  onMount(async () => {
    const todas = await ditado();
    // frases com 2 a 5 palavras fracas, dos níveis 1 a 3
    fila = embaralhar(todas.filter((f) => f.nivel <= 3 && contar(f.en) >= 2 && contar(f.en) <= 5)).slice(0, 10);
    preparar();
  });
  const contar = (en: string) => en.split(/\s+/).filter((w) => FRACAS.has(limpa(w))).length;
  const limpa = (w: string) => w.toLowerCase().replace(/[^a-z']/g, "");

  const atual = $derived(fila[i]);
  async function preparar() {
    conferido = false;
    if (!atual) return;
    pecas = atual.en.split(/(\s+)/).map((t) => ({ t, lacuna: FRACAS.has(limpa(t)) }));
    respostas = pecas.map(() => "");
    await tick();
    bloco?.querySelector<HTMLInputElement>("input")?.focus();
    void ouvir(audio.ditado(atual.id), atual.en);
  }
  // a lacuna mantém a pontuação colada à palavra fora do campo ("him," → [him] + ",")
  const partes = (t: string) => { const m = /^([^A-Za-z']*)([A-Za-z']+)([^A-Za-z']*)$/.exec(t); return m ? { antes: m[1], palavra: m[2], depois: m[3] } : { antes: "", palavra: t, depois: "" }; };
  const certa = (k: number) => respostas[k].trim().toLowerCase() === partes(pecas[k].t).palavra.toLowerCase();
  const lacunas = $derived(pecas.map((p, k) => (p.lacuna ? k : -1)).filter((k) => k >= 0));
  const todasCertas = $derived(conferido && lacunas.every(certa));

  async function conferir() {
    if (!atual || conferido) return;
    conferido = true;
    if (todasCertas) acertos++;
    else tremer(bloco);
    await registrar({ tipo: "ditado", item: `fracas:${atual.id}`, ok: todasCertas, novo: true, detalhe: { modo: "fracas", certas: lacunas.filter(certa).length, total: lacunas.length } });
  }
  function proximo() { parar(); i++; void preparar(); }
  function tecla(e: KeyboardEvent) {
    if (!atual) return;
    if (e.key === "Enter") { e.preventDefault(); if (!conferido) void conferir(); }
    else if (e.ctrlKey && e.key === " ") { e.preventDefault(); void ouvir(audio.ditado(atual.id), atual.en); }
  }
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo="Palavras fracas" {onvoltar} progresso={atual ? `${i + 1} de ${fila.length}` : ""}
  dica="A frase já está escrita; faltam só as palavrinhas que a fala rápida engole (a, to, have, them). Ouça e preencha. É onde o ouvido do brasileiro mais perde, e o que mais ajuda a entender inglês falado de verdade.">
  {#if atual}
    <section class="bloco cartao-ex">
      <div class="linha">
        <button class="botao principal" onclick={() => ouvir(audio.ditado(atual.id), atual.en)}>Ouvir <kbd>Ctrl+Espaço</kbd></button>
        <button class="botao" onclick={() => ouvir(audio.ditado(atual.id), atual.en, 0.75)}>Ouvir devagar</button>
      </div>
      <p class="frase" lang="en" bind:this={bloco}>
        {#each pecas as p, k (k)}
          {#if p.lacuna}
            {@const pt = partes(p.t)}
            {pt.antes}<input class="lacuna" class:ok={conferido && certa(k)} class:erro={conferido && !certa(k)} bind:value={respostas[k]}
              size={Math.max(2, pt.palavra.length)} readonly={conferido} autocomplete="off" autocapitalize="off" spellcheck="false"
              aria-label="Palavra que falta" />{pt.depois}
          {:else}{p.t}{/if}
        {/each}
      </p>
      {#if !conferido}
        <button class="botao" onclick={conferir}>Conferir <kbd>Enter</kbd></button>
      {:else}
        <Retorno estado={todasCertas ? "certo" : "erro"} titulo={todasCertas ? "Todas certas" : `${lacunas.filter(certa).length} de ${lacunas.length}`} acao={proximo} rotuloAcao="Próxima"
          anuncio={todasCertas ? "" : `A frase é: ${atual.en}`}>
          <p class="frase-certa" lang="en">{atual.en}</p>
          <p class="pt">{atual.pt}</p>
          {#snippet extra()}<button class="botao" onclick={() => ouvir(audio.ditado(atual.id), atual.en, 0.75)}>Ouvir devagar</button>{/snippet}
        </Retorno>
        <p class="credito">Tatoeba #{atual.enId} ({atual.enAutor}), CC BY 2.0 FR</p>
      {/if}
    </section>
  {:else if fila.length}
    <section class="bloco">
      <h2>{acertos} de {fila.length} frases sem erro</h2>
      <p>Repetir com frases novas mostra se o ouvido está pegando as palavrinhas.</p>
      <button class="botao principal" onclick={() => { i = 0; acertos = 0; fila = embaralhar(fila); void preparar(); }}>Outra rodada</button>
    </section>
  {:else}
    <p class="aviso" aria-busy="true">Preparando as frases…</p>
  {/if}
</Exercicio>

<style>
  .cartao-ex { gap: var(--e3); }
  .linha { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .frase { font-size: var(--t1); line-height: 2.2; margin: 0; max-width: none; }
  .lacuna { font: inherit; text-align: center; border: 0; border-bottom: 2px solid var(--ritmo); background: var(--ritmo-suave); color: var(--tinta); border-radius: 4px 4px 0 0; padding: 0 4px; margin: 0 2px; }
  .lacuna.ok { border-color: var(--certo); background: var(--certo-fundo); }
  .lacuna.erro { border-color: var(--erro); background: var(--erro-fundo); }
  .frase-certa { font-size: var(--t1); margin: 0; }
  .pt, .credito { color: var(--grafite); margin: 0; }
  .credito { font-size: var(--t-1); }
  .botao { justify-self: start; }
  .aviso { color: var(--grafite); }
</style>
