<!-- O ano de estudo (calendário ou linha) e a sequência com folgas. Morava no Hoje; é contexto, não ação. -->
<script lang="ts">
  import { onMount } from "svelte";
  import CalendarioDoRitmo from "./CalendarioDoRitmo.svelte";
  import LinhaDoRitmo from "./LinhaDoRitmo.svelte";
  import Dica from "./Dica.svelte";
  import { nucleo, type DiaHistorico } from "./nucleo";
  import { calcularSequencia, MAX_FOLGAS } from "./sequencia";
  import { HABITO_PADRAO, lerHabito, type Habito } from "./habito";

  let dias = $state<DiaHistorico[] | null>(null);
  let habito = $state<Habito>({ ...HABITO_PADRAO });
  onMount(() => {
    nucleo.historico(365).then((h) => (dias = h.dias)).catch(() => {});
    lerHabito().then((h) => (habito = h)).catch(() => {});
  });

  // calendário (grade de dias) ou linha; a escolha fica neste aparelho
  type Vista = "calendario" | "linha";
  let vista = $state<Vista>((() => {
    try { return localStorage.getItem("ritfer:vista-ritmo") === "linha" ? "linha" : "calendario"; } catch { return "calendario"; }
  })());
  function mudarVista(v: Vista) {
    vista = v;
    try { localStorage.setItem("ritfer:vista-ritmo", v); } catch { /* sem localStorage: vale só agora */ }
  }
  const semEstudar = $derived(dias?.find((d) => d.revisoes > 0)?.dias_atras ?? null);
  const feitasHoje = $derived(dias?.find((d) => d.dias_atras === 0)?.revisoes ?? 0);
  const seq = $derived(calcularSequencia(dias ?? []));
  const noMes = $derived((dias ?? []).filter((d) => d.dias_atras < new Date().getDate() && d.revisoes > 0).length);
  const nomeMes = new Date().toLocaleDateString("pt-BR", { month: "long" });
</script>

{#if dias}
  <section class="ano" aria-labelledby="t-ritmo">
    <div class="cabeca">
      <h2 id="t-ritmo">Seu ano de estudo</h2>
      <div class="vistas" role="radiogroup" aria-label="Mostrar o ano como">
        <button role="radio" aria-checked={vista === "calendario"} onclick={() => mudarVista("calendario")}>Calendário</button>
        <button role="radio" aria-checked={vista === "linha"} onclick={() => mudarVista("linha")}>Linha</button>
      </div>
    </div>
    {#if vista === "calendario"}<CalendarioDoRitmo {dias} diasSemEstudar={semEstudar} />{:else}<LinhaDoRitmo {dias} diasSemEstudar={semEstudar} />{/if}
    <div class="sequencia" aria-label="Sequência de dias">
      {#if seq.dias > 0}
        <span><strong>{seq.dias}</strong> {seq.dias === 1 ? "dia seguido" : "dias seguidos"}</span>
        <span class="com-dica">{seq.folgas === 0 ? "Nenhuma folga guardada" : `${seq.folgas} de ${MAX_FOLGAS} folgas guardadas`}
          <Dica rotulo="O que é uma folga" texto="A cada 7 dias de estudo você guarda uma folga, até {MAX_FOLGAS}. Um dia sem estudo gasta uma folga, e a sequência continua." /></span>
      {/if}
      <span>{noMes} {noMes === 1 ? "dia" : "dias"} em {nomeMes}</span>
      <span class="com-dica">{feitasHoje >= habito.meta ? "Meta mínima de hoje feita" : `Meta mínima de hoje: ${feitasHoje} de ${habito.meta}`}
        <Dica rotulo="Meta mínima" texto="Um número pequeno de cartões que já faz o dia contar, para os dias corridos. Muda em Ajustes, Hábito e metas." /></span>
    </div>
  </section>
{/if}

<style>
  .ano { margin-bottom: var(--e6); }
  .cabeca { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--e3); margin-bottom: var(--e3); }
  h2 { margin: 0; font-size: 19px; font-weight: 700; font-stretch: 104%; letter-spacing: -0.01em; }
  .vistas { display: inline-flex; gap: 4px; padding: 4px; border-radius: 15px; background: var(--superficie-2); }
  .vistas button { min-height: 36px; padding: 0 14px; border: 0; border-radius: 11px; background: none; font-size: 14px; font-weight: 620; color: var(--grafite); cursor: pointer; }
  .vistas [aria-checked="true"] { background: var(--marca); color: var(--marca-tinta); font-weight: 720; }
  @media (pointer: coarse) { .vistas button { min-height: 44px; } }
  .sequencia { display: flex; flex-wrap: wrap; align-items: center; gap: 4px var(--e5); margin-top: var(--e3); font-size: 14.5px; color: var(--grafite); }
  .sequencia strong { color: var(--tinta); font-weight: 680; }
</style>
