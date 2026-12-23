<!--
  Ritfer: criar cartões de produção guiada (português -> inglês, lacuna no verbo).
  Duas origens: frases do acervo com o verbo escolhido (da mais compreensível para a mais
  difícil) ou uma frase da própria pessoa, em que ela toca nas palavras da lacuna.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import Icone from "../Icone.svelte";
  import Dica from "../Dica.svelte";
  import { nucleo } from "../nucleo";
  import { lema, type Conhecimento } from "./conhecidas";
  import { candidatas, type Candidata } from "./fabrica";
  import { apoioDaTela } from "../lingua/apoio.svelte";
  import { tokensDe } from "../lingua/conteudo";
  import type { IdLingua } from "../lingua/linguas";
  import { frenteProducao, variantes } from "./producao";

  let { conhecimento, onvoltar }: { conhecimento: Conhecimento; onvoltar: () => void } = $props();

  let origem = $state<"acervo" | "minha">("acervo");
  let baralho = $state(localStorage.getItem("ritfer:producao-baralho") ?? "Produção de verbos");
  let aviso = $state("");
  let criados = $state(0);
  let ocupado = $state(false);

  // ---------------------------------------------------------------- do acervo
  let verbo = $state("");
  let lista = $state.raw<Candidata[]>([]);
  let pagina = $state(0);
  let buscando = $state(false);
  let buscou = $state(false);
  // outro verbo no campo: as frases do anterior saem (o cartão sairia com o infinitivo errado)
  $effect(() => { void verbo; lista = []; buscou = false; });
  /** os auxiliares que entram na lacuna junto com o verbo ("have built", "he comido") */
  const AUX: Record<IdLingua, Set<string>> = {
    en: new Set("have has had will would did do does didn't don't doesn't haven't hasn't hadn't won't not is are was were am been be".split(" ")),
    es: new Set("he has ha hemos habéis han había habías habíamos habían habré habrá habría haya hayas hayan estoy estás está estamos están estaba estaban voy vas va vamos van a".split(" ")),
    fr: new Set("ai as a avons avez ont avais avait avions aviez avaient suis es est sommes êtes sont étais était étions étiez étaient vais vas va allons allez vont aurai aura aurais aurait serai sera".split(" ")),
    de: new Set("habe hast hat haben habt hatte hatten bin bist ist sind seid war waren werde wirst wird werden werdet würde würden".split(" ")),
    ja: new Set(),
  };
  async function procurar() {
    const inf = verbo.trim().toLowerCase();
    if (!inf) return;
    buscando = true;
    pagina = 0;
    lista = (await candidatas(inf, conhecimento)).filter((c) => c.forma.toLowerCase() !== inf);
    buscando = false;
    buscou = true;
  }
  /** A lacuna: a forma do verbo e os auxiliares logo antes dela ("have built", "didn't go"). */
  const cortar = (t: string) => tokensDe(apoioDaTela(), t);
  function lacuna(frase: string, forma: string): { comLacuna: string; resposta: string } {
    const ts = cortar(frase);
    const i = ts.findIndex((t) => t.palavra && t.t === forma);
    let ini = i;
    for (let j = i - 1; j >= 0; j--) {
      if (!ts[j].palavra) { if (ts[j].t.trim()) break; continue; }
      if (AUX[lingua.id].has(ts[j].t.toLowerCase().replace("’", "'"))) ini = j; else break;
    }
    const resposta = ts.slice(ini, i + 1).map((t) => t.t).join("").trim();
    return { comLacuna: ts.slice(0, ini).map((t) => t.t).join("") + "___" + ts.slice(i + 1).map((t) => t.t).join(""), resposta };
  }

  // ---------------------------------------------------------------- minha frase
  let minha = $state("");
  let minhaPt = $state("");
  let marcadas = $state<number[]>([]);
  let infinitivo = $state("");
  const tokensMinha = $derived(cortar(minha));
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
    const { comLacuna, resposta } = lacuna(c.frase.t, c.forma);
    if (await criar(c.frase.pt, comLacuna, resposta, verbo.trim().toLowerCase(), [`tatoeba::${c.frase.id}`])) {
      lista = lista.filter((x) => x !== c);
    }
  }
  /** por que o botão está apagado, só quando a pessoa já começou */
  const falta = $derived(!minha.trim() ? "" : !minhaPt.trim() ? "Falta a frase em português." : !marcadas.length ? "Falta tocar no verbo." : "");
  async function criarMinha() {
    if (!marcadas.length || !minhaPt.trim()) return;
    const ini = marcadas[0], fim = marcadas.at(-1)!;
    const ts = tokensMinha;
    const resposta = ts.slice(ini, fim + 1).map((t) => t.t).join("").trim();
    const comLacuna = ts.slice(0, ini).map((t) => t.t).join("") + "___" + ts.slice(fim + 1).map((t) => t.t).join("");
    if (await criar(minhaPt.trim(), comLacuna, resposta, infinitivo.trim() || lema(resposta.split(" ").at(-1)!), [])) {
      minha = ""; minhaPt = ""; marcadas = []; infinitivo = "";
    }
  }
</script>

