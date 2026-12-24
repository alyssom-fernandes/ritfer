<!--
  Escada de produção: do português para o inglês em três degraus. Cada frase sobe um degrau
  quando você acerta (escolher entre três → montar com blocos → digitar sozinho) e desce um
  quando erra. A frase que chega ao topo e é digitada certa sai da escada.
  Frases do Tatoeba (CC BY 2.0 FR), as mesmas do ditado.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import EmKana from "../lingua/EmKana.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import { ouvirFala } from "../lingua/tocador";
  import Mesa from "./Mesa.svelte";
  import Fim from "./Fim.svelte";
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { blocosDe, juntarBlocos } from "../lingua/apoio.svelte";
  import { ditado, embaralhar, nivelDe, type FraseDitado } from "./conteudo";
  import { compararVarias, normalizar, type Resultado } from "./comparar";
  import { creditoDe } from "./credito";
  import { gravarKv, lerKv, registrar } from "./armazem";
  import { ouvir } from "./audio";
  import { fichaDaTecla, TECLAS } from "./fichas";

  let { onvoltar }: { onvoltar: () => void } = $props();

  const DEGRAUS = ["Escolher", "Montar", "Digitar"];
  let todas: FraseDitado[] = [];
  let degraus = $state<Record<string, number>>({});
  let nivel = $state(0);
  interface Item { f: FraseDitado; degrau: number; opcoes: string[]; blocos: { w: string; id: number; usado: boolean }[] }
  let fila = $state<Item[]>([]);
  let i = $state(0);
  let escolha = $state<string | null>(null);
  let montada = $state<{ w: string; id: number }[]>([]);
  let escrito = $state("");
  let resultado = $state<{ ok: boolean; diff?: Resultado } | null>(null);
  let subiram = $state(0);
  let campo = $state<HTMLInputElement>();

  const palavras = blocosDe;
  /** sem pontuação nas três: a certa não pode se entregar por uma vírgula */
  const lisa = (s: string) => juntarBlocos(palavras(s));
  onMount(async () => {
    todas = await ditado();
    degraus = await lerKv<Record<string, number>>("escada", {});
  });

  /** duas frases parecidas, mas erradas: palavras trocadas de lugar e uma palavra tirada */
  function distratores(f: FraseDitado): string[] {
    const ws = palavras(f.t);
    const out = new Set<string>();
    if (ws.length > 2) {
      const a = [...ws]; const k = 1 + Math.floor(Math.random() * (ws.length - 2)); [a[k], a[k + 1]] = [a[k + 1], a[k]];
      out.add(juntarBlocos(a));
      const b = [...ws]; b.splice(1 + Math.floor(Math.random() * (ws.length - 1)), 1); out.add(juntarBlocos(b));
    }
    const outra = embaralhar(todas.filter((x) => x.nivel === f.nivel && x.id !== f.id))[0];
    if (out.size < 2 && outra) out.add(lisa(outra.t));
    return [...out].filter((x) => normalizar(x).join(" ") !== normalizar(f.t).join(" ")).slice(0, 2);
  }

  function comecar(n: number) {
    nivel = n;
    const doNivel = todas.filter((f) => f.nivel === nivelDe(n) && (degraus[f.id] ?? 0) < 3);
    // primeiro as que já estão na escada (degrau 1 ou 2), depois as novas
    const subindo = embaralhar(doNivel.filter((f) => (degraus[f.id] ?? 0) > 0));
    const novas = embaralhar(doNivel.filter((f) => !degraus[f.id]));
    fila = [...subindo.slice(0, 5), ...novas].slice(0, 8).map((f) => {
      const d = degraus[f.id] ?? 0;
      const ws = palavras(f.t);
      return { f, degrau: d, opcoes: embaralhar([lisa(f.t), ...distratores(f)]), blocos: embaralhar(ws.map((w, id) => ({ w, id, usado: false }))) };
    });
    i = 0; subiram = 0; limpar();
  }
  function limpar() { escolha = null; montada = []; escrito = ""; resultado = null; void tick().then(() => campo?.focus()); }
  const atual = $derived(fila[i]);

  async function fechar(ok: boolean, diff?: Resultado) {
    if (!atual) return;
    resultado = { ok, diff };
    const antes = degraus[atual.f.id] ?? 0;
    const depois = ok ? Math.min(3, antes + 1) : Math.max(0, antes - 1);
    if (depois > antes) subiram++;
    degraus = { ...degraus, [atual.f.id]: depois };
    await gravarKv("escada", $state.snapshot(degraus));
    await registrar({ tipo: "escada", item: atual.f.id, ok, novo: antes === 0, detalhe: { degrau: antes } });
    void ouvirFala(atual.f.a, atual.f.t);
  }
  function escolher(o: string) {
    if (resultado || !atual) return;
    escolha = o;
    void fechar(normalizar(o).join(" ") === normalizar(atual.f.t).join(" "));
  }
  function usar(b: { w: string; id: number; usado: boolean }) {
    if (resultado || b.usado) return;
    b.usado = true; montada = [...montada, { w: b.w, id: b.id }];
    if (atual && montada.length === atual.blocos.length) {
      void fechar(montada.map((m) => m.w.toLowerCase()).join(" ") === palavras(atual.f.t).map((w) => w.toLowerCase()).join(" "));
    }
  }
  function tirar(k: number) {
    if (resultado || !atual) return;
    const [m] = montada.splice(k, 1); montada = [...montada];
    const b = atual.blocos.find((x) => x.id === m.id); if (b) b.usado = false;
  }
  async function conferirDigitado() {
    if (!atual || resultado || !escrito.trim()) return;
    const r = await compararVarias([atual.f.t], escrito);
    await fechar(r.certo, r);
  }
  function proximo() { i++; limpar(); }
  function tecla(e: KeyboardEvent) {
    if (!nivel || !atual) return;
    if (!resultado && atual.degrau < 2) {
      const k = fichaDaTecla(e, atual.degrau === 0 ? atual.opcoes.length : atual.blocos.length);
      if (k >= 0) { e.preventDefault(); if (atual.degrau === 0) escolher(atual.opcoes[k]); else usar(atual.blocos[k]); return; }
      if (e.key === "Backspace" && montada.length) { e.preventDefault(); tirar(montada.length - 1); return; }
    }
    if (e.key !== "Enter" || e.repeat) return;
    e.preventDefault();
    if (resultado) proximo(); else if (atual.degrau === 2) void conferirDigitado();
  }
  const contagem = $derived((n: number) => {
    const doNivel = todas.filter((f) => f.nivel === nivelDe(n));
    return { subindo: doNivel.filter((f) => (degraus[f.id] ?? 0) > 0 && (degraus[f.id] ?? 0) < 3).length, prontas: doNivel.filter((f) => (degraus[f.id] ?? 0) >= 3).length, total: doNivel.length };
  });
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo="Escada de produção" onvoltar={nivel ? () => (nivel = 0) : onvoltar} voltar={nivel ? "Níveis" : "Praticar"}
  progresso={nivel && atual ? `${i + 1} de ${fila.length}` : ""}
  dica="Cada frase começa no degrau Escolher. Acertou, ela sobe (Montar, depois Digitar); errou, desce um. Assim você só digita frases que já reconhece.">
  {#if !nivel}
    <div>
      <h2 class="v-pergunta">Escolha, monte, digite</h2>
      <p class="v-explica">Cada frase que você acerta sobe um degrau.</p>
    </div>
    <ul class="v-linhas">
      {#each [1, 2, 3, 4] as n (n)}
        {@const c = contagem(n)}
        <li><button onclick={() => comecar(n)}><span>Nível {n}{#if c.total}<em>{c.prontas} de {c.total} no topo{c.subindo ? `, ${c.subindo} subindo` : ""}</em>{/if}</span></button></li>
      {/each}
    </ul>
  {:else if atual}
    <Mesa retorno={resultado ? { estado: resultado.ok ? "certo" : "quase", titulo: resultado.ok ? (atual.degrau === 2 ? "A frase chegou ao topo" : "Subiu um degrau") : atual.degrau === 0 ? "Ela volta depois" : "Desceu um degrau", anuncio: resultado.ok ? "" : `A frase é: ${atual.f.t}`, acao: proximo, rotulo: i + 1 >= fila.length ? "Ver o resultado" : "Próxima frase" } : null}>
      {#snippet frente()}
        <!-- os três degraus da frase, do pé para o alto -->
        <p class="degraus" aria-label="Degrau {atual.degrau + 1} de 3">{#each ["Escolher", "Montar", "Digitar"] as d, n (d)}<i class:feito={n < atual.degrau} class:agora={n === atual.degrau} style:--h="{14 + n * 9}px"></i>{/each}<span>{DEGRAUS[atual.degrau]}</span></p>
        <p class="v-frase">{atual.f.pt}</p>
        {#if atual.degrau === 1}
          <div class="v-montada" aria-label="A frase que você montou">
            {#each montada as m, k (m.id)}<button class="v-palavra" lang={lingua.id} onclick={() => tirar(k)} title="Tirar da frase">{m.w}</button>{:else}<span>Monte aqui em {lingua.nome}</span>{/each}
          </div>
        {/if}
      {/snippet}
      {#snippet verso()}
        <p class="v-frase" lang={lingua.id}><NaLingua t={atual.f.t} /></p>
        <p class="v-traducao">{atual.f.pt}</p>
        {#if !resultado?.ok}{@const sua = atual.degrau === 0 ? escolha : atual.degrau === 1 ? juntarBlocos(montada.map((m) => m.w)) : escrito}{#if sua}<p class="v-credito">A sua: <span lang={lingua.id}><NaLingua t={sua} /></span></p>{/if}{/if}
      {/snippet}
      {#snippet pe()}
        {#if atual.degrau === 0}
          <div class="v-ops" role="group" aria-label="Qual é a tradução?">{#each atual.opcoes as o, n (o)}<button lang={lingua.id} onclick={() => escolher(o)}><kbd>{n + 1}</kbd>{o}</button>{/each}</div>
        {:else if atual.degrau === 1}
          <div class="v-palavras banco" lang={lingua.id}>{#each atual.blocos as b, n (b.id)}<button class="v-palavra" disabled={b.usado} aria-keyshortcuts={TECLAS[n]} onclick={() => usar(b)}>{b.w}{#if TECLAS[n]}<kbd>{TECLAS[n]}</kbd>{/if}</button>{/each}</div>
        {:else}
          <label class="v-campo"><span>Em {lingua.nome}</span>
            <input bind:this={campo} bind:value={escrito} lang={lingua.id} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" /></label>
          <EmKana l={lingua.id} t={escrito} />
          <button class="v-grande" onclick={conferirDigitado} disabled={!escrito.trim()}>Conferir <kbd>Enter</kbd></button>
        {/if}
      {/snippet}
      {#snippet depois()}{#if resultado}<p class="v-credito">{creditoDe(atual.f)}</p>{/if}{/snippet}
    </Mesa>
  {:else}
    <Fim numero="{subiram} de {fila.length}" titulo="frases subiram um degrau" certas={subiram} total={fila.length}>
      {#snippet acoes()}
        <button class="v-grande" onclick={() => comecar(nivel)}>Outra rodada</button>
        <button class="v-quieto" onclick={() => (nivel = 0)}>Escolher outro nível</button>
      {/snippet}
    </Fim>
  {/if}
</Exercicio>

<style>
  .degraus { margin: 0; display: flex; align-items: flex-end; gap: 4px; font-size: 1rem; font-weight: 660; color: var(--grafite); }
  .degraus i { width: 13px; height: var(--h); border: 2px solid var(--campo); border-radius: 4px; }
  .degraus .feito, .degraus .agora { background: var(--dobra); border-color: var(--dobra); }
  .degraus span { margin-left: 8px; line-height: 1; }
  .banco { min-height: 104px; align-content: flex-start; justify-content: center; padding: 4px 0; }
</style>
