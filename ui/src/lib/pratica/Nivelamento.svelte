<!--
  Nivelamento por habilidade: testes curtos e separados de escuta (ditado em quatro níveis de
  frequência) e de gramática (contrastes de vários pontos). O vocabulário vem do teste da aba
  Ler. Cada resultado fica guardado com a data e sugere por onde começar; refazer depois de
  algumas semanas mostra a mudança.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { audio, contrastes, ditado, embaralhar, type FraseDitado, type ItemContraste, type Padrao } from "./conteudo";
  import { comparar } from "./comparar";
  import { gravarKv, lerKv, registrar } from "./armazem";
  import { ouvir } from "./audio";
  import { conhecimento } from "../idioma/conhecidas";

  let { onvoltar, onabrir }: { onvoltar: () => void; onabrir: (ex: string, arg?: string) => void } = $props();

  type Hab = "ouvir" | "gramatica";
  interface Resultado { nivel: string; pct: number; em: number; detalhe: string }
  let resultados = $state<Partial<Record<Hab, Resultado[]>>>({});
  let teste = $state<Hab | null>(null);
  let vocab = $state<{ semente: number; conhecidas: number } | null>(null);

  // ouvir
  let itensO = $state<FraseDitado[]>([]);
  let notasO = $state<{ nivel: number; pct: number }[]>([]);
  let escrito = $state("");
  let campo = $state<HTMLInputElement>();
  // gramática
  let itensG = $state<{ p: Padrao; item: ItemContraste; opcoes: string[] }[]>([]);
  let certosG = $state<string[]>([]);
  let i = $state(0);

  onMount(async () => {
    resultados = await lerKv("nivelamento", {});
    const k = await conhecimento();
    const c = k.contagem();
    vocab = { semente: k.semente, conhecidas: c.aprendida + c.sei + c.vista + c.suposta };
  });

  async function comecarOuvir() {
    const fs = await ditado();
    itensO = [1, 2, 3, 4].flatMap((n) => embaralhar(fs.filter((f) => f.nivel === n)).slice(0, 3));
    notasO = []; i = 0; escrito = ""; teste = "ouvir";
    await tick(); campo?.focus();
    void ouvir(audio.ditado(itensO[0].id), itensO[0].en);
  }
  async function proximoOuvir() {
    const f = itensO[i];
    const r = await comparar(f.en, escrito);
    notasO = [...notasO, { nivel: f.nivel, pct: r.total ? r.acertos / r.total : 0 }];
    await registrar({ tipo: "nivel", item: `ouvir:${f.id}`, ok: r.certo, detalhe: { nivel: f.nivel } });
    escrito = ""; i++;
    if (i < itensO.length) { void ouvir(audio.ditado(itensO[i].id), itensO[i].en); await tick(); campo?.focus(); }
    else await fecharOuvir();
  }
  async function fecharOuvir() {
    const porNivel = [1, 2, 3, 4].map((n) => { const xs = notasO.filter((x) => x.nivel === n); return xs.reduce((s, x) => s + x.pct, 0) / (xs.length || 1); });
    const NOMES = ["A1", "A2", "B1", "B2"];
    let nivel = "abaixo de A1";
    porNivel.forEach((p, n) => { if (p >= 0.7 && (n === 0 || porNivel[n - 1] >= 0.7)) nivel = NOMES[n]; });
    const pct = Math.round((notasO.reduce((s, x) => s + x.pct, 0) / notasO.length) * 100);
    await guardar("ouvir", { nivel, pct, em: Date.now(), detalhe: porNivel.map((p, n) => `nível ${n + 1}: ${Math.round(p * 100)}%`).join(", ") });
  }
  async function comecarGramatica() {
    const ps = await contrastes();
    itensG = embaralhar(ps.flatMap((p) => embaralhar(p.itens).slice(0, 1).map((item) => ({ p, item, opcoes: embaralhar(item.o) })))).slice(0, 12);
    certosG = []; i = 0; teste = "gramatica";
  }
  async function responderG(o: string) {
    const x = itensG[i];
    const ok = o === x.item.o[x.item.c];
    if (ok) certosG = [...certosG, x.p.id];
    await registrar({ tipo: "nivel", item: `gramatica:${x.p.id}`, ok });
    i++;
    if (i >= itensG.length) {
      const pct = Math.round((certosG.length / itensG.length) * 100);
      const nivel = pct >= 90 ? "B2" : pct >= 70 ? "B1" : pct >= 45 ? "A2" : "A1";
      const errados = [...new Set(itensG.filter((y) => !certosG.includes(y.p.id)).map((y) => y.p.titulo))];
      await guardar("gramatica", { nivel, pct, em: Date.now(), detalhe: errados.length ? `Para praticar: ${errados.join("; ")}` : "Acertou todos os pontos." });
    }
  }
  async function guardar(h: Hab, r: Resultado) {
    resultados = { ...resultados, [h]: [...(resultados[h] ?? []), r].slice(-10) };
    await gravarKv("nivelamento", $state.snapshot(resultados));
    teste = null;
  }
  const data = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
  const NOMES_H: Record<Hab, string> = { ouvir: "Ouvir", gramatica: "Gramática" };
