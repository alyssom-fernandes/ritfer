<!--
  Escada de produção: do português para o inglês em três degraus. Cada frase sobe um degrau
  quando você acerta (escolher entre três → montar com blocos → digitar sozinho) e desce um
  quando erra. A frase que chega ao topo e é digitada certa sai da escada.
  Frases do Tatoeba (CC BY 2.0 FR), as mesmas do ditado.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Retorno from "./Retorno.svelte";
  import { audio, ditado, embaralhar, type FraseDitado } from "./conteudo";
  import { compararVarias, normalizar, type Resultado } from "./comparar";
  import { gravarKv, lerKv, registrar } from "./armazem";
  import { ouvir } from "./audio";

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

  const palavras = (s: string) => s.replace(/[.,!?;:"]/g, "").split(/\s+/).filter(Boolean);
  onMount(async () => {
    todas = await ditado();
    degraus = await lerKv<Record<string, number>>("escada", {});
  });

  /** duas frases parecidas, mas erradas: palavras trocadas de lugar e uma palavra tirada */
  function distratores(f: FraseDitado): string[] {
    const ws = palavras(f.en);
    const out = new Set<string>();
    if (ws.length > 2) {
      const a = [...ws]; const k = 1 + Math.floor(Math.random() * (ws.length - 2)); [a[k], a[k + 1]] = [a[k + 1], a[k]];
      out.add(a.join(" "));
      const b = [...ws]; b.splice(1 + Math.floor(Math.random() * (ws.length - 1)), 1); out.add(b.join(" "));
    }
    const outra = embaralhar(todas.filter((x) => x.nivel === f.nivel && x.id !== f.id))[0];
    while (out.size < 2 && outra) out.add(outra.en.replace(/[.!?]$/, ""));
    return [...out].filter((x) => normalizar(x).join(" ") !== normalizar(f.en).join(" ")).slice(0, 2);
  }

  function comecar(n: number) {
    nivel = n;
    const doNivel = todas.filter((f) => f.nivel === n && (degraus[f.id] ?? 0) < 3);
    // primeiro as que já estão na escada (degrau 1 ou 2), depois as novas
    const subindo = embaralhar(doNivel.filter((f) => (degraus[f.id] ?? 0) > 0));
    const novas = embaralhar(doNivel.filter((f) => !degraus[f.id]));
    fila = [...subindo.slice(0, 5), ...novas].slice(0, 8).map((f) => {
      const d = degraus[f.id] ?? 0;
      const ws = palavras(f.en);
      return { f, degrau: d, opcoes: embaralhar([f.en.replace(/[.!?]$/, ""), ...distratores(f)]), blocos: embaralhar(ws.map((w, id) => ({ w, id, usado: false }))) };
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
    void ouvir(audio.ditado(atual.f.id), atual.f.en);
  }
  function escolher(o: string) {
    if (resultado || !atual) return;
    escolha = o;
    void fechar(normalizar(o).join(" ") === normalizar(atual.f.en).join(" "));
  }
  function usar(b: { w: string; id: number; usado: boolean }) {
    if (resultado || b.usado) return;
    b.usado = true; montada = [...montada, { w: b.w, id: b.id }];
    if (atual && montada.length === atual.blocos.length) {
      void fechar(montada.map((m) => m.w.toLowerCase()).join(" ") === palavras(atual.f.en).map((w) => w.toLowerCase()).join(" "));
    }
  }
  function tirar(k: number) {
    if (resultado || !atual) return;
    const [m] = montada.splice(k, 1); montada = [...montada];
    const b = atual.blocos.find((x) => x.id === m.id); if (b) b.usado = false;
  }
  async function conferirDigitado() {
    if (!atual || resultado || !escrito.trim()) return;
    const r = await compararVarias([atual.f.en], escrito);
    await fechar(r.certo, r);
  }
  function proximo() { i++; limpar(); }
  function tecla(e: KeyboardEvent) {
    if (!atual || e.key !== "Enter") return;
    e.preventDefault();
    if (resultado) proximo(); else if (atual.degrau === 2) void conferirDigitado();
  }
  const contagem = $derived((n: number) => {
    const doNivel = todas.filter((f) => f.nivel === n);
    return { subindo: doNivel.filter((f) => (degraus[f.id] ?? 0) > 0 && (degraus[f.id] ?? 0) < 3).length, prontas: doNivel.filter((f) => (degraus[f.id] ?? 0) >= 3).length, total: doNivel.length };
  });
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo="Escada de produção" onvoltar={nivel ? () => (nivel = 0) : onvoltar} voltar={nivel ? "Escada" : "Praticar"}
  progresso={nivel && atual ? `${i + 1} de ${fila.length} · degrau ${atual.degrau + 1}: ${DEGRAUS[atual.degrau]}` : ""}
  dica="Cada frase começa no degrau Escolher. Acertou, ela sobe (Montar, depois Digitar); errou, desce um. Assim você só digita frases que já reconhece.">
  {#if !nivel}
    <div class="niveis">
      {#each [1, 2, 3, 4] as n (n)}
        {@const c = contagem(n)}
        <button class="nivel" onclick={() => comecar(n)}><strong>Nível {n}</strong><span>{c.subindo} subindo · {c.prontas} de {c.total} no topo</span></button>
      {/each}
    </div>
  {:else if atual}
    <section class="bloco cartao-ex">
      <p class="degrau" aria-hidden="true">{#each DEGRAUS as d, n (d)}<span class:feito={n < atual.degrau} class:agora={n === atual.degrau}>{d}</span>{/each}</p>
      <p class="pt">{atual.f.pt}</p>
      {#if atual.degrau === 0}
        <div class="opcoes" role="group" aria-label="Qual é a tradução?">
          {#each atual.opcoes as o (o)}
            <button class="botao op" lang="en" disabled={!!resultado} class:certa={resultado && normalizar(o).join(" ") === normalizar(atual.f.en).join(" ")}
              class:errada={escolha === o && !resultado?.ok} onclick={() => escolher(o)}>{o}</button>
          {/each}
        </div>
      {:else if atual.degrau === 1}
        <div class="montada" aria-label="A frase que você montou">
          {#each montada as m, k (m.id)}<button class="bp usado" lang="en" onclick={() => tirar(k)}>{m.w}</button>{:else}<span class="vazio">Toque nas palavras na ordem.</span>{/each}
        </div>
        <div class="blocos" lang="en">{#each atual.blocos as b (b.id)}<button class="bp" disabled={b.usado || !!resultado} onclick={() => usar(b)}>{b.w}</button>{/each}</div>
      {:else}
        <label class="so-leitor" for="escada-campo">Em inglês</label>
        <input id="escada-campo" bind:this={campo} bind:value={escrito} class="campo" lang="en" autocomplete="off" spellcheck="false" readonly={!!resultado} placeholder="Escreva em inglês" />
        {#if !resultado}<button class="botao" onclick={conferirDigitado} disabled={!escrito.trim()}>Conferir <kbd>Enter</kbd></button>{/if}
      {/if}
      {#if resultado}
        <!-- o mesmo retorno dos outros exercícios; no primeiro degrau não há para onde descer -->
        <Retorno estado={resultado.ok ? "certo" : "erro"} acao={proximo} rotuloAcao="Próxima" anuncio={resultado.ok ? "" : `A frase é: ${atual.f.en}`}
          titulo={resultado.ok ? (atual.degrau === 2 ? "Certo: a frase chegou ao topo" : "Certo: sobe um degrau") : atual.degrau === 0 ? "Ainda não: a frase volta depois" : "Ainda não: desce um degrau"}>
          <p class="en" lang="en">{atual.f.en}</p>
          <p class="credito">Tatoeba #{atual.f.enId} ({atual.f.enAutor}) e #{atual.f.ptId} ({atual.f.ptAutor}), CC BY 2.0 FR</p>
        </Retorno>
      {/if}
    </section>
  {:else}
    <section class="bloco">
      <h2>{subiram} de {fila.length} subiram</h2>
      <div class="acoes"><button class="botao principal" onclick={() => comecar(nivel)}>Outra rodada</button><button class="botao" onclick={() => (nivel = 0)}>Outro nível</button></div>
    </section>
  {/if}
</Exercicio>

<style>
  .niveis { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: var(--e2); }
  .nivel { font: inherit; text-align: left; border: 0; border-radius: var(--r-controle); background: var(--superficie); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); color: var(--tinta); cursor: pointer; display: grid; gap: 2px; }
  .nivel span { color: var(--grafite); font-size: var(--t-1); }
  .nivel:hover { background: var(--superficie-2); }
  .cartao-ex { gap: var(--e3); }
  /* os degraus são só indicação (não se tocam): texto com setas, sem cara de aba */
  .degrau { display: flex; gap: 6px; margin: 0; font-size: var(--t-1); color: var(--grafite); }
  .degrau span + span::before { content: "›"; margin-right: 6px; color: var(--grafite); font-weight: 400; }
  .degrau .feito { color: var(--nota-3-texto); }
  .degrau .agora { color: var(--tinta); font-weight: 700; }
  .pt { font-size: var(--t2) !important; color: var(--tinta) !important; }
  .opcoes { display: grid; gap: var(--e2); }
  .op { justify-content: flex-start; text-align: left; font-size: var(--t1); }
  .op:disabled { opacity: 1; }
  .op.certa { box-shadow: inset 0 0 0 2px var(--nota-3); }
  .op.errada { box-shadow: inset 0 0 0 2px var(--nota-1); }
  .montada { min-height: 52px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: var(--e2); border-radius: var(--r-controle); background: var(--papel); box-shadow: inset 0 0 0 1px var(--linha-forte); }
  .vazio { color: var(--grafite); }
  .blocos { display: flex; flex-wrap: wrap; gap: 6px; }
  .bp { font: inherit; font-size: var(--t1); padding: 6px 12px; border-radius: var(--r-controle); border: 0; background: var(--superficie); color: var(--tinta); box-shadow: inset 0 0 0 1px var(--linha-forte); cursor: pointer; }
  .bp:disabled { opacity: 0.35; cursor: default; }
  .bp.usado { background: var(--ritmo-suave); }
  .campo { font: inherit; font-size: var(--t1); padding: 12px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); }
  .en { font-size: var(--t1); margin: 0; }
  .credito { color: var(--grafite) !important; font-size: var(--t-1); }
  .cartao-ex > .botao { justify-self: start; }
  .acoes { display: flex; gap: var(--e2); }
</style>
