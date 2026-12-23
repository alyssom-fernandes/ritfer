<!--
  Revisão por tema: rever os seus cartões de uma situação (casa e família, trabalho, viagem...)
  além da fila do dia. Entram os cartões com a etiqueta do tema (a fábrica põe quando as
  palavras vêm de um texto daquele tema) e os que têm palavras-chave dos textos do tema. Vão de
  20 em 20, com fim: não conta como revisão e não muda as datas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Fim from "./Fim.svelte";
  import ReverErrados from "../ReverErrados.svelte";
  import { embaralhar } from "./conteudo";
  import { etiquetaDoTema } from "./leitura";
  import { textos } from "../idioma/pacote";
  import { nucleo, type Cartao } from "../nucleo";

  let { onvoltar }: { onvoltar: () => void } = $props();
  let temas = $state<{ tema: string; busca: string; n: number | null }[]>([]);
  const RODADA = 20;
  let aberto = $state<{ tema: string } | null>(null);
  let resto = $state.raw<Cartao[]>([]);
  let rodada = $state.raw<Cartao[] | null>(null);
  let vistos = $state(0);
  let erro = $state("");
  async function abrir(t: { tema: string; busca: string }) {
    erro = "";
    try {
      const r = await nucleo.filaEscuta("busca", 300, t.busca);
      resto = embaralhar(r.cartoes.map((c) => ({ id: c.id, fila: "revisao" as const, frente: c.frente, verso: c.verso, css: c.css ?? "", rotulos: [], digitar: null })));
      vistos = 0;
      aberto = { tema: t.tema };
      outra();
    } catch (e) { erro = `Os cartões não abriram: ${(e as Error).message}`; }
  }
  function outra() { rodada = resto.slice(0, RODADA); resto = resto.slice(RODADA); }
  function fechar() { aberto = null; rodada = null; }
  const nome = (t: string) => t[0].toUpperCase() + t.slice(1);

  onMount(async () => {
    const ts = (await textos()).filter((t) => t.fonte === "Ritfer" && t.tema);
    const porTema = new Map<string, Set<string>>();
    for (const t of ts) {
      const s = porTema.get(t.tema!) ?? new Set<string>();
      for (const k of t.palavras_chave) if (/^[a-z]{4,}$/i.test(k.en)) s.add(k.en.toLowerCase());
      porTema.set(t.tema!, s);
    }
    temas = [...porTema.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([tema, ws]) => ({
      tema,
      busca: `(tag:${etiquetaDoTema(tema)} OR (${[...ws].slice(0, 80).map((w) => `w:${w}`).join(" OR ")})) -is:suspended -is:new`,
      n: null,
    }));
    for (const t of temas) t.n = (await nucleo.buscar(t.busca, 1).catch(() => ({ total: 0 }))).total;
  });
</script>

{#if aberto}
  <Exercicio titulo={nome(aberto.tema)} voltar="Temas" onvoltar={fechar}>
    {#if rodada?.length}
      <ReverErrados cartoes={rodada} onfim={(lembrados) => { vistos += lembrados; rodada = null; }} />
    {:else}
      <Fim numero={String(vistos)} titulo={vistos === 1 ? "cartão lembrado" : "cartões lembrados"} feitas={[]}>
        <p>Não conta como revisão: as datas continuam as mesmas.</p>
        {#snippet acoes()}
          {#if resto.length}<button class="v-grande" onclick={outra}>Mais {Math.min(RODADA, resto.length)}</button><button class="v-quieto" onclick={fechar}>Outro tema</button>
          {:else}<button class="v-grande" onclick={fechar}>Outro tema</button>{/if}
        {/snippet}
      </Fim>
    {/if}
  </Exercicio>
{:else}
  <Exercicio titulo="Revisão por tema" {onvoltar}
    dica="Os seus cartões já estudados de uma situação: os que têm a etiqueta do tema e os que têm palavras-chave dos textos daquele tema. Rever aqui não conta como revisão nem muda as datas.">
    <div>
      <h2 class="v-pergunta">Que situação você vai viver?</h2>
      <p class="v-explica">Reveja os seus cartões dela. Não conta como revisão.</p>
    </div>
    {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
    <ul class="v-linhas">
      {#each temas as t (t.tema)}
        <li>
          <button disabled={t.n === 0} onclick={() => abrir(t)}>
            <span>{nome(t.tema)}</span>
            <small>{t.n === null ? "…" : t.n === 0 ? "Nenhum cartão" : `${t.n.toLocaleString("pt-BR")} ${t.n === 1 ? "cartão" : "cartões"}`}</small>
          </button>
        </li>
      {/each}
    </ul>
  </Exercicio>
{/if}

<style>
  .v-linhas button:disabled { color: var(--grafite); cursor: default; }
</style>
