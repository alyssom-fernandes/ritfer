<!--
  Ritfer: criar cartões de produção guiada (português -> inglês, lacuna no verbo).
  Duas origens: frases do acervo com o verbo escolhido (da mais compreensível para a mais
  difícil) ou uma frase da própria pessoa, em que ela toca nas palavras da lacuna.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Dica from "../Dica.svelte";
  import { nucleo } from "../nucleo";
  import { lema, type Conhecimento } from "./conhecidas";
  import { candidatas, type Candidata } from "./fabrica";
  import { tokens } from "./pacote";
  import { frenteProducao, variantes } from "./producao";

  let { conhecimento, onvoltar }: { conhecimento: Conhecimento; onvoltar: () => void } = $props();

  let origem = $state<"acervo" | "minha">("acervo");
  let baralho = $state(localStorage.getItem("ritfer:producao-baralho") ?? "Produção de verbos");
  let aviso = $state("");
  let criados = $state(0);
  let ocupado = $state(false);

  // ---------------------------------------------------------------- do acervo
  let verbo = $state("");
  let lista = $state<Candidata[]>([]);
  let pagina = $state(0);
  let buscando = $state(false);
  const AUX = new Set(["have", "has", "had", "will", "would", "did", "do", "does", "didn't", "don't", "doesn't", "haven't", "hasn't", "hadn't", "won't", "not", "is", "are", "was", "were", "am", "been", "be"]);
  async function procurar() {
    const inf = verbo.trim().toLowerCase();
    if (!inf) return;
    buscando = true;
    pagina = 0;
    lista = (await candidatas(inf, conhecimento)).filter((c) => c.forma.toLowerCase() !== inf);
    buscando = false;
  }
  /** A lacuna: a forma do verbo e os auxiliares logo antes dela ("have built", "didn't go"). */
  function lacuna(en: string, forma: string): { comLacuna: string; resposta: string } {
    const ts = tokens(en);
    const i = ts.findIndex((t) => t.palavra && t.t === forma);
    let ini = i;
    for (let j = i - 1; j >= 0; j--) {
      if (!ts[j].palavra) { if (ts[j].t.trim()) break; continue; }
      if (AUX.has(ts[j].t.toLowerCase().replace("’", "'"))) ini = j; else break;
    }
    const resposta = ts.slice(ini, i + 1).map((t) => t.t).join("").trim();
    return { comLacuna: ts.slice(0, ini).map((t) => t.t).join("") + "___" + ts.slice(i + 1).map((t) => t.t).join(""), resposta };
  }

  // ---------------------------------------------------------------- minha frase
  let minhaEn = $state("");
  let minhaPt = $state("");
  let marcadas = $state<number[]>([]);
  let infinitivo = $state("");
  const tokensMinha = $derived(tokens(minhaEn));
  function marcar(idx: number) {
    marcadas = marcadas.includes(idx) ? marcadas.filter((x) => x !== idx) : [...marcadas, idx].sort((a, b) => a - b);
    const ultima = marcadas.length ? tokensMinha[marcadas.at(-1)!].t : "";
    infinitivo = ultima ? lema(ultima) : "";
  }

  async function criar(pt: string, comLacuna: string, resposta: string, inf: string, etiquetas: string[]) {
    ocupado = true;
    aviso = "";
    try {
      const aceitas = await variantes(resposta);
      await nucleo.notaCriar(baralho.trim(), frenteProducao(pt, comLacuna, inf, aceitas), resposta, ["ritfer-producao", ...etiquetas], "digitar");
      localStorage.setItem("ritfer:producao-baralho", baralho.trim());
      criados++;
      aviso = `Cartão criado: "${resposta}".`;
      return true;
    } catch (e) {
      aviso = `Não consegui criar o cartão: ${(e as Error).message}`;
      return false;
    } finally {
      ocupado = false;
    }
  }
  async function criarDoAcervo(c: Candidata) {
    const { comLacuna, resposta } = lacuna(c.frase.en, c.forma);
    if (await criar(c.frase.pt, comLacuna, resposta, verbo.trim().toLowerCase(), [`tatoeba::${c.frase.enId}`])) {
      lista = lista.filter((x) => x !== c);
    }
  }
  async function criarMinha() {
    if (!marcadas.length || !minhaPt.trim()) return;
    const ini = marcadas[0], fim = marcadas.at(-1)!;
    const ts = tokensMinha;
    const resposta = ts.slice(ini, fim + 1).map((t) => t.t).join("").trim();
    const comLacuna = ts.slice(0, ini).map((t) => t.t).join("") + "___" + ts.slice(fim + 1).map((t) => t.t).join("");
    if (await criar(minhaPt.trim(), comLacuna, resposta, infinitivo.trim() || lema(resposta.split(" ").at(-1)!), [])) {
      minhaEn = ""; minhaPt = ""; marcadas = []; infinitivo = "";
    }
  }
</script>

