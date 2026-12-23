<!--
  A estante: os cartões de cada matéria, em pé. A peça é o traço do monte do Hoje: firme, fica alta e com cor; em
  estudo, baixa e sem cor. Todas as matérias usam a mesma escala, então a fila mais comprida é a que tem mais cartões.
  Os números estão escritos em cada linha: quem não vê as peças não perde nada.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Icone from "../Icone.svelte";
  import { DIAS_FIRME, porPeca, type Prateleira } from "./numeros";
  let { linhas, onabrir }: { linhas: Prateleira[]; onabrir?: (p: Prateleira) => void } = $props();
  const num = new Intl.NumberFormat("pt-BR");
  let largura = $state(0);
  /** 3 px de peça e 4 de vão */
  const PASSO = 7;
  const cada = $derived(porPeca(Math.max(1, ...linhas.map((l) => l.vistos)), Math.min(96, Math.floor(largura / PASSO))));
  // quem tem um firme mostra uma peça de cor, e quem ainda tem um em estudo mostra uma baixa
  function pecas(l: Prateleira) {
    const todas = Math.max(1, Math.round(l.vistos / cada));
    const firmes = l.firmes === l.vistos ? todas : Math.min(Math.max(l.firmes ? 1 : 0, Math.round(l.firmes / cada)), Math.max(l.firmes ? 1 : 0, todas - 1));
    return { firmes, resto: Math.max(l.firmes < l.vistos ? 1 : 0, todas - firmes) };
  }
  const texto = (l: Prateleira) => (l.firmes === l.vistos ? `${num.format(l.firmes)} ${l.firmes === 1 ? "firme" : "firmes"}` : `${num.format(l.firmes)} de ${num.format(l.vistos)}`);
</script>

<ul class="estante" bind:clientWidth={largura}>
  {#each linhas as l (l.materia.id)}
    {@const p = pecas(l)}
    <li>
      <button onclick={() => onabrir?.(l)} disabled={!onabrir}>
        <span class="nome">{l.materia.nome}</span>
        <span class="conta">{texto(l)}<span class="so-leitor"> cartões firmes</span></span>
        <Icone nome="seta" tamanho={16} />
        <span class="fila" aria-hidden="true">
          {#if largura}{#each { length: p.firmes } as _, i (i)}<i class="firme"></i>{/each}{#each { length: p.resto } as _, i (i)}<i></i>{/each}{/if}
        </span>
      </button>
    </li>
  {/each}
</ul>
<p class="v-apoio">Firme: volta depois de {DIAS_FIRME} dias ou mais.{cada > 1 ? ` Cada traço são ${num.format(cada)} cartões.` : ""}</p>

<style>
  .estante { list-style: none; margin: 10px 0 0; padding: 0; }
  button { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: baseline; gap: 8px 10px; padding: 12px 0 0; border: 0; border-radius: 8px; background: none; color: var(--tinta); font: inherit; text-align: left; cursor: pointer; }
  button:disabled { cursor: default; }
  .nome { font-size: 1.0625rem; font-weight: 660; overflow-wrap: anywhere; }
  .conta { font-size: 0.9375rem; color: var(--grafite); }
  button :global(.icone) { align-self: center; color: var(--grafite); }
  .fila { grid-column: 1 / -1; display: flex; align-items: flex-end; gap: 4px; height: 32px; border-bottom: 1.5px solid var(--linha-forte); overflow: hidden; }
  i { flex: none; width: 3px; height: 13px; border-radius: 1px 1px 0 0; background: var(--campo); }
  .firme { height: 30px; background: var(--peca); }
  @media (hover: hover) { button:not(:disabled):hover .fila { border-color: var(--grafite); } }
  .estante + p { margin-top: 12px; }
  @media (min-width: 68.75em) { li + li { margin-top: 8px; } .nome { font-size: 1.125rem; } .fila { height: 40px; } i { height: 16px; } .firme { height: 38px; } }
</style>