</script>

<Exercicio titulo="Nivelamento" onvoltar={teste ? () => (teste = null) : onvoltar} voltar={teste ? "Nivelamento" : "Praticar"}
  progresso={teste === "ouvir" ? `${Math.min(i + 1, itensO.length)} de ${itensO.length}` : teste === "gramatica" ? `${Math.min(i + 1, itensG.length)} de ${itensG.length}` : ""}
  dica="Cada habilidade tem o seu nível: é comum ler melhor do que ouvir. Os níveis aqui são uma referência aproximada da escala do Quadro Europeu (A1 a B2), medida com poucos itens; refaça de tempos em tempos para ver a tendência.">
  {#if !teste}
    <div class="habs">
      {#each (["ouvir", "gramatica"] as Hab[]) as h (h)}
        {@const ult = resultados[h]?.at(-1)}
        {@const ant = resultados[h]?.at(-2)}
        <section class="bloco">
          <h2>{NOMES_H[h]}</h2>
          {#if ult}
            <p class="nivel">{ult.nivel} <span>({ult.pct}% em {data(ult.em)}{ant ? `; antes ${ant.nivel}, ${ant.pct}%` : ""})</span></p>
            <p>{ult.detalhe}</p>
          {:else}<p>Ainda não medido.</p>{/if}
          <div class="acoes">
            <button class="botao principal" onclick={h === "ouvir" ? comecarOuvir : comecarGramatica}>{ult ? "Refazer" : "Fazer o teste"} ({h === "ouvir" ? "12 frases" : "12 questões"})</button>
            {#if ult}<button class="botao" onclick={() => onabrir(h === "ouvir" ? "ditado" : "contrastes")}>Praticar</button>{/if}
          </div>
        </section>
      {/each}
      <section class="bloco">
        <h2>Vocabulário</h2>
        {#if vocab}<p>{vocab.semente ? `O teste de vocabulário já foi feito. Hoje o app conta ${vocab.conhecidas.toLocaleString("pt-BR")} palavras como conhecidas (marcadas, nos cartões ou indicadas pelo teste).` : "O teste de vocabulário fica na aba Ler, em Teste."}</p>{/if}
      </section>
    </div>
  {:else if teste === "ouvir" && itensO[i]}
    <section class="bloco cartao-ex">
      <p>Ouça e escreva. Pode ouvir de novo quantas vezes quiser.</p>
      <button class="botao" onclick={() => ouvir(audio.ditado(itensO[i].id), itensO[i].en)}>Ouvir de novo</button>
      <input bind:this={campo} bind:value={escrito} class="campo" lang="en" autocomplete="off" spellcheck="false" aria-label="O que você ouviu" onkeydown={(e) => e.key === "Enter" && proximoOuvir()} />
      <button class="botao principal" onclick={proximoOuvir}>Próxima</button>
    </section>
  {:else if teste === "gramatica" && itensG[i]}
    <section class="bloco cartao-ex">
      <p class="frase" lang="en">{itensG[i].item.f.replace("___", "____")}</p>
      <div class="ops">{#each itensG[i].opcoes as o (o)}<button class="botao" lang="en" onclick={() => responderG(o)}>{o === "—" ? "(nada)" : o}</button>{/each}</div>
    </section>
  {/if}
</Exercicio>

<style>
  .habs { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: var(--e3); }
  .nivel { font-size: var(--t3) !important; color: var(--tinta) !important; font-weight: 700; }
  .nivel span { font-size: var(--t-1); color: var(--grafite); font-weight: 400; }
  .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; margin-top: var(--e2); }
  .cartao-ex { gap: var(--e3); justify-items: start; }
  .campo { width: 100%; box-sizing: border-box; font: inherit; font-size: var(--t1); padding: 12px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); }
  .frase { font-size: var(--t2) !important; color: var(--tinta) !important; }
  .ops { display: flex; gap: var(--e2); flex-wrap: wrap; }
</style>
