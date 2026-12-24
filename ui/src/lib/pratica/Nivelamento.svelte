<!--
  Nivelamento por habilidade: testes curtos e separados de escuta (ditado em quatro níveis de
  frequência) e de gramática (contrastes de vários pontos). O vocabulário vem do teste da aba
  Ler. Cada resultado fica guardado com a data e sugere por onde começar; refazer depois de
  algumas semanas mostra a mudança.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import EmKana from "../lingua/EmKana.svelte";
  import { ouvirFala } from "../lingua/tocador";
  import Mesa from "./Mesa.svelte";
  import BotaoOuvir from "./BotaoOuvir.svelte";
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { semSom } from "./semSom.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import { contrastes, ditado, embaralhar, NIVEIS, type Contraste as Padrao, type FraseDitado, type ItemEscolha as ItemContraste, type Nivel } from "./conteudo";
  import { niveisMedidos, nivelDaGramatica, POR_NIVEL } from "./nivelamento";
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
  let notasO = $state<{ nivel: Nivel; pct: number }[]>([]);
  let escrito = $state("");
  let campo = $state<HTMLInputElement>();
  // gramática
  let itensG = $state<{ p: Padrao; item: ItemContraste; opcoes: string[] }[]>([]);
  let i = $state(0);
  /** quantas frases o teste de gramática tem: cinco pontos de cada nível */
  let pontosG = $state(0);

  onMount(async () => {
    void contrastes().then((ps) => (pontosG = POR_NIVEL * niveisMedidos(NIVEIS, (n) => ps.filter((p) => p.nivel === n).length).length));
    resultados = await lerKv("nivelamento", {});
    const k = await conhecimento();
    const c = k.contagem();
    vocab = { semente: k.semente, conhecidas: c.aprendida + c.sei + c.vista + c.suposta };
  });

  async function comecarOuvir() {
    const fs = await ditado();
    itensO = NIVEIS.flatMap((n) => embaralhar(fs.filter((f) => f.nivel === n)).slice(0, 3));
    notasO = []; i = 0; escrito = ""; teste = "ouvir";
    await tick(); campo?.focus();
    void ouvirFala(itensO[0].a, itensO[0].t);
  }
  let conferindo = false;
  async function proximoOuvir() {
    // sem o som, a resposta seria sobre uma frase que não se ouviu: o teste espera, e nada se grava
    if (semSom.motivo || conferindo) return;
    const f = itensO[i];
    conferindo = true;
    const r = await comparar(f.t, escrito).finally(() => (conferindo = false));
    notasO = [...notasO, { nivel: f.nivel, pct: r.total ? r.acertos / r.total : 0 }];
    await registrar({ tipo: "nivel", item: `ouvir:${f.id}`, ok: r.certo, detalhe: { nivel: f.nivel } });
    escrito = ""; i++;
    if (i < itensO.length) { void ouvirFala(itensO[i].a, itensO[i].t); await tick(); campo?.focus(); }
    else await fecharOuvir();
  }
  async function fecharOuvir() {
    const porNivel = NIVEIS.map((n) => { const xs = notasO.filter((x) => x.nivel === n); return xs.reduce((s, x) => s + x.pct, 0) / (xs.length || 1); });
    let nivel = "abaixo de A1";
    porNivel.forEach((p, n) => { if (p >= 0.7 && (n === 0 || porNivel[n - 1] >= 0.7)) nivel = NIVEIS[n]; });
    const pct = Math.round((notasO.reduce((s, x) => s + x.pct, 0) / notasO.length) * 100);
    await guardar("ouvir", { nivel, pct, em: Date.now(), detalhe: porNivel.map((p, n) => `${NIVEIS[n]}: ${Math.round(p * 100)}%`).join(", ") });
  }
  async function comecarGramatica() {
    const ps = await contrastes(), de = (n: string) => ps.filter((p) => p.nivel === n);
    niveisG = niveisMedidos(NIVEIS, (n) => de(n).length);
    // do mais fácil ao mais difícil, cinco pontos de cada nível
    itensG = niveisG.flatMap((n) => embaralhar(de(n)).slice(0, POR_NIVEL)).map((p) => { const item = embaralhar(p.itens)[0]; return { p, item, opcoes: embaralhar(item.o) }; });
    dadasG = []; i = 0; teste = "gramatica";
  }
  let niveisG: string[] = [];
  /** o que respondeu em cada uma; nulo: "Não sei" (não acerta nem desconta) */
  let dadasG: (boolean | null)[] = [];
  async function responderG(o: string | null) {
    const x = itensG[i];
    if (!x) return;
    const certo = o === null ? null : o === x.item.o[x.item.c];
    dadasG.push(certo);
    await registrar({ tipo: "nivel", item: `gramatica:${x.p.id}`, ok: !!certo });
    i++;
    if (i >= itensG.length) {
      const nivel = nivelDaGramatica(niveisG, itensG.map((y, k) => ({ nivel: y.p.nivel, certo: dadasG[k], opcoes: y.opcoes.length })));
      const errados = itensG.filter((_, k) => !dadasG[k]).map((y) => y.p.titulo);
      const pct = Math.round(((itensG.length - errados.length) / itensG.length) * 100);
      await guardar("gramatica", { nivel, pct, em: Date.now(), detalhe: errados.length ? `Para praticar: ${errados.join("; ")}` : "Acertou todos os pontos." });
    }
  }
  async function guardar(h: Hab, r: Resultado) {
    resultados = { ...resultados, [h]: [...(resultados[h] ?? []), r].slice(-10) };
    await gravarKv("nivelamento", $state.snapshot(resultados));
    teste = null;
  }
  const data = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
  const curto = (n: string) => (n.startsWith("abaixo") ? "Pré-A1" : n);
  /** os três primeiros pontos; a lista inteira cansa e o Praticar leva a todos */
  function paraPraticar(d: string) {
    const l = d.replace(/^Para praticar: /, "").split("; ");
    return l.length > 3 ? `Para praticar: ${l.slice(0, 3).join("; ")} e mais ${l.length - 3}.` : /[.]$/.test(d) ? d : `${d}.`;
  }
  const NOMES_H: Record<Hab, string> = { ouvir: "Ouvir", gramatica: "Gramática" };
