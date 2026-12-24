<!--
  Ritfer: Progresso. No alto, o que responde "como estou indo": quanto você lembra. Depois, os cartões firmes de cada
  matéria, o que volta nos próximos dias, os que mais escapam, a prática das línguas e o ano de estudo; no computador,
  em duas colunas (três num monitor grande). Quem começou agora vê só o que já tem número. O resto mora numa página à parte,
  "Mais números", um assunto por linha, com o número e o que fazer com ele (rodada 13). Tudo vem do histórico de revisões da coleção e do motor de palavras
  conhecidas; nada sai do aparelho. Os gráficos do próprio Anki (lib/TelaAnki.svelte) só carregam
  quando a seção deles abre.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
  import type { Hoje } from "../lib/hoje";
  import type { Baralho, Relatorios } from "../lib/nucleo";
  import type { Conhecimento } from "../lib/idioma/conhecidas";
  import type { PraticaDaLingua, Prateleira } from "../lib/progresso/numeros";
  /** Como a tela estava quando a pessoa saiu dela: se nada mudou, ela volta na hora (lib/mudancas.ts). */
  let antes: {
    mudancas: number; r: Relatorios; hoje: Hoje | null; k: Conhecimento | null; feitos: { n: number; certos: number }; pratica: PraticaDaLingua[]; estante: Prateleira[];
    fsrs: boolean | undefined; msResposta: number | null; diaAnki: number; baralhoAtual: Baralho | null; nomeAtual: string; umBaralhoSo: boolean; comNovos: Baralho[];
  } | null = null;
</script>