<div class="v-pagina producao">
  <button class="v-voltar" onclick={onvoltar}><Icone nome="voltar" tamanho={20} />Ler</button>
  <h1 tabindex="-1" class="com-dica">Treinar verbos <Dica rotulo="Como funciona" texto={`Cartões do português para o ${lingua.nome} com uma lacuna no verbo e o infinitivo como dica. No estudo, você digita a forma certa ou só revela (escolha em Ajustes). ${lingua.id === "en" ? "Erros comuns ganham explicação: builded, o auxiliar que faltou, a forma trocada." : "A tela mostra onde a sua resposta mudou da certa."}`} /></h1>
  <p class="v-intro">O cartão mostra a frase em português; você escreve o verbo em {lingua.nome}.</p>

  <div class="v-seg origem" role="radiogroup" aria-label="De onde vem a frase">
    <button role="radio" aria-checked={origem === "acervo"} onclick={() => (origem = "acervo")}>Frases prontas</button>
    <button role="radio" aria-checked={origem === "minha"} onclick={() => (origem = "minha")}>Minha frase</button>
  </div>
  {#if aviso}<p class="aviso" role="status">{aviso}{criados > 1 ? ` São ${criados} agora.` : ""}</p>{/if}

  {#if origem === "acervo"}
    <form onsubmit={(e) => { e.preventDefault(); procurar(); }}>
      <label class="v-campo"><span>Verbo no infinitivo</span><input bind:value={verbo} placeholder="build, go, choose" lang={lingua.id} autocapitalize="off" autocomplete="off" enterkeyhint="search" /></label>
      <button class={lista.length ? "v-contorno" : "v-grande"} type="submit" disabled={!verbo.trim() || buscando}>{buscando ? "Procurando…" : "Procurar frases"}</button>
    </form>
    {#if verbo && lista.length && !buscando}
      <ol class="frases">
        {#each lista.slice(pagina * 5, pagina * 5 + 5) as c (c.frase.id)}
          {@const l = lacuna(c.frase.t, c.forma)}
          <li>
            <p class="v-apoio">{c.frase.pt}</p>
            <p class="en" lang={lingua.id}>{#each l.comLacuna.split("___") as parte, n (n)}{parte}{#if n === 0}<b>{l.resposta}</b>{/if}{/each}</p>
            <p class="v-apoio">{c.novas.length ? `Mais ${c.novas.length} ${c.novas.length > 1 ? "palavras novas" : "palavra nova"}` : "Você conhece as outras palavras"}</p>
            <button class="botao" onclick={() => criarDoAcervo(c)} disabled={ocupado || !baralho.trim()}>Criar este cartão</button>
          </li>
        {/each}
      </ol>
      {#if lista.length > 5}<button class="v-quieto" onclick={() => (pagina = (pagina + 1) * 5 < lista.length ? pagina + 1 : 0)}>{(pagina + 1) * 5 < lista.length ? "Ver outras frases" : "Voltar às primeiras"}</button>{/if}
    {:else if verbo && buscou && !buscando}
      <p class="v-apoio nada">Nenhuma frase do acervo tem outra forma desse verbo além do infinitivo.</p>
    {/if}
  {:else}
    <label class="v-campo"><span>A frase em {lingua.nome}</span><input bind:value={minha} lang={lingua.id} autocapitalize="off" placeholder="I have built two systems." /></label>
    <label class="v-campo"><span>A frase em português</span><input bind:value={minhaPt} placeholder="Eu construí dois sistemas." /></label>
    {#if minha.trim()}
      <p class="v-rotulo">Toque no verbo e nos auxiliares</p>
      <div class="v-palavras" lang={lingua.id}>
        {#each tokensMinha as t, idx (idx)}
          {#if t.palavra}<button class="v-palavra" aria-pressed={marcadas.includes(idx)} onclick={() => marcar(idx)}>{t.t}</button>{/if}
        {/each}
      </div>
      <label class="v-campo"><span>Infinitivo, a dica do cartão</span><input bind:value={infinitivo} lang={lingua.id} autocapitalize="off" /></label>
    {/if}
    {#if falta}<p class="v-apoio falta">{falta}</p>{/if}
    <button class="v-grande" onclick={criarMinha} disabled={ocupado || !marcadas.length || !minhaPt.trim() || !baralho.trim()}>Criar o cartão</button>
  {/if}
  <label class="v-campo baralho"><span>Baralho dos cartões</span><input bind:value={baralho} /></label>
</div>

<style>
  .origem { margin: 0 0 22px; }
  .aviso { margin: 0 0 18px; font-size: 1rem; font-weight: 660; }
  .frases { list-style: none; margin: 16px 0 6px; padding: 0; }
  .frases li { padding: 18px 0; border-bottom: 1px solid var(--linha); }
  .frases .botao { min-height: 48px; margin-top: 14px; }
  .en { margin: 4px 0; font-size: 1.1875rem; line-height: 1.4; font-weight: 560; }
  .en b { font-weight: 800; text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2.5px; text-underline-offset: 5px; }
  .nada { margin-top: 18px; }
  .falta { margin: -4px 0 10px; }
  .v-palavras { margin-bottom: 20px; }
  .v-palavra[aria-pressed="true"] { background: var(--marca); color: var(--marca-tinta); }
  .baralho { margin: 34px 0 0; }
</style>
