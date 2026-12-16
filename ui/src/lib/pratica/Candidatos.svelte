<!--
  Palavras guardadas (a caixa de candidatos): as palavras que você guardou lendo, ouvindo ou
  vendo vídeo, com a frase de onde vieram. Daqui elas viram cartão na fábrica, são marcadas
  como já sabidas ou arquivadas. A caixa guarda até 200; acima disso as mais antigas vão para
  o arquivo, para a lista não virar uma dívida.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Fabrica from "../idioma/Fabrica.svelte";
  import { arquivarCandidato, candidatos, LIMITE_CANDIDATOS, removerCandidatos, type Candidato } from "./armazem";
  import { conhecimento, marcar, type Conhecimento } from "../idioma/conhecidas";

  let { onvoltar }: { onvoltar: () => void } = $props();
  let lista = $state<Candidato[]>([]);
  let verArquivo = $state(false);
  let escolhidas = $state(new Set<string>());
  let k = $state<Conhecimento | null>(null);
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
  <Exercicio titulo="Palavras guardadas" {onvoltar}
    dica="As palavras que você guardou com o botão Guardar no leitor, nas legendas e nas lições. A frase de origem vai junto, para o cartão nascer com contexto. A caixa guarda até {LIMITE_CANDIDATOS}; acima disso as mais antigas vão para o arquivo.">
    {#snippet lado()}
      <section class="bloco">
        <h2>{escolhidas.size} {escolhidas.size === 1 ? "escolhida" : "escolhidas"}</h2>
        <button class="botao principal" disabled={!escolhidas.size || !k} onclick={() => (fabrica = [...escolhidas].filter((l) => !l.startsWith("pt:")))}>Criar {escolhidas.size === 1 ? "o cartão" : "os cartões"}</button>
        <button class="botao" disabled={!escolhidas.size} onclick={jaSei}>Já sei</button>
        <button class="botao" disabled={!escolhidas.size} onclick={() => arquivar(!verArquivo)}>{verArquivo ? "Tirar do arquivo" : "Arquivar"}</button>
        <button class="botao" disabled={!escolhidas.size} onclick={apagar}>Apagar da caixa</button>
      </section>
    {/snippet}
    <div class="topo">
      <div class="abas" role="tablist" aria-label="Quais palavras">
        <button role="tab" aria-selected={!verArquivo} onclick={() => { verArquivo = false; escolhidas = new Set(); }}>Na caixa ({lista.filter((c) => !c.arquivado).length})</button>
        <button role="tab" aria-selected={verArquivo} onclick={() => { verArquivo = true; escolhidas = new Set(); }}>Arquivo ({lista.filter((c) => c.arquivado).length})</button>
      </div>
      {#if visiveis.length}<button class="botao pequeno" onclick={() => (escolhidas = escolhidas.size === visiveis.length ? new Set() : new Set(visiveis.map((c) => c.lema)))}>{escolhidas.size === visiveis.length ? "Desmarcar todas" : "Marcar todas"}</button>{/if}
    </div>
    {#if !visiveis.length}
      <section class="bloco"><p>{verArquivo ? "Nada no arquivo." : "Nenhuma palavra guardada. No leitor, toque numa palavra e use Guardar para depois."}</p></section>
    {:else}
      <ul class="lista">
        {#each visiveis as c (c.lema)}
          <li>
            <label class="cand" class:marcada={escolhidas.has(c.lema)}>
              <input type="checkbox" checked={escolhidas.has(c.lema)} onchange={() => alternar(c.lema)} />
              <span class="corpo">
                {#if c.lema.startsWith("pt:")}
                  <span class="lema" lang="pt-BR">Você quis dizer: “{c.forma}”</span>
                  <span class="frase">Descubra como se diz (Conversar com a IA ou um dicionário), guarde a palavra em inglês e apague esta nota.</span>
                {:else}
                <span class="lema" lang="en">{c.lema}{#if (c.vezes ?? 1) > 1}<span class="vezes"> · guardada {c.vezes} vezes</span>{/if}</span>
                {#if c.frase}<span class="frase" lang="en">{#each destacar(c.frase, c.forma) as p, n (n)}{#if p.d}<strong>{p.t}</strong>{:else}{p.t}{/if}{/each}</span>{/if}
                {/if}
                <span class="fonte">{c.fonte} · {data(c.em)}</span>
              </span>
            </label>
          </li>
        {/each}
      </ul>
    {/if}
  </Exercicio>
{/if}

<style>
  .topo { display: flex; justify-content: space-between; align-items: center; gap: var(--e2); flex-wrap: wrap; }
  .abas { display: inline-flex; gap: 2px; padding: 3px; border-radius: 999px; background: var(--superficie); box-shadow: inset 0 0 0 1px var(--linha-forte); }
  .abas button { font: inherit; font-weight: 620; border: 0; border-radius: 999px; padding: 6px 14px; background: none; color: var(--grafite); cursor: pointer; }
  .abas button[aria-selected="true"] { background: var(--marca); color: var(--marca-tinta); }
  .botao.pequeno { padding: 5px 10px; font-size: var(--t-1); }
  .lista { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--e2); }
  .cand { display: flex; gap: var(--e3); align-items: flex-start; background: var(--superficie); border-radius: var(--r-controle); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); cursor: pointer; }
  .cand.marcada { box-shadow: inset 0 0 0 2px var(--marca); }
  .cand input { margin-top: 5px; }
  .corpo { display: grid; gap: 2px; min-width: 0; }
  .lema { font-weight: 700; font-size: var(--t1); }
  .vezes { color: var(--grafite); font-weight: 500; font-size: var(--t-1); }
  .frase { color: var(--tinta); }
  .fonte { color: var(--grafite); font-size: var(--t-1); }
  :global(.painel) .botao { width: 100%; }
</style>
