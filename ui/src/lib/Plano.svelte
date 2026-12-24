<!--
  Pôr os atrasados em dia, por escolha (escopo 6 e 17.2): "terminar em N dias" ou "M minutos por dia".
  Cada dia fica com o que vence nele mais uma fatia dos atrasados; a conta é de conta.ts, a mesma do
  Hoje, sobre o tempo médio medido no revlog. A data é estimativa, nunca promessa. Só vale ao tocar no
  botão do rodapé; "Estudar tudo hoje" desliga. O plano fica na coleção (chave ritfer:plano), para
  valer em todos os aparelhos (17.9).
-->
<script lang="ts">
  import { dataDoDia } from "./diaDoAnki";
  import Folha from "./Folha.svelte";
  import { contaDoPlano, minutosDe, type PlanoDeAtrasados } from "./conta";
  import type { Hoje } from "./hoje";

  let { hoje, onescolher, onfechar }: { hoje: Hoje; onescolher: (p: PlanoDeAtrasados) => void; onfechar: () => void } = $props();

  const PRAZOS = [7, 14, 21, 30];
  const TEMPOS = [10, 15, 20, 30];
  // um número livre além dos quatro: de 1 a 365 dias, de 1 a 240 minutos
  const LIMITE = { prazo: 365, tempo: 240 };
  // svelte-ignore state_referenced_locally
  let modo = $state<"prazo" | "tempo">(hoje.plano?.modo === "tempo" ? "tempo" : "prazo");
  // svelte-ignore state_referenced_locally
  let dias = $state(hoje.plano?.dias ?? 14);
  // svelte-ignore state_referenced_locally
  let minutos = $state(hoje.plano?.minutos ?? 15);
  const media = $derived(hoje.resumo.media_ms_resposta);
  const atrasados = $derived(hoje.conta.atrasados);
  // um plano novo começa hoje
  const escolha = $derived<PlanoDeAtrasados>({ modo, dias, minutos, inicio_dia: hoje.resumo.dia_do_anki });
  const previa = $derived(contaDoPlano({ baralhos: [], atrasados, vencidas: hoje.resumo.vencidos, feitasHoje: 0, msHoje: 0, mediaMs: media,
    mediaPorDia: 0, plano: null, diaAnki: hoje.resumo.dia_do_anki }, escolha));
  const termino = $derived.by(() => {
    if (!previa?.diasRestantes) return "";
    return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(dataDoDia(previa.diasRestantes - 1));
  });
  const opcoes = $derived(modo === "prazo" ? PRAZOS : TEMPOS);
  const valor = $derived(modo === "prazo" ? dias : minutos);
  const unidade = $derived(modo === "prazo" ? "dias" : "min");
  // "Outro": o campo aparece ao tocar e fica enquanto o valor não for um dos quatro
  let editando = $state(false);
  const livre = $derived(editando || !opcoes.includes(valor));
  function por(v: number) { if (modo === "prazo") dias = v; else minutos = v; }
  function digitar(e: Event) {
    const n = Math.round(Number((e.currentTarget as HTMLInputElement).value));
    if (Number.isFinite(n) && n >= 1) por(Math.min(n, LIMITE[modo]));
  }
  const numero = (n: number) => new Intl.NumberFormat("pt-BR").format(n);
</script>

<!-- o que muda a escolha e nada mais. Como a conta é feita (o tempo médio por resposta; o tempo
     contado como no Anki) fica na Ajuda (rodada 12, 22/12/2026) -->
<Folha titulo="Pôr os atrasados em dia" {onfechar}>
  <p class="intro">{numero(atrasados)} {atrasados === 1 ? "atrasado" : "atrasados"}: tudo hoje são cerca de {minutosDe(atrasados, media)} min.</p>
  <div class="escolhas">
  <div class="seg" role="radiogroup" aria-label="Como dividir">
    <button role="radio" aria-checked={modo === "prazo"} onclick={() => { editando = false; modo = "prazo"; }}>Terminar em</button>
    <button role="radio" aria-checked={modo === "tempo"} onclick={() => { editando = false; modo = "tempo"; }}>Estudar por dia</button>
  </div>
  <div class="seg" role="radiogroup" aria-label={modo === "prazo" ? "Terminar em" : "Minutos por dia"}>
    {#each opcoes as v (v)}
      <button role="radio" aria-checked={!livre && valor === v} onclick={() => { editando = false; por(v); }}>{v} {unidade}</button>
    {/each}
    <button role="radio" aria-checked={livre} onclick={() => (editando = true)}>Outro</button>
  </div>
  </div>
  {#if livre}
    <label class="livre">
      <input type="number" inputmode="numeric" min="1" max={LIMITE[modo]} value={valor} oninput={digitar}
        aria-label={modo === "prazo" ? "Terminar em quantos dias" : "Minutos por dia"} />
      {modo === "prazo" ? "dias" : "minutos por dia"}</label>
  {/if}
  {#if modo === "prazo" && previa}
    <p class="conta" aria-live="polite"><b>{numero(previa.fatia)} {previa.fatia === 1 ? "atrasado" : "atrasados"} por dia</b>, além do que vence em cada um.</p>
    <p class="apoio">Sem atrasados por volta de {termino}.</p>
  {:else}
    <p class="conta" aria-live="polite">{#if termino}Sem atrasados por volta de <b>{termino}</b>.{:else}Neste ritmo os atrasados não diminuem.{/if}</p>
  {/if}
  {#snippet rodape()}
    <button class="grande" onclick={() => onescolher(escolha)}>{modo === "prazo" ? `Espalhar em ${dias} ${dias === 1 ? "dia" : "dias"}` : `Estudar ${minutos} min por dia`}</button>
    <button class="v-quieto" onclick={() => (hoje.conta.plano ? onescolher({ ...escolha, modo: "tudo" }) : onfechar())}>Estudar tudo hoje</button>
  {/snippet}
</Folha>

<style>
  .intro { margin: 0 0 14px; color: var(--grafite); }
  .escolhas { container-type: inline-size; }
  .seg { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(max-content, 1fr); gap: 2px; /* cinco prazos numa linha, a 320 px e com qualquer letra */ font-size: min(1rem, 4.85cqi); padding: 4px; margin: 10px 0; border-radius: 15px; background: var(--superficie-2); }
  .seg button { min-height: 44px; padding: 4px 1px; border: 0; border-radius: 11px; background: none; color: var(--grafite); font: inherit; font-weight: 620; white-space: nowrap; line-height: 1.2; cursor: pointer; }
  .seg [aria-checked="true"] { background: var(--marca); color: var(--marca-tinta); font-weight: 720; }
  .livre { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 4px 0 0; font-weight: 620; }
  .livre input { width: 96px; min-height: 48px; padding: 8px 12px; border: 1.5px solid var(--campo); border-radius: 13px; background: var(--superficie); color: var(--tinta); font: inherit; font-size: 1.0625rem; font-weight: 650; }
  .livre input:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: var(--foco); }
  .conta { margin: 18px 0 4px; font-size: 1rem; }
  .conta b { font-weight: 720; }
  .apoio { margin: 0; font-size: 0.875rem; color: var(--grafite); }
  .grande { min-height: 58px; border: 0; border-radius: 15px; background: var(--marca); color: var(--marca-tinta); font-size: 1.125rem; font-weight: 730; cursor: pointer; }
</style>
