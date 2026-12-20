<!--
  Ritfer: palavras do dia. As 5 palavras mais frequentes que a pessoa ainda não sabe, cada uma
  com a frase mais fácil do acervo e o cartão num toque (a mesma nota da fábrica). "Outra frase"
  leva à fábrica; "Já sei" marca a palavra, com desfazer no leitor.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { nucleo } from "../nucleo";
  import Icone from "../Icone.svelte";
  import { lerChave, lerPref, nomeDoArquivo, sintetizar } from "../vozGoogle";
  import { marcar, recalcular, type Conhecimento } from "./conhecidas";
  import {
    adivinharSignificado, camposIdioma, comNegrito, definicaoMaisSimples, etiquetasDe, frenteHtml, sentidoPelaTraducao, tokensPt,
    usarNotaIdioma, verbete, versoHtml, type Candidata, type Rascunho,
  } from "./fabrica";
  import { frequencia, type Verbete } from "./pacote";
  import { maisPalavras, melhorFrase, palavrasDeHoje, POR_DIA, type PalavraDoDia } from "./palavrasDoDia";

  let { conhecimento, onvoltar, onfabrica, onmudou, onteste }: {
    conhecimento: Conhecimento; onvoltar: () => void;
    /** o teste de vocabulário: sem ele, as primeiras da lista costumam ser sabidas */
    onteste: () => void;
    /** escolher outra frase para a palavra, na fábrica */
    onfabrica: (lema: string) => void;
    /** o conhecimento recalculado depois de um cartão ou de um "já sei" */
    onmudou: (k: Conhecimento) => void;
  } = $props();

  interface Item { p: PalavraDoDia; v: Verbete | null; frase: Candidata | null; feito: "" | "cartao" | "sei"; ocupado: boolean; erro: string }
  let itens = $state<Item[]>([]);
  let carregando = $state(true);
  let erro = $state("");
  // o conhecimento do momento em que a lista abriu: o da tela de cima muda a cada cartão criado
  // e a frase escolhida não precisa mudar com ele
  const k0 = untrack(() => conhecimento);
  /** ao voltar da fábrica, a palavra já resolvida aparece como feita */
  const feitoDe = (l: string): Item["feito"] => {
    const e = k0.estado(l);
    return e === "nova" ? "" : e === "estudando" || e === "aprendida" ? "cartao" : "sei";
  };

  async function montar(ps: PalavraDoDia[]) {
    const ja = new Map(itens.map((i) => [i.p.lema, i]));
    itens = await Promise.all(ps.map(async (p): Promise<Item> => ja.get(p.lema) ?? {
      p, v: await verbete(p.lema), frase: await melhorFrase(p.lema, k0), feito: feitoDe(p.lema), ocupado: false, erro: "",
    }));
  }
  onMount(async () => {
    try { await montar(await palavrasDeHoje(k0)); }
    catch (e) { erro = `Não consegui montar a lista: ${(e as Error).message}`; }
    finally { carregando = false; }
  });
  let buscandoMais = $state(false);
  async function mais() {
    buscandoMais = true;
    try { await montar(await maisPalavras(k0)); }
    catch (e) { erro = `Não consegui buscar mais: ${(e as Error).message}`; }
    finally { buscandoMais = false; }
  }

  /** o significado curto da linha: as primeiras traduções do primeiro sentido com português */
  // o dicionário traz restos de pontuação ("dizer:") e repetições: limpa antes de juntar
  const significado = (v: Verbete | null) =>
    [...new Set((v?.sentidos.find((s) => s.pt.length)?.pt ?? []).map((g) => g.replace(/[\s:;,]+$/, "").trim()).filter(Boolean))].slice(0, 2).join(", ");

  /** O cartão como a fábrica faria ao escolher a frase: o significado destacado na tradução, o
   *  sentido que ela indica e o nível de verso da última vez. */
  async function criar(it: Item) {
    if (!it.frase || it.ocupado) return;
    it.ocupado = true;
    it.erro = "";
    try {
      const c = it.frase, v = it.v, freq = await frequencia();
      const destaque = adivinharSignificado(c.frase.pt, v);
      const pelaTraducao = destaque >= 0 ? sentidoPelaTraducao(v, tokensPt(c.frase.pt)[destaque].t) : null;
      const n = pelaTraducao?.sentido ?? 0;
      const s = v?.sentidos[n];
      const r: Rascunho = {
        alvo: it.p.lema, frase: c.frase, forma: c.forma, destaquePt: destaque >= 0 ? [destaque] : [],
        nivel: localStorage.getItem("ritfer:fabrica-nivel") === "2" ? 2 : 1, sentido: n,
        definicao: pelaTraducao?.definicao ?? definicaoMaisSimples(s?.defs ?? [], freq),
        significados: (s?.pt ?? []).slice(0, 3).join(" / "), ipa: v?.ipa ?? "",
      };
      // o áudio do Google, quando há chave; sem ele, o cartão sai do mesmo jeito
      let som: string | undefined;
      if (lerChave()) {
        try {
          const pref = lerPref();
          som = await nucleo.midiaAdicionar(await nomeDoArquivo(r.frase.en, pref.voz), await sintetizar(r.frase.en, pref));
        } catch { som = undefined; }
      }
      const baralho = localStorage.getItem("ritfer:fabrica-baralho") || "Ritfer::Fábrica";
      const etq = [...etiquetasDe(r), "fonte::palavras-do-dia"];
      if (usarNotaIdioma()) await nucleo.notaIdiomaCriar(baralho, camposIdioma(r, som), etq);
      else await nucleo.notaCriar(baralho, frenteHtml(r, som), versoHtml(r), etq);
      it.feito = "cartao";
      onmudou(await recalcular());
    } catch (e) {
      it.erro = `O cartão não foi criado: ${(e as Error).message}`;
    } finally {
      it.ocupado = false;
    }
  }
  async function jaSei(it: Item) {
    it.ocupado = true;
    try {
      onmudou(await marcar([{ t: "ja_sei", lema: it.p.lema }]));
      it.feito = "sei";
    } catch (e) {
      it.erro = (e as Error).message;
    } finally {
      it.ocupado = false;
    }
  }
  const pendentes = $derived(itens.filter((i) => !i.feito).length);