<script lang="ts">
  import { lingua } from "../lib/lingua/atual.svelte";
  import AnoDeEstudo from "../lib/AnoDeEstudo.svelte";
  import { onDestroy, onMount, tick } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import Dica from "../lib/Dica.svelte";
  import TelaAnki from "../lib/TelaAnki.svelte";
  import Carga from "../lib/Carga.svelte";
  import Folha from "../lib/Folha.svelte";
  import Icone from "../lib/Icone.svelte";
  import RelatorioPratica from "../lib/pratica/RelatorioPratica.svelte";
  import { colecao } from "../lib/mudancas";
  import { dataDoDia } from "../lib/diaDoAnki";
  import { navegador, nucleo } from "../lib/nucleo";
  import Escapam from "../lib/progresso/Escapam.svelte";
  import Estante from "../lib/progresso/Estante.svelte";
  import PraticaRecente from "../lib/progresso/PraticaRecente.svelte";
  import { praticaPorLingua, prateleiras } from "../lib/progresso/numeros";
  import ReverErrados from "../lib/ReverErrados.svelte";
  import { imersao } from "../lib/imersao.svelte";
  import type { Materia } from "../lib/materias";
  import type { Cartao } from "../lib/nucleo";
  import { formulasNaLinha } from "../lib/formulas";
  import { quantoHoje } from "../lib/hoje";
  import { eventosDeTodas } from "../lib/pratica/armazem";
  import { camada } from "../lib/voltar";
  import { conhecimento, lema, recalcular, textoDoCampo } from "../lib/idioma/conhecidas";
  import { prefLocal } from "../lib/botoes";
  import { listarMarcos } from "../lib/marcos";
  import { inicioDe, lerSequencia } from "../lib/dias";
  import { tituloDe } from "../lib/sequencia";

  let { ondados, onbuscar, onpraticar, onopcoes, onmateria, onnovo, onestudar }: { onnovo?: () => void; onestudar?: () => void; ondados?: () => void; onbuscar?: (consulta: string) => void; onpraticar?: (ex: string) => void; onopcoes?: (deckId: number) => void; onmateria?: (m: Materia) => void } = $props();
  /** os gráficos do Anki carregam só quando a seção é aberta (é uma página inteira num iframe) */
  let ankiAberto = $state(false);
  /** a seção da calibração foi aberta (o núcleo atende um pedido por vez: só calcula a pedido) */
  let calibAberta = $state(false);
  /** o cartão que escapa, tocado na lista */
  let problema = $state<Relatorios["problemas"][number] | null>(null);
  // a conta de antes vale enquanto nada muda, e até a conta do dia ser refeita (dez minutos)
  const g = antes?.mudancas === colecao.mudancas && Date.now() - (antes.hoje?.em ?? 0) < 600_000 ? antes : null;
  /** as mudanças que a coleção tinha quando a tela inteira foi lida */
  let lidas = g?.mudancas ?? -1;
  onDestroy(() => {
    antes = r && lidas === colecao.mudancas ? { mudancas: lidas, r, hoje, k, feitos: $state.snapshot(feitos), pratica, estante, fsrs, msResposta, diaAnki, baralhoAtual: $state.snapshot(baralhoAtual), nomeAtual, umBaralhoSo, comNovos: $state.snapshot(comNovos) } : null;
  });
  let r = $state.raw<Relatorios | null>(g?.r ?? null);
  let k = $state.raw<Conhecimento | null>(g?.k ?? null);
  /** a conta de hoje, a mesma do Hoje (lib/hoje.ts): novos, aprendendo e para rever */
  let hoje = $state.raw<Hoje | null>(g?.hoje ?? null);
  /** a tela só aparece com todas as contas feitas: nenhum número muda na frente da pessoa */
  let pronto = $state(!!g);
  let anoPronto = $state(false);
  let vocabPronto = $state(!!g?.k);
  /** os exercícios dos últimos 30 dias (ficam neste aparelho) */
  let feitos = $state(g?.feitos ?? { n: 0, certos: 0 });
  let pratica = $state.raw<PraticaDaLingua[]>(g?.pratica ?? []);
  let estante = $state.raw<Prateleira[]>(g?.estante ?? []);
  /** o FSRS está ligado? indefinido: o núcleo não disse */
  let fsrs = $state<boolean | undefined>(g?.fsrs);
  // a carga em minutos: o tempo médio por resposta medido no revlog (as últimas 1.000)
  let msResposta = $state<number | null>(g?.msResposta ?? null);
  let diaAnki = $state(g?.diaAnki ?? 0);
  /** o baralho das Opções: o atual ou, se ele for filtrado, o primeiro baralho normal */
  let baralhoAtual = $state<Baralho | null>(g?.baralhoAtual ?? null);
  let nomeAtual = $state(g?.nomeAtual ?? "");
  let umBaralhoSo = $state(g?.umBaralhoSo ?? false);
  /** os baralhos principais com novos hoje (o "Sem novos hoje" vale para todos eles) */
  let comNovos = $state<Baralho[]>(g?.comNovos ?? []);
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
  // no computador, os assuntos são uma lista com o detalhe ao lado: há sempre um aberto, e só um
  const aoLado = new MediaQuery("(min-width: 68.75em)");
  function escolherSecao(e: MouseEvent) {
    const s = (e.target as Element).closest("summary"), d = s?.parentElement;
    if (!aoLado.current || !(d instanceof HTMLDetailsElement)) return;
    e.preventDefault();
    for (const x of d.parentElement!.children) if (x instanceof HTMLDetailsElement) x.open = x === d;
    d.parentElement!.scrollIntoView({ block: "nearest" });
  }
  function primeira(no: HTMLElement) {
    $effect(() => {
      if (!aoLado.current) return;
      const todos = [...no.querySelectorAll<HTMLDetailsElement>(":scope > details")], ficou = todos.find((x) => x.open) ?? todos[0];
      for (const x of todos) x.open = x === ficou;
    });
  }
  let tituloMais = $state<HTMLHeadingElement>();
  async function abrirMais(sim: boolean) {
    maisAberto = sim;
    scrollTo(0, 0);
    await Promise.resolve();
    (sim ? tituloMais : (document.querySelector(".progresso h1") as HTMLHeadingElement | null))?.focus();
  }
  // rever os que escapam: treino, sem contar como revisão
  let treino = $state.raw<Cartao[] | null>(null);
  let buscandoTreino = $state(false);
  let avisoTreino = $state("");
  async function rever(l: Relatorios["problemas"]) {
    buscandoTreino = true; avisoTreino = "";
    try {
      const x = await nucleo.filaEscuta("busca", l.length, `cid:${l.map((p) => p.card_id).join(",")}`);
      treino = x.cartoes.map((c) => ({ id: c.id, fila: "revisao", frente: c.frente, verso: c.verso, css: c.css ?? "", rotulos: [], digitar: null }));
      if (treino.length) scrollTo(0, 0); else { treino = null; avisoTreino = "Estes cartões não estão mais na coleção."; }
    } catch (e) { avisoTreino = `Os cartões não abriram: ${(e as Error).message}`; }
    buscandoTreino = false;
  }
  async function fimDoTreino(lembrados: number) {
    const n = treino?.length ?? 0;
    treino = null;
    avisoTreino = lembrados ? `Você lembrou ${lembrados === n ? (n === 1 ? "do cartão" : `os ${n}`) : `${lembrados} de ${n}`}.` : "";
    await tick();
    const t = document.querySelector<HTMLElement>("#t-escapam"); t?.focus({ preventScroll: true }); t?.scrollIntoView({ block: "center" });
  }
  const treinando = $derived(!!treino);
  $effect(() => (treinando ? imersao.entrar() : undefined));
  $effect(() => (maisAberto ? camada(() => void abrirMais(false)) : undefined));
  onMount(async () => {
    try {
      if (g) lerSegurados();
      // tudo de uma vez: cada leitura à espera da outra atrasava a tela inteira
      const mudancas = colecao.mudancas;
      const [rel, h, evs, est] = await Promise.all([
        nucleo.relatorios(), quantoHoje().catch(() => null), eventosDeTodas({ desde: Date.now() - 30 * 86_400_000 }).catch(() => []), prateleiras().catch(() => []),
        lerAtual().then(async () => { if (baralhoAtual) fsrs = await navegador.opcoes(baralhoAtual.id).then((o) => o.retencao !== null).catch(() => undefined); }),
      ]);
      const res = h?.resumo;
      if (res && res.respostas_na_media >= 20) msResposta = res.media_ms_resposta;
      diaAnki = res?.dia_do_anki ?? 0;
      lerSegurados();
      estante = est;
      pratica = praticaPorLingua(evs);
      feitos = { n: evs.length, certos: evs.filter((e) => e.ok).length };
      hoje = h;
      r = rel;
      pronto = true;
      lidas = mudancas;
      // só "Mais números" usa: não segura a tela
      k = await conhecimento().catch(() => null);
      vocabPronto = true;
    } catch (e) {
      erro = `Os relatórios não saíram: ${(e as Error).message}`;
    }
  });

  const nomesDia = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
  const seteDias = $derived(Array.from({ length: 7 }, (_, d) => {
    return { nome: d ? nomesDia.format(dataDoDia(d)).replace(".", "") : "hoje", n: d || !hoje ? cargaDia(d) : hoje.total };
  }));
  /** só hoje tem cartão: uma barra sozinha e seis zeros não dizem nada; a frase basta */
  const soHoje = $derived(seteDias.slice(1).every((d) => !d.n));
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
    lerSegurados();
  }
  function lerSegurados() {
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
  let calibErro = $state("");
  /** o período do número grande */
  const ret = $derived.by(() => {
    if (!r) return null;
    const bons = r.retencao.filter((p) => p.dias >= 30 && p.revisoes >= AMOSTRA);
    // o período mais curto que já tem amostra folgada diz como a pessoa está agora; sem ele, o mais longo
    return bons.find((p) => p.revisoes >= 200) ?? bons.at(-1) ?? null;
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
    if (r) r = { ...r, problemas: r.problemas.map((p) => (p.card_id === id ? { ...p, suspenso: true } : p)) };
  }
</script>

{#if treino}
  <div class="treino"><ReverErrados cartoes={treino} onfim={(n) => void fimDoTreino(n)} /></div>
{:else}
{#snippet tabela(titulo: string, unidade: string, linhas: [string, string][])}
  <div class="so-leitor"><table><caption>{titulo}</caption><thead><tr><th scope="col">Quando</th><th scope="col">{unidade}</th></tr></thead>
    <tbody>{#each linhas as [q, v] (q)}<tr><th scope="row">{q}</th><td>{v}</td></tr>{/each}</tbody></table></div>
{/snippet}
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
    <div class="secoes" onclickcapture={escolherSecao} use:primeira role="presentation">
      {#if funil.length || r.maduros.length > 1}
        <details>
          <summary><span>Vocabulário{#if funil.length}<em>{num.format(funil[2].n)} palavras reconhecidas</em>{/if}</span></summary>
        <div class="corpo" data-nome="Vocabulário">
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
          </div>
        </details>
      {/if}

      <details>
        <summary><span>Próximos 30 dias<em>{num.format(Math.round(cargaMedia))} revisões por dia</em></span></summary>
        <div class="corpo" data-nome="Próximos 30 dias">
        <div class="barras" role="img" aria-label="Revisões por dia nos próximos 30 dias; o maior dia tem {pico?.cartoes ?? 0}">
          {#each Array.from({ length: 30 }, (_, d) => cargaDia(d)) as n, d (d)}
            <span class:hoje={d === 0} style:height="{(n / cargaMax) * 100}%" title="{d === 0 ? 'Hoje, com o atraso' : `Daqui a ${d} ${d > 1 ? 'dias' : 'dia'}`}: {textoCarga(n)}"></span>
          {/each}
        </div>
        <p class="eixo" aria-hidden="true"><span>hoje</span><span>daqui a 30 dias</span></p>
        {@render tabela("Revisões por dia nos próximos 30 dias", "Revisões", Array.from({ length: 30 }, (_, d) => [d ? `Daqui a ${d} ${d > 1 ? "dias" : "dia"}` : "Hoje", String(cargaDia(d))]))}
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
          <div class="barras" role="img" aria-label="Como a carga fica depois de espalhar">{#each previa as n, d (d)}<span class:hoje={d === 0} style:height="{(n / Math.max(cargaMax, ...previa)) * 100}%" title={String(n)}></span>{/each}</div>
          <p class="v-apoio">Prévia. Vão os cartões de intervalo maior, que aguentam melhor.</p>
          <button class="v-contorno" onclick={espalhar} disabled={!picoQuantos || ocupado}>Espalhar {picoQuantos || ""} {picoQuantos === 1 ? "revisão" : "revisões"}</button>
        {/if}
        {#if picoAviso}<p role="status">{picoAviso}</p>{/if}
        </div>
      </details>

      <details>
        <summary><span>Tempo de estudo<em>{minutos(tempoMedia) ? `${minutos(tempoMedia)} min` : "menos de 1 min"} por dia, em média</em></span></summary>
        <div class="corpo" data-nome="Tempo de estudo">
        <div class="barras" role="img" aria-label="Minutos por dia nos últimos 30 dias; média de {minutos(tempoMedia)}">{#each tempoDias as ms, i (i)}<span class:hoje={i === 29} style:height="{(ms / tempoMax) * 100}%" title="{minutos(ms)} min"></span>{/each}</div>
        <p class="eixo" aria-hidden="true"><span>30 dias atrás</span><span>hoje</span></p>
        {@render tabela("Minutos de estudo nos últimos 30 dias", "Minutos", tempoDias.map((ms, i) => [i === 29 ? "Hoje" : `${29 - i} ${i === 28 ? "dia" : "dias"} atrás`, String(minutos(ms))]))}
        </div>
      </details>

      {#if totalNotas}
        <details>
          <summary><span>Suas respostas<em>{fmtPct(pct(r.por_nota.bom, totalNotas))} Bom, {fmtPct(pct(r.por_nota.de_novo, totalNotas))} De novo</em></span></summary>
        <div class="corpo" data-nome="Suas respostas">
          <div class="fatias" role="img" aria-label="De novo {pct(r.por_nota.de_novo, totalNotas)}%, Difícil {pct(r.por_nota.dificil, totalNotas)}%, Bom {pct(r.por_nota.bom, totalNotas)}%, Fácil {pct(r.por_nota.facil, totalNotas)}%">
            {#each NOTAS as [chave, nome, n] (chave)}{@const v = r.por_nota[chave]}{#if v}<span style:flex={v} style:background="var(--nota-{n})" title="{nome}: {v}"></span>{/if}{/each}
          </div>
          <p class="legenda">{#each NOTAS as [chave, nome, n] (chave)}<span><i style:background="var(--nota-{n})"></i>{nome} {fmtPct(pct(r.por_nota[chave], totalNotas))}</span>{/each}</p>
          <p class="v-apoio">Últimos 90 dias, {num.format(totalNotas)} respostas.</p>
          {#if totalNotas >= 300 && extremos < 2 && prefLocal().modo === "quatro"}
            <p>Difícil e Fácil somam {fmtPct(extremos)}. Com dois botões, o estudo fica mais rápido sem perder nada. {#if ondados}<button class="v-elo" onclick={ondados}>Mudar em Ajustes</button>{/if}</p>
          {/if}
          </div>
        </details>
      {/if}

      {#if horasValidas.length}
        <details>
          <summary><span>Melhor hora do dia<em>{melhorHora && piorHora && pct(melhorHora.acertos, melhorHora.revisoes) - pct(piorHora.acertos, piorHora.revisoes) >= 3 ? `Você acerta mais às ${melhorHora.hora}h` : "Nenhuma hora se destaca"}</em></span></summary>
        <div class="corpo" data-nome="Melhor hora do dia">
          <div class="barras" aria-hidden="true">
            {#each r.por_hora as h (h.hora)}<span class:pouco={h.revisoes < 30} style:height="{h.revisoes ? Math.max(4, pct(h.acertos, h.revisoes) - 50) * 2 : 0}%" title="{h.hora}h: {h.revisoes ? fmtPct(pct(h.acertos, h.revisoes)) : 'sem revisões'} em {h.revisoes} revisões"></span>{/each}
          </div>
          <p class="eixo" aria-hidden="true"><span>0h</span><span>12h</span><span>23h</span></p>
          {@render tabela("Acerto por hora do dia", "Acerto", horasValidas.map((h) => [`${h.hora}h`, fmtPct(pct(h.acertos, h.revisoes))]))}
          {#if melhorHora && piorHora && pct(melhorHora.acertos, melhorHora.revisoes) - pct(piorHora.acertos, piorHora.revisoes) >= 3}
            <p>{fmtPct(pct(melhorHora.acertos, melhorHora.revisoes))} às {melhorHora.hora}h e {fmtPct(pct(piorHora.acertos, piorHora.revisoes))} às {piorHora.hora}h. Se puder, deixe os cartões novos para os melhores horários.</p>
          {:else}<p>Estude quando for melhor para você.</p>{/if}
          <p class="v-apoio">Últimos 180 dias. As horas com menos de 30 revisões ficam vazadas. O cansaço e o tipo de cartão também pesam.</p>
          </div>
        </details>
      {/if}

      {#if r.novos_primeira_semana.novos}
        {@const v = pct(r.novos_primeira_semana.sem_erro, r.novos_primeira_semana.novos)}
        <details>
          <summary><span>Cartões novos<em>{fmtPct(v)} passam a primeira semana sem erro</em></span></summary>
        <div class="corpo" data-nome="Cartões novos">
          <p>De {num.format(r.novos_primeira_semana.novos)} cartões começados nos últimos 4 meses. {v < 60 ? "Muitos tropeçam logo: frases com mais de uma palavra nova pesam. Prefira as que têm só uma." : "Os cartões novos estão no tamanho certo para você."}</p>
          </div>
        </details>
      {/if}

      <details ontoggle={(e) => { if (e.currentTarget.open) calibAberta = true; }}>
        <summary><span>Precisão das datas<em>{fsrs === false ? "Dá para o app aprender com as suas respostas" : "Quanto o app acerta o dia de rever"}</em></span></summary>
        <div class="corpo" data-nome="Precisão das datas">
        {#if fsrs === false}
          <p>Hoje, cada cartão volta por uma regra fixa. O FSRS aprende com as suas respostas e calcula o dia em que você está perto de esquecer. Nesta coleção, ele está desligado.</p>
          <p>Para ligar: Matérias, toque num baralho, Opções, Todas as opções do Anki, FSRS. Vale para todos os baralhos.</p>
        {:else if calib}
          <p><b class="destaque">{(calib.rmse * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</b> de erro no baralho {calib.baralho}. {calib.rmse < 0.05 ? "Abaixo de 5%: as previsões batem bem." : calib.rmse < 0.1 ? "Entre 5% e 10%: razoável. Ajustar o FSRS nas opções do baralho pode melhorar." : "Acima de 10%: vale ajustar o FSRS nas opções do baralho."}{calib.otimizados ? "" : " Este baralho nunca foi ajustado ao seu histórico."}</p>
          <p class="v-apoio">Log loss: {calib.log_loss.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}. São os mesmos números que o Anki mostra.</p>
        {:else if calculando}<p class="v-apoio" aria-busy="true">Calculando…</p>
        {:else if calibErro}<p class="v-apoio">{calibErro}</p>{/if}
        </div>
      </details>

      {#if marcos.length}
        <details>
          <summary><span>Marcos<em>{marcos.length === 1 ? marcos[0].texto : `${marcos.length} marcos alcançados`}</em></span></summary>
        <div class="corpo" data-nome="Marcos">
          <ol class="marcos">{#each marcos.slice(0, 12) as m (m.id)}<li><span>{m.texto}</span><time datetime={new Date(m.em).toISOString().slice(0, 10)}>{new Date(m.em).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" }).replace(/\./g, "")}</time></li>{/each}</ol>
          </div>
        </details>
      {/if}

      <details class="larga">
        <summary><span id="t-pratica">Prática de {lingua.nome}<em>Exercícios, erros e sons</em></span></summary>
        <div class="corpo" data-nome="Prática de {lingua.nome}">
        <RelatorioPratica {onpraticar} />
        </div>
      </details>
      <details class="larga" ontoggle={(e) => { if (e.currentTarget.open) ankiAberto = true; }}>
        <summary><span>Gráficos completos do Anki<em>{fsrs === false ? "Previsão, revisões, intervalos, acerto por hora" : "Previsão, intervalos, estabilidade, dificuldade"}</em></span></summary>
        <div class="corpo" data-nome="Gráficos completos do Anki">
        {#if ankiAberto}<TelaAnki {onbuscar} baralho={nomeAtual} />{/if}
        </div>
      </details>
    </div>
  {:else if !r.total_revisoes && !feitos.n && !estante.length && soHoje}
    <!-- nada feito ainda: em vez de seções vazias, o que faz o progresso começar -->
    <div class="v-vazio estreia">
      <!-- a semana que vai se encher, a partir de hoje: as mesmas peças da semana do Hoje -->
      <div class="sete" aria-hidden="true">{#each [0, 1, 2, 3, 4, 5, 6] as i (i)}<span class:e-hoje={!i}><i></i>{i ? nomesDia.format(dataDoDia(i)).replace(".", "") : "hoje"}</span>{/each}</div>
      <h1 class="v-pergunta" tabindex="-1">Seu progresso começa {!fraseHoje && lingua.escolhida ? "na primeira lição" : "no primeiro cartão"}</h1>
      {#if fraseHoje}<p class="v-apoio">{fraseHoje}</p>
        {#if onestudar}<button class="v-grande" onclick={onestudar}>Começar</button>{/if}
      {:else if lingua.escolhida && onpraticar}<button class="v-grande" onclick={() => onpraticar("pronta")}>Começar a lição</button>
      {:else if onnovo}<button class="v-grande" onclick={onnovo}>Criar cartão</button>{/if}
    </div>
  {:else}
    {@const lembra = ret ? Math.round(pct(ret.acertos, ret.revisoes)) : null}
    <div class="colunas">
      <header>
        {#if lembra !== null}
          <h1 tabindex="-1">Você lembra de <span class="quanto">{lembra} em cada 100</span></h1>
          <!-- o tamanho da amostra, para o número não enganar; a régua (perto de 90) só quando o número está longe dela, e a explicação na Ajuda -->
          <p class="sub">{num.format(ret!.revisoes)} revisões {ret!.dias === 365 ? "no último ano" : `nos últimos ${ret!.dias} dias`}.{lembra >= 95 || lembra < 85 ? " O ideal fica perto de 90." : ""}</p>
        {:else if feitos.n && !r.total_revisoes}
          <!-- quem só fez exercício: o que há para mostrar é isso -->
          <h1 tabindex="-1">{num.format(feitos.n)} {feitos.n === 1 ? "exercício" : "exercícios"} em 30 dias</h1>
        {:else if r.total_revisoes}
          <h1 tabindex="-1">{num.format(r.total_revisoes)} {r.total_revisoes === 1 ? "resposta" : "respostas"} até agora</h1>
          <p class="sub">Com {AMOSTRA} revisões de cartões já aprendidos, aparece aqui quanto você lembra.</p>
        {:else}
          <h1 tabindex="-1">Seu progresso começa no primeiro cartão</h1>
        {/if}
      </header>
      <div class="um">
        {#if estante.length}
          <section aria-labelledby="t-estante">
            <h2 id="t-estante">Cartões firmes</h2>
            <Estante linhas={estante} onabrir={onmateria ? (l) => onmateria(l.materia) : undefined} />
          </section>
        {/if}
        <section aria-labelledby="t-dias">
          <h2 id="t-dias">{soHoje ? "Hoje" : "Próximos sete dias"}</h2>
          {#if soHoje}<p class="v-apoio">{fraseHoje.replace(/^Hoje: /, "") || "Nenhum cartão marcado."}</p>
          {:else}<Carga dias={seteDias} />
            <!-- as barras já dão o número de cada dia; embaixo, do que é feito o de hoje -->
            {#if fraseHoje}<p class="v-apoio">{fraseHoje}</p>{/if}{/if}
          <p class="elos">
            {#if segurados || totalNovos > 0}<button class="v-elo" onclick={novosDeHoje} disabled={ocupado}>{segurados ? `Devolver os ${totalSegurados} novos de hoje` : totalNovos === 1 ? "Deixar o novo para amanhã" : `Deixar os ${totalNovos} novos para amanhã`}</button>{/if}
            <!-- com vários baralhos, as opções de um só confundiam ("por que as deste?"): ficam em Baralhos -->
            {#if umBaralhoSo && baralhoAtual && onopcoes}<button class="v-elo" onclick={() => onopcoes(baralhoAtual!.id)}>Mudar quantos cartões por dia</button>{/if}
          </p>
          {#if avisoNovos}<p class="v-apoio" role="status">{avisoNovos}</p>{/if}
        </section>
      </div>

      {#if r.problemas.length || pratica.length}
        <div class="dois">
          {#if r.problemas.length}
            <section aria-labelledby="t-escapam">
              <h2 id="t-escapam" tabindex="-1">Os que mais escapam</h2>
              <Escapam lista={r.problemas} onabrir={(p) => (problema = p)} onrever={(l) => void rever(l)} buscando={buscandoTreino} />
              {#if avisoTreino}<p class="v-apoio" role="status">{avisoTreino}</p>{/if}
            </section>
          {/if}
          {#if pratica.length}
            <section aria-labelledby="t-recente">
              <h2 id="t-recente">Exercícios em 30 dias</h2>
              <PraticaRecente linguas={pratica} />
            </section>
          {/if}
        </div>
      {/if}

      <div class="tres">
        <div class="ano"><AnoDeEstudo onpronto={() => (anoPronto = true)} /></div>
        <!-- o resto mora numa página à parte: o resumo fica curto (rodada 13) -->
        {#if anoPronto}<ul class="v-linhas mais-numeros">
          <li><button onclick={() => abrirMais(true)}><span>Mais números<em>Vocabulário, tempo, respostas e os gráficos do Anki</em></span><Icone nome="seta" tamanho={18} /></button></li>
        </ul>{/if}
      </div>
    </div>
  {/if}
</div>
{/if}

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
  .estreia { padding-top: 5vh; }
  .sete { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: clamp(6px, 1.6vw, 20px); width: 100%; margin-bottom: 36px; font-size: 0.8125rem; text-align: center; color: var(--grafite); }
  .sete i { position: relative; display: block; overflow: hidden; aspect-ratio: 5 / 7; margin-bottom: 8px; border: 1.75px solid var(--campo); border-radius: clamp(7px, 1.1vw, 16px); }
  .sete i::after { content: ""; position: absolute; top: -4px; bottom: -4px; right: 11%; width: 1.75px; background: var(--campo); transform: rotate(-3.4deg); }
  .sete .e-hoje { font-weight: 680; color: var(--tinta); }
  .sete .e-hoje i { border-width: 2.5px; border-color: var(--marca); }
  .sete .e-hoje i::after { width: 2.5px; background: var(--marca); }
  @media (min-width: 60em) { .estreia.v-vazio { max-width: 76rem; padding-top: 12px; } .estreia > .v-pergunta { font-size: 2.6875rem; } .sete { font-size: 0.9375rem; } .sete i { margin-bottom: 12px; } }
  .progresso header { max-width: none; }
  .progresso header h1 { margin: 0; font-size: clamp(min(2.375rem, 11.88vw), 11.4vw, 2.875rem); line-height: 1; font-weight: 740; font-stretch: 112%; letter-spacing: -0.025em; text-wrap: balance; overflow-wrap: break-word; }
  .quanto { white-space: nowrap; }
  :global(:root:is([data-apertada], [data-letra-grande])) .quanto { white-space: normal; }
  .sub { margin: 10px 0 0; font-size: 1rem; line-height: 1.4; color: var(--grafite); text-wrap: pretty; }
  .colunas { max-width: none; display: grid; grid-template-columns: minmax(0, 1fr); gap: 40px; }
  .progresso header { margin-bottom: -6px; }
  .um, .dois, .tres { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 40px; }
  .tres { gap: 0; }
  .elos { max-width: none; display: flex; flex-wrap: wrap; gap: 0 24px; margin: 4px 0 0; }
  h2:focus { outline: none; }
  .treino { display: flex; flex-direction: column; min-height: 100dvh; max-width: 760px; margin: 0 auto; }
  .motivo { margin: 0 0 12px; color: var(--grafite); }

  .secoes { margin-top: 6px; }
  .secoes > details { border-bottom: 1px solid var(--linha); }
  .secoes > details > summary { min-height: 68px; padding: 10px 0; display: flex; align-items: center; gap: 14px; list-style: none; cursor: pointer; font-size: 1rem; font-weight: 620; }
  .secoes > details > summary::-webkit-details-marker { display: none; }
  .secoes > details > summary > span { flex: 1; min-width: 0; }
  .secoes > details > summary em { display: block; margin-top: 2px; font-style: normal; font-size: 0.875rem; font-weight: 500; color: var(--grafite); }
  .secoes > details > summary::after { content: ""; flex: none; width: 9px; height: 9px; margin-right: 6px; border: solid var(--grafite); border-width: 0 2.2px 2.2px 0; transform: rotate(45deg) translate(-3px, -3px); transition: transform 160ms; }
  .secoes > details[open] > summary::after { transform: rotate(-135deg) translate(-2px, -2px); }
  .secoes > details[open] { padding-bottom: 22px; }
  .secoes p { margin: 10px 0 0; font-size: 0.96875rem; line-height: 1.5; color: var(--grafite); text-wrap: pretty; }
  .secoes p b, figcaption b { color: var(--tinta); font-weight: 690; }
  .secoes .v-apoio { font-size: 0.875rem; }
  .secoes b.destaque { font-size: 1.5rem; font-weight: 750; font-stretch: 110%; }
  .secoes h3 { margin: 24px 0 12px; font-size: 1rem; font-weight: 690; }

  .barras { display: flex; align-items: flex-end; gap: 3px; height: 96px; margin-top: 8px; border-bottom: 1px solid var(--linha-forte); }
  .barras span { flex: 1; min-width: 0; min-height: 1px; border-radius: 2px 2px 0 0; background: var(--peca); }
  .barras .hoje { background: var(--marca); }
  .barras .pouco { background: none; border: 1.5px solid var(--campo); border-bottom: 0; }
  .secoes .eixo { max-width: none; display: flex; justify-content: space-between; margin: 5px 0 0; font-size: 0.8125rem; }
  .campos { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0 12px; }
  .campos + .barras { margin-top: 0; }
  .secoes .v-contorno { margin-top: 14px; }
  .fatias { display: flex; gap: 2px; height: 22px; border-radius: 6px; overflow: hidden; }
  .secoes .legenda { display: flex; flex-wrap: wrap; gap: 4px 18px; font-size: 0.90625rem; }
  .legenda span { display: inline-flex; align-items: center; gap: 7px; }
  .legenda i { width: 9px; height: 13px; border-radius: 2.5px; }
  .funil { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 14px; }
  .funil li { display: grid; gap: 5px; }
  .funil b { font-weight: 720; }
  .funil i { height: 7px; border-radius: 2px; background: var(--peca); }
  .funil em { font-style: normal; font-size: 0.875rem; color: var(--grafite); }
  .linha-grafico { margin: 22px 0 0; }
  .linha-grafico svg { display: block; width: 100%; height: 90px; border-bottom: 1px solid var(--linha-forte); }
  figcaption { margin-top: 8px; font-size: 0.90625rem; color: var(--grafite); }
  .marcos { list-style: none; margin: 0; padding: 0; }
  .marcos li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 14px; padding: 11px 0; border-top: 1px solid var(--linha); font-size: 0.96875rem; }
  .marcos span { flex: 1 1 9rem; min-width: 0; }
  .marcos time { flex: none; font-size: 0.875rem; color: var(--grafite); }
  @media (min-width: 68.75em) {
    .progresso header h1 { font-size: clamp(2.875rem, 4.1vw, 3.875rem); max-width: 18ch; }
    .sub { margin-top: 16px; font-size: 1.0625rem; }
    /* o que cresce fica à esquerda, embaixo do número; à direita, desde o alto, o que pede ação */
    .colunas { max-width: 1320px; grid-template-columns: minmax(0, 1.5fr) minmax(300px, 1fr); grid-template-rows: auto auto 1fr; gap: 48px clamp(40px, 5vw, 80px); align-items: start; }
    .progresso header { grid-area: 1 / 1; margin: 0; }
    .um { grid-area: 2 / 1; gap: 48px; }
    .dois { grid-area: 1 / 2 / 3 / 3; gap: 48px; padding-top: 6px; }
    /* o ano inteiro cabe nas duas colunas: só na da esquerda, sobrava um vazio à direita dele */
    .tres { grid-area: 3 / 1 / 4 / 3; }
    /* quem ainda não tem o que rever nem exercício: o ano sobe para a direita */
    .colunas:not(:has(.dois)) .tres { grid-area: 1 / 2 / 4 / 3; padding-top: 6px; }
    .secoes { --lista: clamp(300px, 24vw, 380px); position: relative; margin-top: 22px; max-width: none; }
    .secoes > details, .secoes > details[open] { width: var(--lista); padding: 0; border: 0; }
    .secoes > details > summary { min-height: 62px; padding: 9px 14px; border-radius: 10px; }
    .secoes > details > summary:hover { background: var(--superficie-2); }
    .secoes > details[open] > summary { background: var(--superficie-2); }
    .secoes > details > summary::after, .secoes > details[open] > summary::after { margin: 0; transform: rotate(-45deg); }
    .secoes > details:not([open]) > summary::after { opacity: 0; }
    .corpo .barras { height: 220px; gap: 5px; }
    .corpo .linha-grafico svg { height: 200px; }
    .corpo { position: absolute; top: 0; left: calc(var(--lista) + clamp(36px, 4vw, 72px)); right: 0; max-width: 860px; padding: 4px 0 64px; }
    .corpo::before { content: attr(data-nome); content: attr(data-nome) / ""; display: block; margin-bottom: 22px; font-size: 1.625rem; font-weight: 720; font-stretch: 108%; letter-spacing: -0.01em; }
    .larga > .corpo { max-width: 1180px; }
  }
  /* monitor grande: o ano ganha a própria coluna, e nenhum gráfico estica */
  @media (min-width: 118em) {
    .progresso { padding-top: 56px; }
    .progresso header h1 { font-size: clamp(3.75rem, 3.3vw, 5.125rem); }
    .sub { font-size: 1.1875rem; }
    .colunas { max-width: 1960px; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: auto 1fr; }
    .dois { grid-area: 1 / 2 / 3 / 3; }
    .tres { grid-area: 1 / 3 / 3 / 4; padding-top: 6px; }
    .colunas:not(:has(.dois)) { max-width: 1320px; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); }
    .colunas:not(:has(.dois)) .tres { grid-area: 1 / 2 / 3 / 3; }
  }
</style>
