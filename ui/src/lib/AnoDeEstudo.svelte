<!-- O ano de estudo (calendário ou linha) e a sequência por inteiro: os dias seguidos, as folgas, os
     dias guardados, o recorde e o total de dias estudados, que nunca zeram. O Hoje mostra só a
     sequência pequena, junto da semana. -->
<script lang="ts">
  import { onMount } from "svelte";
  import CalendarioDoRitmo from "./CalendarioDoRitmo.svelte";
  import LinhaDoRitmo from "./LinhaDoRitmo.svelte";
  import Dica from "./Dica.svelte";
  import { nucleo, type DiaHistorico } from "./nucleo";
  import { INTERVALO_VOLTA, MAX_FOLGAS } from "./sequencia";
  import { HABITO_PADRAO, lerHabito, type Habito } from "./habito";
  import { inicioDe, lerDias, nDias, sequenciaDe, type Dias } from "./dias";

  let dias = $state<DiaHistorico[] | null>(null);
  let diasEst = $state<Dias | null>(null);
  let habito = $state<Habito>({ ...HABITO_PADRAO });
  onMount(async () => {
    lerHabito().then((h) => (habito = h)).catch(() => {});
    try {
      // a história inteira para a sequência e o recorde; o desenho mostra o último ano
      const [r, h] = await Promise.all([nucleo.resumo(), nucleo.historico(3650)]);
      dias = h.dias.filter((d) => d.dias_atras < 365);
      diasEst = await lerDias(r, h);
    } catch { /* sem núcleo: a seção não aparece */ }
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
  const seq = $derived(diasEst ? sequenciaDe(diasEst, habito) : null);
  // os dias com estudo (cartões ou prática) neste mês do calendário
  const noMes = $derived.by(() => {
    const d = diasEst;
    if (!d) return 0;
    const diaDoMes = new Date(inicioDe(d.hoje, d)).getDate();
    let n = 0;
    for (let x = d.hoje - diaDoMes + 1; x <= d.hoje; x++) if (d.estudados.has(x)) n++;
    return n;
  });
  const nomeMes = new Date().toLocaleDateString("pt-BR", { month: "long" });
  const n = (x: number) => x.toLocaleString("pt-BR");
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
    <dl class="numeros" aria-label="Sequência de dias">
      {#if seq && habito.sequencia !== false && (seq.dias > 0 || seq.recorde > 0)}
        <dt>Sequência</dt><dd><strong>{nDias(seq.dias)}</strong></dd>
        {#if habito.alvo}<dt>Meta</dt><dd>{n(habito.alvo)} dias seguidos</dd>{/if}
        <dt>Recorde</dt><dd><strong>{n(seq.recorde)} {seq.recorde === 1 ? "dia" : "dias"}</strong></dd>
        <dt>Dias estudados</dt><dd>{n(seq.total)} no total</dd>
        <dt>Em {nomeMes}</dt><dd>{noMes} {noMes === 1 ? "dia" : "dias"}</dd>
        <dt class="com-dica">Folgas <Dica rotulo="Folgas e volta" texto="A cada 7 dias de estudo você guarda uma folga, até {MAX_FOLGAS}. Um dia sem estudo gasta uma folga e a sequência continua. Sem folga, estudar no dia seguinte guarda o dia que faltou: é a volta, que vale uma vez a cada {INTERVALO_VOLTA} dias. Dias de descanso, em Ajustes, não contam nem quebram." /></dt>
        <dd>{seq.folgas === 0 ? "nenhuma guardada" : `${seq.folgas} de ${MAX_FOLGAS} guardadas`}</dd>
        {#if seq.guardados}<dt>Dias guardados</dt><dd>{n(seq.guardados)} nesta sequência</dd>{/if}
        <dt>Volta</dt><dd>{seq.voltaEm ? `livre de novo em ${n(seq.voltaEm)} ${seq.voltaEm === 1 ? "dia" : "dias"}` : "livre"}</dd>
      {:else}
        <dt>Em {nomeMes}</dt><dd>{noMes} {noMes === 1 ? "dia estudado" : "dias estudados"}</dd>
      {/if}
      <dt class="com-dica">Meta mínima <Dica rotulo="Meta mínima" texto="Um número pequeno de cartões para os dias corridos. Qualquer estudo já faz o dia contar; a meta mínima é o pouco que já vale a pena. Muda em Ajustes, Objetivo e metas." /></dt>
      <dd>{feitasHoje >= habito.meta ? "feita hoje" : `${feitasHoje} de ${habito.meta} hoje`}</dd>
    </dl>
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
  /* rótulo e valor, em duas colunas: a sequência, o recorde e o total ficam lado a lado com o que vale hoje */
  .numeros { display: grid; grid-template-columns: max-content 1fr; gap: 8px var(--e4); margin: var(--e4) 0 0; font-size: 14.5px; }
  .numeros dt { color: var(--grafite); }
  .numeros dd { margin: 0; color: var(--tinta); text-wrap: pretty; }
  .numeros strong { font-weight: 680; }
</style>
