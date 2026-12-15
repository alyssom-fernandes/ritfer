<!--
  Ritfer: ordenar os cartões novos de um baralho. "i+1": primeiro as frases em que só a
  palavra-alvo é nova (depois, a palavra mais frequente); "frequência": a palavra-alvo mais
  comum primeiro. Mostra a prévia antes de aplicar; o reposicionar tem desfazer.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { nucleo, type Baralho, type NotaEstudo } from "../nucleo";
  import { CONHECIDOS, lema, negritos, textoDoCampo, type Conhecimento } from "./conhecidas";
  import { frequencia, palavras } from "./pacote";

  let { conhecimento, onvoltar }: { conhecimento: Conhecimento; onvoltar: () => void } = $props();
  let baralhos = $state<string[]>([]);
  let baralho = $state("");
  let modo = $state<"i1" | "freq">("i1");
  let itens = $state<{ nota: NotaEstudo; ids: number[]; frente: string; alvo: string; posto: number; novas: number }[]>([]);
  let carregando = $state(false);
  let aviso = $state("");
  let freq = new Map<string, number>();

  function nomes(b: Baralho[]): string[] { return b.flatMap((x) => (x.filtrado ? [] : [x.nome, ...nomes(x.filhos)])); }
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
      const alvos = negritos(frente).flatMap(palavras).map(lema);
      const texto = textoDoCampo(frente);
      const posto = alvos.length ? Math.min(...alvos.map((a) => freq.get(a) ?? 40000)) : 40000;
      const novas = palavras(texto).filter((w) => !alvos.includes(lema(w)) && w.length > 1 && !CONHECIDOS.includes(conhecimento.estado(w))).length;
      const ids = nota.cartoes.filter((c) => c.fila === 0).sort((a, b) => (a.due ?? 0) - (b.due ?? 0)).map((c) => c.id as number);
      return { nota, ids, frente: texto, alvo: alvos.join(" ") || "—", posto, novas };
    }).filter((x) => x.ids.length);
    carregando = false;
  }
  const ordenados = $derived([...itens].sort((a, b) => modo === "i1"
    ? a.novas - b.novas || a.posto - b.posto
    : a.posto - b.posto || a.novas - b.novas));

  async function aplicar() {
    const ids = ordenados.flatMap((x) => x.ids);
    const r = await nucleo.ordenarNovos(ids);
    aviso = `Pronto: ${r.mudou} cartões novos reposicionados. Para desfazer, use Ctrl+Z no estudo ou reordene de novo.`;
  }
</script>

<div class="ordenar">
  <button class="voltar-pagina" onclick={onvoltar}>‹ Voltar</button>
  <h1 tabindex="-1">Ordenar os cartões novos</h1>
  <p class="sub">Muda só a ordem dos novos de um baralho; as revisões não mudam.</p>
  <div class="linha">
    <label>Baralho
      <select bind:value={baralho} onchange={carregar}>{#each baralhos as b (b)}<option value={b}>{b}</option>{/each}</select>
    </label>
    <div class="modo" role="radiogroup" aria-label="Ordem">
      <button role="radio" aria-checked={modo === "i1"} class:marcado={modo === "i1"} onclick={() => (modo = "i1")}>i+1: menos palavras novas primeiro</button>
      <button role="radio" aria-checked={modo === "freq"} class:marcado={modo === "freq"} onclick={() => (modo = "freq")}>Palavra mais frequente primeiro</button>
    </div>
  </div>
  {#if carregando}
    <p class="nota">Lendo os cartões novos…</p>
  {:else if !itens.length}
    <p class="nota">Este baralho não tem cartões novos.</p>
  {:else}
    <p class="nota">{itens.length} notas novas. As 12 primeiras na nova ordem:</p>
    <ol class="previa">
      {#each ordenados.slice(0, 12) as x (x.nota.note_id)}
        <li><span class="frente" lang="en">{x.frente}</span><span class="meta">{x.alvo} · {x.novas ? `+${x.novas} nova${x.novas > 1 ? "s" : ""}` : "só o alvo é novo"}</span></li>
      {/each}
    </ol>
    <button class="primario" onclick={aplicar}>Aplicar esta ordem</button>
  {/if}
  {#if aviso}<p class="aviso" role="status">{aviso}</p>{/if}
</div>

<style>
  .ordenar { max-width: 760px; }
  h1 { font-size: var(--t5); margin: var(--e3) 0 var(--e2); }
  .sub, .nota { color: var(--grafite); }
  .nota { font-size: var(--t-1); }
  button, select { font: inherit; border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta); border-radius: var(--r-controle); padding: 8px 14px; cursor: pointer; }
  .linha { display: flex; gap: var(--e3); flex-wrap: wrap; align-items: flex-end; margin: var(--e3) 0; }
  label { display: grid; gap: 4px; font-size: var(--t-1); color: var(--grafite); }
  .modo { display: flex; gap: 4px; flex-wrap: wrap; }
  .modo button.marcado { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); }
  .previa { display: grid; gap: 6px; padding-left: 1.4em; }
  .previa li { display: grid; gap: 2px; }
  .meta { color: var(--grafite); font-size: var(--t-1); }
  .primario { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); font-weight: 600; margin-top: var(--e3); }
  .aviso { border-left: 3px solid var(--marca); padding-left: var(--e2); }
</style>
