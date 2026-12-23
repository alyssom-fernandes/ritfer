<!--
  Ritfer: ordenar os cartões novos de um baralho. "i+1": primeiro as frases em que só a
  palavra-alvo é nova (depois, a palavra mais frequente); "frequência": a palavra-alvo mais
  comum primeiro. Mostra a prévia antes de aplicar; o reposicionar tem desfazer.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Icone from "../Icone.svelte";
  import { onMount } from "svelte";
  import { nucleo, type Baralho, type NotaEstudo } from "../nucleo";
  import { comLema, negritos, novasDe, textoDoCampo, type Conhecimento } from "./conhecidas";
  import { frequencia } from "./pacote";

  let { conhecimento, onvoltar }: { conhecimento: Conhecimento; onvoltar: () => void } = $props();
  let baralhos = $state<string[]>([]);
  let baralho = $state("");
  let modo = $state<"i1" | "freq">("i1");
  let itens = $state<{ nota: NotaEstudo; ids: number[]; frente: string; alvo: string; posto: number; novas: number }[]>([]);
  let carregando = $state(false);
  let aviso = $state("");
  let freq = new Map<string, number>();

  function nomes(b: Baralho[], pai = ""): string[] { return b.flatMap((x) => { const n = pai ? `${pai}::${x.nome}` : x.nome; return x.filtrado ? [] : [n, ...nomes(x.filhos, n)]; }); }
  onMount(async () => {
    freq = await frequencia();
    const r = await nucleo.baralhos().catch(() => null);
    baralhos = r ? nomes(r.baralhos) : [];
    baralho = baralhos.find((n) => /i\+1/i.test(n)) ?? baralhos[0] ?? "";
    if (baralho) await carregar();
  });

  async function carregar() {
    carregando = true;
    aviso = "";
    const r = await nucleo.notasEstudo(`deck:"${baralho.replace(/"/g, '\\"')}" is:new`).catch(() => ({ tipos: [], notas: [] }));
    itens = r.notas.map((nota) => {
      const frente = nota.campos[0] ?? "";
      const alvos = negritos(frente).flatMap((n) => comLema(conhecimento.ap, n).map((k) => k.lema));
      const texto = textoDoCampo(frente);
      const posto = alvos.length ? Math.min(...alvos.map((a) => freq.get(a) ?? 40000)) : 40000;
      const novas = novasDe(texto, conhecimento, alvos).length;
      const ids = nota.cartoes.filter((c) => c.fila === 0).sort((a, b) => (a.due ?? 0) - (b.due ?? 0)).map((c) => c.id as number);
      return { nota, ids, frente: texto, alvo: alvos.join(" ") || "—", posto, novas };
    }).filter((x) => x.ids.length);
    carregando = false;
  }
  const ordenados = $derived([...itens].sort((a, b) => modo === "i1"
    ? a.novas - b.novas || a.posto - b.posto
    : a.posto - b.posto || a.novas - b.novas));

  $effect(() => { void modo; aviso = ""; });

  async function aplicar() {
    const ids = ordenados.flatMap((x) => x.ids);
    const r = await nucleo.ordenarNovos(ids);
    aviso = `Pronto: ${r.mudou} ${r.mudou === 1 ? "cartão mudou" : "cartões mudaram"} de lugar. Dá para desfazer em Hoje.`;
  }
</script>

<div class="v-pagina ordenar">
  <button class="v-voltar" onclick={onvoltar}><Icone nome="voltar" tamanho={20} />Ler</button>
  <h1 tabindex="-1">Ordenar os cartões novos</h1>
  <p class="v-intro">Muda só a ordem em que os novos aparecem. As revisões ficam como estão.</p>
  <label class="v-campo"><span>Baralho</span>
    <select bind:value={baralho} onchange={carregar}>{#each baralhos as b (b)}<option value={b}>{b}</option>{/each}</select></label>
  <p class="v-rotulo">Primeiro</p>
  <div class="v-seg" role="radiogroup" aria-label="Ordem">
    <button role="radio" aria-checked={modo === "i1"} onclick={() => (modo = "i1")}>Frases fáceis</button>
    <button role="radio" aria-checked={modo === "freq"} onclick={() => (modo = "freq")}>Palavras comuns</button>
  </div>
  {#if carregando}
    <p class="v-apoio" aria-busy="true">Lendo os cartões novos…</p>
  {:else if !itens.length}
    <p class="v-apoio">Este baralho não tem cartões novos.</p>
  {:else}
    {#if aviso}<p class="feito" role="status">{aviso}</p>
    {:else}<button class="v-grande" onclick={aplicar}>Usar esta ordem</button>{/if}
    <h2 class="solto">Como fica</h2>
    <p class="v-apoio">{itens.length === 1 ? "Uma nota nova." : `${itens.length.toLocaleString("pt-BR")} notas novas.`}{itens.length > 12 ? " As 12 primeiras:" : ""}</p>
    <ol class="previa">
      {#each ordenados.slice(0, 12) as x (x.nota.note_id)}
        <li><span lang={lingua.id}><NaLingua t={x.frente} /></span><em>{x.alvo !== "—" ? `${x.alvo}: ` : ""}{x.novas ? `mais ${x.novas} ${x.novas > 1 ? "palavras novas" : "palavra nova"}` : "só ela é nova"}</em></li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  .ordenar .v-seg { margin: 0 0 20px; }
  .previa { list-style: none; margin: 6px 0 0; padding: 0; }
  .previa li { padding: 13px 0; border-bottom: 1px solid var(--linha); font-size: 1.0625rem; line-height: 1.4; font-weight: 600; overflow-wrap: anywhere; }
  .previa em { display: block; margin-top: 2px; font-size: 0.875rem; font-style: normal; font-weight: 500; color: var(--grafite); }
  .feito { margin: 0; font-size: 1rem; font-weight: 660; }
</style>
