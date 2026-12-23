<!--
  Os cartões que mais escapam. Cada linha tem a pergunta e os erros, um traço por erro (até oito, o resto fica no
  número). Tocar na linha abre o que fazer com aquele cartão; o botão treina todos os da lista, um a um, sem contar
  como revisão nem mudar a data de volta.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { formulasNaLinha } from "../formulas";
  import type { Relatorios } from "../nucleo";
  type Problema = Relatorios["problemas"][number];
  let { lista, onabrir, onrever, buscando = false }: { lista: Problema[]; onabrir: (p: Problema) => void; onrever: (l: Problema[]) => void; buscando?: boolean } = $props();
  const CURTA = 5;
  let todos = $state(false);
  const vistos = $derived(todos ? lista : lista.slice(0, CURTA));
  const treinar = $derived(vistos.filter((p) => !p.suspenso));
  const erros = (p: Problema) => (p.motivo === "lapsos" ? p.lapsos : p.erros_iniciais ?? 0);
  const torto = (k: number) => [7, -9, 11, -6, 9, -12, 6, -8][k % 8];
</script>

<ul class="v-linhas escapam">
  {#each vistos as p (p.card_id)}
    <li><button onclick={() => onabrir(p)}>
      <span>{formulasNaLinha(p.frente) || "(sem texto)"}</span>
      <i class="erros" aria-hidden="true">{#if !p.suspenso}{#each { length: Math.min(8, erros(p)) } as _, k (k)}<i style:rotate="{torto(k)}deg"></i>{/each}{/if}</i>
      <small>{p.suspenso ? "suspenso" : `${erros(p)} ${erros(p) === 1 ? "erro" : "erros"}`}</small>
    </button></li>
  {/each}
</ul>
<p class="elos">
  {#if treinar.length}<button class="v-elo" onclick={() => onrever(treinar)} disabled={buscando}>{treinar.length === 1 ? "Rever este" : `Rever estes ${treinar.length}`}</button>{/if}
  {#if lista.length > CURTA}<button class="v-elo" onclick={() => (todos = !todos)} aria-expanded={todos}>{todos ? "Mostrar menos" : `Ver os ${lista.length}`}</button>{/if}
</p>

<style>
  .escapam { margin: 4px 0 6px; }
  .escapam button > span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  .erros { flex: none; display: flex; justify-content: flex-end; gap: 5px; min-width: 20px; }
  .erros i { width: 3px; height: 16px; border-radius: 1px; background: var(--grafite); }
  .escapam small { flex: none; min-width: 58px; }
  .elos { max-width: none; display: flex; flex-wrap: wrap; gap: 0 24px; margin: 0; }
  /* no celular, a pergunta precisa da linha: o número já diz quantos */
  @media (max-width: 29.99em) { .erros { display: none; } }
</style>
