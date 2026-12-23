<!--
  Retrospectiva do ano: os fatos do ano corrente, calculados no aparelho e sem comparar com
  ninguém. Dias de estudo, revisões, tempo, maior sequência, cartões criados, prática e horas
  de inglês.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { nucleo } from "../nucleo";
  import { eventosDeTodas, tempoDeTodas } from "./armazem";

  interface Fatos { ano: number; dias: number; revisoes: number; ms: number; maiorSeq: number; criados: number; praticas: number; inputMs: number; melhorMes: string | null }
  let f = $state<Fatos | null>(null);

  onMount(async () => {
    const hoje = new Date();
    const ano = hoje.getFullYear();
    const inicio = new Date(ano, 0, 1);
    const diasNoAno = Math.floor((hoje.getTime() - inicio.getTime()) / 86400000) + 1;
    const h = await nucleo.historico(Math.min(366, diasNoAno));
    const doAno = h.dias.filter((d) => d.dias_atras < diasNoAno);
    const comEstudo = new Set(doAno.filter((d) => d.revisoes > 0).map((d) => d.dias_atras));
    let maior = 0, atual = 0;
    for (let d = diasNoAno - 1; d >= 0; d--) { if (comEstudo.has(d)) { atual++; maior = Math.max(maior, atual); } else atual = 0; }
    const porMes = new Map<number, number>();
    for (const d of doAno) {
      if (!d.revisoes) continue;
      const m = new Date(hoje.getTime() - d.dias_atras * 86400000).getMonth();
      porMes.set(m, (porMes.get(m) ?? 0) + 1);
    }
    const melhor = [...porMes.entries()].sort((a, b) => b[1] - a[1])[0];
    const criados = (await nucleo.buscar(`added:${diasNoAno}`, 1).catch(() => ({ total: 0 }))).total;
    const praticas = (await eventosDeTodas({ desde: inicio.getTime() })).length;
    const t = await tempoDeTodas(inicio.getTime());
    f = {
      ano, dias: comEstudo.size, revisoes: doAno.reduce((s, d) => s + d.revisoes, 0), ms: doAno.reduce((s, d) => s + d.ms, 0),
      maiorSeq: maior, criados, praticas, inputMs: t.leitura + t.escuta + t.video + t.fala,
      melhorMes: melhor ? new Date(ano, melhor[0], 1).toLocaleDateString("pt-BR", { month: "long" }) : null,
    };
  });
  const horas = (ms: number) => { const min = Math.round(ms / 60000); return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`; };
  const n = (x: number) => x.toLocaleString("pt-BR");
</script>

<section class="bloco retro" aria-labelledby="t-retro">
  <h2 id="t-retro">Seu {f?.ano ?? "ano"} até aqui</h2>
  {#if f}
    <dl>
      <div><dt>Dias de estudo</dt><dd>{n(f.dias)}</dd></div>
      <div><dt>Revisões</dt><dd>{n(f.revisoes)}</dd></div>
      <div><dt>Tempo nas revisões</dt><dd>{horas(f.ms)}</dd></div>
      <div><dt>Maior sequência</dt><dd>{n(f.maiorSeq)} {f.maiorSeq === 1 ? "dia" : "dias"}</dd></div>
      <div><dt>Cartões criados</dt><dd>{n(f.criados)}</dd></div>
      <div><dt>Exercícios de prática</dt><dd>{n(f.praticas)}</dd></div>
      <div><dt>Leitura, escuta, vídeo e fala</dt><dd>{horas(f.inputMs)}</dd></div>
      {#if f.melhorMes}<div><dt>Mês com mais dias de estudo</dt><dd>{f.melhorMes}</dd></div>{/if}
    </dl>
    <p>Os exercícios e as horas de inglês são deste aparelho; o resto vem da coleção.</p>
  {:else}<p>Calculando…</p>{/if}
</section>

<style>
  dl { margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--e3); }
  dl div { display: grid; gap: 2px; }
  dt { color: var(--grafite); font-size: var(--t-1); }
  dd { margin: 0; font-size: var(--t2); font-weight: 680; font-stretch: var(--largura-titulo); font-variant-numeric: tabular-nums; }
</style>
