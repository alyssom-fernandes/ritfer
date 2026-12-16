<!--
  Reconstruir (dictogloss): ouvir duas vezes um trecho curto de uma história (2 a 4 frases, cerca
  de 20 a 45 palavras), anotar palavras-chave enquanto ouve e reescrever o trecho com as suas
  palavras e a gramática certa. A comparação mostra o que ficou e o que sumiu, com destaque para as
  palavras pequenas que o brasileiro mais perde ao ouvir (artigos, preposições, auxiliares).
  Os trechos vêm dos textos próprios com áudio (CC0). Fora do FSRS; o resultado fica no aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Retorno from "./Retorno.svelte";
  import { audio, embaralhar, textosAudio } from "./conteudo";
  import { comparar, type Resultado } from "./comparar";
  import { eventos, registrar } from "./armazem";
  import { ouvir, parar } from "./audio";

  let { onvoltar }: { onvoltar: () => void } = $props();

  interface Trecho { id: string; inicio: number; frases: string[] }
  let trechos: Trecho[] = [];
  let trecho = $state<Trecho | null>(null);
  let fase = $state<"ouvir" | "escrever" | "comparado">("ouvir");
  let escutas = $state(0);
  let tocando = $state(false);
  let notas = $state("");
  let escrito = $state("");
  let resultado = $state<Resultado | null>(null);
  let carregado = $state(false);
  let campo = $state<HTMLTextAreaElement>();

  /** artigos, preposições, auxiliares e pronomes: o que mais some numa reconstrução */
  const PEQUENAS = new Set(["a", "an", "the", "to", "of", "in", "on", "at", "for", "with", "from", "by", "about", "is", "are", "was", "were", "am", "be", "been", "has", "have", "had", "do", "does", "did", "will", "would", "can", "could", "it", "that", "this", "there", "some", "any"]);

  onMount(async () => {
    const [m, evs] = await Promise.all([textosAudio(), eventos({ tipo: "reconstruir" })]);
    const feitos = new Set(evs.map((e) => e.item));
    for (const [id, t] of Object.entries(m)) {
      // janelas de frases seguidas com 20 a 45 palavras
      for (let i = 0; i < t.frases.length; i += 3) {
        const frases: string[] = [];
        let n = 0;
        for (let j = i; j < t.frases.length && frases.length < 4; j++) {
          frases.push(t.frases[j].t);
          n += t.frases[j].t.split(/\s+/).length;
          if (n >= 20) break;
        }
        if (n >= 14 && n <= 50 && !feitos.has(`${id}:${i}`)) trechos.push({ id, inicio: i, frases });
      }
    }
    trechos = embaralhar(trechos);
    carregado = true;
    proximo();
  });

  function proximo() {
    parar();
    trecho = trechos.shift() ?? null;
    fase = "ouvir"; escutas = 0; notas = ""; escrito = ""; resultado = null;
  }

  async function escutar() {
    if (!trecho || tocando) return;
    tocando = true;
    for (let k = 0; k < trecho.frases.length; k++) {
      if (!(await ouvir(audio.texto(trecho.id, trecho.inicio + k), trecho.frases[k]))) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    tocando = false;
    escutas++;
  }

  async function escrever() {
    parar();
    fase = "escrever";
    escrito = notas.trim() ? notas.trim() + " " : "";
    await tick();
    campo?.focus();
  }

  async function conferir() {
    if (!trecho || !escrito.trim()) return;
    resultado = await comparar(trecho.frases.join(" "), escrito);
    fase = "comparado";
    await registrar({ tipo: "reconstruir", item: `${trecho.id}:${trecho.inicio}`, ok: resultado.acertos / Math.max(1, resultado.total) >= 0.8, novo: true,
      detalhe: { acertos: resultado.acertos, total: resultado.total } });
  }

  const sumiram = $derived(resultado ? [...new Set(resultado.ops.filter((o) => o.tipo === "falta" && PEQUENAS.has(o.esperado)).map((o) => (o as { esperado: string }).esperado))] : []);
  const pct = $derived(resultado ? Math.round((resultado.acertos / Math.max(1, resultado.total)) * 100) : 0);

  function tecla(e: KeyboardEvent) {
    if (fase === "escrever" && e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void conferir(); }
    else if (fase === "comparado" && e.key === "Enter" && !(e.target as HTMLElement)?.closest?.("textarea")) { e.preventDefault(); proximo(); }
  }
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo="Reconstruir" onvoltar={() => { parar(); onvoltar(); }}
  dica="Ouça o trecho duas vezes, anote só palavras-chave e depois reescreva o trecho inteiro, com a gramática certa. Não precisa ser palavra por palavra: o objetivo é notar o que você não percebeu ao ouvir (artigos, preposições, terminações).">
  {#if !carregado}
    <p class="aviso" aria-busy="true">Preparando os trechos…</p>
  {:else if !trecho}
    <section class="bloco"><p>Você já reconstruiu todos os trechos disponíveis. Eles voltam quando houver textos novos com áudio.</p></section>
  {:else}
    <section class="bloco cartao-ex">
      {#if fase === "ouvir"}
        <p class="passo">1. Ouça {escutas === 0 ? "a primeira vez" : escutas === 1 ? "a segunda vez" : "de novo, se quiser"} ({trecho.frases.length} frases).</p>
        <div class="linha">
          <button class="botao principal" onclick={escutar} disabled={tocando}>{tocando ? "Tocando…" : "Ouvir"}</button>
          <button class="botao" onclick={escrever} disabled={escutas < 1 || tocando}>Reescrever <kbd>{escutas < 2 ? "depois de ouvir" : "agora"}</kbd></button>
        </div>
        <label class="rot" for="rec-notas">Palavras-chave (só o essencial, enquanto ouve)</label>
        <input id="rec-notas" class="campo" lang="en" bind:value={notas} autocomplete="off" spellcheck="false" placeholder="ex.: Maria, bus, late, boss" />
      {:else if fase === "escrever"}
        <label class="passo" for="rec-texto">2. Reescreva o trecho inteiro em inglês</label>
        <textarea id="rec-texto" bind:this={campo} class="campo area" lang="en" rows="5" bind:value={escrito} spellcheck="false"></textarea>
        <div class="linha">
          <button class="botao principal" onclick={conferir} disabled={!escrito.trim()}>Comparar <kbd>Ctrl+Enter</kbd></button>
        </div>
      {:else if resultado}
        <Retorno estado={pct >= 80 ? "certo" : pct >= 50 ? "quase" : "erro"} titulo="{pct} % do trecho reconstruído" acao={proximo} rotuloAcao="Próximo trecho"
          anuncio={sumiram.length ? `Sumiram: ${sumiram.join(", ")}` : ""}>
          <p class="rot">O original, com o que ficou e o que sumiu</p>
          <p class="diff" lang="en">
            {#each resultado.ops as op, k (k)}
              {#if op.tipo === "ok"}<span class="ok">{op.esperado}</span>
              {:else if op.tipo === "troca"}<span class="troca" title="Você escreveu {op.digitado}">{op.esperado}</span>
              {:else if op.tipo === "falta"}<span class="falta" class:pequena={PEQUENAS.has(op.esperado)}>{op.esperado}</span>
              {/if}{" "}
            {/each}
          </p>
          {#if sumiram.length}<p><strong>Palavras pequenas que sumiram:</strong> <span lang="en">{sumiram.join(", ")}</span>. São as que a fala rápida engole; vale ouvir de novo prestando atenção nelas.</p>{/if}
          <p class="rot">O que você escreveu</p>
          <p class="seu" lang="en">{escrito}</p>
          {#snippet extra()}<button class="botao" onclick={escutar} disabled={tocando}>Ouvir de novo</button>{/snippet}
        </Retorno>
      {/if}
    </section>
  {/if}
</Exercicio>

<style>
  .cartao-ex { gap: var(--e3); }
  .linha { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .passo { font-weight: 650; margin: 0; }
  .rot { color: var(--grafite); font-size: var(--t-1); margin: 0; }
  .campo { font: inherit; font-size: var(--t1); padding: 12px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); }
  .area { resize: vertical; min-height: 7rem; line-height: 1.5; }
  .diff { font-size: var(--t1); line-height: 1.7; margin: 0; }
  .ok { color: var(--certo-texto); }
  .troca { color: var(--quase-texto); font-weight: 650; text-decoration: underline dotted; }
  .falta { color: var(--erro-texto); font-weight: 650; text-decoration: underline wavy; }
  .falta.pequena { background: var(--erro-fundo); border-radius: 4px; padding: 0 2px; }
  .seu { color: var(--grafite); margin: 0; }
  .aviso { color: var(--grafite); }
  .botao kbd { font-size: var(--t-1); }
</style>
