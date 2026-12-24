<!--
  Palavras guardadas (a caixa de candidatos): as palavras que você guardou lendo, ouvindo ou
  vendo vídeo, com a frase de onde vieram. Daqui elas viram cartão na fábrica, são marcadas
  como já sabidas ou arquivadas. A caixa guarda até 200; acima disso as mais antigas vão para
  o arquivo, para a lista não virar uma dívida.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Fabrica from "../idioma/Fabrica.svelte";
  import { arquivarCandidato, candidatos, LIMITE_CANDIDATOS, removerCandidatos, type Candidato } from "./armazem";
  import { conhecimento, marcar, type Conhecimento } from "../idioma/conhecidas";

  let { onvoltar }: { onvoltar: () => void } = $props();
  let lista = $state<Candidato[]>([]);
  let verArquivo = $state(false);
  let escolhidas = $state(new Set<string>());
  let k = $state.raw<Conhecimento | null>(null);
  let fabrica = $state<string[] | null>(null);

  async function carregar() { lista = (await candidatos(true)).sort((a, b) => (b.vezes ?? 1) - (a.vezes ?? 1) || b.em - a.em); }
  onMount(async () => { await carregar(); k = await conhecimento(); });

  const visiveis = $derived(lista.filter((c) => !!c.arquivado === verArquivo));
  function alternar(l: string) { const s = new Set(escolhidas); if (s.has(l)) s.delete(l); else s.add(l); escolhidas = s; }
  async function jaSei() {
    k = await marcar([...escolhidas].map((l) => ({ t: "ja_sei" as const, lema: l })));
    await removerCandidatos([...escolhidas]); escolhidas = new Set(); await carregar();
  }
  async function arquivar(sim: boolean) {
    for (const l of escolhidas) await arquivarCandidato(l, sim);
    escolhidas = new Set(); await carregar();
  }
  async function apagar() { await removerCandidatos([...escolhidas]); escolhidas = new Set(); await carregar(); }
  const data = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
  function destacar(frase: string, forma: string): { t: string; d: boolean }[] {
    const i = frase.toLowerCase().indexOf(forma.toLowerCase());
    if (i < 0 || !forma) return [{ t: frase, d: false }];
    return [{ t: frase.slice(0, i), d: false }, { t: frase.slice(i, i + forma.length), d: true }, { t: frase.slice(i + forma.length), d: false }];
  }
</script>

{#if fabrica && k}
  <Fabrica alvos={fabrica} conhecimento={k}
    onfim={async (k2) => { k = k2; await removerCandidatos(fabrica!); fabrica = null; escolhidas = new Set(); await carregar(); }}
    onvoltar={() => (fabrica = null)} />
{:else}
  {@const paraCartao = [...escolhidas].filter((l) => !l.startsWith("pt:"))}
  {@const arquivadas = lista.filter((c) => c.arquivado).length}
  <Exercicio titulo="Palavras guardadas" {onvoltar}
    dica="As palavras que você guardou no leitor, nas legendas e nas lições. A frase de origem vai junto, para o cartão nascer com contexto. A caixa guarda até {LIMITE_CANDIDATOS}; acima disso as mais antigas vão para o arquivo.">
    {#if arquivadas || verArquivo}
      <div class="v-seg" role="radiogroup" aria-label="Quais palavras">
        <button role="radio" aria-checked={!verArquivo} onclick={() => { verArquivo = false; escolhidas = new Set(); }}>Para ver ({lista.length - arquivadas})</button>
        <button role="radio" aria-checked={verArquivo} onclick={() => { verArquivo = true; escolhidas = new Set(); }}>Arquivo ({arquivadas})</button>
      </div>
    {/if}
    {#if !visiveis.length}
      <div class="v-vazio"><i></i>
        <h2 class="v-pergunta">{verArquivo ? "Nada no arquivo" : "Nenhuma palavra guardada"}</h2>
        {#if !verArquivo}<p class="v-explica">No leitor, toque numa palavra e use “Ver depois”. Ela aparece aqui, com a frase de onde veio.</p>{/if}
      </div>
      <button class="v-contorno" onclick={onvoltar}>Voltar</button>
    {:else}
      <div class="topo">
        <h2 class="v-pergunta">Quais viram cartão?</h2>
        <button class="v-elo" onclick={() => (escolhidas = escolhidas.size === visiveis.length ? new Set() : new Set(visiveis.map((c) => c.lema)))}>{escolhidas.size === visiveis.length ? "Desmarcar todas" : "Marcar todas"}</button>
      </div>
      <ul class="v-linhas">
        {#each visiveis as c (c.lema)}
          <li>
            <button aria-pressed={escolhidas.has(c.lema)} onclick={() => alternar(c.lema)}>
              <i class="v-marca"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 6.3 2.7 2.700L10 3.400" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg></i>
              <span>
                {#if c.lema.startsWith("pt:")}“{c.forma}”<em>Descubra como se diz, guarde a palavra em {lingua.nome} e apague esta nota</em>
                {:else}<span lang={lingua.id}><NaLingua t={c.lema} /></span>
                  {#if c.frase}<em class="frase" lang={lingua.id}>{#each destacar(c.frase, c.forma) as p, n (n)}{#if p.d}<b>{p.t}</b>{:else}{p.t}{/if}{/each}</em>{/if}{/if}
                <em>{c.fonte}, {data(c.em)}{(c.vezes ?? 1) > 1 ? `. Guardada ${c.vezes} vezes` : ""}</em>
              </span>
            </button>
          </li>
        {/each}
      </ul>
      {#if escolhidas.size}
        <div class="lote">
          <button class="v-grande" disabled={!paraCartao.length || !k} onclick={() => (fabrica = paraCartao)}>Criar {paraCartao.length === 1 ? "o cartão" : `${paraCartao.length || "os"} cartões`}</button>
          <div class="tres">
            <button class="v-quieto" onclick={jaSei}>Já sei</button>
            <button class="v-quieto" onclick={() => arquivar(!verArquivo)}>{verArquivo ? "Desarquivar" : "Arquivar"}</button>
            <button class="v-quieto" onclick={apagar}>Apagar</button>
          </div>
        </div>
      {/if}
    {/if}
  </Exercicio>
{/if}

<style>
  .topo { display: grid; gap: 6px; justify-items: start; }
  .v-linhas .frase { font-size: 1rem; color: var(--tinta); }
  b { font-weight: 740; }
  .lote { position: sticky; bottom: 0; z-index: 2; margin: 0 calc(-1 * var(--beira)); padding: 12px var(--beira) calc(8px + env(safe-area-inset-bottom)); border-top: 1px solid var(--linha); background: var(--papel); }
  .tres { display: grid; grid-template-columns: repeat(3, 1fr); }
  .tres .v-quieto { padding: 0 4px; }
  @media (min-width: 45em) { .tres { max-width: 360px; } }
</style>
