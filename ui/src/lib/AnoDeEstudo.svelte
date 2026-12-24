<!-- O ano de estudo (calendário ou linha) e a sequência por inteiro: os dias seguidos, o recorde e
     o total de dias estudados, que nunca zeram, e as folgas. O Hoje mostra só a sequência pequena,
     junto da semana. Cada valor é um número com a unidade, sem segunda frase: o próximo título e a
     regra das folgas ficam nas dicas, e a lista dos títulos, na Ajuda (rodada 12, 22/12/2026). -->
<script lang="ts" module>
  /** a última conta do ano: se nada mudou, a volta ao Progresso já nasce com ele (lib/mudancas.ts) */
  let antes: { mudancas: number; em: number; dias: DiaHistorico[]; diasEst: Dias | null; habito: Habito } | null = null;
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import { colecao } from "./mudancas";
  import CalendarioDoRitmo from "./CalendarioDoRitmo.svelte";
  import LinhaDoRitmo from "./LinhaDoRitmo.svelte";
  import Dica from "./Dica.svelte";
  import Chama from "./Chama.svelte";
  import { nucleo, type DiaHistorico } from "./nucleo";
  import { INTERVALO_VOLTA, MAX_FOLGAS, tituloDe } from "./sequencia";
  import { HABITO_PADRAO, lerHabito, type Habito } from "./habito";
  import { lerDias, sequenciaDe, type Dias } from "./dias";

  /** o ano está pronto (ou não vai aparecer): quem põe algo embaixo espera por isto */
  let { onpronto }: { onpronto?: () => void } = $props();
  const g = antes?.mudancas === colecao.mudancas && Date.now() - antes.em < 600_000 ? antes : null;
  let dias = $state.raw<DiaHistorico[] | null>(g?.dias ?? null);
  let diasEst = $state.raw<Dias | null>(g?.diasEst ?? null);
  let habito = $state<Habito>(g?.habito ?? { ...HABITO_PADRAO });
  onMount(async () => {
    if (g) { onpronto?.(); return; }
    const mudancas = colecao.mudancas;
    try {
      // a história inteira para a sequência e o recorde; o desenho mostra o último ano
      const [r, h, hab] = await Promise.all([nucleo.resumo(), nucleo.historico(3650), lerHabito().catch(() => null)]);
      if (hab) habito = hab;
      // tudo de uma vez: o calendário antes da sequência empurrava a página
      diasEst = await lerDias(r, h).catch(() => null);
      dias = h.dias.filter((d) => d.dias_atras < 365);
      antes = { mudancas, em: Date.now(), dias, diasEst, habito: $state.snapshot(habito) };
    } catch { /* sem núcleo: a seção não aparece */ } finally { onpronto?.(); }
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
  const seq = $derived(diasEst ? sequenciaDe(diasEst, habito) : null);
  /** na primeira semana, o desenho do ano seria uma grade vazia: ficam os números */
  const comDesenho = $derived(!!dias?.some((d) => d.revisoes > 0 && d.dias_atras >= 7));
  const n = (x: number) => x.toLocaleString("pt-BR");
  const emDias = (x: number) => `${n(x)} ${x === 1 ? "dia" : "dias"}`;
</script>

{#if dias && (seq?.total || comDesenho)}
  <section class="ano" aria-labelledby="t-ritmo">
    <div class="cabeca">
      <h2 id="t-ritmo">{comDesenho ? "Seu ano de estudo" : "Dias de estudo"}</h2>
      {#if comDesenho}<div class="vistas" role="radiogroup" aria-label="Mostrar o ano como">
        <button role="radio" aria-checked={vista === "calendario"} onclick={() => mudarVista("calendario")}>Calendário</button>
        <button role="radio" aria-checked={vista === "linha"} onclick={() => mudarVista("linha")}>Linha</button>
      </div>{/if}
    </div>
    {#if !comDesenho}<!-- só os números -->{:else if vista === "calendario"}<CalendarioDoRitmo {dias} diasSemEstudar={semEstudar} />{:else}<LinhaDoRitmo {dias} diasSemEstudar={semEstudar} />{/if}
    <!-- poucas linhas, cada uma um número: a sequência (e até onde a pessoa quer ir), o recorde, o
         título, os dias estudados no total e as folgas. O resto da regra fica nas dicas. -->
    <dl class="numeros" aria-label="Sequência de dias">
      {#if seq && habito.sequencia !== false && (seq.dias > 0 || seq.recorde > 0)}
        <div><dt>Sequência</dt><dd class="com-chama"><Chama acesa={seq.hojeFeito} tamanho={16} /><strong>{emDias(seq.dias)}</strong>{habito.alvo && seq.dias < habito.alvo ? `, rumo a ${n(habito.alvo)}` : ""}</dd></div>
        <div><dt>Recorde</dt><dd><strong>{emDias(seq.recorde)}</strong></dd></div>
        <!-- o título sobe com o recorde (Faísca aos 3 dias, Chama aos 7...) e não cai quando a sequência recomeça -->
        {@const t = tituloDe(seq.recorde)}
        <div><dt class="com-dica">Título <Dica rotulo="Títulos" texto={`Cada marco da sequência dá um título, que fica mesmo quando ela recomeça.${t.proximo ? ` O próximo é ${t.proximo.nome}, aos ${n(t.proximo.dias)} dias seguidos.` : ""}`} /></dt>
        <dd>{#if t.atual}<strong>{t.atual}</strong>{:else}nenhum ainda{/if}</dd></div>
        <div><dt>Estudados</dt><dd><strong>{emDias(seq.total)}</strong></dd></div>
        <div><dt class="com-dica">Folgas <Dica rotulo="Folgas" texto="A cada 7 dias estudados, você ganha uma folga e guarda até {MAX_FOLGAS}. Um dia sem estudo gasta uma. Sem folga, estudar no dia seguinte mantém a sequência, uma vez a cada {INTERVALO_VOLTA} dias." /></dt>
        <dd>{seq.folgas === 0 ? "nenhuma" : `${seq.folgas} de ${MAX_FOLGAS}`}</dd></div>
      {:else if seq}
        <div><dt>Estudados</dt><dd><strong>{emDias(seq.total)}</strong></dd></div>
      {/if}
    </dl>
  </section>
{/if}

<style>
  .ano { margin-bottom: var(--e6); }
  .cabeca { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--e3); margin-bottom: var(--e3); }
  h2 { margin: 0; font-size: 1.1875rem; font-weight: 700; font-stretch: 104%; letter-spacing: -0.01em; }
  .vistas { display: inline-flex; gap: 4px; padding: 4px; border-radius: 15px; background: var(--superficie-2); }
  .vistas button { min-height: 36px; padding: 0 14px; border: 0; border-radius: 11px; background: none; font-size: 0.875rem; font-weight: 620; color: var(--grafite); cursor: pointer; }
  .vistas [aria-checked="true"] { background: var(--marca); color: var(--marca-tinta); font-weight: 720; }
  @media (pointer: coarse) { .vistas button { min-height: 44px; } }
  /* cada número com o nome em cima, lado a lado: cinco linhas empilhadas empurravam o resto da tela */
  .numeros { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 14px 16px; margin: var(--e4) 0 0; font-size: 0.96875rem; }
  .numeros dt { min-height: 24px; font-size: 0.875rem; color: var(--grafite); }
  .numeros dd { margin: 0; color: var(--tinta); text-wrap: pretty; }
  .numeros strong { font-weight: 680; }
  .numeros .com-chama { display: flex; align-items: center; gap: 5px; }
</style>
