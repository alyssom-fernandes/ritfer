<!--
  Ritfer: Relatórios. Cada bloco mostra o número, em quantas revisões ele se baseia
  (amostra pequena é avisada) e o que fazer com ele. Tudo vem do histórico de revisões
  da coleção e do motor de palavras conhecidas; nada sai do aparelho. A segunda aba traz os
  gráficos do próprio Anki (lib/TelaAnki.svelte), calculados pelo mesmo núcleo.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Dica from "../lib/Dica.svelte";
  import TelaAnki from "../lib/TelaAnki.svelte";
  import RelatorioPratica from "../lib/pratica/RelatorioPratica.svelte";
  import { nucleo, type Baralho, type Relatorios } from "../lib/nucleo";
  import { conhecimento, lema, recalcular, textoDoCampo, type Conhecimento } from "../lib/idioma/conhecidas";
  import { prefLocal } from "../lib/botoes";
  import { listarMarcos } from "../lib/marcos";

  let { ondados, onbuscar, onpraticar, onopcoes }: { ondados?: () => void; onbuscar?: (consulta: string) => void; onpraticar?: (ex: string) => void; onopcoes?: (deckId: number) => void } = $props();
  // a aba escolhida fica guardada neste aparelho
  const CHAVE_ABA = "ritfer-relatorios-aba";
  type Aba = "resumo" | "pratica" | "anki";
  const ABAS: Aba[] = ["resumo", "pratica", "anki"];
  let aba = $state<Aba>(ABAS.includes(localStorage.getItem(CHAVE_ABA) as Aba) ? (localStorage.getItem(CHAVE_ABA) as Aba) : "resumo");
  function escolherAba(a: Aba) {
    aba = a;
    localStorage.setItem(CHAVE_ABA, a);
  }
  function teclaAba(e: KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    escolherAba(ABAS[(ABAS.indexOf(aba) + (e.key === "ArrowRight" ? 1 : ABAS.length - 1)) % ABAS.length]);
    document.getElementById(`aba-${aba}`)?.focus();
  }
  let r = $state<Relatorios | null>(null);
  let k = $state<Conhecimento | null>(null);
  // a carga em minutos: o tempo médio por resposta medido no revlog (as últimas 1.000)
  let msResposta = $state<number | null>(null);
  let diaAnki = $state(0);
  /** o baralho das Opções: o atual ou, se ele for filtrado, o primeiro baralho normal */
  let baralhoAtual = $state<Baralho | null>(null);
  /** os baralhos principais com novos hoje (o "Sem novos hoje" vale para todos eles) */
  let comNovos = $state<Baralho[]>([]);
  const CHAVE_SEGURADOS = "ritfer:novos-segurados";
  // segura o limite inteiro do dia (o limite pode ser maior que os novos à vista); "mostrados" é o que o botão contou
  const TUDO = 9999;
  let segurados = $state<{ dia: number; itens: { deck: number; mostrados: number }[] } | null>(null);
  const totalSegurados = $derived(segurados ? segurados.itens.reduce((a, x) => a + x.mostrados, 0) : 0);
  const totalNovos = $derived(comNovos.reduce((a, b) => a + b.novos, 0));
  let avisoNovos = $state("");
  let erro = $state("");
  onMount(async () => {
    try {
      r = await nucleo.relatorios();
      k = await conhecimento().catch(() => null);
      const res = await nucleo.resumo().catch(() => null);
      if (res && res.respostas_na_media >= 20) msResposta = res.media_ms_resposta;
      diaAnki = res?.dia_do_anki ?? 0;
      await lerAtual();
    } catch (e) {
      erro = `Os relatórios não saíram: ${(e as Error).message}`;
    }
  });

  const AMOSTRA = 50;
  const pct = (a: number, n: number) => (n ? Math.round((a / n) * 1000) / 10 : 0);
  const num = new Intl.NumberFormat("pt-BR");
  const fmtPct = (v: number) => `${v.toLocaleString("pt-BR")}%`;
  const minutos = (ms: number) => Math.round(ms / 60000);
  const diaCurto = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });

  const ret30 = $derived(r?.retencao.find((x) => x.dias === 30));
  const horasValidas = $derived(r ? r.por_hora.filter((h) => h.revisoes >= 30) : []);
  const melhorHora = $derived(horasValidas.length ? [...horasValidas].sort((a, b) => pct(b.acertos, b.revisoes) - pct(a.acertos, a.revisoes))[0] : null);
  const piorHora = $derived(horasValidas.length > 1 ? [...horasValidas].sort((a, b) => pct(a.acertos, a.revisoes) - pct(b.acertos, b.revisoes))[0] : null);
  const totalNotas = $derived(r ? r.por_nota.de_novo + r.por_nota.dificil + r.por_nota.bom + r.por_nota.facil : 0);
  const extremos = $derived(r ? pct(r.por_nota.dificil + r.por_nota.facil, totalNotas) : 0);
  const cargaMax = $derived(r ? Math.max(1, ...r.carga.map((c) => c.cartoes)) : 1);
  const cargaMedia = $derived(r && r.carga.length ? r.carga.reduce((a, c) => a + c.cartoes, 0) / 30 : 0);
  const pico = $derived(r ? [...r.carga].sort((a, b) => b.cartoes - a.cartoes)[0] : null);
  const tempoDias = $derived(r ? Array.from({ length: 30 }, (_, i) => r!.tempo_por_dia.find((t) => t.dias_atras === 29 - i)?.ms ?? 0) : []);
  const tempoMax = $derived(Math.max(1, ...tempoDias));
  const tempoMedia = $derived(tempoDias.reduce((a, b) => a + b, 0) / 30);
  const contagem = $derived(k?.contagem());

  // a curva dos cartões que chegaram a 21 dias (ponto por dia com mudança)
  function caminho(pontos: { dia_ms: number; total: number }[], w: number, h: number): string {
    if (pontos.length < 2) return "";
    const x0 = pontos[0].dia_ms, x1 = pontos.at(-1)!.dia_ms, y1 = pontos.at(-1)!.total || 1;
    return pontos.map((p, i) => `${i ? "L" : "M"}${((p.dia_ms - x0) / (x1 - x0 || 1)) * w},${h - (p.total / y1) * h}`).join(" ");
  }
  // espalhar um pico: tira N revisões de um dia e põe alguns dias antes ou depois (com prévia)
  let picoDia = $state(0);
  let picoQuantos = $state(0);
  let picoPara = $state(2);
  let picoAviso = $state("");
  $effect(() => {
    if (pico && !picoQuantos) { picoDia = pico.dia; picoQuantos = Math.max(0, Math.round(pico.cartoes - cargaMedia)); }
  });
  const cargaDia = (d: number) => r?.carga.find((c) => c.dia === d)?.cartoes ?? 0;
  const previa = $derived(Array.from({ length: 30 }, (_, d) => {
    const mover = Math.min(picoQuantos, cargaDia(picoDia));
    const destino = Math.max(0, picoDia + picoPara);
    return cargaDia(d) - (d === picoDia ? mover : 0) + (d === destino && destino !== picoDia ? mover : 0);
  }));
  /** minutos de N revisões pelo tempo médio medido; null sem medida */
  const minCarga = (n: number) => (msResposta ? Math.max(n ? 1 : 0, Math.round((n * msResposta) / 60000)) : null);
  const textoCarga = (n: number) => { const m = minCarga(n); return m === null ? `${num.format(n)} revisões` : `${num.format(n)} revisões, cerca de ${m} min`; };
  async function lerAtual() {
    const b = await nucleo.baralhos().catch(() => null);
    if (!b) return;
    const achar = (l: Baralho[]): Baralho | null => { for (const x of l) { if (x.id === b.atual) return x; const y = achar(x.filhos); if (y) return y; } return null; };
    const atual = achar(b.baralhos);
    baralhoAtual = atual && !atual.filtrado ? atual : b.baralhos.find((x) => !x.filtrado) ?? null;
    comNovos = b.baralhos.filter((x) => !x.filtrado && x.novos > 0);
    try {
      const g = JSON.parse(localStorage.getItem(CHAVE_SEGURADOS) ?? "null");
      segurados = g && g.dia === diaAnki && Array.isArray(g.itens) ? g : null;
    } catch { segurados = null; }
  }
  /** segura os novos de hoje dos baralhos principais (só hoje; as opções não mudam) ou devolve */
  async function novosDeHoje() {
    if (segurados) {
      for (const x of segurados.itens) await nucleo.novosHoje(TUDO, x.deck);
      avisoNovos = `Os ${totalSegurados} novos de hoje voltaram.`;
      localStorage.removeItem(CHAVE_SEGURADOS);
    } else {
      const itens = comNovos.map((b) => ({ deck: b.id, mostrados: b.novos }));
      for (const x of itens) await nucleo.novosHoje(-TUDO, x.deck);
      localStorage.setItem(CHAVE_SEGURADOS, JSON.stringify({ dia: diaAnki, itens }));
      avisoNovos = `${totalNovos} novos ficaram para amanhã. Amanhã o limite volta ao normal sozinho.`;
    }
    await lerAtual();
  }
  async function espalhar() {
    const res = await nucleo.adiarBloco(picoDia, picoQuantos, picoPara);
    picoAviso = `${res.movidos} revisões foram para ${res.para_dia === 0 ? "hoje" : `daqui a ${res.para_dia} dias`}. Foram os cartões de intervalo maior, que aguentam melhor a mudança.`;
    r = await nucleo.relatorios();
    picoQuantos = 0;
  }

  // calibração do FSRS: o erro entre a chance prevista e o que aconteceu (RMSE por faixas)
  let calib = $state<{ log_loss: number; rmse: number; otimizados: boolean; baralho: string } | null>(null);
  let calculando = $state(false);
  let todosProblemas = $state(false);
  let calibErro = $state("");
  /** com pouca amostra, um período só (o maior); os outros aparecem quando tiverem o que dizer */
  const retencaoMostrada = $derived.by(() => {
    if (!r) return [];
    const bons = r.retencao.filter((p) => p.revisoes >= AMOSTRA);
    return bons.length ? bons : r.retencao.slice(-1);
  });
  async function calibrar() {
    calculando = true;
    calibErro = "";
    try { calib = await nucleo.calibracao(); } catch (e) {
      const m = (e as Error).message;
      calibErro = /insuficiente|not enough|too few/i.test(m) ? "Ainda não dá para calibrar: o FSRS pede mais revisões de cartões já aprendidos." : `A calibração não saiu: ${m}`;
    }
    calculando = false;
  }

  // reconhece x produz: palavras aprendidas na leitura (motor) x verbos maduros nos cartões de produção
  let producao = $state<{ verbos: number; maduros: number } | null>(null);
  /** palavras produzidas: o cartão de produzir das notas de idioma com 21 dias ou mais */
  let produzidasIdioma = $state(0);
  onMount(async () => {
    const ne = await nucleo.notasEstudo('note:"Ritfer Idioma"').catch(() => null);
    if (ne) produzidasIdioma = ne.notas.filter((n) => n.cartoes.length >= 4 && [...n.cartoes].sort((a, b) => (a.id ?? 0) - (b.id ?? 0))[3].ivl >= 21).length;
  });
  /** o funil das palavras: vista nos cartões → em estudo → reconhecida → produzida */
  const funil = $derived.by(() => {
    if (!contagem) return [];
    const reconhecidas = contagem.aprendida + contagem.sei;
    const produzidas = (producao?.maduros ?? 0) + produzidasIdioma;
    return [
      { rotulo: "vistas nos cartões", n: contagem.vista + contagem.estudando + reconhecidas, nota: "aparecem nas frases que você revisa" },
      { rotulo: "em estudo", n: contagem.estudando + reconhecidas, nota: "são alvo de um cartão" },
      { rotulo: "reconhecidas", n: reconhecidas, nota: "cartão maduro (21 dias ou mais) ou marcadas já sei" },
      { rotulo: "produzidas", n: produzidas, nota: "cartão de produção maduro" },
    ];
  });
  const marcosCartoes = $derived.by(() => {
    if (!r) return [];
    return [1, 100, 500, 1000, 2500, 5000].flatMap((alvo) => {
      const p = r!.maduros.find((x) => x.total >= alvo);
      return p ? [{ id: `maduros:${alvo}`, texto: alvo === 1 ? "Primeiro cartão com 21 dias de intervalo" : `${num.format(alvo)} cartões com 21 dias de intervalo`, em: p.dia_ms }] : [];
    });
  });
  const marcos = $derived([...marcosCartoes, ...listarMarcos()].sort((a, b) => b.em - a.em));
  // a calibração sai sozinha: relatório entrega o resultado, não pede trabalho
  onMount(() => { setTimeout(() => { if (!calib && !calculando) calibrar(); }, 600); });
  onMount(async () => {
    const ne = await nucleo.notasEstudo("tag:ritfer-producao").catch(() => null);
    if (!ne) return;
    const verbos = new Map<string, boolean>();
    for (const n of ne.notas) {
      const inf = (n.campos[0]?.match(/<i>\(([^)<]+)\)<\/i>/) ?? [, ""])[1] || textoDoCampo(n.campos[1] ?? "").split(" ").at(-1) || "";
      if (!inf) continue;
      const l = lema(inf);
      verbos.set(l, (verbos.get(l) ?? false) || n.cartoes.some((c) => c.ivl >= 21));
    }
    producao = { verbos: verbos.size, maduros: [...verbos.values()].filter(Boolean).length };
  });

  async function suspender(id: number) {
    await nucleo.suspender(id);
    if (r) r.problemas = r.problemas.map((p) => (p.card_id === id ? { ...p, suspenso: true } : p));
  }