</script>

<div class="palavras-dia">
  <button class="voltar-pagina" onclick={onvoltar}><Icone nome="voltar" tamanho={18} /> Biblioteca</button>
  <header class="pagina-cabeca">
    <div>
      <h1 tabindex="-1">Palavras do dia</h1>
      <p class="sub">As mais frequentes que você ainda não sabe.</p>
    </div>
  </header>
  {#if erro}<p class="aviso" role="alert">{erro}</p>{/if}
  {#if carregando}
    <p class="nota" role="status">Escolhendo as palavras…</p>
  {:else if !itens.length}
    <p class="nota">Nenhuma palavra nova entre as frequentes do acervo. Você já cobre a lista.</p>
  {:else}
    {#if !k0.semente}
      <p class="nota">Já sabe estas? Toque em "Já sei" ou <button class="link" onclick={onteste}>faça o teste de 2 minutos</button>.</p>
    {/if}
    <ol class="lista">
      {#each itens as it (it.p.lema)}
        <li class:feito={!!it.feito}>
          <div class="cab">
            <strong lang="en">{it.p.lema}</strong>
            <span class="sig">{significado(it.v)}</span>
            <span class="posto" title="Posição na lista de frequência">nº {it.p.posto.toLocaleString("pt-BR")}</span>
          </div>
          {#if it.frase}
            <p class="en" lang="en">{@html comNegrito(it.frase.frase.en, it.frase.forma)}</p>
            {#if it.frase.frase.pt}<p class="pt">{it.frase.frase.pt}</p>{/if}
          {:else}
            <p class="pt">Nenhuma frase do acervo tem esta palavra.</p>
          {/if}
          <div class="acoes">
            {#if it.feito === "cartao"}
              <span class="ok" role="status">Cartão criado ✓</span>
            {:else if it.feito === "sei"}
              <span class="ok" role="status">Marcada como sabida ✓</span>
            {:else}
              {#if it.frase}
                <button class="botao principal" onclick={() => criar(it)} disabled={it.ocupado}>{it.ocupado ? "Criando…" : "Criar o cartão"}</button>
              {/if}
              <button class="botao" onclick={() => onfabrica(it.p.lema)} disabled={it.ocupado}>{it.frase ? "Outra frase" : "Na fábrica"}</button>
              <button class="botao" onclick={() => jaSei(it)} disabled={it.ocupado}>Já sei</button>
            {/if}
          </div>
          {#if it.erro}<p class="aviso" role="alert">{it.erro}</p>{/if}
        </li>
      {/each}
    </ol>
    {#if !pendentes}
      <p class="fim">Feito por hoje.
        <button class="botao" onclick={mais} disabled={buscandoMais}>{buscandoMais ? "Buscando…" : `Mais ${POR_DIA}`}</button></p>
    {/if}
  {/if}
</div>

<style>
  .palavras-dia { display: grid; gap: var(--e3); align-content: start; max-width: 46rem; }
  .lista { list-style: none; margin: 0; padding: 0; display: grid; border: 1px solid var(--linha); border-radius: var(--r-controle); background: var(--superficie); overflow: hidden; }
  .lista li { display: grid; gap: 4px; padding: var(--e3); }
  .lista li + li { border-top: 1px solid var(--linha); }
  .lista li.feito { opacity: 0.7; }
  .cab { display: flex; align-items: baseline; gap: var(--e2); flex-wrap: wrap; }
  .cab strong { font-size: var(--t2); font-stretch: var(--largura-titulo); line-height: 1.1; }
  .sig { color: var(--tinta); flex: 1; min-width: 0; }
  .posto { color: var(--grafite); font-size: var(--t-1); font-variant-numeric: tabular-nums; }
  .en { margin: 0; }
  .pt { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; margin-top: 4px; align-items: center; }
  /* os três botões numa linha só no celular de 390 px */
  .acoes .botao { padding: 8px 12px; white-space: nowrap; }
  .link { font: inherit; background: none; border: 0; padding: 0; color: var(--ritmo); text-decoration: underline; cursor: pointer; }
  .ok { color: var(--certo-texto); font-weight: 600; }
  .aviso { margin: 0; color: var(--nota-1-texto, var(--tinta)); font-size: var(--t-1); }
  .nota { color: var(--grafite); margin: 0; }
  .fim { display: flex; align-items: center; gap: var(--e3); margin: 0; color: var(--grafite); }
</style>
