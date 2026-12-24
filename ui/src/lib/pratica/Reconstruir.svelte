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
  import { lingua } from "../lingua/atual.svelte";
  import EmKana from "../lingua/EmKana.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Mesa from "./Mesa.svelte";
  import BotaoOuvir from "./BotaoOuvir.svelte";
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { frequencia, textos } from "../idioma/pacote";
  import { ouvirFala } from "../lingua/tocador";
  import { palavras } from "../lingua/texto";
  import { frasesDoTexto, type FraseTexto } from "./leitura";
  import { embaralhar } from "./conteudo";
  import { comparar, type Resultado } from "./comparar";
  import { eventos, registrar } from "./armazem";
  import { parar } from "./audio";

  let { onvoltar }: { onvoltar: () => void } = $props();

  interface Trecho { id: string; inicio: number; frases: FraseTexto[] }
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

  /** as 60 palavras mais comuns da língua (artigos, preposições, pronomes): o que mais some numa reconstrução */
  let comuns = $state.raw<Map<string, number>>(new Map());
  const pequena = (w: string) => (comuns.get(w) ?? 1e9) <= 60;

  onMount(async () => {
    const [ts, evs, pos] = await Promise.all([textos(), eventos({ tipo: "reconstruir" }), frequencia().catch(() => new Map<string, number>())]);
    comuns = pos;
    const feitos = new Set(evs.map((e) => e.item));
    for (const x of ts) {
      if (x.fonte) continue;
      const id = x.id, t = { frases: frasesDoTexto(x) };
      // janelas de frases seguidas com 20 a 45 palavras
      for (let i = 0; i < t.frases.length; i += 3) {
        const frases: FraseTexto[] = [];
        let n = 0;
        for (let j = i; j < t.frases.length && frases.length < 4; j++) {
          frases.push(t.frases[j]);
          n += palavras(lingua.id, t.frases[j].t).length;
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
      if (!(await ouvirFala(trecho.frases[k].a, trecho.frases[k].t))) break;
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
    resultado = await comparar(trecho.frases.map((f) => f.t).join(lingua.id === "ja" ? "" : " "), escrito);
    fase = "comparado";
    await registrar({ tipo: "reconstruir", item: `${trecho.id}:${trecho.inicio}`, ok: resultado.acertos / Math.max(1, resultado.total) >= 0.8, novo: true,
      detalhe: { acertos: resultado.acertos, total: resultado.total } });
  }

  const sumiram = $derived(resultado ? [...new Set(resultado.ops.filter((o) => o.tipo === "falta" && pequena(o.esperado)).map((o) => (o as { esperado: string }).esperado))] : []);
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
    <p class="v-traducao" aria-busy="true">Preparando os trechos…</p>
  {:else if !trecho}
    <div class="v-vazio"><i></i>
      <h2 class="v-pergunta">Você já fez todos</h2>
      <p class="v-explica">Eles voltam quando houver textos novos com áudio.</p>
      <button class="v-contorno" onclick={onvoltar}>Voltar</button>
    </div>
  {:else}
    <Mesa retorno={resultado && fase !== "ouvir" && fase !== "escrever" ? { estado: pct >= 80 ? "certo" : "quase", titulo: `Você reconstruiu ${pct}% do trecho`, anuncio: sumiram.length ? `Sumiram: ${sumiram.join(", ")}` : "", acao: proximo, rotulo: "Próximo trecho" } : null}>
      {#snippet frente()}
        {#if fase === "ouvir"}
          <BotaoOuvir ontocar={escutar} {tocando} rotulo={escutas ? "Ouvir de novo" : "Ouvir o trecho"} />
          <!-- as duas escutas: vazada é a que falta -->
          <p class="escutas" aria-label="{Math.min(escutas, 2)} de 2 escutas"><i class="peca" class:feita={escutas > 0}></i><i class="peca" class:feita={escutas > 1}></i><span>{escutas === 0 ? `${trecho!.frases.length} frases, duas vezes` : escutas === 1 ? "Falta uma escuta" : "Pronto para reescrever"}</span></p>
        {:else}
          <label class="folha"><span>{notas.trim() ? `Você anotou: ${notas.trim()}` : "Reescreva o trecho inteiro"}</span>
            <textarea bind:this={campo} lang={lingua.id} rows="6" bind:value={escrito} spellcheck="false" placeholder="Escreva aqui, em {lingua.nome}"></textarea></label>
          <EmKana l={lingua.id} t={escrito} />
        {/if}
      {/snippet}
      {#snippet verso()}
        <p class="diff" lang={lingua.id}>
          {#each resultado!.ops as op, k (k)}
            {#if op.tipo === "ok"}{op.mostra ?? op.esperado}{op.fim ?? ""}
            {:else if op.tipo === "troca"}<b class="troca" title="Você escreveu {op.digitado}">{op.mostra ?? op.esperado}</b>{op.fim ?? ""}
            {:else if op.tipo === "falta"}<b class="falta">{op.mostra ?? op.esperado}</b>{op.fim ?? ""}
            {/if}{" "}
          {/each}
        </p>
        {#if sumiram.length}<p class="v-traducao">A fala rápida engoliu: <b lang={lingua.id}>{sumiram.join(", ")}</b></p>{/if}
      {/snippet}
      {#snippet pe()}
        {#if fase === "ouvir"}
          <label class="v-campo"><span>Palavras-chave</span>
            <input lang={lingua.id} bind:value={notas} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Maria, bus, late, boss" /></label>
          <button class="v-grande" onclick={escrever} disabled={escutas < 1 || tocando}>Reescrever o trecho</button>
        {:else}
          <button class="v-grande" onclick={conferir} disabled={!escrito.trim()}>Comparar <kbd>Ctrl+Enter</kbd></button>
        {/if}
      {/snippet}
      {#snippet extra()}<button class="botao" onclick={escutar} disabled={tocando}>{tocando ? "Tocando…" : "Ouvir de novo"}</button>{/snippet}
      {#snippet depois()}
        {#if resultado && fase !== "ouvir" && fase !== "escrever"}
          <p class="v-credito"><b class="falta">Onda</b>: não apareceu no seu texto. <b class="troca">Linha reta</b>: você escreveu outra palavra.</p>
          <p class="v-credito">O seu: <span lang={lingua.id}><NaLingua t={escrito} /></span></p>
        {/if}
      {/snippet}
    </Mesa>
  {/if}
</Exercicio>

<style>
  .escutas { margin: 6px 0 0; display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 1rem; color: var(--grafite); }
  .escutas .peca { width: 15px; height: 21px; border-width: 2px; border-radius: 4px; border-color: var(--campo); }
  .escutas .feita { background: var(--dobra); border-color: var(--dobra); transform: none; }
  .escutas span { margin-left: 6px; }
  .folha { flex: 1; display: flex; flex-direction: column; gap: 10px; }
  .folha span { font-size: 0.9375rem; font-weight: 640; color: var(--grafite); }
  .folha textarea { flex: 1; width: 100%; min-height: 170px; padding: 16px 16px 14px; border: 1.5px solid var(--campo); border-radius: 15px; background: var(--superficie); color: var(--tinta); font: 620 1.4375rem/1.35 var(--fonte); letter-spacing: -0.01em; resize: none; caret-color: currentColor; }
  .folha textarea::placeholder { color: var(--grafite); opacity: 1; font-weight: 500; }
  .folha textarea:focus-visible { outline: 0; border-color: var(--ir); }
  .diff { max-width: none; margin: 0; font-size: 1.25rem; line-height: 1.75; font-weight: 500; }
  b { color: var(--tinta); font-weight: 680; }
  .troca { text-decoration: underline; text-decoration-color: var(--certo); text-decoration-thickness: 2.5px; text-underline-offset: 5px; }
  .falta { text-decoration: underline wavy; text-decoration-color: var(--quase); text-decoration-thickness: 2px; text-underline-offset: 5px; }
</style>