<div class="producao">
  <button class="voltar-pagina" onclick={onvoltar}>‹ Voltar</button>
  <h1 tabindex="-1" class="com-dica">Treinar verbos <Dica rotulo="Como funciona" texto="Cartões do português para o inglês com uma lacuna no verbo e o infinitivo como dica. No estudo, você digita a forma certa ou só revela (escolha em Ajustes). Erros comuns ganham explicação: builded, o auxiliar que faltou, a forma trocada." /></h1>
  <p class="sub">Você lê a frase em português e escreve o verbo em inglês.</p>

  <div class="modo" role="radiogroup" aria-label="Origem da frase">
    <button role="radio" aria-checked={origem === "acervo"} class:marcado={origem === "acervo"} onclick={() => (origem = "acervo")}>Frases do acervo</button>
    <button role="radio" aria-checked={origem === "minha"} class:marcado={origem === "minha"} onclick={() => (origem = "minha")}>Minha frase</button>
  </div>
  <label class="baralho">Baralho <input bind:value={baralho} /></label>
  {#if aviso}<p class="aviso" role="status">{aviso}{criados > 1 ? ` (${criados} nesta sessão)` : ""}</p>{/if}

  {#if origem === "acervo"}
    <form class="busca" onsubmit={(e) => { e.preventDefault(); procurar(); }}>
      <label>Verbo no infinitivo <input bind:value={verbo} placeholder="build, go, choose…" lang="en" /></label>
      <button type="submit" disabled={!verbo.trim() || buscando}>Procurar frases</button>
    </form>
    {#if buscando}<p class="nota">Procurando…</p>
    {:else if verbo && lista.length}
      <ol class="frases">
        {#each lista.slice(pagina * 5, pagina * 5 + 5) as c (c.frase.enId)}
          {@const l = lacuna(c.frase.en, c.forma)}
          <li>
            <p class="pt">{c.frase.pt}</p>
            <p class="en" lang="en">{l.comLacuna.replace("___", "_____")} <i>({verbo.trim().toLowerCase()})</i> → <b>{l.resposta}</b></p>
            <p class="nota">{c.novas.length ? `+${c.novas.length} palavra${c.novas.length > 1 ? "s" : ""} nova${c.novas.length > 1 ? "s" : ""}` : "todas as outras palavras são conhecidas"}</p>
            <button onclick={() => criarDoAcervo(c)} disabled={ocupado || !baralho.trim()}>Criar este cartão</button>
          </li>
        {/each}
      </ol>
      {#if lista.length > 5}
        <button class="mais" onclick={() => (pagina = (pagina + 1) * 5 < lista.length ? pagina + 1 : 0)}>{(pagina + 1) * 5 < lista.length ? "Outras 5" : "Voltar às primeiras"}</button>
      {/if}
    {:else if verbo && !buscando && lista.length === 0}
      <p class="nota">Nenhuma frase do acervo tem outra forma desse verbo além do infinitivo.</p>
    {/if}
  {:else}
    <label>A frase em inglês <input bind:value={minhaEn} lang="en" placeholder="I have built two production systems." /></label>
    <label>A frase em português <input bind:value={minhaPt} placeholder="Eu já construí dois sistemas em produção." /></label>
    {#if minhaEn.trim()}
      <p class="nota">Toque nas palavras que formam a lacuna (o verbo e os auxiliares):</p>
      <p class="tokens" lang="en">
        {#each tokensMinha as t, idx (idx)}
          {#if t.palavra}<button class:marcada={marcadas.includes(idx)} onclick={() => marcar(idx)}>{t.t}</button>{:else}{t.t}{/if}
        {/each}
      </p>
      <label>Infinitivo (a dica) <input bind:value={infinitivo} lang="en" /></label>
    {/if}
    <button class="primario" onclick={criarMinha} disabled={ocupado || !marcadas.length || !minhaPt.trim() || !baralho.trim()}>Criar o cartão</button>
  {/if}
</div>

<style>
  .producao { max-width: 1100px; }
  h1 { font-size: var(--t5); margin: var(--e3) 0 var(--e2); }
  .sub, .nota { color: var(--grafite); }
  .nota { font-size: var(--t-1); margin: 0; }
  button { font: inherit; cursor: pointer; border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta); padding: 8px 14px; border-radius: var(--r-controle); }
  button:disabled { opacity: 0.5; cursor: default; }
  .primario { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); font-weight: 600; margin-top: var(--e3); }
  .modo { display: flex; gap: 4px; margin: var(--e4) 0 var(--e3); }
  .modo button.marcado { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); }
  label { display: grid; gap: 4px; font-size: var(--t-1); color: var(--grafite); margin-top: var(--e2); }
  input { font: inherit; color: var(--tinta); background: var(--superficie); border: 1px solid var(--linha); border-radius: var(--r-controle); padding: 8px 10px; }
  .busca { display: flex; gap: var(--e2); align-items: flex-end; flex-wrap: wrap; }
  .busca label { flex: 1; }
  .frases { list-style: none; padding: 0; display: grid; gap: var(--e2); margin-top: var(--e3); }
  .frases li { border: 1px solid var(--linha); background: var(--superficie); border-radius: var(--r-controle); padding: var(--e3); display: grid; gap: 6px; justify-items: start; }
  .frases p { margin: 0; }
  .en { font-size: 1.08rem; }
  .pt { color: var(--grafite); }
  .tokens { font-size: 1.15rem; line-height: 2.2; }
  .tokens button { padding: 2px 6px; margin: 0 1px; }
  .tokens button.marcada { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); }
  .aviso { border-left: 3px solid var(--marca); padding-left: var(--e2); }
  .mais { margin-top: var(--e3); }
</style>
