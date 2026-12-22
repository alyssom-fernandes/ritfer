<!--
  Pôr os atrasados em dia (escopo 6 e 17.2): a pessoa escolhe "terminar em N dias" ou "M minutos por
  dia"; a cota sai do acúmulo real e do tempo médio medido no revlog. A data é estimativa, nunca
  promessa. O plano fica na coleção (chave ritfer:plano), para valer em todos os aparelhos (17.9).
-->
<script lang="ts" module>
  import type { Plano, Resumo } from "./nucleo";

  /** A conta do plano, também usada no Hoje (o estado do topo e o número no ícone do app). */
  export function calcularPlano(resumo: Resumo, plano: Plano, feitasHoje: number) {
    const segPorResposta = (resumo.media_ms_resposta ?? 8000) / 1000;
    // o que já foi feito hoje conta: a cota do dia não encolhe enquanto se estuda
    const v = Math.max(resumo.vencidos, 0) + feitasHoje;
    let cota: number, dias: number, minutos: number;
    if (plano.modo === "prazo") {
      cota = Math.ceil(v / plano.dias);
      dias = plano.dias;
      minutos = Math.max(1, Math.ceil((cota * segPorResposta) / 60));
    } else {
      // a cota por tempo é o que cabe nos minutos, mas nunca mais do que há para revisar:
      // com 5 vencidos, a sessão é de 5, não de 112
      const cabe = Math.max(1, Math.floor((plano.minutos * 60) / segPorResposta));
      cota = Math.min(cabe, v);
      dias = Math.max(1, Math.ceil(v / cabe));
      minutos = cota < cabe ? Math.max(1, Math.ceil((cota * segPorResposta) / 60)) : plano.minutos;
    }
    const d = new Date();
    d.setDate(d.getDate() + dias - 1);
    const termino = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(d);
    return { v, cota, dias, minutos, termino, segPorResposta, falta: Math.max(0, cota - feitasHoje) };
  }
</script>

<script lang="ts">
  import Folha from "./Folha.svelte";

  let { resumo, plano, feitasHoje, onescolher, onfechar }: {
    resumo: Resumo;
    plano: Plano;
    feitasHoje: number;
    onescolher: (p: Plano) => void;
    onfechar: () => void;
  } = $props();

  const PRAZOS = [7, 14, 21, 30];
  const TEMPOS = [10, 15, 20, 30];
  // um número livre além dos quatro: de 1 a 365 dias, de 1 a 240 minutos
  const LIMITE = { prazo: 365, tempo: 240 };
  // a escolha vale na hora: não há o que confirmar
  const calculo = $derived(calcularPlano(resumo, plano, feitasHoje));
  const opcoes = $derived(plano.modo === "prazo" ? PRAZOS : TEMPOS);
  const valor = $derived(plano.modo === "prazo" ? plano.dias : plano.minutos);
  const unidade = $derived(plano.modo === "prazo" ? "dias" : "min");
  // "Outro": o campo aparece ao tocar e fica enquanto o valor não for um dos quatro
  let editando = $state(false);
  const livre = $derived(editando || !opcoes.includes(valor));
  function escolher(v: number) {
    editando = false;
    onescolher(plano.modo === "prazo" ? { ...plano, dias: v } : { ...plano, minutos: v });
  }
  function digitar(e: Event) {
    const n = Math.round(Number((e.currentTarget as HTMLInputElement).value));
    if (!Number.isFinite(n) || n < 1) return;
    const v = Math.min(n, LIMITE[plano.modo]);
    onescolher(plano.modo === "prazo" ? { ...plano, dias: v } : { ...plano, minutos: v });
  }
  const numero = (n: number) => new Intl.NumberFormat("pt-BR").format(n);
</script>

<!-- o que muda a escolha e nada mais: quantos são, o resultado e a data. Como a conta é feita
     (o tempo médio por resposta; o tempo contado como no Anki) fica na Ajuda (rodada 12, 22/12/2026) -->
<Folha titulo="Pôr os atrasados em dia" {onfechar}>
  <p class="intro">{numero(resumo.vencidos)} {resumo.vencidos === 1 ? "atrasado" : "atrasados"}.</p>
  <div class="seg" role="radiogroup" aria-label="Como dividir">
    <button role="radio" aria-checked={plano.modo === "prazo"} onclick={() => { editando = false; onescolher({ ...plano, modo: "prazo" }); }}>Terminar em</button>
    <button role="radio" aria-checked={plano.modo === "tempo"} onclick={() => { editando = false; onescolher({ ...plano, modo: "tempo" }); }}>Estudar por dia</button>
  </div>
  <div class="seg" role="radiogroup" aria-label={plano.modo === "prazo" ? "Terminar em" : "Minutos por dia"}>
    {#each opcoes as v (v)}
      <button role="radio" aria-checked={!livre && valor === v} onclick={() => escolher(v)}>{v} {unidade}</button>
    {/each}
    <button role="radio" aria-checked={livre} onclick={() => (editando = true)}>Outro</button>
  </div>
  {#if livre}
    <!-- o modo já está escrito no seletor de cima: aqui, só o número e a unidade -->
    <label class="livre">
      <input type="number" inputmode="numeric" min="1" max={LIMITE[plano.modo]} value={valor} oninput={digitar}
        aria-label={plano.modo === "prazo" ? "Terminar em quantos dias" : "Minutos por dia"} />
      {plano.modo === "prazo" ? "dias" : "minutos por dia"}</label>
  {/if}
  {#if plano.modo === "tempo"}
    <!-- por tempo, a sessão acaba quando o tempo estudado hoje chega aos minutos, não num número de cartões -->
    <p class="conta" aria-live="polite">Sem atrasados por volta de <b>{calculo.termino}</b>.</p>
  {:else}
    <p class="conta" aria-live="polite"><b>{numero(calculo.cota)} {calculo.cota === 1 ? "cartão" : "cartões"} por dia</b>, cerca de {calculo.minutos} min.</p>
    <p class="apoio">Sem atrasados por volta de {calculo.termino}.</p>
  {/if}
  {#snippet rodape()}<button class="grande" onclick={onfechar}>{plano.modo === "prazo" ? `Espalhar em ${plano.dias} dias` : `Estudar ${plano.minutos} min por dia`}</button>{/snippet}
</Folha>

<style>
  .intro { margin: 0 0 14px; color: var(--grafite); }
  .seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; padding: 4px; margin: 10px 0; border-radius: 15px; background: var(--superficie-2); }
  .seg button { min-height: 44px; padding: 4px 6px; border: 0; border-radius: 11px; background: none; color: var(--grafite); font-weight: 620; line-height: 1.2; cursor: pointer; }
  .seg [aria-checked="true"] { background: var(--marca); color: var(--marca-tinta); font-weight: 720; }
  .livre { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 4px 0 0; font-weight: 620; }
  .livre input { width: 96px; min-height: 48px; padding: 8px 12px; border: 1.5px solid var(--campo); border-radius: 13px; background: var(--superficie); color: var(--tinta); font: inherit; font-size: 17px; font-weight: 650; }
  .livre input:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: var(--foco); }
  .conta { margin: 18px 0 4px; font-size: 16px; }
  .conta b { font-weight: 720; }
  .apoio { margin: 0; font-size: 14px; color: var(--grafite); }
  .grande { min-height: 58px; border: 0; border-radius: 15px; background: var(--marca); color: var(--marca-tinta); font-size: 18px; font-weight: 730; cursor: pointer; }
</style>
