<!--
  Ritfer: Progresso. No alto, o que responde "como estou indo": quanto você lembra, o que vem nos
  próximos dias, os cartões que mais escapam e o ano de estudo. O resto mora numa página à parte,
  "Mais números", um assunto por linha, com o número e o que fazer com ele (rodada 13). Tudo vem do histórico de revisões da coleção e do motor de palavras
  conhecidas; nada sai do aparelho. Os gráficos do próprio Anki (lib/TelaAnki.svelte) só carregam
  quando a seção deles abre.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lib/lingua/atual.svelte";
  import AnoDeEstudo from "../lib/AnoDeEstudo.svelte";
  import { onMount } from "svelte";
  import Dica from "../lib/Dica.svelte";
  import TelaAnki from "../lib/TelaAnki.svelte";
  import Carga from "../lib/Carga.svelte";
  import Folha from "../lib/Folha.svelte";
  import Icone from "../lib/Icone.svelte";
  import RelatorioPratica from "../lib/pratica/RelatorioPratica.svelte";
  import { navegador, nucleo, type Baralho, type Relatorios } from "../lib/nucleo";
  import { formulasNaLinha } from "../lib/formulas";
  import { quantoHoje, type Hoje } from "../lib/hoje";
  import { eventosDeTodas } from "../lib/pratica/armazem";
  import { camada } from "../lib/voltar";
  import { conhecimento, lema, recalcular, textoDoCampo, type Conhecimento } from "../lib/idioma/conhecidas";
  import { prefLocal } from "../lib/botoes";
  import { listarMarcos } from "../lib/marcos";
  import { inicioDe, lerSequencia } from "../lib/dias";
  import { tituloDe } from "../lib/sequencia";

  let { ondados, onbuscar, onpraticar, onopcoes }: { ondados?: () => void; onbuscar?: (consulta: string) => void; onpraticar?: (ex: string) => void; onopcoes?: (deckId: number) => void } = $props();
  /** os gráficos do Anki carregam só quando a seção é aberta (é uma página inteira num iframe) */
  let ankiAberto = $state(false);
  const nProblemas = 5;
  /** a seção da calibração foi aberta (o núcleo atende um pedido por vez: só calcula a pedido) */
  let calibAberta = $state(false);
  /** o cartão que escapa, tocado na lista */
  let problema = $state<Relatorios["problemas"][number] | null>(null);
  let r = $state<Relatorios | null>(null);
  let k = $state<Conhecimento | null>(null);
  /** a conta de hoje, a mesma do Hoje (lib/hoje.ts): novos, aprendendo e para rever */
  let hoje = $state<Hoje | null>(null);
  /** a tela só aparece com todas as contas feitas: nenhum número muda na frente da pessoa */
  let pronto = $state(false);
  let anoPronto = $state(false);
  let vocabPronto = $state(false);
  /** os exercícios dos últimos 30 dias (ficam neste aparelho) */
  let feitos = $state({ n: 0, certos: 0 });
  /** o FSRS está ligado? indefinido: o núcleo não disse */
  let fsrs = $state<boolean | undefined>(undefined);
  // a carga em minutos: o tempo médio por resposta medido no revlog (as últimas 1.000)
  let msResposta = $state<number | null>(null);
  let diaAnki = $state(0);
  /** o baralho das Opções: o atual ou, se ele for filtrado, o primeiro baralho normal */
  let baralhoAtual = $state<Baralho | null>(null);
  let nomeAtual = $state("");
  let umBaralhoSo = $state(false);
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
  /** "Mais números", a página à parte */
  let maisAberto = $state(false);
  let tituloMais = $state<HTMLHeadingElement>();
  async function abrirMais(sim: boolean) {
    maisAberto = sim;
    scrollTo(0, 0);
    await Promise.resolve();
    (sim ? tituloMais : (document.querySelector(".progresso h1") as HTMLHeadingElement | null))?.focus();
  }
  $effect(() => (maisAberto ? camada(() => void abrirMais(false)) : undefined));
  onMount(async () => {
    try {
      const [rel, h, evs] = await Promise.all([
        nucleo.relatorios(), quantoHoje().catch(() => null), eventosDeTodas({ desde: Date.now() - 30 * 86_400_000 }).catch(() => []),
      ]);
      const res = h?.resumo;
      if (res && res.respostas_na_media >= 20) msResposta = res.media_ms_resposta;
      diaAnki = res?.dia_do_anki ?? 0;
      await lerAtual();
      if (baralhoAtual) fsrs = await navegador.opcoes(baralhoAtual.id).then((o) => o.retencao !== null).catch(() => undefined);
      feitos = { n: evs.length, certos: evs.filter((e) => e.ok).length };
      hoje = h;
      r = rel;
      pronto = true;
      // só "Mais números" usa: não segura a tela
      k = await conhecimento().catch(() => null);
      vocabPronto = true;
    } catch (e) {
      erro = `Os relatórios não saíram: ${(e as Error).message}`;
    }
  });

  const nomesDia = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
  const seteDias = $derived(Array.from({ length: 7 }, (_, d) => {
    const t = new Date(); t.setDate(t.getDate() + d);
    return { nome: d ? nomesDia.format(t).replace(".", "") : "hoje", n: d || !hoje ? cargaDia(d) : hoje.total };
  }));
  const semCarga = $derived(seteDias.every((d) => !d.n));
  /** "Hoje: 20 novos, 3 aprendendo e 170 para rever, 134 de dias anteriores. Cerca de 24 min." */
  const fraseHoje = $derived.by(() => {
    const c = hoje?.conta;
    if (!c || !c.total) return "";
    const partes = [c.novos && `${num.format(c.novos)} ${c.novos === 1 ? "novo" : "novos"}`, c.aprendendo && `${num.format(c.aprendendo)} aprendendo`, c.rever && `${num.format(c.rever)} para rever`].filter(Boolean) as string[];
    const lista = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}` : partes[0];
    const antes = !c.atrasados ? "" : c.plano ? `. O plano divide os ${num.format(c.atrasados)} de dias anteriores` : c.rever ? `, ${num.format(Math.min(c.atrasados, c.rever))} de dias anteriores` : "";
    const min = minCarga(c.total);
    return `Hoje: ${lista}${antes}.${min ? ` Cerca de ${min} min.` : ""}`;
  });
  const AMOSTRA = 50;
  const pct = (a: number, n: number) => (n ? Math.round((a / n) * 1000) / 10 : 0);
  const num = new Intl.NumberFormat("pt-BR");
  // inteiro, sempre: "78,2% Bom, 10% De novo" misturava casas decimais
  const fmtPct = (v: number) => `${Math.round(v).toLocaleString("pt-BR")}%`;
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
    nomeAtual = atual?.nome ?? "";
    umBaralhoSo = b.baralhos.filter((x) => !x.filtrado).length === 1;
    baralhoAtual = atual && !atual.filtrado ? atual : b.baralhos.find((x) => !x.filtrado) ?? null;
    comNovos = b.baralhos.filter((x) => !x.filtrado && x.novos > 0);
    try {
      const g = JSON.parse(localStorage.getItem(CHAVE_SEGURADOS) ?? "null");
      segurados = g && g.dia === diaAnki && Array.isArray(g.itens) ? g : null;
    } catch { segurados = null; }
  }
  /** segura os novos de hoje dos baralhos principais (só hoje; as opções não mudam) ou devolve */
  // a lista guardada é regravada a cada baralho que deu certo: se o núcleo falhar no meio (no PWA
  // ele fica preso durante a sincronização), o "Devolver" sabe exatamente o que devolver
  const gravarSegurados = (itens: { deck: number; mostrados: number }[]) => {
    if (itens.length) localStorage.setItem(CHAVE_SEGURADOS, JSON.stringify({ dia: diaAnki, itens }));
    else localStorage.removeItem(CHAVE_SEGURADOS);
  };
  let ocupado = $state(false);
  async function novosDeHoje() {
    if (ocupado) return;
    ocupado = true;
    try {
      if (segurados) {
        const faltam = [...segurados.itens];
        const total = totalSegurados;
        while (faltam.length) {
          await nucleo.novosHoje(TUDO, faltam[0].deck);
          faltam.shift();
          gravarSegurados(faltam);
        }
        avisoNovos = `Os ${total} novos de hoje voltaram.`;
      } else {
        const total = totalNovos;
        const feitos: { deck: number; mostrados: number }[] = [];
        for (const b of comNovos) {
          await nucleo.novosHoje(-TUDO, b.id);
          feitos.push({ deck: b.id, mostrados: b.novos });
          gravarSegurados(feitos);
        }
        avisoNovos = `${total} novos ficaram para amanhã. Amanhã o limite volta ao normal sozinho.`;
      }
    } catch (e) {
      avisoNovos = `Não deu para mudar todos os baralhos: ${(e as Error).message}. Tente de novo.`;
    } finally {
      ocupado = false;
      await lerAtual();
    }
  }
  async function espalhar() {
    if (ocupado) return;
    ocupado = true;
    try {
      const res = await nucleo.adiarBloco(picoDia, picoQuantos, picoPara);
      picoAviso = `${res.movidos} revisões foram para ${res.para_dia === 0 ? "hoje" : `daqui a ${res.para_dia} dias`}. Foram os cartões de intervalo maior, que aguentam melhor a mudança.`;
      r = await nucleo.relatorios();
      picoQuantos = 0;
    } catch (e) {
      picoAviso = `O pico não foi espalhado: ${(e as Error).message}`;
    } finally {
      ocupado = false;
    }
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
  // os marcos da sequência e do total de dias estudados, com o dia em que cada um foi alcançado
  // pela primeira vez (saem da história, como os dos cartões)
  let marcosDias = $state<{ id: string; texto: string; em: number }[]>([]);
  onMount(() => {
    lerSequencia().then(({ dias, seq, habito }) => {
      const comSequencia = habito.sequencia !== false;
      // "100 dias estudados no total" no mesmo dia de "100 dias seguidos" repete o mesmo fato: fica
      // só o da sequência
      const mesmoDia = new Set(seq.marcos.filter((m) => m.tipo === "sequencia").map((m) => `${m.n}:${m.dia}`));
      marcosDias = seq.marcos
        .filter((m) => (m.tipo === "sequencia" ? comSequencia : !(comSequencia && mesmoDia.has(`${m.n}:${m.dia}`))))
        .map((m) => ({
          id: `${m.tipo}:${m.n}`,
          // o marco da sequência traz o título que ele deu (Faísca, Chama...)
          texto: m.tipo === "sequencia" ? `${num.format(m.n)} dias seguidos: ${tituloDe(m.n).atual ?? ""}`.replace(/: $/, "") : `${num.format(m.n)} dias estudados no total`,
          em: inicioDe(m.dia, dias),
        }));
    }).catch(() => {});
  });
  const marcos = $derived([...marcosCartoes, ...marcosDias, ...listarMarcos()].sort((a, b) => b.em - a.em));
  // a calibração sai sozinha: relatório entrega o resultado, não pede trabalho
  // (no celular, só quando "Mais relatórios" abre: o núcleo atende um pedido por vez)
  const NOTAS: [keyof Relatorios["por_nota"], string, number][] = [["de_novo", "De novo", 1], ["dificil", "Difícil", 2], ["bom", "Bom", 3], ["facil", "Fácil", 4]];
  let calibPedida = false;
  $effect(() => {
    if (!calibAberta || calibPedida || fsrs === false) return;
    calibPedida = true;
    if (!calib && !calculando) void calibrar();
  });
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

<div class="v-pagina progresso">
  {#if erro}
    <h1 tabindex="-1">Progresso</h1>
    <p class="v-erro" role="alert">{erro}</p>
  {:else if !r || !pronto || (maisAberto && !vocabPronto)}
    <h1 tabindex="-1">Progresso</h1>
    <p class="v-apoio" aria-busy="true">Calculando…</p>
  {:else if maisAberto}
    <button class="v-voltar" onclick={() => abrirMais(false)}><Icone nome="voltar" tamanho={20} />Progresso</button>
    <h1 tabindex="-1" bind:this={tituloMais}>Mais números</h1>
    <div class="secoes">
      {#if funil.length || r.maduros.length > 1}
        <details>
          <summary><span>Vocabulário{#if funil.length}<em>{num.format(funil[2].n)} palavras reconhecidas</em>{/if}</span></summary>
          {#if funil.length}
            {@const topo = Math.max(1, funil[0].n)}
            <ol class="funil" aria-label="Das palavras vistas às produzidas">
              {#each funil as f (f.rotulo)}
                <li><span><b>{num.format(f.n)}</b> {f.rotulo}</span><i style:width="{Math.max(1, (f.n / topo) * 100)}%"></i><em>{f.nota}</em></li>
              {/each}
            </ol>
          {/if}
          {#if r.maduros.length > 1}
            <figure class="linha-grafico">
              <svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label="Cartões que chegaram a 21 dias de intervalo ao longo do tempo: {r.maduros.at(-1)?.total}">
                <path d={caminho(r.maduros, 600, 110)} fill="none" stroke="var(--ritmo)" stroke-width="2.5" vector-effect="non-scaling-stroke" />
              </svg>
              <figcaption><b>{num.format(r.maduros.at(-1)!.total)}</b> cartões já chegaram a 21 dias de intervalo, desde {diaCurto.format(new Date(r.maduros[0].dia_ms)).replace(/\.$/, "")}.</figcaption>
            </figure>
          {/if}
          {#if producao && producao.verbos}
            <p>Você já produz <b>{num.format(producao.maduros)}</b> de {num.format(producao.verbos)} verbos. Cada verbo que você reconhece pode virar um cartão de produção em Inglês, Ler, Verbos.</p>
          {/if}
        </details>
      {/if}

      <details>
        <summary><span>Próximos 30 dias<em>{num.format(Math.round(cargaMedia))} revisões por dia</em></span></summary>
        <div class="barras" role="img" aria-label="Revisões por dia nos próximos 30 dias; o maior dia tem {pico?.cartoes ?? 0}">
          {#each Array.from({ length: 30 }, (_, d) => cargaDia(d)) as n, d (d)}
            <span class:hoje={d === 0} style:height="{(n / cargaMax) * 100}%" title="{d === 0 ? 'Hoje, com o atraso' : `Daqui a ${d} ${d > 1 ? 'dias' : 'dia'}`}: {textoCarga(n)}"></span>
          {/each}
        </div>
        <p class="eixo" aria-hidden="true"><span>hoje</span><span>daqui a 30 dias</span></p>
        {#if pico && pico.dia > 0 && pico.cartoes > cargaMedia * 2 && pico.cartoes > 20}
          <p>O dia mais cheio é daqui a {pico.dia} {pico.dia > 1 ? "dias" : "dia"}: {textoCarga(pico.cartoes)}. Dá para espalhar.</p>
        {/if}
        {#if pico && pico.cartoes > 0}
          <h3>Espalhar um dia cheio</h3>
          <div class="campos">
            <label class="v-campo"><span>Do dia</span>
              <select bind:value={picoDia}>{#each r.carga.filter((c) => c.cartoes > 0) as c (c.dia)}<option value={c.dia}>{c.dia === 0 ? "Hoje" : `Daqui a ${c.dia}`} ({c.cartoes})</option>{/each}</select></label>
            <label class="v-campo"><span>Quantas revisões</span><input type="number" inputmode="numeric" min="0" max={cargaDia(picoDia)} bind:value={picoQuantos} /></label>
            <label class="v-campo"><span>Para</span>
              <select bind:value={picoPara}>{#each [-3, -2, -1, 1, 2, 3, 5, 7] as d (d)}<option value={d}>{d > 0 ? `${d} ${d > 1 ? "dias" : "dia"} depois` : `${-d} ${d < -1 ? "dias" : "dia"} antes`}</option>{/each}</select></label>
          </div>
          <div class="barras" role="img" aria-label="Como a carga fica depois de espalhar">{#each previa as n, d (d)}<span class:hoje={d === 0} style:height="{(n / cargaMax) * 100}%" title={String(n)}></span>{/each}</div>
          <p class="v-apoio">Prévia. Vão os cartões de intervalo maior, que aguentam melhor.</p>
          <button class="v-contorno" onclick={espalhar} disabled={!picoQuantos || ocupado}>Espalhar {picoQuantos || ""} {picoQuantos === 1 ? "revisão" : "revisões"}</button>
        {/if}
        {#if picoAviso}<p role="status">{picoAviso}</p>{/if}
      </details>

      <details>
        <summary><span>Tempo de estudo<em>{minutos(tempoMedia)} min por dia, em média</em></span></summary>
        <div class="barras" role="img" aria-label="Minutos por dia nos últimos 30 dias; média de {minutos(tempoMedia)}">{#each tempoDias as ms, i (i)}<span class:hoje={i === 29} style:height="{(ms / tempoMax) * 100}%" title="{minutos(ms)} min"></span>{/each}</div>
        <p class="eixo" aria-hidden="true"><span>30 dias atrás</span><span>hoje</span></p>
      </details>

      {#if totalNotas}
        <details>
          <summary><span>Suas respostas<em>{fmtPct(pct(r.por_nota.bom, totalNotas))} Bom, {fmtPct(pct(r.por_nota.de_novo, totalNotas))} De novo</em></span></summary>
          <div class="fatias" role="img" aria-label="De novo {pct(r.por_nota.de_novo, totalNotas)}%, Difícil {pct(r.por_nota.dificil, totalNotas)}%, Bom {pct(r.por_nota.bom, totalNotas)}%, Fácil {pct(r.por_nota.facil, totalNotas)}%">
            {#each NOTAS as [chave, nome, n] (chave)}{@const v = r.por_nota[chave]}{#if v}<span style:flex={v} style:background="var(--nota-{n})" title="{nome}: {v}"></span>{/if}{/each}
          </div>
          <p class="legenda">{#each NOTAS as [chave, nome, n] (chave)}<span><i style:background="var(--nota-{n})"></i>{nome} {fmtPct(pct(r.por_nota[chave], totalNotas))}</span>{/each}</p>
          <p class="v-apoio">Últimos 90 dias, {num.format(totalNotas)} respostas.</p>
          {#if totalNotas >= 300 && extremos < 2 && prefLocal().modo === "quatro"}
            <p>Difícil e Fácil somam {fmtPct(extremos)}. Com dois botões, o estudo fica mais rápido sem perder nada. {#if ondados}<button class="v-elo" onclick={ondados}>Mudar em Ajustes</button>{/if}</p>
          {/if}
        </details>
      {/if}

      {#if horasValidas.length}
        <details>
          <summary><span>Melhor hora do dia<em>{melhorHora && piorHora && pct(melhorHora.acertos, melhorHora.revisoes) - pct(piorHora.acertos, piorHora.revisoes) >= 3 ? `Você acerta mais às ${melhorHora.hora}h` : "Nenhuma hora se destaca"}</em></span></summary>
          <div class="barras">
            {#each r.por_hora as h (h.hora)}<span class:pouco={h.revisoes < 30} style:height="{h.revisoes ? Math.max(4, pct(h.acertos, h.revisoes) - 50) * 2 : 0}%" title="{h.hora}h: {h.revisoes ? fmtPct(pct(h.acertos, h.revisoes)) : 'sem revisões'} em {h.revisoes} revisões"></span>{/each}
          </div>
          <p class="eixo" aria-hidden="true"><span>0h</span><span>12h</span><span>23h</span></p>
          {#if melhorHora && piorHora && pct(melhorHora.acertos, melhorHora.revisoes) - pct(piorHora.acertos, piorHora.revisoes) >= 3}
            <p>{fmtPct(pct(melhorHora.acertos, melhorHora.revisoes))} às {melhorHora.hora}h e {fmtPct(pct(piorHora.acertos, piorHora.revisoes))} às {piorHora.hora}h. Se puder, deixe os cartões novos para os melhores horários.</p>
          {:else}<p>Estude quando for melhor para você.</p>{/if}
          <p class="v-apoio">Últimos 180 dias. As horas com menos de 30 revisões ficam vazadas. O cansaço e o tipo de cartão também pesam.</p>
        </details>
      {/if}

      {#if r.novos_primeira_semana.novos}
        {@const v = pct(r.novos_primeira_semana.sem_erro, r.novos_primeira_semana.novos)}
        <details>
          <summary><span>Cartões novos<em>{fmtPct(v)} passam a primeira semana sem erro</em></span></summary>
          <p>De {num.format(r.novos_primeira_semana.novos)} cartões começados nos últimos 4 meses. {v < 60 ? "Muitos tropeçam logo: frases com mais de uma palavra nova pesam. Prefira as que têm só uma." : "Os cartões novos estão no tamanho certo para você."}</p>
        </details>
      {/if}

      <details ontoggle={(e) => { if (e.currentTarget.open) calibAberta = true; }}>
        <summary><span>Precisão das datas<em>{fsrs === false ? "Dá para o app aprender com as suas respostas" : "Quanto o app acerta o dia de rever"}</em></span></summary>
        {#if fsrs === false}
          <p>Hoje, cada cartão volta por uma regra fixa. Existe outra, que aprende com as suas respostas e calcula o dia em que você está perto de esquecer: chama-se FSRS e está desligada nesta coleção.</p>
          <p>Para ligar: Baralhos, toque num baralho, Opções, Todas as opções do Anki, FSRS. Vale para todos os baralhos.</p>
        {:else if calib}
          <p><b class="destaque">{(calib.rmse * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</b> de erro no baralho {calib.baralho}. {calib.rmse < 0.05 ? "Abaixo de 5%: as previsões batem bem." : calib.rmse < 0.1 ? "Entre 5% e 10%: razoável. Ajustar o FSRS nas opções do baralho pode melhorar." : "Acima de 10%: vale ajustar o FSRS nas opções do baralho."}{calib.otimizados ? "" : " Este baralho nunca foi ajustado ao seu histórico."}</p>
          <p class="v-apoio">Log loss: {calib.log_loss.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}. São os mesmos números que o Anki mostra.</p>
        {:else if calculando}<p class="v-apoio" aria-busy="true">Calculando…</p>
        {:else if calibErro}<p class="v-apoio">{calibErro}</p>{/if}
      </details>

      {#if marcos.length}
        <details>
          <summary><span>Marcos<em>{marcos.length === 1 ? marcos[0].texto : `${marcos.length} marcos alcançados`}</em></span></summary>
          <ol class="marcos">{#each marcos.slice(0, 12) as m (m.id)}<li><span>{m.texto}</span><time datetime={new Date(m.em).toISOString().slice(0, 10)}>{new Date(m.em).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" }).replace(/\./g, "")}</time></li>{/each}</ol>
        </details>
      {/if}

      <details class="larga">
        <summary><span id="t-pratica">Prática de {lingua.nome}<em>Exercícios, erros e sons</em></span></summary>
        <RelatorioPratica {onpraticar} />
      </details>
      <details class="larga" ontoggle={(e) => { if (e.currentTarget.open) ankiAberto = true; }}>
        <summary><span>Gráficos completos do Anki<em>{fsrs === false ? "Previsão, revisões, intervalos, acerto por hora" : "Previsão, intervalos, estabilidade, dificuldade"}</em></span></summary>
        {#if ankiAberto}<TelaAnki {onbuscar} baralho={nomeAtual} />{/if}
      </details>
    </div>
  {:else}
    {@const ret = retencaoMostrada.at(-1)}
    {@const lembra = ret && ret.revisoes >= AMOSTRA ? Math.round(pct(ret.acertos, ret.revisoes)) : null}
    {#if lembra !== null}
      <h1 tabindex="-1">Você lembra de {lembra} em cada 100 cartões</h1>
      <div class="cem" role="img" aria-label="{lembra} de 100">{#each { length: 100 } as _, i (i)}<i class:feita={i < lembra}></i>{/each}</div>
      <!-- o tamanho da amostra, para o número não enganar; a régua (perto de 90) só quando o número está longe dela, e a explicação na Ajuda -->
      <p class="v-apoio pe-cem">{num.format(ret!.revisoes)} revisões {ret!.dias === 365 ? "no último ano" : `nos últimos ${ret!.dias} dias`}.{lembra >= 95 || lembra < 85 ? " O ideal fica perto de 90." : ""}</p>
    {:else if feitos.n && !r.total_revisoes}
      <!-- quem só fez exercício: o que há para mostrar é isso -->
      <h1 tabindex="-1">{num.format(feitos.n)} {feitos.n === 1 ? "exercício" : "exercícios"} em 30 dias</h1>
      <p class="v-intro">{fmtPct(pct(feitos.certos, feitos.n))} certos. <button class="v-elo" onclick={() => abrirMais(true)}>Ver por habilidade</button></p>
    {:else}
      <h1 tabindex="-1">Ainda é cedo para medir</h1>
      <p class="v-intro">Com {AMOSTRA} revisões de cartões já aprendidos, aparece aqui quanto você lembra.</p>
    {/if}

    <h2>Próximos sete dias</h2>
    {#if semCarga}<p class="v-apoio">Nenhum cartão marcado.</p>
    {:else}<Carga dias={seteDias} />
      <!-- as barras já dão o número de cada dia; embaixo, do que é feito o de hoje -->
      {#if fraseHoje}<p class="v-apoio">{fraseHoje}</p>{/if}{/if}
    <p class="elos">
      {#if segurados || totalNovos > 0}<button class="v-elo" onclick={novosDeHoje} disabled={ocupado}>{segurados ? `Devolver os ${totalSegurados} novos de hoje` : `Deixar os ${totalNovos} novos para amanhã`}</button>{/if}
      <!-- com vários baralhos, as opções de um só confundiam ("por que as deste?"): ficam em Baralhos -->
      {#if umBaralhoSo && baralhoAtual && onopcoes}<button class="v-elo" onclick={() => onopcoes(baralhoAtual!.id)}>Mudar quantos cartões por dia</button>{/if}
    </p>
    {#if avisoNovos}<p class="v-apoio" role="status">{avisoNovos}</p>{/if}

    {#if feitos.n && r.total_revisoes}
      <h2 class="solto">Exercícios</h2>
      <p class="v-apoio">{num.format(feitos.n)} {feitos.n === 1 ? "exercício" : "exercícios"} nos últimos 30 dias, {fmtPct(pct(feitos.certos, feitos.n))} certos.</p>
    {/if}

    <h2 class="solto">Os que mais escapam</h2>
    {#if r.problemas.length}
      <ul class="v-linhas escapam">
        {#each todosProblemas ? r.problemas : r.problemas.slice(0, nProblemas) as p (p.card_id)}
          <li><button onclick={() => (problema = p)}><span>{formulasNaLinha(p.frente) || "(sem texto)"}</span><small>{p.suspenso ? "suspenso" : p.motivo === "lapsos" ? `${p.lapsos} erros` : `${p.erros_iniciais} erros no começo`}</small></button></li>
        {/each}
      </ul>
      {#if r.problemas.length > nProblemas}<button class="v-elo" onclick={() => (todosProblemas = !todosProblemas)} aria-expanded={todosProblemas}>{todosProblemas ? "Mostrar menos" : `Ver os ${r.problemas.length}`}</button>{/if}
    {:else}
      <p class="v-apoio">Nenhum por enquanto.</p>
    {/if}

    <div class="ano"><AnoDeEstudo onpronto={() => (anoPronto = true)} /></div>

    <!-- o resto mora numa página à parte: o resumo fica curto (rodada 13) -->
    {#if anoPronto}<ul class="v-linhas mais-numeros">
      <li><button onclick={() => abrirMais(true)}><span>Mais números<em>Vocabulário, tempo, respostas e os gráficos do Anki</em></span><Icone nome="seta" tamanho={18} /></button></li>
    </ul>{/if}
  {/if}
</div>

{#if problema}
  {@const p = problema}
  <Folha titulo={formulasNaLinha(p.frente) || "(sem texto)"} onfechar={() => (problema = null)}>
    <p class="motivo">{p.motivo === "lapsos" ? `Você errou ${p.lapsos} vezes em ${p.revisoes} revisões.` : `${p.erros_iniciais} erros nas primeiras revisões depois de aprendido.`} Costuma ser o cartão, não você: frase longa, duas palavras novas ou sentido ambíguo.</p>
    <ul class="acoes-lista">
      {#if onbuscar}<li><button onclick={() => { const id = p.card_id; problema = null; onbuscar(`cid:${id}`); }}><Icone nome="lapis" tamanho={22} /><span>Ver e editar</span></button></li>{/if}
      {#if !p.suspenso}<li><button onclick={() => { const id = p.card_id; problema = null; void suspender(id); }}><Icone nome="pausar" tamanho={22} /><span>Suspender<em>Não volta até você reativar</em></span></button></li>{/if}
    </ul>
  </Folha>
{/if}

<style>
  .cem { display: grid; grid-template-columns: repeat(20, 1fr); gap: 6px 5px; margin: 22px 0 12px; }
  .cem i { aspect-ratio: 0.7; border: 1.5px solid var(--campo); border-radius: 2.5px; }
  .cem .feita { background: var(--peca); border-color: var(--peca); }
  .pe-cem { margin-bottom: 32px; font-size: 14.5px; }
  .elos { max-width: none; display: flex; flex-wrap: wrap; gap: 0 24px; margin: 4px 0 0; }
  .escapam { margin-bottom: 4px; }
  .ano { margin-top: 34px; }
  .motivo { margin: 0 0 12px; color: var(--grafite); }

  .secoes { margin-top: 6px; }
  .secoes > details { border-bottom: 1px solid var(--linha); }
  .secoes > details > summary { min-height: 68px; padding: 10px 0; display: flex; align-items: center; gap: 14px; list-style: none; cursor: pointer; font-size: 16px; font-weight: 620; }
  .secoes > details > summary::-webkit-details-marker { display: none; }
  .secoes > details > summary > span { flex: 1; min-width: 0; }
  .secoes > details > summary em { display: block; margin-top: 2px; font-style: normal; font-size: 14px; font-weight: 500; color: var(--grafite); }
  .secoes > details > summary::after { content: ""; flex: none; width: 9px; height: 9px; margin-right: 6px; border: solid var(--grafite); border-width: 0 2.2px 2.2px 0; transform: rotate(45deg) translate(-3px, -3px); transition: transform 160ms; }
  .secoes > details[open] > summary::after { transform: rotate(-135deg) translate(-2px, -2px); }
  .secoes > details[open] { padding-bottom: 22px; }
  .secoes p { margin: 10px 0 0; font-size: 15.5px; line-height: 1.5; color: var(--grafite); text-wrap: pretty; }
  .secoes p b, figcaption b { color: var(--tinta); font-weight: 690; }
  .secoes .v-apoio { font-size: 14px; }
  .secoes b.destaque { font-size: 24px; font-weight: 750; font-stretch: 110%; }
  .secoes h3 { margin: 24px 0 12px; font-size: 16px; font-weight: 690; }

  .barras { display: flex; align-items: flex-end; gap: 3px; height: 96px; margin-top: 8px; border-bottom: 1px solid var(--linha-forte); }
  .barras span { flex: 1; min-width: 0; min-height: 1px; border-radius: 2px 2px 0 0; background: var(--peca); }
  .barras .hoje { background: var(--marca); }
  .barras .pouco { background: none; border: 1.5px solid var(--campo); border-bottom: 0; }
  .secoes .eixo { max-width: none; display: flex; justify-content: space-between; margin: 5px 0 0; font-size: 13px; }
  .campos { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0 12px; }
  .campos + .barras { margin-top: 0; }
  .secoes .v-contorno { margin-top: 14px; }
  .fatias { display: flex; gap: 2px; height: 22px; border-radius: 6px; overflow: hidden; }
  .secoes .legenda { display: flex; flex-wrap: wrap; gap: 4px 18px; font-size: 14.5px; }
  .legenda span { display: inline-flex; align-items: center; gap: 7px; }
  .legenda i { width: 9px; height: 13px; border-radius: 2.5px; }
  .funil { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 14px; }
  .funil li { display: grid; gap: 5px; }
  .funil b { font-weight: 720; }
  .funil i { height: 7px; border-radius: 2px; background: var(--peca); }
  .funil em { font-style: normal; font-size: 14px; color: var(--grafite); }
  .linha-grafico { margin: 22px 0 0; }
  .linha-grafico svg { display: block; width: 100%; height: 90px; border-bottom: 1px solid var(--linha-forte); }
  figcaption { margin-top: 8px; font-size: 14.5px; color: var(--grafite); }
  .marcos { list-style: none; margin: 0; padding: 0; }
  .marcos li { display: flex; justify-content: space-between; gap: 14px; padding: 11px 0; border-top: 1px solid var(--linha); font-size: 15.5px; }
  .marcos time { flex: none; font-size: 14px; color: var(--grafite); }
  @media (min-width: 68.75em) {
    .secoes:has(> .larga[open]) { max-width: none; }
    .secoes > details:not(.larga) { max-width: 760px; }
    .cem { gap: 8px 7px; max-width: 620px !important; }
  }
</style>
