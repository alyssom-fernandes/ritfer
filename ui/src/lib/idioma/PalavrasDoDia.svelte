<!--
  Ritfer: palavras do dia. As 5 palavras mais frequentes que a pessoa ainda não sabe, cada uma
  com a frase mais fácil do acervo e o cartão num toque (a mesma nota da fábrica). "Outra frase"
  leva à fábrica; "Já sei" marca a palavra, com desfazer no leitor.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Exercicio from "../pratica/Exercicio.svelte";
  import Mesa from "../pratica/Mesa.svelte";
  import Fim from "../pratica/Fim.svelte";
  import { onMount, untrack } from "svelte";
  import { nucleo } from "../nucleo";
  import { lerChave, lerPref, nomeDoArquivo, sintetizar } from "../vozGoogle";
  import { marcar, recalcular, type Conhecimento } from "./conhecidas";
  import {
    adivinharSignificado, camposIdioma, glosas, comNegrito, definicaoMaisSimples, etiquetasDe, frenteHtml, sentidoPelaTraducao, tokensPt,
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

  /** `frase`: nula quando o acervo não tem nenhuma; sem valor enquanto se procura */
  interface Item { p: PalavraDoDia; v: Verbete | null; frase?: Candidata | null; feito: "" | "cartao" | "sei"; ocupado: boolean; erro: string }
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
    itens = await Promise.all(ps.map(async (p): Promise<Item> => ja.get(p.lema) ?? { p, v: await verbete(p.lema), feito: feitoDe(p.lema), ocupado: false, erro: "" }));
    // a palavra e o significado já dão o que ler; as frases chegam logo depois, uma por vez
    void (async () => {
      for (const it of itens) if (it.frase === undefined) {
        try { it.frase = await melhorFrase(it.p.lema, k0); }
        catch (e) { it.frase = null; erro = `Não consegui ler as frases: ${(e as Error).message}`; }
      }
    })();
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

  const significado = (v: Verbete | null) => glosas(v, 3).join(", ");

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
          som = await nucleo.midiaAdicionar(await nomeDoArquivo(r.frase.t, pref.voz), await sintetizar(r.frase.t, pref));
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
  const atual = $derived(itens.find((i) => !i.feito));
</script>

<!-- uma palavra por vez, como uma pilha de cartões: criar ou "já sei" passa para a próxima -->
<Exercicio titulo="Palavras do dia" {onvoltar} voltar="Ler" progresso={atual ? `${itens.indexOf(atual) + 1} de ${itens.length}` : ""}
  dica="As mais comuns que você ainda não sabe, uma por vez. O cartão nasce com a frase mais fácil do acervo; em Outra frase você escolhe outra.">
  {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
  {#if carregando}
    <p class="v-traducao" role="status" aria-busy="true">Escolhendo as palavras…</p>
  {:else if !itens.length}
    <div class="v-vazio"><i></i>
      <h2 class="v-pergunta">Você já cobre a lista</h2>
      <p class="v-explica">Nenhuma palavra comum do acervo é nova para você.</p>
      <button class="v-contorno" onclick={onvoltar}>Voltar</button>
    </div>
  {:else if atual}
    <Mesa>
      {#snippet frente()}
        <h2 class="palavra" lang={lingua.id}><NaLingua t={atual.p.lema} /></h2>
        <p class="sig">{significado(atual.v)}</p>
        {#if atual.frase}
          <p class="en" lang={lingua.id}>{@html comNegrito(atual.frase.frase.t, atual.frase.forma)}</p>
          {#if atual.frase.frase.pt}<p class="v-traducao">{atual.frase.frase.pt}</p>{/if}
        {:else if atual.frase === undefined}<p class="en procura" role="status">Procurando uma frase…</p>
        {:else}<p class="v-traducao">Nenhuma frase do acervo tem esta palavra.</p>{/if}
      {/snippet}
      {#snippet pe()}
        {#if atual.erro}<p class="v-erro" role="alert">{atual.erro}</p>{/if}
        {#if atual.frase !== null}<button class="v-grande" onclick={() => criar(atual)} disabled={atual.ocupado || !atual.frase}>{#if atual.ocupado}<i class="v-vira"></i>Criando…{:else}Criar o cartão{/if}</button>{/if}
        <div class="v-par"><button class="v-contorno" onclick={() => jaSei(atual)} disabled={atual.ocupado}>Já sei</button><button class="v-contorno" onclick={() => onfabrica(atual.p.lema)} disabled={atual.ocupado}>{atual.frase === null ? "Procurar" : "Outra frase"}</button></div>
        {#if !k0.semente}<button class="v-quieto" onclick={onteste}>Já sei a maioria: fazer o teste</button>{/if}
      {/snippet}
    </Mesa>
  {:else}
    {@const novos = itens.filter((i) => i.feito === "cartao").length}
    <Fim numero={String(novos)} titulo={novos === 1 ? "cartão novo" : "cartões novos"} feitas={itens.map((i) => i.feito === "cartao")}>
      <p>{itens.length - novos ? `Você já sabia ${itens.length - novos === 1 ? "uma" : itens.length - novos} das ${itens.length} palavras de hoje.` : "As cinco palavras de hoje entram nos seus cartões."}</p>
      {#snippet acoes()}
        <button class="v-grande" onclick={mais} disabled={buscandoMais}>{buscandoMais ? "Buscando…" : `Ver mais ${POR_DIA}`}</button>
        <button class="v-quieto" onclick={onvoltar}>Voltar</button>
      {/snippet}
    </Fim>
  {/if}
</Exercicio>

<style>
  .palavra { margin: 0; font-size: clamp(min(2.875rem, 14.38vw), 15vw, 4.125rem); line-height: 0.98; font-weight: 770; font-stretch: 112%; letter-spacing: -0.035em; overflow-wrap: anywhere; }
  .sig { margin: -4px 0 0; font-size: 1.1875rem; line-height: 1.3; font-weight: 640; }
  .en { margin: 18px 0 0; padding-top: 20px; border-top: 1px solid var(--linha); font-size: 1.3125rem; line-height: 1.35; font-weight: 580; }
  /* quase sempre a frase chega antes de o aviso aparecer */
  .procura { min-height: 5.6rem; color: var(--grafite); animation: aparece 160ms 500ms both; }
  @keyframes aparece { from { opacity: 0; } }
  .en :global(b) { font-weight: 800; text-decoration: underline; text-decoration-color: var(--dobra); text-decoration-thickness: 2.5px; text-underline-offset: 5px; }
</style>