</script>

<Exercicio titulo="Nivelamento" onvoltar={teste ? () => (teste = null) : onvoltar} voltar={teste ? "Testes" : "Praticar"}
  progresso={teste === "ouvir" ? `${Math.min(i + 1, itensO.length)} de ${itensO.length}` : teste === "gramatica" ? `${Math.min(i + 1, itensG.length)} de ${itensG.length}` : ""}
  dica="Cada habilidade tem o seu nível: é comum ler melhor do que ouvir. Os níveis aqui são uma referência aproximada da escala do Quadro Europeu (A1 a B2), medida com poucos itens; na gramática, ele vai até o B1 e desconta os acertos que o chute daria; refaça de tempos em tempos para ver a tendência.">
  {#if !teste}
    <div>
      <h2 class="v-pergunta">Em que nível você está?</h2>
      <p class="v-explica">Um teste curto para cada habilidade. O nível é aproximado.</p>
    </div>
    {#each (["ouvir", "gramatica"] as Hab[]) as h (h)}
      {@const ult = resultados[h]?.at(-1)}
      {@const ant = resultados[h]?.at(-2)}
      <section class="v-secao">
        <h2 class="linha-nivel">{NOMES_H[h]}{#if ult}<strong>{curto(ult.nivel)}</strong>{/if}</h2>
        {#if ult}
          <p class="v-traducao">{ult.pct}% certo em {data(ult.em)}{ant ? `; antes, ${curto(ant.nivel)}` : ""}.{h === "gramatica" ? ` ${paraPraticar(ult.detalhe)}` : ""}</p>
          <div class="v-par"><button class="v-contorno" onclick={() => onabrir(h === "ouvir" ? "ditado" : "contrastes")}>Praticar</button>
            <button class="v-quieto" onclick={h === "ouvir" ? comecarOuvir : comecarGramatica}>Refazer o teste</button></div>
        {:else}
          <p class="v-traducao">{h === "ouvir" ? "12 frases para ouvir e escrever." : `${pontosG || ""} frases para completar.`.trim()}</p>
          <button class="v-contorno" onclick={h === "ouvir" ? comecarOuvir : comecarGramatica}>Fazer o teste</button>
        {/if}
      </section>
    {/each}
    {#if vocab}
      <section class="v-secao">
        <h2>Vocabulário</h2>
        <p class="v-traducao">{vocab.semente ? `O app conta ${vocab.conhecidas.toLocaleString("pt-BR")} palavras como conhecidas, pelos cartões, pelo que você marcou e pelo teste.` : "O teste fica na aba Ler, em Ferramentas."}</p>
      </section>
    {/if}
  {:else if teste === "ouvir" && itensO[i]}
    <Mesa>
      {#snippet frente()}<BotaoOuvir ontocar={() => ouvirFala(itensO[i].a, itensO[i].t)} />{/snippet}
      {#snippet pe()}
        <label class="v-campo"><span>O que você ouviu, mesmo que só um pedaço</span>
          <input bind:this={campo} bind:value={escrito} lang={lingua.id} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" onkeydown={(e) => e.key === "Enter" && proximoOuvir()} /></label>
        <EmKana l={lingua.id} t={escrito} />
        <button class="v-grande" onclick={proximoOuvir}>Próxima</button>
      {/snippet}
    </Mesa>
  {:else if teste === "gramatica" && itensG[i]}
    <Mesa>
      {#snippet frente()}<p class="v-frase" lang={lingua.id}>{#each (itensG[i].item.f ?? "").split("___") as parte, k (k)}<NaLingua t={parte} />{#if k === 0}<span class="lacuna"></span>{/if}{/each}</p>
        {#if itensG[i].item.pista}<p class="v-traducao">{itensG[i].item.pista}</p>{/if}{/snippet}
      {#snippet pe()}<div class="v-ops curtas" class:tres={itensG[i].opcoes.length > 2 || itensG[i].opcoes.some((o) => o.length > 11)}>{#each itensG[i].opcoes as o (o)}<button lang={o === "—" ? "pt-BR" : lingua.id} onclick={() => responderG(o)}>{#if o === "—"}nada{:else}<NaLingua t={o} />{/if}</button>{/each}</div>
        <button class="v-quieto" onclick={() => responderG(null)}>Não sei</button>{/snippet}
    </Mesa>
  {/if}
</Exercicio>

<style>
  .linha-nivel { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; }
  .linha-nivel strong { font-size: min(2.375rem, 11.88vw); line-height: 1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.03em; }
  .lacuna { display: inline-block; min-width: 3.2em; min-height: 1.1em; border-bottom: 3px solid var(--dobra); vertical-align: bottom; }
</style>
