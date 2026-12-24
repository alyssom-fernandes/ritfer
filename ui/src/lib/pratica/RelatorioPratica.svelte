<!--
  Relatórios, seção Prática de inglês: o progresso que se entende. Horas de leitura, escuta, vídeo e fala;
  palavras conhecidas (com a exportação em CSV); domínio por habilidade nas últimas 4 semanas,
  com o acerto em itens nunca vistos (a transferência); os erros que mais voltam; o
  experimento do cartão de ouvir; e a retrospectiva do ano. Tudo calculado neste aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import { onMount } from "svelte";
  import Dica from "../Dica.svelte";
  import Retrospectiva from "./Retrospectiva.svelte";
  import SuaSemana from "./SuaSemana.svelte";
  import { errosPendentes, eventos, exportarPratica, importarPratica, tempoDosUltimosDias, tempoTotal, type ErroPadrao, type TipoTempo } from "./armazem";
  import { dominioPorHabilidade } from "./dominio";
  import { conhecimento, type Conhecimento } from "../idioma/conhecidas";
  import { nucleo } from "../nucleo";

  let { onpraticar }: { onpraticar?: (ex: string) => void } = $props();
  let tempo7 = $state<Record<TipoTempo, number> | null>(null);
  let tempoTudo = $state<Record<TipoTempo, number> | null>(null);
  /** a faixa de 95% do acerto (intervalo de Wilson): com poucas tentativas ela é larga, e é isso que ela diz */
  function faixa(ok: number, n: number): string {
    if (n < 20) return n ? `${n} de 20` : "—";
    const z = 1.96, p = ok / n, d = 1 + (z * z) / n;
    const centro = (p + (z * z) / (2 * n)) / d, meia = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
    return `${Math.round(p * 100)}% (de ${Math.max(0, Math.round((centro - meia) * 100))} a ${Math.min(100, Math.round((centro + meia) * 100))}%)`;
  }
  let dominio = $state<Awaited<ReturnType<typeof dominioPorHabilidade>>>([]);
  let erros = $state<ErroPadrao[]>([]);
  let transf = $state<{ ok: number; total: number }>({ ok: 0, total: 0 });
  let k = $state.raw<Conhecimento | null>(null);
  let exp = $state<{ grupo: string; cartoes: number; vistos: number; errados: number }[] | null>(null);

  /** os números que vêm do armazém da prática (relidos depois de importar) */
  async function carregarPratica() {
    // "7 dias" são hoje e os 6 anteriores: 7 chaves de dia
    [tempo7, tempoTudo, dominio, erros] = await Promise.all([tempoDosUltimosDias(7), tempoTotal(0), dominioPorHabilidade(), errosPendentes()]);
    const t = await eventos({ tipo: "transferencia" });
    transf = { ok: t.filter((e) => e.ok).length, total: t.length };
  }
  onMount(async () => {
    await carregarPratica();
    k = await conhecimento().catch(() => null);
    // o experimento do cartão de ouvir: os cartões de texto de cada grupo, sorteados na fábrica
    try {
      const grupos = [["exp::ouvir-sim", "Com cartão de ouvir"], ["exp::ouvir-nao", "Sem cartão de ouvir"]];
      const linhas = [];
      for (const [tag, nome] of grupos) {
        const base = `tag:${tag} -tag:ouvir-primeiro`;
        const [c, v, e] = await Promise.all([nucleo.buscar(base, 1), nucleo.buscar(`${base} rated:30`, 1), nucleo.buscar(`${base} rated:30:1`, 1)]);
        linhas.push({ grupo: nome, cartoes: c.total, vistos: v.total, errados: e.total });
      }
      exp = linhas.some((l) => l.cartoes) ? linhas : null;
    } catch { exp = null; }
  });

  const NOMES: Record<TipoTempo, string> = { leitura: "Leitura", escuta: "Escuta", video: "Vídeo", fala: "Fala" };
  function horas(ms: number): string {
    const min = Math.round(ms / 60000);
    if (min < 60) return `${min} min`;
    return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
  }
  // horas de input (ler, ouvir, ver) com marcos de volume: pontos de referência, não um nível
  const MARCOS = [10, 25, 50, 100, 150, 300, 600, 1000, 1500];
  const input = $derived.by(() => {
    if (!tempoTudo) return null;
    const h = (tempoTudo.leitura + tempoTudo.escuta + tempoTudo.video) / 3_600_000;
    const proximo = MARCOS.find((m) => m > h) ?? null;
    const anterior = [...MARCOS].reverse().find((m) => m <= h) ?? 0;
    return { h, proximo, fracao: proximo ? (h - anterior) / (proximo - anterior) : 1 };
  });
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const conhecidas = $derived.by(() => {
    if (!k) return null;
    const c = k.contagem();
    // as partes mostradas são exatamente as que somam o total
    return { total: c.aprendida + c.sei + c.vista + c.suposta, aprendida: c.aprendida, sei: c.sei, suposta: c.suposta, vista: c.vista };
  });
  let importado = $state("");
  async function importarTudo(e: Event) {
    // o currentTarget vira null depois do primeiro await: guardado antes
    const campo = e.currentTarget as HTMLInputElement;
    const f = campo.files?.[0];
    if (!f) return;
    try {
      const n = await importarPratica(await f.text());
      importado = `Juntado: ${n.eventos} itens de prática, ${n.erros} erros, ${n.candidatos} palavras guardadas, ${n.valores} outros valores. Nada daqui foi apagado.`;
      await carregarPratica();
    } catch (err) { importado = err instanceof Error ? err.message : String(err); }
    // limpo, escolher o mesmo arquivo de novo dispara o change
    campo.value = "";
  }
  async function exportarTudo() {
    const url = URL.createObjectURL(new Blob([await exportarPratica()], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = `ritfer-pratica-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function exportar() {
    if (!k) return;
    const NOME_ESTADO: Record<string, string> = { aprendida: "aprendida num cartão", estudando: "em estudo", sei: "marcada como sabida", vista: "aparece nos cartões", suposta: "indicada pelo teste" };
    const linhas = [["palavra", "estado", "cartoes"]];
    for (const [l, e] of [...k.estados.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      if (e === "nova") continue;
      linhas.push([l, NOME_ESTADO[e] ?? e, String(k.alvos.get(l) ?? 0)]);
    }
    const csv = "﻿" + linhas.map((r) => r.map((x) => (/[",;\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `ritfer-palavras-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  /** seção só de zeros não ajuda ninguém: cada uma aparece quando tem o que mostrar */
  const temTempo = $derived(!!tempoTudo && Object.keys(NOMES).some((t) => tempoTudo![t as TipoTempo] >= 60_000));
</script>

<SuaSemana />

<div class="grade">
  {#if temTempo}
  <section class="bloco" aria-labelledby="t-horas">
    <h2 id="t-horas" class="com-dica">Tempo com o {lingua.nome} <Dica rotulo="Como o tempo é contado" texto="Leitura conta com um texto aberto no leitor; escuta, com áudio tocando na prática; vídeo, com o vídeo tocando; fala, com o gravador ligado. Só neste aparelho, e só com a janela à vista." /></h2>
    {#if input}
      <p class="marco"><strong>{input.h < 10 ? input.h.toFixed(1).replace(".", ",") : Math.floor(input.h)} h</strong> de leitura, escuta e vídeo{#if input.proximo}; a próxima marca é {input.proximo} h{/if}.
        <Dica rotulo="Sobre as marcas" texto="Só contam ler, ouvir e ver (a fala fica à parte). As marcas são pontos de referência de volume, como os que alguns métodos de input publicam; não garantem um nível." /></p>
      <div class="barra-marco" aria-hidden="true"><span style="transform: scaleX({input.fracao})"></span></div>
    {/if}
    {#if tempoTudo}
      <table class="tabela">
        <thead><tr><th scope="col">Tipo</th><th scope="col" class="n">7 dias</th><th scope="col" class="n">Desde o começo</th></tr></thead>
        <tbody>
          {#each Object.keys(NOMES) as t (t)}
            <tr><th scope="row">{NOMES[t as TipoTempo]}</th><td class="n">{horas(tempo7?.[t as TipoTempo] ?? 0)}</td><td class="n">{horas(tempoTudo[t as TipoTempo])}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>
  {/if}

  <section class="bloco" aria-labelledby="t-vocab">
    <h2 id="t-vocab" class="com-dica">Palavras conhecidas <Dica rotulo="Como se conta" texto="Lemas (go, went e gone contam como go) aprendidos em cartões, marcados como sabidos no leitor, que aparecem nos seus cartões ou que o teste de vocabulário indicou. As do teste são uma estimativa; as outras, marcas suas." /></h2>
    {#if conhecidas}
      <p class="grande"><strong>{conhecidas.total.toLocaleString("pt-BR")}</strong></p>
      <ul class="partes">
        <li><strong>{conhecidas.aprendida.toLocaleString("pt-BR")}</strong> em cartões</li>
        <li><strong>{conhecidas.sei.toLocaleString("pt-BR")}</strong> sabidas</li>
        <li><strong>{conhecidas.suposta.toLocaleString("pt-BR")}</strong> do teste</li>
        <li><strong>{conhecidas.vista.toLocaleString("pt-BR")}</strong> nos seus cartões</li>
      </ul>
      <details class="arquivos">
        <summary>Exportar ou importar</summary>
        <div class="acoes">
          <button class="botao" onclick={exportar}>Lista de palavras (CSV)</button>
          <button class="botao" onclick={exportarTudo} title="Eventos, erros, palavras guardadas e tempo deste aparelho, em JSON (sem as gravações de voz)">Toda a prática (JSON)</button>
          <label class="botao importar" title="Junta aqui a prática exportada de outro aparelho; nada daqui é apagado">Importar de outro aparelho
            <input type="file" accept=".json,application/json" onchange={importarTudo} class="so-leitor" /></label>
        </div>
      </details>
      {#if importado}<p class="nota" role="status">{importado}</p>{/if}
    {/if}
  </section>

  {#if dominio.some((d) => d.total)}
  <section class="bloco" aria-labelledby="t-dom">
    <h2 id="t-dom" class="com-dica">Acerto por habilidade <Dica rotulo="O que é a coluna de itens novos" texto="Nas últimas 4 semanas. Itens novos são frases, sons ou textos que você ainda não tinha visto naquele exercício: o acerto neles mostra se o treino passou para o novo. Entre parênteses, a faixa provável do acerto de verdade (95%); com menos de 20 tentativas, o app não arrisca um número e mostra quantas já foram (um traço quando nenhuma). Não é um nível do Quadro Europeu: para isso, o Nivelamento." /></h2>
    <table class="tabela">
      <thead><tr><th scope="col">Habilidade</th><th scope="col" class="n">Acerto</th><th scope="col" class="n">Em itens novos</th></tr></thead>
      <tbody>
        {#each dominio as d (d.id)}
          <tr><th scope="row">{d.nome}</th><td class="n">{faixa(d.acertos, d.total)}</td><td class="n">{faixa(d.novoAcertos, d.novoTotal)}</td></tr>
        {/each}
      </tbody>
    </table>
  </section>
  {/if}

  {#if transf.total}
  <section class="bloco" aria-labelledby="t-transf">
    <h2 id="t-transf" class="com-dica">Palavras em frases novas <Dica rotulo="De onde vem" texto="No estudo, depois da resposta, F mostra a palavra do cartão numa frase que você nunca viu. Aqui, quantas vezes você disse que entendeu." /></h2>
    <p class="grande"><strong>{pct(transf.ok, transf.total)}</strong></p>
    <p>{transf.ok} de {transf.total} entendidas.</p>
  </section>
  {/if}

  {#if erros.length}
  <section class="bloco" aria-labelledby="t-erros">
    <h2 id="t-erros">Erros que mais voltam</h2>
      <ol class="erros">{#each erros.slice(0, 5) as e (e.padrao)}<li>{e.rotulo} <small>({e.vezes} {e.vezes === 1 ? "vez" : "vezes"})</small></li>{/each}</ol>
      {#if onpraticar}<button class="botao" onclick={() => onpraticar("erros")}>Treinar esses erros</button>
      {/if}
  </section>
  {/if}

  {#if exp}
    <section class="bloco" aria-labelledby="t-exp">
      <h2 id="t-exp" class="com-dica">Experimento: cartão de ouvir <Dica rotulo="Como funciona o experimento" texto="Na fábrica, com o sorteio ligado, metade das palavras ganha também o cartão de ouvir. Aqui se comparam os cartões de texto dos dois grupos: dos vistos nos últimos 30 dias, quantos levaram um De novo. Poucos cartões não dão conclusão." /></h2>
      <table class="tabela">
        <thead><tr><th scope="col">Grupo</th><th scope="col" class="n">Cartões</th><th scope="col" class="n">De novo (30 dias)</th></tr></thead>
        <tbody>{#each exp as l (l.grupo)}<tr><th scope="row">{l.grupo}</th><td class="n">{l.cartoes}</td><td class="n">{pct(l.errados, l.vistos)} <small>({l.vistos} vistos)</small></td></tr>{/each}</tbody>
      </table>
    </section>
  {/if}

  <Retrospectiva />
</div>

<style>
  .grade { columns: 4 340px; column-gap: var(--e4); margin-top: var(--e4); }
  .grade > :global(*) { break-inside: avoid; margin: 0 0 var(--e4); }
  .tabela { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .tabela th, .tabela td { text-align: left; padding: 6px 4px; border-bottom: 1px solid var(--linha); }
  .tabela thead th { color: var(--grafite); font-size: var(--t-1); font-weight: 600; }
  .tabela .n { text-align: right; white-space: nowrap; }
  .tabela small { color: var(--grafite); }
  .grande { color: var(--tinta) !important; font-size: var(--t0) !important; margin: 0; }
  .grande strong { font-size: var(--t4); font-stretch: var(--largura-titulo); }
  .bloco > .botao { justify-self: start; }
  .erros { margin: 0; padding-left: 1.4em; display: grid; gap: 4px; }
  .erros small { color: var(--grafite); }
  .marco { margin: 0 0 var(--e2); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .marco strong { font-size: var(--t2); }
  .barra-marco { height: 6px; border-radius: 3px; background: var(--linha); overflow: hidden; margin-bottom: var(--e3); }
  .barra-marco span { display: block; height: 100%; background: var(--marca); transform-origin: left; }
  .importar { cursor: pointer; }
  .partes { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 14px; color: var(--grafite); font-size: var(--t-1); }
  .partes strong { color: var(--tinta); font-variant-numeric: tabular-nums; }
  .arquivos summary { cursor: pointer; color: var(--grafite); font-size: var(--t-1); width: max-content; }
  .arquivos summary:hover { color: var(--tinta); }
  .acoes { display: flex; flex-wrap: wrap; gap: var(--e2); margin-top: var(--e2); }
</style>