</script>

<div class="pagina relatorios">
  <header class="pagina-cabeca">
    <h1 tabindex="-1" class="com-dica">Relatórios <Dica rotulo="De onde vêm os números" texto="Do seu histórico de revisões. No Resumo, cada número diz em quantas revisões se baseia; com menos de {AMOSTRA}, ele aparece em cinza, com borda tracejada, porque ainda é cedo para concluir. Os Gráficos do Anki são as estatísticas do próprio Anki, com o mesmo núcleo e os mesmos números do Anki do computador." /></h1>
    <div class="abas" role="tablist" aria-label="O que mostrar">
      <button id="aba-resumo" role="tab" aria-selected={aba === "resumo"} aria-controls="painel-relatorios" tabindex={aba === "resumo" ? 0 : -1} onclick={() => escolherAba("resumo")} onkeydown={teclaAba}>Resumo</button>
      <button id="aba-pratica" role="tab" aria-selected={aba === "pratica"} aria-controls="painel-relatorios" tabindex={aba === "pratica" ? 0 : -1} onclick={() => escolherAba("pratica")} onkeydown={teclaAba}>Prática</button>
      <button id="aba-anki" role="tab" aria-selected={aba === "anki"} aria-controls="painel-relatorios" tabindex={aba === "anki" ? 0 : -1} onclick={() => escolherAba("anki")} onkeydown={teclaAba}>Gráficos do Anki</button>
    </div>
  </header>
  <div id="painel-relatorios" role="tabpanel" aria-labelledby="aba-{aba}">
  {#if aba === "pratica"}
    <RelatorioPratica {onpraticar} />
  {:else if aba === "anki"}
    <section class="bloco graficos" aria-labelledby="t-anki">
      <h2 id="t-anki" class="com-dica">Gráficos do Anki <Dica rotulo="Sobre os Gráficos do Anki" texto="As estatísticas do Anki do computador: previsão, calendário, revisões, intervalos, estabilidade, dificuldade, retenção real, horas e botões. No topo, escolha o baralho atual, a coleção inteira ou uma busca. Passe o mouse (ou toque) numa barra para ver o número; clique nela para ver os cartões dela na busca." /></h2>
      <TelaAnki {onbuscar} />
    </section>
  {:else}
  <div class="grade">

  {#if erro}
    <p class="erro">{erro}</p>
  {:else if !r}
    <p class="nota" aria-busy="true">Calculando…</p>
  {:else}
    <section class="bloco" aria-labelledby="t-ret">
      <h2 id="t-ret" class="com-dica">Retenção real <Dica rotulo="Sobre Retenção real" texto="Das revisões de cartões já aprendidos, quantas você acertou (Difícil, Bom ou Fácil)." /></h2>
      <p class="edai"><strong>E daí?</strong> Bem abaixo da retenção desejada (90% é o padrão), otimize o FSRS nas Opções do baralho, em Baralhos; bem acima, dá para baixar a retenção e revisar menos.</p>
      <div class="tiles">
        {#each retencaoMostrada as p (p.dias)}
          <div class="tile" class:pouco={p.revisoes < AMOSTRA}>
            <span class="grande">{!p.revisoes ? "—" : p.revisoes < AMOSTRA ? "poucas revisões" : fmtPct(pct(p.acertos, p.revisoes))}</span>
            <span class="rot">{p.dias === 365 ? "no último ano" : `nos últimos ${p.dias} dias`}</span>
            <span class="n">{num.format(p.revisoes)} {p.revisoes === 1 ? "revisão" : "revisões"}</span>
          </div>
        {/each}
      </div>
      {#if ret30 && ret30.revisoes >= AMOSTRA}
        <p class="acao">
          {#if pct(ret30.acertos, ret30.revisoes) < 80}
            Abaixo de 80%: os intervalos podem estar longos para você. Vale olhar os cartões-problema abaixo antes de mexer na retenção desejada (opções do baralho).
          {:else if pct(ret30.acertos, ret30.revisoes) > 95}
            Acima de 95%: você está revisando mais do que precisa. Uma retenção desejada um pouco menor daria intervalos maiores e menos revisões por dia.
          {:else}
            Perto da faixa que o FSRS mira (a retenção desejada padrão é 90%): o agendamento está funcionando para você.
          {/if}
        </p>
      {/if}
    </section>

    <section class="bloco" aria-labelledby="t-voc">
      <h2 id="t-voc">Vocabulário</h2>
      {#if funil.length}
        {@const topo = Math.max(1, funil[0].n)}
        <ol class="funil" aria-label="Funil das palavras">
          {#each funil as f (f.rotulo)}
            <li><span class="barra-funil" style:width="{Math.max(2, (f.n / topo) * 100)}%"></span><span class="num">{num.format(f.n)}</span> <span class="rot">{f.rotulo}</span> <span class="n">{f.nota}</span></li>
          {/each}
        </ol>
        <p class="edai"><strong>E daí?</strong> {funil[3].n < funil[2].n / 4 ? "Você reconhece bem mais do que produz: as notas de idioma da fábrica soltam o cartão de produzir quando os outros firmam, e Do português de volta treina a mesma coisa." : funil[2].n < funil[1].n / 3 ? "Muitas palavras ainda em estudo: segure os novos por uns dias e deixe as revisões firmarem." : "O funil está equilibrado: siga lendo e minerando palavras novas dos textos."}</p>
      {/if}
      {#if r.maduros.length > 1}
        <figure class="linha-grafico">
          <svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label="Cartões que chegaram a 21 dias de intervalo ao longo do tempo: {r.maduros.at(-1)?.total}">
            <path d={caminho(r.maduros, 600, 110)} fill="none" stroke="var(--marca)" stroke-width="2.5" vector-effect="non-scaling-stroke" />
          </svg>
          <figcaption>Cartões que chegaram a 21 dias de intervalo: <strong>{num.format(r.maduros.at(-1)!.total)}</strong>, desde {diaCurto.format(new Date(r.maduros[0].dia_ms)).replace(/\.$/, "")}.</figcaption>
        </figure>
      {/if}
    </section>

    <section class="bloco" aria-labelledby="t-carga">
      <h2 id="t-carga">Revisões dos próximos 30 dias</h2>
      <p class="edai"><strong>E daí?</strong> Se algum dia passar do tempo que você tem, segure os cartões novos por uns dias; as Opções do baralho, em Baralhos, têm o simulador e os dias leves.</p>
      <div class="barras" role="img" aria-label="Revisões por dia nos próximos 30 dias; o maior dia tem {pico?.cartoes ?? 0}">
        {#each Array.from({ length: 30 }, (_, d) => r!.carga.find((c) => c.dia === d)?.cartoes ?? 0) as n, d (d)}
          <span class="barra" class:hoje={d === 0} style:height="{(n / cargaMax) * 100}%" title="{d === 0 ? 'Hoje (com o atraso)' : `Daqui a ${d} dia${d > 1 ? 's' : ''}`}: {textoCarga(n)}"></span>
        {/each}
      </div>
      <p class="eixo"><span>hoje</span><span>+30 dias</span></p>
      {#if pico && pico.cartoes > 0}
        <details class="espalhar" open={pico.cartoes > cargaMedia * 2 && pico.cartoes > 20}>
          <summary>Espalhar um pico</summary>
          <div class="campos">
            <label>Do dia
              <select bind:value={picoDia}>{#each r.carga.filter((c) => c.cartoes > 0) as c (c.dia)}<option value={c.dia}>{c.dia === 0 ? "hoje" : `+${c.dia}`} ({c.cartoes})</option>{/each}</select></label>
            <label>Quantas revisões <input type="number" min="0" max={cargaDia(picoDia)} bind:value={picoQuantos} /></label>
            <label>Para
              <select bind:value={picoPara}>{#each [-3, -2, -1, 1, 2, 3, 5, 7] as d (d)}<option value={d}>{d > 0 ? `${d} dia${d > 1 ? "s" : ""} depois` : `${-d} dia${d < -1 ? "s" : ""} antes`}</option>{/each}</select></label>
          </div>
          <div class="barras previa-barras" role="img" aria-label="Prévia da carga depois de espalhar">
            {#each previa as n, d (d)}<span class="barra" class:hoje={d === 0} style:height="{(n / cargaMax) * 100}%" title={String(n)}></span>{/each}
          </div>
          <p class="nota">Prévia. Antecipar uma revisão é seguro; adiar aumenta um pouco a chance de esquecer, por isso vão os cartões de intervalo maior. O Ctrl+Z do estudo desfaz.</p>
          <button class="aplicar" onclick={espalhar} disabled={!picoQuantos}>Aplicar</button>
          {#if picoAviso}<p class="acao">{picoAviso}</p>{/if}
        </details>
      {/if}
      <p class="acao">
        Hoje: {textoCarga(cargaDia(0))}. Média de {textoCarga(Math.round(cargaMedia)).replace(" revisões", " por dia")}, sem contar os novos.
        {#if pico && pico.dia > 0 && pico.cartoes > cargaMedia * 2 && pico.cartoes > 20}
          Há um pico daqui a {pico.dia} dia{pico.dia > 1 ? "s" : ""} ({textoCarga(pico.cartoes)}): segurar os novos nos dias anteriores alivia.
        {/if}
      </p>
      {#if msResposta}<p class="nota">Os minutos usam o seu tempo médio por resposta: {(msResposta / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s, nas últimas respostas.</p>{/if}
      <div class="aliviar" role="group" aria-label="Aliviar a carga">
        <span class="rot-aliviar">Aliviar:</span>
        {#if segurados || totalNovos > 0}
          <button onclick={novosDeHoje} title="Muda só o limite de hoje, como o Estudo personalizado do Anki; as opções do baralho não mudam">{segurados ? `Devolver os ${totalSegurados} novos de hoje` : `Sem novos hoje (${totalNovos})`}</button>
        {/if}
        {#if baralhoAtual && onopcoes}
          <button onclick={() => onopcoes(baralhoAtual!.id)}>Opções de {baralhoAtual.nome}</button>
        {/if}
      </div>
      {#if avisoNovos}<p class="acao" role="status">{avisoNovos}</p>{/if}
    </section>

    <section class="bloco" aria-labelledby="t-calib">
      <h2 id="t-calib" class="com-dica">Calibração do FSRS <Dica rotulo="Sobre Calibração do FSRS" texto="O quanto a chance de lembrar que o FSRS previu bate com o que aconteceu nas suas revisões (erro médio por faixas de previsão). É o número que o Anki mostra ao otimizar os parâmetros." /></h2>
      {#if calib}
        <div class="tiles">
          <div class="tile"><span class="grande">{(calib.rmse * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</span><span class="rot">erro de calibração</span><span class="n">baralho {calib.baralho}</span></div>
          <div class="tile"><span class="grande">{calib.log_loss.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}</span><span class="rot">log loss</span><span class="n">menor é melhor</span></div>
        </div>
        <p class="acao">
          {calib.rmse < 0.05 ? "Abaixo de 5%: as previsões batem bem com a sua memória." : calib.rmse < 0.1 ? "Entre 5% e 10%: razoável. Otimizar os parâmetros nas opções do baralho pode melhorar." : "Acima de 10%: os parâmetros não descrevem bem a sua memória. Otimize nas opções do baralho (Anki: Opções > FSRS > Otimizar)."}
          {calib.otimizados ? "" : " Este baralho usa os parâmetros padrão: nunca foi otimizado."}
        </p>
      {:else}
        {#if calculando}<p class="nota" aria-busy="true">Calculando…</p>{/if}
        {#if calibErro}<p class="nota">{calibErro}</p>{/if}
      {/if}
    </section>

    {#if producao && producao.verbos}
      <section class="bloco" aria-labelledby="t-prod">
        <h2 id="t-prod">Reconhece × produz</h2>
        <p><span class="grande inline">{num.format(contagem?.aprendida ?? 0)}</span> palavras que você reconhece (cartões maduros) e <span class="grande inline">{num.format(producao.maduros)}</span> de {num.format(producao.verbos)} verbos que você já produz (cartões de produção maduros).</p>
        <p class="acao">Cada verbo que você reconhece pode virar um cartão de produção (Inglês, aba Ler, Verbos).</p>
      </section>
    {/if}

    <section class="bloco" aria-labelledby="t-prob">
      <h2 id="t-prob" class="com-dica">Cartões-problema <Dica rotulo="Sobre Cartões-problema" texto="Cartões com 4 ou mais lapsos, ou que você errou 2 vezes ou mais nas 4 primeiras revisões depois de aprendidos. Costuma ser o cartão, não você: frase longa, duas palavras novas, sentido ambíguo." /></h2>
      {#if r.problemas.length}
        <ul class="problemas">
          {#each todosProblemas ? r.problemas : r.problemas.slice(0, 5) as p (p.card_id)}
            <li class:suspenso={p.suspenso}>
              <span class="frente">{p.frente || "(sem texto)"}</span>
              <span class="motivo">{p.motivo === "lapsos" ? `${p.lapsos} lapsos em ${p.revisoes} revisões` : `${p.erros_iniciais} erros nas primeiras revisões`}</span>
              {#if onbuscar}<button onclick={() => onbuscar(`cid:${p.card_id}`)} title="Abre o cartão na busca, onde dá para editar">Ver e editar</button>{/if}
              {#if p.suspenso}<span class="motivo">suspenso</span>{:else}<button onclick={() => suspender(p.card_id)}>Suspender</button>{/if}
            </li>
          {/each}
        </ul>
        {#if r.problemas.length > 5}
          <button class="mais" onclick={() => (todosProblemas = !todosProblemas)} aria-expanded={todosProblemas}>{todosProblemas ? "Mostrar só 5" : `Mostrar todos (${r.problemas.length})`}</button>
        {/if}
        <p class="acao">Reescreva os que dá para simplificar (Ver e editar, ou E no estudo): uma palavra nova por frase, sentido único. Suspenda os que não valem o custo.</p>
      {:else}
        <p class="nota">Nenhum cartão-problema por enquanto.</p>
      {/if}
    </section>

    {#if marcos.length}
      <section class="bloco" aria-labelledby="t-marcos">
        <h2 id="t-marcos" class="com-dica">Marcos <Dica rotulo="De onde vêm" texto="Só o que aconteceu, com a data da primeira vez: cartões que chegaram a 21 dias (do histórico), o primeiro texto lido com 95% das palavras conhecidas, séries de leitura completas e capacidades da Trilha concluídas." /></h2>
        <ol class="marcos">
          {#each marcos.slice(0, 12) as m (m.id)}<li><time datetime={new Date(m.em).toISOString().slice(0, 10)}>{new Date(m.em).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" }).replace(/\.(?= )/, "")}</time> {m.texto}</li>{/each}
        </ol>
      </section>
    {/if}

    <details class="bloco mais-horas">
      <summary>Mais: acerto por hora do dia</summary>
      <section class="bloco" aria-labelledby="t-hora">
      <h2 id="t-hora" class="com-dica">Acerto por hora do dia <Dica rotulo="Sobre Acerto por hora do dia" texto="Últimos 180 dias. Horas com menos de 30 revisões ficam apagadas. Cuidado: a hora se mistura com o cansaço e com o tipo de cartão de cada sessão." /></h2>
      <div class="barras horas">
        {#each r.por_hora as h (h.hora)}
          <span class="barra" class:pouco={h.revisoes < 30} style:height="{h.revisoes ? Math.max(4, pct(h.acertos, h.revisoes) - 50) * 2 : 0}%"
            title="{h.hora}h: {h.revisoes ? fmtPct(pct(h.acertos, h.revisoes)) : 'sem revisões'} em {h.revisoes} revisões"></span>
        {/each}
      </div>
      <p class="eixo"><span>0h</span><span>12h</span><span>23h</span></p>
      {#if melhorHora && piorHora && pct(melhorHora.acertos, melhorHora.revisoes) - pct(piorHora.acertos, piorHora.revisoes) >= 3}
        <p class="acao">Você acerta mais às {melhorHora.hora}h ({fmtPct(pct(melhorHora.acertos, melhorHora.revisoes))}) do que às {piorHora.hora}h ({fmtPct(pct(piorHora.acertos, piorHora.revisoes))}). Se puder, deixe os cartões novos para os melhores horários.</p>
      {:else if horasValidas.length}
        <p class="acao">Sem diferença relevante entre os horários: estude quando for melhor para você.</p>
      {/if}
    </section>
    </details>

    <section class="bloco" aria-labelledby="t-botoes">
      <h2 id="t-botoes" class="com-dica">Botões usados <Dica rotulo="Sobre Botões usados" texto="Últimos 90 dias, {num.format(totalNotas)} respostas." /></h2>
      <div class="pilha" role="img" aria-label="De novo {pct(r.por_nota.de_novo, totalNotas)}%, Difícil {pct(r.por_nota.dificil, totalNotas)}%, Bom {pct(r.por_nota.bom, totalNotas)}%, Fácil {pct(r.por_nota.facil, totalNotas)}%">
        {#each [["de_novo", "De novo", 1], ["dificil", "Difícil", 2], ["bom", "Bom", 3], ["facil", "Fácil", 4]] as [chave, nome, n] (chave)}
          {@const v = r.por_nota[chave as keyof Relatorios["por_nota"]]}
          {#if v}<span style:flex={v} style:background="var(--nota-{n})" title="{nome}: {v}"></span>{/if}
        {/each}
      </div>
      <p class="legenda-notas">
        {#each [["de_novo", "De novo"], ["dificil", "Difícil"], ["bom", "Bom"], ["facil", "Fácil"]] as [chave, nome] (chave)}
          <span>{nome} {fmtPct(pct(r.por_nota[chave as keyof Relatorios["por_nota"]], totalNotas))}</span>
        {/each}
      </p>
      {#if totalNotas >= 300 && extremos < 2 && prefLocal().modo === "quatro"}
        <p class="acao">Difícil e Fácil somam {fmtPct(extremos)} das suas respostas. O modo de dois botões deixaria o estudo mais rápido sem perder nada.
          {#if ondados}<button class="link" onclick={ondados}>Ligar em Ajustes</button>{/if}</p>
      {/if}
    </section>

    <section class="bloco" aria-labelledby="t-tempo">
      <h2 id="t-tempo">Tempo de estudo</h2>
      <div class="barras">
        {#each tempoDias as ms, i (i)}<span class="barra" class:hoje={i === 29} style:height="{(ms / tempoMax) * 100}%" title="{minutos(ms)} min"></span>{/each}
      </div>
      <p class="eixo"><span>30 dias atrás</span><span>hoje</span></p>
      <p class="acao">Média de {minutos(tempoMedia)} min por dia nos últimos 30 dias.</p>
      <p class="edai"><strong>E daí?</strong> {tempoDias.filter((ms) => ms > 0).length < 15 ? "Menos de 15 dos últimos 30 dias com estudo: um bloco curto todo dia rende mais do que um longo de vez em quando. A meta mínima, em Ajustes, serve para os dias ruins." : "Constância boa: mais da metade dos dias com estudo."}</p>
    </section>

    <section class="bloco" aria-labelledby="t-novos">
      <h2 id="t-novos">Novos na primeira semana</h2>
      {#if r.novos_primeira_semana.novos}
        {@const v = pct(r.novos_primeira_semana.sem_erro, r.novos_primeira_semana.novos)}
        <p><span class="grande inline">{fmtPct(v)}</span> dos {num.format(r.novos_primeira_semana.novos)} cartões começados nos últimos 4 meses passaram a primeira semana sem nenhum "De novo".</p>
        <p class="acao">{v < 60 ? "Muitos cartões novos tropeçam logo: frases com mais de uma palavra nova pesam. Na fábrica, prefira as frases marcadas \"só esta palavra é nova\"." : "Os cartões novos estão no tamanho certo para você."}</p>
      {:else}
        <p class="nota">Ainda não há cartões novos suficientes para medir.</p>
      {/if}
    </section>
  {/if}
  </div>
  {/if}
  </div>
</div>

<style>
  /* as abas: o mesmo desenho da cápsula das áreas, em pequeno */
  .abas { display: inline-flex; gap: 2px; padding: 3px; border-radius: 999px; background: var(--superficie); box-shadow: inset 0 0 0 1px var(--linha-forte); }
  .abas button { font: inherit; font-weight: 620; border: 0; border-radius: 999px; padding: 7px 16px; background: none; color: var(--grafite); cursor: pointer; }
  .abas button:hover { color: var(--tinta); }
  .abas button[aria-selected="true"] { background: var(--marca); color: var(--marca-tinta); }
  .graficos { padding: var(--e4) var(--e4) var(--e3); }
  @media (max-width: 44.9375em) { .graficos { padding: var(--e3) var(--e2) var(--e2); border-radius: var(--r-controle); } }
  /* colunas que se encaixam (alvenaria): um bloco curto não deixa um buraco embaixo dele */
  .grade { columns: 3 420px; column-gap: var(--e4); }
  .grade > :global(*) { break-inside: avoid; margin: 0 0 var(--e4); }
  .grade > :global(.larga) { column-span: all; }
  .mais { justify-self: start; font: inherit; font-size: var(--t-1); border: 0; background: none; color: var(--tinta); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; padding: 4px 0; }
  .nota { color: var(--grafite); font-size: var(--t-1); margin: 0; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: var(--e2); }
  .grade > :global(.bloco) { container-type: inline-size; }
  @container (max-width: 600px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .tile { border: 1px solid var(--linha); background: var(--papel); border-radius: var(--r-controle); padding: var(--e3); display: grid; gap: 2px; }
  /* com poucas revisões o número é provisório: borda tracejada e cor de grafite (sem opacidade, que derrubaria o contraste) */
  .tile.pouco { border-style: dashed; }
  .tile.pouco .grande, .tile.pouco .rot { color: var(--grafite); }
  .tile.pouco .grande { font-size: var(--t1); padding-block: 6px 2px; }
  .grande { font-size: var(--t3); font-weight: 780; font-stretch: var(--largura-titulo); line-height: 1.05; }
  .grande.inline { font-size: var(--t3); }
  .rot { font-weight: 600; }
  .n { color: var(--grafite); font-size: var(--t-1); }
  .acao { margin: var(--e2) 0 0; padding-left: var(--e2); border-left: 3px solid var(--marca); max-width: 62ch; font-size: var(--t-1); color: var(--tinta); }
  .barras { display: flex; align-items: flex-end; gap: 3px; height: 90px; border-bottom: 1px solid var(--linha); }
  .barras .barra { flex: 1; background: var(--marca); border-radius: 2px 2px 0 0; min-height: 1px; }
  .barras .barra.hoje { background: var(--tinta); }
  .barras .barra.pouco { opacity: 0.3; }
  .eixo { display: flex; justify-content: space-between; color: var(--grafite); font-size: var(--t-1); margin: 4px 0 0; }
  .linha-grafico { margin: var(--e4) 0 0; }
  .linha-grafico svg { width: 100%; height: 90px; display: block; border-bottom: 1px solid var(--linha); }
  .linha-grafico figcaption { color: var(--grafite); font-size: var(--t-1); margin-top: 4px; }
  .problemas { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .problemas li { display: grid; grid-template-columns: 1fr auto auto auto; gap: var(--e3); align-items: center; border: 1px solid var(--linha); background: var(--superficie); border-radius: var(--r-controle); padding: 8px 12px; }
  .problemas li.suspenso { border-style: dashed; }
  .problemas li.suspenso .frente { color: var(--grafite); }
  .problemas .frente { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .problemas .motivo { color: var(--grafite); font-size: var(--t-1); white-space: nowrap; }
  .problemas button { font: inherit; border: 1px solid var(--linha); background: var(--papel); color: var(--tinta); border-radius: var(--r-controle); padding: 4px 10px; cursor: pointer; }
  .espalhar { margin: var(--e3) 0; }
  .espalhar summary { cursor: pointer; color: var(--grafite); }
  .espalhar .campos { display: flex; gap: var(--e3); flex-wrap: wrap; margin: var(--e2) 0; }
  .espalhar label { display: grid; gap: 4px; font-size: var(--t-1); color: var(--grafite); }
  .espalhar select, .espalhar input { font: inherit; color: var(--tinta); background: var(--superficie); border: 1px solid var(--linha); border-radius: var(--r-controle); padding: 6px 8px; }
  .espalhar input { width: 7em; }
  .previa-barras .barra { background: var(--marca-cartao, var(--marca)); }
  .aplicar { font: inherit; border: 1px solid var(--marca); background: var(--marca); color: var(--marca-tinta); border-radius: var(--r-controle); padding: 8px 14px; cursor: pointer; font-weight: 600; }
  .aplicar:disabled { opacity: 0.5; }
  .pilha { display: flex; height: 18px; border-radius: 4px; overflow: hidden; }
  .legenda-notas { display: flex; gap: var(--e3); flex-wrap: wrap; color: var(--grafite); font-size: var(--t-1); }
  .link { font: inherit; background: none; border: 0; color: var(--marca); text-decoration: underline; cursor: pointer; padding: 0; }
  .erro { color: var(--tinta); border-left: 3px solid var(--nota-1); padding-left: var(--e2); }
  .problemas { container-type: inline-size; }
  @container (max-width: 34em) { .problemas li { display: flex; flex-wrap: wrap; gap: var(--e2); } .problemas li > .frente, .problemas li > .motivo { flex-basis: 100%; min-width: 0; } }
  .edai { margin: 0 0 var(--e3); color: var(--grafite); font-size: var(--t-1); max-width: 70ch; }
  .edai strong { color: var(--tinta); }
  .mais-horas > summary { cursor: pointer; color: var(--grafite); font-weight: 600; }
  .mais-horas > section { box-shadow: none; padding: var(--e3) 0 0; background: none; }
  .funil { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--e2); }
  .funil li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px var(--e2); position: relative; padding: 6px 10px; }
  .barra-funil { position: absolute; inset: 0 auto 0 0; background: var(--ritmo-suave); border-radius: var(--r-controle); z-index: 0; }
  .funil li > :not(.barra-funil) { position: relative; z-index: 1; }
  .funil .num { font-weight: 700; font-size: var(--t1); }
  .funil .rot { font-weight: 600; }
  .funil .n { color: var(--grafite); font-size: var(--t-1); }
  .marcos { margin: 0; padding-left: 1.2em; display: grid; gap: 4px; }
  .marcos time { color: var(--grafite); font-variant-numeric: tabular-nums; margin-right: 6px; }
  .aliviar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e2, .5rem); margin-top: var(--e2, .5rem); }
  .rot-aliviar { font-weight: 600; }
  .aliviar button { font: inherit; border: 1px solid var(--linha); background: var(--papel); color: var(--tinta); border-radius: var(--r-controle); padding: 6px 12px; min-height: 36px; cursor: pointer; }
  .aliviar button:hover { border-color: var(--marca); }
</style>
