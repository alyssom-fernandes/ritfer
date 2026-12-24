<!-- Hoje: o que há para estudar, numa tela. O título diz quantos cartões e quanto tempo; o cartão torto é a
     primeira pergunta de verdade, e tocar nele começa; embaixo, um monte por matéria (lib/materias.ts), com o que
     ela tem para hoje. A conta é a de lib/conta.ts. Rolando: o que o limite segurou, o que vem depois dos cartões e
     os próximos dias. O ano de estudo, o recorde e o total ficam em Progresso; os baralhos, em Matérias. -->
<script lang="ts" module>
  import type { Hoje } from "../lib/hoje";
  import type { Cartao, Saude } from "../lib/nucleo";
  import type { Habito } from "../lib/habito";
  import type { FinalDeHoje } from "../lib/prova/provas.svelte";
  import type { LicaoDeAgora } from "../lib/pratica/licaoDeAgora";
  import type { Dias } from "../lib/dias";
  /** Como a tela estava quando a pessoa saiu dela. Se nada mudou, ela volta inteira na hora, e a leitura de sempre confere por baixo.
      Lida só na volta: o que ainda carregava na saída (a conta, a semana, a lição) chega depois e também entra. */
  let antes: (() => Guardada) | null = null;
  interface Guardada {
    mudancas: number | undefined; pronta: boolean; praticaLida: boolean;
    saude: Saude | null; habito: Habito; finais: FinalDeHoje[]; novosRapido: { novos: number; antigos: number } | null;
    recomendada: { ex: string; titulo: string; min: number; motivo: string } | null; licao: LicaoDeAgora | null; destaquesHoje: number; diasEst: Dias | null;
    proximos: { nome: string; n: number }[]; feitosDe: Record<string, number>; primeiroCartao: Cartao | null; assunto: string; deAmanha: string;
    ultimaSync: number | null | undefined; falhou: boolean; erradosHoje: number; voltamAmanha: number | null;
  }
</script>

<script lang="ts">
  import { lingua } from "../lib/lingua/atual.svelte";
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import Plano from "../lib/Plano.svelte";
  import { avisaNovosDemais, minutosDe, type PlanoDeAtrasados } from "../lib/conta";
  import { contaGuardada, desfazerPlanoSozinho, gravarPlanoDeAtrasados, quantoHoje } from "../lib/hoje";
  import { avisar } from "../lib/desfazer.svelte";
  import { atualizarEmblema } from "../lib/emblema";
  import Icone from "../lib/Icone.svelte";
  import Chama from "../lib/Chama.svelte";
  import Carga from "../lib/Carga.svelte";
  import Monte from "../lib/Monte.svelte";
  import PalcoCartao from "../lib/PalcoCartao.svelte";
  import { lerMaterias, materias } from "../lib/materias.svelte";
  import { buscaDaMateria, type Materia } from "../lib/materias";
  import { textoDaPergunta } from "../lib/textoDoCartao";
  import { colecao } from "../lib/mudancas";
  import { dataDoDia } from "../lib/diaDoAnki";
  import { navegador, nucleo, type Baralho } from "../lib/nucleo";
  import { lerHabito, HABITO_PADRAO } from "../lib/habito";
  import { finaisDeHoje, lerProvas, provas } from "../lib/prova/provas.svelte";
  import { emDias } from "../lib/prova/conta";
  import { recomendacaoAgora } from "../lib/pratica/catalogo";
  import { licaoDeAgora } from "../lib/pratica/licaoDeAgora";
  import { vencidos as destaquesVencidos } from "../lib/pratica/destaques";
  import { lerObjetivo } from "../lib/objetivo";
  import { temChaveIa } from "../lib/idioma/ia";
  import { descansoDe, lerDias, semanaDe, sequenciaDe } from "../lib/dias";
  import { sequenciaQueAcabou } from "../lib/sequencia";
  import { atualizarLembrete } from "../lib/lembrete";

  let { onestudar, onbaralhos, ondados, onbackups, onouvir, onler, onpraticar, onnovo, onfinal, onbuscar, mudou = 0, comecarJa = false, sincroniza = false, online = true, naTela = $bindable(false) }: {
    onestudar: (meta: number, baralho: string, origem: "plano" | "baralho", antes?: number, tempo?: { meta: number; antes: number }, mais?: { materia?: string; parte?: number; virado?: boolean }) => void;
    onbaralhos: () => void;
    ondados: () => void;
    /** abre Ajustes, Dados e backups (a saída quando a coleção não abre) */
    onbackups?: () => void;
    onouvir?: () => void;
    onler?: () => void;
    /** abre um exercício da prática (a continuação da sessão do dia) */
    onpraticar?: (ex: string) => void;
    onnovo?: () => void;
    /** a parte de hoje da revisão final de uma prova */
    onfinal?: (r: { materia: string; baralho: number; desde: number; cota: number }) => void;
    /** abre os cartões de uma busca do Anki */
    onbuscar?: (busca: string) => void;
    /** cresce quando algo muda por fora (cartão criado, sincronização, desfazer): relê no lugar */
    mudou?: number;
    /** veio do "Estudar agora" de outra área: começa a sessão assim que o Hoje carrega */
    comecarJa?: boolean;
    /** a sincronização está ligada: o Hoje diz, numa linha, quando foi a última */
    sincroniza?: boolean;
    online?: boolean;
    /** o Hoje já se desenhou: o que vem embaixo dele só aparece depois */
    naTela?: boolean;
  } = $props();
  $effect(() => { naTela = !!erro || !!resumo && (pronta || resumo.cartoes === 0); });

  let hoje = $state.raw<Hoje | null>(contaGuardada());
  /** o resto da tela de antes, se nada mudou */
  const g = untrack(() => { const a = hoje && antes?.(); return a && a.mudancas === colecao.mudancas ? a : null; });
  /** A tela aparece de uma vez: a semana ou um recado que entrasse depois do número empurraria a lista debaixo do dedo. */
  let pronta = $state(g?.pronta ?? false);
  /** a linha da lição tem o lugar guardado enquanto não se sabe qual é */
  let praticaLida = $state(g?.praticaLida ?? false);
  const resumo = $derived(hoje?.resumo ?? null);
  const conta = $derived(hoje?.conta ?? null);
  const feitasHoje = $derived(hoje?.feitasHoje ?? 0);
  let erro = $state("");
  let saude = $state<Saude | null>(g?.saude ?? null);
  let avisoPlano = $state("");
  // o hábito sem culpa: a meta mínima, o plano por data e o aviso de novos demais
  let habito = $state<Habito>(g?.habito ?? { ...HABITO_PADRAO });
  /** as revisões finais (lib/prova) que ainda pedem algo hoje */
  let finais = $state.raw<FinalDeHoje[]>(g?.finais ?? []);
  const eHoje = $derived(materias.lista.filter((m) => provas.daMateria(m)?.quando.dias === 0));
  const quandoProva = (m: Materia) => { const d = provas.daMateria(m)?.quando.dias ?? -1; return d > 0 ? `prova ${emDias(d)}` : ""; };
  const reverFinal = (f: FinalDeHoje) => onfinal?.({ materia: f.materia.id, baralho: f.baralho, desde: f.desde, cota: f.resta });
  let novosRapido = $state<{ novos: number; antigos: number } | null>(g?.novosRapido ?? null);
  /** Os cartões de exemplo, a pedido, na coleção vazia: o app explicado em cartões (etiqueta ritfer-ajuda). */
  const PRIMEIROS: [string, string][] = [
    ["Como funciona um cartão?", "Você lê a pergunta, tenta lembrar, mostra a resposta e diz como foi."],
    ["O que fazer quando não lembro a resposta?", "Aperte De novo: o cartão volta daqui a pouco, até ficar firme."],
    ["Quando um cartão volta?", "Perto do dia em que você o esqueceria. Quanto mais você acerta, mais longe fica a próxima revisão."],
    ["Como crio um cartão?", "No +: a pergunta na frente e a resposta no verso."],
    [`Como transformo palavras em ${lingua.nome} em cartões?`, `Em Matérias, ${lingua.titulo}, abra um texto em Ler, toque na palavra e em Criar o cartão.`],
    ["Como estudo também no celular?", "Em Ajustes, entre com uma conta do AnkiWeb. A mesma conta serve para o Anki e o AnkiDroid."],
  ];

  let criandoExemplos = $state(false);
  async function criarExemplos() {
    criandoExemplos = true;
    try {
      for (const [frente, verso] of PRIMEIROS) await nucleo.notaCriar("Comece por aqui", frente, verso, ["ritfer-ajuda"]);
      // o botão promete estudar: abre a sessão do baralho novo
      const r = await nucleo.baralhos();
      const b = r.baralhos.find((x) => x.nome === "Comece por aqui");
      if (b) await estudarBaralho(b, PRIMEIROS.length);
    } catch (e) {
      erro = String(e instanceof Error ? e.message : e);
    }
  }
  let ultimaSync = $state<number | null | undefined>(g?.ultimaSync);
  let falhou = $state(g?.falhou ?? false);
  /** "há 5 min", "há 2 h", "há 3 dias" */
  function haQuanto(ms: number) {
    const min = Math.round((Date.now() - ms) / 60000);
    if (min < 1) return "agora há pouco";
    if (min < 60) return `há ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `há ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? "ontem" : `há ${d} dias`;
  }

  const numero = new Intl.NumberFormat("pt-BR");

  // a sessão do dia continua depois das revisões: uma prática recomendada e os destaques que voltam
  let recomendada = $state<{ ex: string; titulo: string; min: number; motivo: string } | null>(g?.recomendada ?? null);
  /** a lição pronta da língua: com ela, a prática solta não aparece aqui */
  let licao = $state.raw<LicaoDeAgora | null>(g?.licao ?? null);
  /** quem já fez a lição de hoje vê que ela contou */
  const comeco = $derived(licao?.hoje ? `${licao.hoje === 1 ? "1 lição feita" : `${licao.hoje} lições feitas`} hoje. ` : `Lição de ${lingua.nome}. `);
  let destaquesHoje = $state(g?.destaquesHoje ?? 0);
  // os dias de estudo pelo dia do Anki (cartões ou prática; lib/dias.ts) e a sequência
  let diasEst = $state<Dias | null>(g?.diasEst ?? null);
  const seq = $derived(diasEst ? sequenciaDe(diasEst, habito) : null);
  const mostrarSeq = $derived(habito.sequencia !== false);
  const NOMES = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  /** os sete dias, de segunda a domingo: estudado, guardado (folga ou volta), descanso, parado,
   *  hoje ou por vir. Com a sequência escondida, o dia guardado aparece como parado. */
  const semana = $derived.by(() => {
    const d = diasEst;
    if (!d) return [];
    const posHoje = (semanaDe(d.hoje, d) + 6) % 7;
    const descanso = descansoDe(habito, d);
    return Array.from({ length: 7 }, (_, i) => {
      const dia = d.hoje - posHoje + i;
      // o descanso que ainda vai chegar já aparece: a semana mostra o plano
      let estado: string = dia > d.hoje ? (descanso(dia) ? "descanso" : "futuro")
        : seq?.estados.get(dia) ?? (d.estudados.has(dia) ? "estudado" : dia === d.hoje ? "hoje" : "parado");
      if (!mostrarSeq && (estado === "folga" || estado === "volta" || estado === "espera")) estado = "parado";
      return { dia, nome: NOMES[semanaDe(dia, d)], estado, hoje: dia === d.hoje };
    });
  });
  const rotuloDia: Record<string, string> = {
    estudado: ", estudado", folga: ", sem estudo, coberto por uma folga", volta: ", sem estudo, coberto pelo estudo do dia seguinte", espera: ", sem estudo; estudando hoje, a sequência não quebra",
    descanso: ", descanso", parado: "", hoje: ", hoje", futuro: "",
  };
  const diasSemana = $derived(semana.filter((d) => d.estado === "estudado").length);
  const metaSemana = $derived(habito.semana ?? 4);
  // na espera da volta, esta frase toma o lugar da frase da semana: é a que pede algo hoje
  const esperaTexto = $derived(mostrarSeq && seq?.espera && diasEst ? "Estudar hoje mantém a sequência." : "");
  /** O que aconteceu com a sequência enquanto a pessoa esteve fora, dito uma vez (no dia da volta) e
   *  sem culpa: a folga que cobriu ontem, ou a contagem que recomeça. */
  const daVolta = $derived.by(() => {
    const d = diasEst;
    if (!d || !seq || !mostrarSeq || seq.espera) return "";
    if (seq.dias && seq.estados.get(d.hoje - 1) === "folga") return "Uma folga cobriu ontem.";
    const fim = sequenciaQueAcabou({ hoje: d.hoje, estudados: d.estudados, descanso: descansoDe(habito, d) });
    if (!fim) return "";
    try {
      const v = JSON.parse(localStorage.getItem("ritfer:sequencia-fim") ?? "null") as { fim: number; dito: number } | null;
      if (v?.fim === fim.ultimo && v.dito !== d.hoje) return "";
      localStorage.setItem("ritfer:sequencia-fim", JSON.stringify({ fim: fim.ultimo, dito: d.hoje }));
    } catch { /* sem armazenamento: diz */ }
    return `Você fez ${fim.dias.toLocaleString("pt-BR")} dias seguidos. A contagem recomeça hoje.`;
  });

  // o que vem pela frente, no computador: quantos cartões vencem em cada um dos próximos sete dias
  let proximos = $state<{ nome: string; n: number }[]>(g?.proximos ?? []);
  async function verProximos(paraHoje: number) {
    if (!matchMedia("(min-width: 68.75em)").matches) return;
    const nomes = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
    const r = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => nucleo.buscar(`prop:due=${i} -is:suspended`, 1)));
    if (r.some((x) => x.por !== "cartao")) return;
    // hoje é o que se vai fazer (com plano, a cota), e não o atraso inteiro
    const lista = [{ nome: "hoje", n: paraHoje }, ...r.map((x, i) => ({ nome: nomes.format(dataDoDia(i + 1)).replace(".", ""), n: x.total }))];
    // só com alguma coisa marcada: sete zeros não dizem nada
    proximos = lista.slice(1).some((x) => x.n) ? lista : [];
  }
  let daPratica: Promise<void> = Promise.resolve();
  onMount(() => { daPratica = verPratica(); });
  async function verPratica() {
    try {
      // quem não estuda língua nenhuma não recebe exercício de língua
      const [l, r, d] = await Promise.all([licaoDeAgora().catch(() => null), lingua.escolhida ? recomendacaoAgora(!temChaveIa()) : null, destaquesVencidos()]);
      licao = l;
      // a lição abre no toque: o código dela já vem enquanto a tela está parada
      if (l) setTimeout(() => void import("../lib/pratica/Praticar.svelte").catch(() => {}), 1500);
      recomendada = r ? { ex: r.c.ex, titulo: r.c.titulo, min: r.c.min, motivo: r.motivo } : null;
      destaquesHoje = d.length;
    } catch { /* sem a prática neste aparelho: a seção fica como era */ }
    praticaLida = true;
  }
  onMount(carregar);
  // criar um cartão, sincronizar ou desfazer não remonta a tela: só os números mudam
  let visto = untrack(() => mudou);
  $effect(() => { if (mudou !== visto) { visto = mudou; void carregar(); } });
  async function carregar() {
    erro = "";
    nome = lerObjetivo()?.nome ?? "";
    // as notas de idioma soltam o próximo cartão quando o anterior chega a 7 dias. O pedido sai
    // junto com as leituras (não antes delas): na fila do núcleo ele é atendido primeiro, e no
    // servidor de desenvolvimento, se algo foi solto, o resumo e os baralhos são relidos
    const liberar = nucleo.liberarIrmaos().catch(() => null);
    try {
      // o histórico inteiro (até 3.650 dias): a sequência e o recorde olham a história toda
      let l = await quantoHoje();
      // sem plano escolhido, o baralho que o app montava sozinho se desfaz e os cartões voltam
      if (!l.conta.plano && l.montado && await desfazerPlanoSozinho().catch(() => false)) l = await quantoHoje();
      if (l.plano && !l.conta.plano) await gravarPlanoDeAtrasados({ ...l.plano, modo: "tudo" }).catch(() => {}); // acabaram os atrasados
      else if (l.plano && l.plano.inicio_dia === undefined) await gravarPlanoDeAtrasados({ ...l.plano, inicio_dia: l.resumo.dia_do_anki }).catch(() => {});
      void liberar.then(async (x) => { if (x?.liberados) hoje = await quantoHoje(); }).catch(() => {});
      const ms = await lerMaterias(l.baralhos).catch(() => [] as Materia[]);
      hoje = l;
      const r = l.resumo;
      void verPrimeiro().catch(() => {});
      nucleo.saude().then((x) => (saude = x)).catch(() => {});
      // o que muda o arranjo: a tela espera por estas leituras para aparecer
      const arranjo: Promise<unknown>[] = [
        daPratica, verProximos(l.conta.total),
        // os dias de estudo (cartões e prática) para a semana e a sequência; depois, o lembrete da
        // noite fica sabendo se hoje já teve estudo
        Promise.all([lerDias(r, { dia_do_anki: r.dia_do_anki, dias: l.dias }), lerHabito()]).then(([d, x]) => {
          habito = x; diasEst = d;
          void atualizarLembrete({ dias: d, seq: sequenciaDe(d, x), habito: x });
        }),
        lerHabito().then((x) => { habito = x; }),
        lerProvas().then(finaisDeHoje).then((f) => (finais = f)),
      ];
      if (l.conta.feito) arranjo.push(verAmanha());
      if (l.feitasHoje) arranjo.push(Promise.all(ms.filter((m) => !m.n && m.total).map(async (m) => [m.id, (await nucleo.buscar(`rated:1 ${buscaDaMateria(m)}`, 1)).total] as const))
        .then((x) => (feitosDe = Object.fromEntries(x))));
      // novos rápido demais: a regra é de lib/conta.ts
      Promise.all([nucleo.buscar("introduced:7", 1), nucleo.buscar("rated:7 -introduced:7", 1)]).then(([a, b]) => {
        novosRapido = avisaNovosDemais({ novos7: a.total, antigos7: b.total, diasComEstudo: l.dias.filter((d) => d.revisoes > 0).length, atrasados: l.conta.atrasados, mediaPorDia: l.mediaPorDia })
          ? { novos: a.total, antigos: b.total } : null;
      }).catch(() => {});
      if (!l.conta.feito || !l.feitasHoje) erradosHoje = 0;
      else arranjo.push(nucleo.buscar("rated:1:1 -is:suspended", 1).then((x) => (erradosHoje = x.total)));
      if (sincroniza) arranjo.push(nucleo.historicoSync().then((h) => {
        ultimaSync = h.find((i) => i.resultado === "feita")?.quando_ms ?? null;
        falhou = h[0]?.resultado === "erro";
      }));
      if (comecarJa && r.cartoes > 0) { pronta = true; await tick(); document.querySelector<HTMLButtonElement>(".comecar")?.click(); }
      // uma leitura presa não segura a tela
      await Promise.race([Promise.allSettled(arranjo), new Promise((ok) => setTimeout(ok, 1000))]);
      pronta = true;
    } catch (e) {
      erro = String(e instanceof Error ? e.message : e);
    }
  }
  let tentando = $state(false);
  async function tentarDeNovo() {
    tentando = true;
    await carregar();
    tentando = false;
  }

  let erradosHoje = $state(g?.erradosHoje ?? 0);
  const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
  let nome = $state(lerObjetivo()?.nome ?? "");
  $effect(() => { if (conta) atualizarEmblema(conta.total); });

  // ---- as matérias de hoje, na ordem em que a sessão passa por elas
  const contem = (b: Baralho, id: number): boolean => b.id === id || b.filhos.some((f) => contem(f, id));
  /** a matéria da vez: no começo do dia, a primeira da lista; depois, a que ficou pela metade ou a seguinte */
  const ordem = $derived.by((): Materia[] => {
    const l = materias.lista, com = l.filter((m) => m.n > 0);
    if (conta?.plano || !hoje || !com.length) return [];
    const i = feitasHoje ? l.findIndex((m) => m.partes.some((p) => contem(p.baralho, hoje!.atual))) : -1;
    if (i < 0) return com;
    return [...l.slice(i), ...l.slice(0, i)].filter((m) => m.n > 0);
  });
  const daVez = $derived(ordem[0] ?? null);
  const parteDe = (m: Materia) => m.partes.find((p) => p.n > 0 && hoje && contem(p.baralho, hoje.atual)) ?? m.partes.find((p) => p.n > 0) ?? null;
  let feitosDe = $state<Record<string, number>>(g?.feitosDe ?? {});
  /** o que já acabou hoje continua à vista, com o monte batido */
  const feitas = $derived(conta?.plano ? [] : materias.lista.filter((m) => !m.n && feitosDe[m.id]).map((m) => ({ id: m.id, nome: m.nome, feitos: feitosDe[m.id] })));
  /** quantos traços cada monte desenha: com muitas matérias, a lista fica mais baixa */
  const tracos = $derived([8, 8, 6, 5][ordem.length + finais.length + feitas.length] ?? (ordem.length + finais.length + feitas.length > 6 ? 2 : 3));

  /** o cartão que abre a sessão: a primeira pergunta da fila de verdade */
  let primeiroCartao = $state.raw<Cartao | null>(g?.primeiroCartao ?? null);
  let assunto = $state(g?.assunto ?? "");
  /** quanto a janela passa de um notebook: o cartão cresce junto, e a letra dele também */
  const ENORME = new MediaQuery("(min-width: 137.5em)"), GRANDE = new MediaQuery("(min-width: 112.5em)");
  /** a tela larga, em que o cartão fica ao lado do dia e mostra a tecla que vira */
  const LARGA = new MediaQuery("(min-width: 60em)"), largo = $derived(LARGA.current);
  let vez = 0;
  async function verPrimeiro() {
    const minha = ++vez, m = daVez, p = m && parteDe(m);
    if (!m || !p || hoje?.conta.plano) { primeiroCartao = null; assunto = ""; return; }
    if (hoje!.atual !== p.id) await nucleo.escolherBaralho(p.id);
    const c = (await nucleo.fila()).cartao;
    if (minha !== vez) return;
    const nomeDe = (b: Baralho, id: number): string | null => { if (b.id === id) return b.nome.split("::").at(-1)!; for (const f of b.filhos) { const n = nomeDe(f, id); if (n) return n; } return null; };
    const n = c?.baralho ? nomeDe(p.baralho, c.baralho) : null;
    assunto = n && n !== m.nome ? n : "";
    // o mesmo cartão já desenhado não se desenha de novo
    if (!c || c.id !== primeiroCartao?.id || c.frente !== primeiroCartao.frente || c.css !== primeiroCartao.css) primeiroCartao = c;
  }
  /** quando hoje já acabou: quantos cartões voltam amanhã e a pergunta de um deles */
  let deAmanha = $state(g?.deAmanha ?? ""), voltamAmanha = $state<number | null>(g?.voltamAmanha ?? null);
  let amanha: Promise<void> | null = null;
  const verAmanha = () => (amanha ??= (async () => {
    const busca = "prop:due=1 -is:suspended";
    const [n, r] = await Promise.all([nucleo.buscar(busca, 1), navegador.buscarPagina(busca, 0, 6, { coluna: "vencimento" })]);
    voltamAmanha = n.por === "cartao" ? n.total : null;
    deAmanha = r.itens.map((i) => textoDaPergunta(i.pergunta)).find((t) => t.length > 3) ?? "";
  })());
  $effect(() => { if (conta?.feito && voltamAmanha === null) verAmanha().catch(() => {}); });
  const contar = (n: number, s1: string, sn: string) => `${numero.format(n)} ${n === 1 ? s1 : sn}`;
  type Dia = { titulo: string; sub: string; botao?: string; meta: number; tempo?: { meta: number; antes: number } };
  /** o cartão do dia: o que ele diz e o que o botão faz */
  const dia = $derived.by((): Dia | null => {
    if (!conta || !hoje) return null;
    // Plano por tempo: a cota é o tempo estudado hoje, contado enquanto se estuda; o baralho do
    // plano leva cartões de sobra para o tempo (1,5 vez o que cabe no seu ritmo), e a sessão fecha
    // pelo relógio.
    if (conta.plano?.modo === "tempo" && conta.plano.falta) {
      const { faltaMs, falta } = conta.plano, meta = hoje.plano!.minutos * 60_000, antes = meta - faltaMs;
      const m = Math.max(1, Math.ceil(faltaMs / 60_000)), lote = Math.min(hoje.resumo.vencidos, Math.max(10, Math.ceil(falta * 1.5)));
      return antes < 60_000
        ? { titulo: `${contar(hoje.plano!.minutos, "minuto", "minutos")} para hoje`, sub: "O tempo conta enquanto você estuda.", botao: "Estudar", meta: lote, tempo: { meta, antes } }
        : { titulo: m === 1 ? "Falta 1 minuto" : `Faltam ${m} minutos`, sub: `Você já estudou ${contar(Math.floor(antes / 60_000), "minuto", "minutos")} hoje.`, botao: "Continuar", meta: lote, tempo: { meta, antes } };
    }
    if (conta.total) return {
      titulo: !feitasHoje ? `${contar(conta.total, "cartão", "cartões")} para hoje` : conta.total === 1 ? "Falta 1 cartão" : `Faltam ${numero.format(conta.total)} cartões`,
      sub: `Cerca de ${conta.minutos} min.`,
      botao: feitasHoje ? "Continuar" : "Começar",
      meta: conta.plano && conta.rever ? conta.rever : daVez?.n ?? conta.total,
    };
    // os cartões de hoje acabaram e a revisão final de uma prova ainda pede a parte dela
    if (finais.length && !conta.plano) return { titulo: `${contar(finais.reduce((s, f) => s + f.resta, 0), "cartão", "cartões")} da revisão final`, sub: `${finais[0].materia.nome}: prova ${emDias(finais[0].quando.dias)}.`, botao: "Rever", meta: 0 };
    // o que está aprendendo ainda volta: o dia não acabou
    if (conta.maisTarde) return { titulo: "Feito por agora", sub: `${contar(conta.maisTarde, "cartão volta", "cartões voltam")} ainda hoje.`, meta: 0 };
    // com plano, o resto dos atrasados está à mão para quem quer seguir
    if (conta.plano && hoje.resumo.vencidos) return { titulo: "Feito por hoje", sub: `${contar(feitasHoje, "resposta", "respostas")} hoje.`, botao: "Estudar mais um pouco", meta: Math.max(10, conta.plano.fatia) };
    if (feitasHoje) return { titulo: "Feito por hoje", sub: `${contar(feitasHoje, "resposta", "respostas")} hoje.`, meta: 0 };
    return null;
  });

  // ---- o que o limite do dia segurou
  let liberando = $state(false);
  async function liberarHoje(oque: "novos" | "revisoes") {
    if (liberando || !hoje) return;
    liberando = true;
    avisoPlano = "";
    try {
      let soltos = 0, passos = 0;
      for (const b of hoje.baralhos) {
        if (!(oque === "novos" ? b.novos_segurados : b.revisoes_seguradas)) continue;
        soltos += (await nucleo.liberarHoje(b.id, oque)).soltos;
        passos++;
      }
      hoje = await quantoHoje();
      if (soltos) avisar(`Mais ${contar(soltos, "cartão", "cartões")} para hoje.`, true, passos);
    } catch (e) {
      avisoPlano = `Não deu para liberar: ${e instanceof Error ? e.message : e}`;
    } finally {
      liberando = false;
    }
  }

  // ---- o plano de atrasados, só por escolha
  async function escolherPlano(p: PlanoDeAtrasados) {
    ritmoAberto = false;
    avisoPlano = "";
    try {
      await gravarPlanoDeAtrasados({ ...p, inicio_dia: resumo!.dia_do_anki });
      if (p.modo === "tudo") await desfazerPlanoSozinho();
      hoje = await quantoHoje();
    } catch (e) {
      avisoPlano = `O plano não foi salvo: ${e instanceof Error ? e.message : e}`;
    }
  }
  const quando = (dias: number) => new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(dataDoDia(dias - 1));

  let ritmoAberto = $state(false);

  let comecando = $state(false);
  async function estudarBaralho(b: { id: number; nome: string }, meta: number) {
    if (comecando) return;
    comecando = true;
    avisoPlano = "";
    try {
      await nucleo.escolherBaralho(b.id);
      onestudar(meta, b.nome, "baralho");
    } catch (e) {
      avisoPlano = `O baralho não abriu: ${e instanceof Error ? e.message : e}`;
    } finally {
      comecando = false;
    }
  }

  /** a matéria inteira: o baralho da vez, e os outros dela em seguida, sem pausa */
  async function estudarMateria(m: Materia, virado = false) {
    const p = parteDe(m);
    if (!p || comecando) return;
    comecando = true;
    avisoPlano = "";
    try {
      await nucleo.escolherBaralho(p.id);
      onestudar(m.n, m.nome, "baralho", 0, undefined, { materia: m.id, parte: p.id, virado });
    } catch (e) {
      avisoPlano = `${m.nome} não abriu: ${e instanceof Error ? e.message : e}`;
    } finally {
      comecando = false;
    }
  }

  // sem plano, a sessão é a de um baralho, com tudo o que ele tem para hoje; com o plano, um baralho
  // filtrado com a cota que falta (escopo 17.2)
  async function comecar(meta: number, tempo?: { meta: number; antes: number }) {
    if (comecando || !conta) return;
    if (!conta.plano || (!tempo && conta.total && !conta.rever)) {
      if (daVez) await estudarMateria(daVez); else if (finais.length) reverFinal(finais[0]);
      return;
    }
    comecando = true;
    avisoPlano = "";
    try {
      const r = await nucleo.planoAplicar(meta);
      if (r.encerrado) {
        comecando = false;
        if (daVez) return await estudarMateria(daVez);
        avisoPlano = "Nada vencido agora. As próximas revisões aparecem amanhã.";
        return;
      }
      if (r.em_outros_filtrados) {
        avisoPlano = `${r.em_outros_filtrados} cartões vencidos estão noutros baralhos filtrados e ficaram fora do plano.`;
      }
      onestudar(Math.min(meta, r.cartoes ?? meta), "Revisões de hoje", "plano", feitasHoje, tempo);
    } catch (e) {
      avisoPlano = `A sessão não abriu: ${e instanceof Error ? e.message : e}`;
    } finally {
      comecando = false;
    }
  }

  // a tela se guarda inteira para a volta, que confere se a conta ainda vale
  onDestroy(() => {
    antes = () => ({ mudancas: hoje?.mudancas, pronta, praticaLida, saude, habito: $state.snapshot(habito), finais, novosRapido, recomendada, licao, destaquesHoje, diasEst, proximos, feitosDe, primeiroCartao, assunto, deAmanha, ultimaSync, falhou, erradosHoje, voltamAmanha });
  });

  // Enter começa; Espaço começa já com a resposta, porque a pergunta está à vista. O foco no título (onde
  // ele fica ao chegar na tela) também conta como nenhum botão em foco
  function tecla(e: KeyboardEvent) {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || (document.activeElement !== document.body && document.activeElement?.tagName !== "H1")) return;
    if (e.key === "Enter") { e.preventDefault(); (document.querySelector(".comecar") as HTMLButtonElement | null)?.click(); }
    else if (e.key === " " && daVez && primeiroCartao && !ritmoAberto) { e.preventDefault(); void estudarMateria(daVez, true); }
  }
</script>

<svelte:window onkeydown={tecla} />

{#snippet ritmo()}
  <div class="ritmo">
    <div class="semana-linha">
      <ul class="semana" aria-label="Sua semana">
        {#each semana as d (d.dia)}
          <li class:e-hoje={d.hoje} class:parada={d.estado === "parado" || d.estado === "espera"} class:descanso={d.estado === "descanso"}>
            <span class="peca" class:cheia={d.estado === "estudado"} class:guardada={d.estado === "folga" || d.estado === "volta"}></span><span class="qual">{d.nome}</span><span class="so-leitor">{rotuloDia[d.estado]}</span>
          </li>
        {/each}
      </ul>
      {#if mostrarSeq && seq && seq.dias > 0}
        <p class="seguidos"><b><Chama acesa={seq.hojeFeito} />{seq.dias.toLocaleString("pt-BR")}<span class="so-leitor"> {seq.dias === 1 ? "dia" : "dias"}{seq.hojeFeito ? "" : ", hoje ainda sem estudo"}</span></b><span>{seq.dias === 1 ? "seguido" : "seguidos"}</span></p>
      {/if}
    </div>
    <!-- o que pede algo hoje (a sequência à espera) ou a meta da semana, que as peças não dizem -->
    <p class="semana-diz">{#if esperaTexto || daVolta}{esperaTexto || daVolta}{:else if diasSemana >= metaSemana}Meta da semana feita.{:else}Meta da semana: <b>{diasSemana} de {metaSemana} dias</b>.{/if}</p>
  </div>
{/snippet}

{#if erro}
  <div class="inteira" role="alert">
    <h1 tabindex="-1">Não deu para abrir os seus cartões.</h1>
    <p>Pode ser algo passageiro. Tente de novo; se continuar, dá para voltar a um backup.</p>
    <details class="detalhe">
      <summary>Detalhe técnico</summary>
      <p>{erro}</p>
    </details>
    <div class="pe">
      <button class="grande" onclick={tentarDeNovo} disabled={tentando}>{tentando ? "Tentando…" : "Tentar de novo"}</button>
      {#if onbackups}<button class="quieto" onclick={onbackups}>Restaurar um backup</button>{:else}<button class="quieto" onclick={ondados}>Abrir Ajustes</button>{/if}
    </div>
  </div>
{:else if resumo && resumo.cartoes === 0 && lingua.escolhida && !pronta}
  <!-- ainda não se sabe qual é a lição: nada que depois troque de lugar -->
{:else if resumo && resumo.cartoes === 0 && lingua.escolhida && (licao || !praticaLida) && onpraticar}
  <!-- só a língua, sem cartões: a sessão de hoje é a lição -->
  <div class="inteira">
    {#if diasSemana}{@render ritmo()}{/if}
    <div class="em-branco da-licao">
      <h1 tabindex="-1">{licao?.capacidade.titulo ?? "Sua lição"}</h1>
      <p>{comeco}{licao?.passo ? `Você parou no ${licao.passo} de ${licao.total}` : licao && licao.vez > 1 ? "Agora com outra conversa" : `Cerca de ${licao?.minutos ?? 5} min`}</p>
    </div>
    <div class="pe">
      <button class="grande comecar" onclick={() => onpraticar("pronta")}>{licao?.passo ? "Continuar a lição" : licao?.hoje ? "Fazer mais uma lição" : "Começar a lição"} <kbd>Enter</kbd></button>
      {#if onler}<button class="quieto" onclick={onler}>Ler um texto</button>{/if}
      {#if onnovo}<button class="quieto" onclick={onnovo}>Criar cartão</button>{/if}
      <button class="quieto" onclick={ondados}>Importar ou sincronizar</button>
    </div>
  </div>
{:else if resumo && resumo.cartoes === 0}
  <div class="inteira">
    <!-- um cartão vazado: falta escrever -->
    <div class="em-branco">
      <h1 tabindex="-1">O primeiro cartão é seu</h1>
      <p>Escreva uma coisa que você quer lembrar, ou traga os cartões que já tem.</p>
    </div>
    <div class="pe">
      {#if onnovo}<button class="grande" onclick={onnovo}>Criar cartão</button>{/if}
      <button class="quieto" onclick={ondados}>Importar ou sincronizar</button>
      <button class="quieto" onclick={criarExemplos} disabled={criandoExemplos}>{criandoExemplos ? "Criando…" : "Ver com 6 cartões de exemplo"}</button>
      {#if onler}<button class="quieto" onclick={onler}>{lingua.escolhida ? `Ler um texto em ${lingua.nome}` : "Estudar uma língua"}</button>{/if}
    </div>
  </div>
{:else if resumo && pronta}
  {#snippet recados()}
    {#if (resumo.dias_sem_estudar ?? 0) >= 3 && feitasHoje === 0}
      <p class="recado">Bom te ver de volta{nome ? `, ${nome}` : ""}.{#if conta && conta.total > habito.meta}{" "}Se hoje estiver corrido, {habito.meta} {habito.meta === 1 ? "cartão já vale a pena" : "cartões já valem a pena"}.{/if}</p>
    {:else if eHoje.length}
      <p class="recado">Hoje é a prova: {eHoje.map((m) => m.nome).join(" e ")}. Boa prova.</p>
    {:else if habito.porque}
      <p class="recado">{habito.porque}</p>
    {/if}
    {#if avisoPlano}<p class="recado" role="status">{avisoPlano}</p>{/if}
    {#if !largo && (esperaTexto || daVolta)}<p class="recado">{esperaTexto || daVolta}</p>{/if}
  {/snippet}
  <div class="hoje" class:com-cartoes={!!daVez || !!conta?.plano || !!finais.length} class:livre={!dia?.botao}>
    <div class="agora" class:muitas={ordem.length > 3}>
      <div class="dia">
        <!-- só o que pede atenção: sem internet é uso normal, e "sincronizado" fica em Ajustes -->
        {#if sincroniza && !online}
          <p class="faixa">Sem internet. Pode estudar; sincroniza depois.</p>
        {:else if sincroniza && falhou}
          <p class="faixa">A última sincronização não terminou. <button class="elo" onclick={ondados}>Ver</button></p>
        {:else if sincroniza && ultimaSync === null}
          <p class="faixa">Ainda não sincronizou neste aparelho. <button class="elo" onclick={ondados}>Ver</button></p>
        {/if}
        <h1 tabindex="-1">{dia?.titulo ?? "Tudo em dia"}</h1>
        <p class="sub">{#if dia}{dia.sub}{:else if voltamAmanha === 0}Amanhã também está livre.{:else if voltamAmanha}Amanhã {voltamAmanha === 1 ? "volta" : "voltam"} {contar(voltamAmanha, "cartão", "cartões")}.{/if}
          {#if dia && !dia.botao && voltamAmanha && conta?.feito && !deAmanha}Amanhã {voltamAmanha === 1 ? "volta" : "voltam"} {contar(voltamAmanha, "cartão", "cartões")}.{/if}
          {#if conta?.oferecePlano}{numero.format(conta.atrasados)} estão atrasados. <button class="elo" onclick={() => (ritmoAberto = true)}>Fazer aos poucos</button>{/if}</p>
        {#if largo}{@render recados()}{/if}
      </div>

      <!-- a semana e, na mesma linha, os dias seguidos. Com a sequência em zero, nada aparece (a quebra
           não se destaca); o recorde, as folgas e o total ficam em Progresso. No celular, só as peças -->
      {@render ritmo()}

      <!-- no celular, o que a tela tem a dizer vem depois da linha do tempo e da semana -->
      {#if !largo}<div class="recados">{@render recados()}</div>{/if}

      <!-- a mesa: o cartão que abre a sessão, torto porque está para sair do monte -->
      {#if dia?.botao}
        <div class="mesa">
          <div class="torto cartao-que-voa">
            {#if primeiroCartao}<PalcoCartao cartao={primeiroCartao} revelado={false} cheio soFrente teto={largo ? (ENORME.current ? 76 : GRANDE.current ? 62 : 54) : 38} rodape={largo ? 52 : 26} pe={assunto} />
            {:else}<div class="liso"><p>{conta?.plano ? "Os atrasados, um pouco por dia" : !daVez && finais.length ? "Tudo mais uma vez, sem mudar datas" : ""}</p></div>{/if}
          </div>
          <button class="tocar" tabindex="-1" aria-hidden="true" disabled={comecando} onclick={() => comecar(dia!.meta, dia!.tempo)}></button>
          {#if primeiroCartao && !conta?.plano}<p class="vira-ja" aria-hidden="true">Mostrar resposta <kbd>Espaço</kbd></p>{/if}
        </div>
      {:else if deAmanha}
        <div class="amanha"><p>{(voltamAmanha ?? 0) > 1 ? `Amanhã voltam ${numero.format(voltamAmanha!)}. Um deles:` : "Volta amanhã"}</p><div class="vazado">{deAmanha}</div></div>
      {/if}

      {#if ordem.length || feitas.length || finais.length}
        <ul class="montes" aria-label="Matérias de hoje">
          {#each ordem as m, i (m.id)}
            <li><button class="linha" class:junto={!i && !!dia?.botao} data-materia={m.id} disabled={comecando} onclick={() => estudarMateria(m)}>
              <Monte n={m.n} max={tracos} semente={i + 1} />
              <span class="txt"><b>{m.nome}</b>{#if ordem.length > 1 || feitas.length || quandoProva(m)}<span>{#if quandoProva(m)}<em>{contar(m.n, "cartão", "cartões")}, </em>{quandoProva(m)}{:else}{contar(m.n, "cartão", "cartões")}<i>, {minutosDe(m.n, resumo.media_ms_resposta)} min</i>{/if}</span><Icone nome="seta" tamanho={16} />{/if}</span>
            </button></li>
          {/each}
          {#each finais as f, i (f.baralho)}
            <li><button class="linha" class:junto={!i && !ordem.length} data-final={f.baralho} disabled={comecando} onclick={() => reverFinal(f)}>
              <Monte n={f.resta} max={tracos} semente={i + 40} />
              <span class="txt"><b>{f.materia.nome}</b><span>{numero.format(f.resta)} da revisão final</span><Icone nome="seta" tamanho={16} /></span>
            </button></li>
          {/each}
          {#each feitas as m, i (m.id)}
            <li><div class="linha feita">
              <Monte n={m.feitos} max={tracos} semente={i + 20} feito />
              <span class="txt"><b>{m.nome}</b><span>{contar(m.feitos, "feito", "feitos")}</span></span>
            </div></li>
          {/each}
        </ul>
      {/if}

      {#if dia?.botao}
        <div class="ir"><button class="comecar" disabled={comecando} aria-busy={comecando} onclick={() => comecar(dia!.meta, dia!.tempo)}><span>{comecando ? "Abrindo…" : dia.botao}</span> <kbd>Enter</kbd></button></div>
      {/if}
    </div>

    <div class="depois">
      <div class="coluna-1">
        {#if conta?.novosSegurados}
          <div class="atraso"><span>{conta.novosSegurados === 1 ? "Mais 1 novo espera" : `Mais ${numero.format(conta.novosSegurados)} novos esperam`}</span><button class="elo" disabled={liberando} onclick={() => liberarHoje("novos")}>Liberar hoje</button></div>
        {/if}
        {#if conta?.revisoesSeguradas}
          <div class="atraso"><span>{conta.revisoesSeguradas === 1 ? "Mais 1 para rever espera" : `Mais ${numero.format(conta.revisoesSeguradas)} para rever esperam`}</span><button class="elo" disabled={liberando} onclick={() => liberarHoje("revisoes")}>Liberar hoje</button></div>
        {/if}
        {#if conta?.plano}
          <div class="atraso"><span>{#if conta.plano.diasRestantes}Sem atrasados por volta de <b>{quando(conta.plano.diasRestantes)}</b>{:else}Neste ritmo os atrasados não diminuem{/if}</span><button class="elo" onclick={() => (ritmoAberto = true)}>Ajustar</button></div>
        {/if}
        <h2>Depois dos cartões</h2>
        <ul class="linhas">
          {#if erradosHoje && onbuscar}
            <li><button onclick={() => onbuscar("rated:1:1 -is:suspended")}><span>{erradosHoje === 1 ? "Repassar o que você errou hoje" : `Repassar os ${erradosHoje} que você errou hoje`}</span><Icone nome="seta" tamanho={18} /></button></li>
          {/if}
          {#if licao && onpraticar}
            <li><button onclick={() => onpraticar("pronta")}><span>{licao.capacidade.titulo}<em>{licao.passo ? `Lição de ${lingua.nome}. Você parou no ${licao.passo} de ${licao.total}` : licao.hoje ? `${comeco}Fazer mais uma` : `Lição de ${lingua.nome}: ouvir, montar e falar`}</em></span><small>uns {licao.minutos ?? 5} min</small></button></li>
          {:else if recomendada && onpraticar}
            <li><button onclick={() => onpraticar(recomendada!.ex)}><span>{recomendada.titulo}<em>{recomendada.motivo}</em></span><small>{recomendada.min} min</small></button></li>
          {:else if !praticaLida && lingua.escolhida && onpraticar}
            <li class="vaga" aria-hidden="true"></li>
          {/if}
          {#if destaquesHoje && onpraticar}
            <li><button onclick={() => onpraticar("destaques")}><span>{destaquesHoje} {destaquesHoje === 1 ? "destaque volta" : "destaques voltam"} hoje</span><Icone nome="seta" tamanho={18} /></button></li>
          {/if}
          {#if onouvir}<li><button onclick={onouvir}><span>Ouvir as revisões em voz alta</span><Icone nome="seta" tamanho={18} /></button></li>{/if}
          {#if onler}<li><button onclick={onler}><span>{lingua.escolhida ? `Ler um texto em ${lingua.nome}` : "Estudar uma língua"}</span><Icone nome="seta" tamanho={18} /></button></li>{/if}
        </ul>
        <!-- lê a história toda e pode chegar depois da tela: no fim da coluna, não empurra nada -->
        {#if novosRapido}
          <aside class="conselho"><strong>Muitos cartões novos nesta semana</strong>
            Você começou {numero.format(novosRapido.novos)} novos em 7 dias. Se o tempo for curto, diminua os novos por dia.</aside>
        {:else if saude?.aviso}
          <aside class="conselho"><strong>O “Difícil” parece fazer o papel do “De novo”</strong>
            Depois de um “Difícil”, a revisão seguinte passou em {pct(saude.passou_depois_dificil)}; depois de um “Bom”, em {pct(saude.passou_depois_bom)}. Se não lembrou, use “De novo”.</aside>
        {/if}
        {#if !sincroniza}
          <p class="so-aqui">Os cartões estão só neste aparelho. <button class="elo" onclick={ondados}>Ligar a sincronização</button></p>
        {/if}
      </div>
      {#if proximos.length}
        <div class="so-largo">
          <h2>Próximos sete dias</h2>
          <Carga dias={proximos} />
        </div>
      {/if}
    </div>
  </div>
  {#if ritmoAberto && hoje}
    <Plano {hoje} onescolher={escolherPlano} onfechar={() => (ritmoAberto = false)} />
  {/if}
{:else}
  <div class="carregando" aria-busy="true"><span class="so-leitor">Abrindo a coleção</span></div>
{/if}

<style>
  .hoje { --lado: 20px; max-width: var(--coluna); margin: 0 auto; padding: 0 var(--lado) 28px; }
  /* a primeira tela inteira: o cartão ocupa o que sobra entre o título e as matérias */
  .agora { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(168px, 1fr) auto auto; }
  .com-cartoes .agora { min-height: calc(100dvh - 124px - env(safe-area-inset-top) - env(safe-area-inset-bottom)); }
  .dia { grid-area: 1 / 1; padding-top: 14px; }
  h1 { margin: 0; font-size: clamp(min(2.375rem, 11.88vw), 11.4vw, 2.875rem); line-height: 1; font-weight: 740; font-stretch: 112%; letter-spacing: -0.025em; text-wrap: balance; overflow-wrap: break-word; }
  .sub { margin: 10px 0 0; font-size: 1rem; line-height: 1.35; color: var(--grafite); text-wrap: pretty; }
  .recado { margin: 8px 0 0; font-size: 1rem; line-height: 1.35; color: var(--grafite); text-wrap: pretty; }
  .faixa { max-width: none; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 48px; margin: 0 0 14px; padding: 2px 14px; border: 1.5px solid var(--campo); border-radius: 12px; font-size: 0.9375rem; line-height: 1.35; }
  .elo { min-height: 44px; margin-block: -12px; padding: 0; border: 0; background: none; color: var(--tinta); font: inherit; font-weight: 680; white-space: nowrap; cursor: pointer; text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 5px; }

  .mesa { grid-area: 2 / 1; position: relative; display: grid; margin: 22px 0 0; min-height: 168px; z-index: 2; }
  .torto { grid-area: 1 / 1; min-width: 0; min-height: 0; transform: rotate(-2.2deg); transition: transform 220ms cubic-bezier(0.2, 0, 0, 1); }
  .liso { position: relative; height: 100%; overflow: hidden; border-radius: 16px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); }
  .liso::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 19px) 0, 100% 0, 100% 100%, calc(100% - 9px) 100%); }
  .liso p { margin: 0; padding: 26px 48px 0 24px; font-size: min(2rem, 10vw); line-height: 1.1; font-weight: 620; letter-spacing: -0.018em; text-wrap: balance; }
  .tocar { position: absolute; inset: 0; z-index: 3; border: 0; border-radius: 16px; background: none; cursor: pointer; }
  .mesa:has(.tocar:active) .torto { transform: rotate(-1deg); transition-duration: 90ms; }
  .vira-ja { display: none; }

  .montes { grid-area: 3 / 1; list-style: none; margin: 0; padding: 0; }
  .linha { --fio: var(--campo); width: 100%; min-height: 44px; margin-top: 12px; padding: 0; display: flex; flex-direction: column; border: 0; background: none; color: var(--tinta); font-size: 0.9375rem; text-align: left; }
  .junto { margin-top: -2px; }
  button.linha { cursor: pointer; }
  .linha :global(.monte) { padding: 0 9px; }
  button.linha:active :global(.monte) { --fio: var(--grafite); }
  @media (hover: hover) { button.linha:hover :global(.monte) { --fio: var(--linha-forte); } }
  .txt { display: flex; align-items: center; gap: 4px; min-height: 38px; }
  .txt b { min-width: 0; margin-right: auto; padding-right: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 1.0625rem; font-weight: 680; }
  .txt > span { flex: none; color: var(--grafite); }
  .txt > span i, .txt > span em { font-style: normal; }
  /* no celular, o monte já diz quantos são: com prova marcada, a linha fica para o nome e o dia dela */
  @media (max-width: 44.99em) { .txt > span em { display: none; } }
  .txt :global(.icone) { flex: none; color: var(--grafite); }
  .muitas .linha { margin-top: 6px; }

  /* preso acima da barra enquanto houver o que rolar; o fundo liso cobre o que passa por baixo */
  .ir { grid-area: 4 / 1; position: sticky; bottom: calc(60px + env(safe-area-inset-bottom)); z-index: 4; margin: 2px calc(var(--lado) * -1) 0; padding: 8px var(--lado) 10px; background: var(--papel); }
  .comecar { width: 100%; min-height: 56px; display: flex; align-items: center; justify-content: center; gap: 12px; padding: 0 20px; border: 0; border-radius: 13px; background: var(--marca); color: var(--marca-tinta); font-size: 1.125rem; font-weight: 720; cursor: pointer; transition: transform 90ms; }
  .comecar span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .comecar:active { transform: scale(0.98); }
  .comecar:disabled { cursor: progress; opacity: 0.8; }
  .comecar kbd { color: inherit; border-color: color-mix(in srgb, currentColor 40%, transparent); }
  @media (pointer: coarse), (max-width: 45em) { .comecar kbd { display: none; } }

  /* nada mais para hoje: um cartão vazado, com o que volta amanhã */
  .amanha { grid-area: 2 / 1; margin: 26px 0 10px; }
  .amanha p { margin: 0 0 10px; font-size: 0.9375rem; color: var(--grafite); }
  .vazado { position: relative; overflow: hidden; min-height: 112px; padding: 20px 46px 20px 22px; border: 1.75px solid var(--campo); border-radius: 16px; font-size: 1.5rem; line-height: 1.15; font-weight: 600; letter-spacing: -0.012em; text-wrap: balance; overflow-wrap: anywhere; transform: rotate(-1.2deg); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; }
  .vazado::after { content: ""; position: absolute; top: -4px; bottom: -4px; right: 14px; width: 1.75px; background: var(--campo); transform: rotate(-3.4deg); }

  /* a semana: no celular, sete peças ao lado do tempo; os nomes ficam para o leitor de tela e o computador */
  .ritmo { grid-area: 1 / 1; justify-self: end; align-self: end; }
  .semana-linha { display: flex; align-items: center; gap: 10px; }
  .semana { display: flex; gap: 4px; margin: 0; padding: 0; list-style: none; }
  .semana li { display: grid; place-items: center; min-height: 22px; font-size: 0.8125rem; color: var(--grafite); }
  .semana .peca { width: 11px; height: 15px; border-radius: 2.5px; border: 1.5px solid var(--campo); }
  .semana .cheia { background: var(--peca); border-color: var(--peca); }
  .semana .e-hoje { color: var(--tinta); font-weight: 700; }
  /* o contorno claro quer dizer "falta hoje": feito, hoje fica só cheio */
  .semana .e-hoje .peca:not(.cheia) { border-color: var(--marca); }
  .semana .parada .peca, .semana .descanso .peca { height: 3px; border: 0; border-radius: 1.5px; background: var(--campo); }
  .semana .descanso .peca { width: 6px; }
  .semana .guardada { background: linear-gradient(to top, var(--peca) 50%, transparent 50%); border-color: var(--peca); }
  .seguidos { margin: 0; line-height: 1; }
  .seguidos b { display: flex; align-items: center; gap: 2px; font-size: 1.125rem; line-height: 22px; font-weight: 720; font-stretch: 108%; letter-spacing: -0.01em; }
  .seguidos :global(.chama) { width: 0.95em; height: 0.95em; }
  @media (max-width: 59.99em) {
    .qual, .seguidos > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .semana-diz { display: none; }
  }
  /* o tempo e a semana dividem a mesma linha: o texto não passa por baixo das peças */
  .sub { padding-right: 180px; }
  .sub:has(.elo) { padding-right: 0; padding-bottom: 34px; }
  /* com a letra do aparelho bem maior, o tempo ocupa a linha toda e as peças descem para a de baixo */
  @media (max-width: 44.99em) { .dia { container-type: inline-size; } @container (max-width: 14rem) { .sub { padding-right: 0; padding-bottom: 34px; } } }

  .depois { margin-top: 26px; }
  .atraso { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 44px; margin-bottom: 18px; font-size: 0.9375rem; color: var(--grafite); }
  .atraso b { color: var(--tinta); font-weight: 650; white-space: nowrap; }
  h2 { margin: 0 0 4px; font-size: 1.1875rem; font-weight: 700; font-stretch: 104%; letter-spacing: -0.01em; }
  .linhas { list-style: none; margin: 0 0 26px; padding: 0; }
  .linhas button { width: 100%; min-height: 58px; padding: 10px 0; display: flex; align-items: center; gap: 14px; border: 0; border-bottom: 1px solid var(--linha); background: none; color: var(--tinta); font-size: 1rem; text-align: left; cursor: pointer; }
  .linhas button > span:first-child { flex: 1; min-width: 0; font-weight: 620; overflow-wrap: anywhere; }
  .linhas em { display: block; margin-top: 2px; font-style: normal; font-size: 0.875rem; font-weight: 500; color: var(--grafite); }
  .linhas small { font-size: 0.875rem; color: var(--grafite); text-align: right; }
  .linhas :global(.icone) { color: var(--grafite); }
  .linhas .vaga { height: calc(2.6rem + 23px); border-bottom: 1px solid var(--linha); }
  @media (hover: hover) { .linhas button:hover { background: var(--ritmo-suave); box-shadow: -8px 0 0 var(--ritmo-suave), 8px 0 0 var(--ritmo-suave); } }
  .conselho { margin: 0 0 28px; padding: 16px 18px; border: 1px solid var(--linha); border-radius: 14px; background: var(--superficie); font-size: 0.90625rem; line-height: 1.45; color: var(--grafite); }
  .conselho strong { display: block; margin-bottom: 4px; color: var(--tinta); font-size: 1rem; }
  .so-aqui { margin: 0; font-size: 0.90625rem; color: var(--grafite); }
  .so-largo { display: none; }

  /* uma tela com um assunto só: coleção vazia, falha */
  .inteira { max-width: var(--coluna); min-height: calc(100dvh - 160px); margin: 0 auto; padding: 14px 22px 24px; display: flex; flex-direction: column; justify-content: center; }
  .em-branco { flex: 1; max-height: 330px; position: relative; display: flex; flex-direction: column; justify-content: flex-end; padding: 28px 56px 30px 24px; border: 1.75px solid var(--campo); border-radius: 16px; overflow: hidden; }
  .em-branco::after { content: ""; position: absolute; top: -4px; bottom: -4px; right: 14px; width: 1.75px; background: var(--campo); transform: rotate(-1.4deg); }
  .em-branco + .pe { margin-top: 18px; }
  .da-licao { container-type: inline-size; border: 0; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); }
  .da-licao::after { inset: 0; width: auto; background: var(--dobra); transform: none; clip-path: polygon(calc(100% - 26px) 0, 100% 0, 100% 100%, calc(100% - 13px) 100%); }
  .inteira .em-branco.da-licao p { color: color-mix(in srgb, var(--frente-texto) 84%, var(--frente)); }
  .inteira .ritmo { align-self: flex-start; margin: 0 0 22px; }
  .inteira h1 { font-size: min(2.1875rem, 10.94vw); line-height: 1.05; }
  /* a palavra mais comprida de um título (Cumprimentar) cabe numa linha */
  .inteira .da-licao h1 { font-size: min(2.1875rem, 13cqi); }
  .inteira > p, .inteira .em-branco p, .inteira .detalhe p { margin: 14px 0 0; font-size: 1.0625rem; color: var(--grafite); text-wrap: pretty; }
  .pe { display: grid; gap: 4px; margin-top: 34px; }
  .grande { min-height: 56px; border: 0; border-radius: 13px; background: var(--marca); color: var(--marca-tinta); font-size: 1.125rem; font-weight: 730; cursor: pointer; }
  .quieto { min-height: 52px; border: 0; background: none; color: var(--tinta); font-size: 1rem; font-weight: 660; cursor: pointer; }
  .detalhe { margin-top: 16px; }
  .detalhe summary { cursor: pointer; color: var(--grafite); font-size: 0.875rem; }
  .detalhe p { font-size: 0.875rem; overflow-wrap: anywhere; }
  .carregando { height: 60vh; }
  /* feito, sem nenhuma pergunta para amanhã: os montes sobem para junto do título */
  .livre .agora:not(:has(.amanha)) { grid-template-rows: auto 0 auto; min-height: 0; }
  .livre .montes { margin-top: 18px; }

  @media (max-width: 22.4375em) {
    .hoje { --lado: 16px; }
    .sub { padding-right: 168px; }
    .txt > span i { display: none; }
  }

  /* computador: à esquerda, o dia, a semana e o botão, cada um na sua linha; à direita, o cartão, da altura dos três;
     embaixo, cada matéria com o nome sob o dia e o monte sob o cartão */
  @media (min-width: 60em) {
    .hoje { --lado: clamp(32px, 3.6vw, 56px); max-width: 1440px; margin: 0; padding: 40px var(--lado) 56px; }
    .agora { grid-template-columns: clamp(250px, 24.7vw, 400px) minmax(0, 1fr); grid-template-rows: auto minmax(26px, 1fr) auto auto auto; column-gap: clamp(32px, 3.6vw, 56px); }
    /* sobra um pedaço embaixo de propósito: o começo do que vem depois avisa que há mais */
    .com-cartoes .agora { min-height: min(calc(100dvh - 128px), 940px); }
    .dia { padding-top: 0; }
    h1 { font-size: clamp(2.625rem, 4.1vw, 3.875rem); }
    .sub, .sub:has(.elo) { margin-top: 16px; padding: 0; font-size: 1.0625rem; line-height: 1.5; }
    .mesa { grid-area: 1 / 2 / 5 / 3; min-height: 292px; margin: 8px 6px 0 10px; }
    .torto { transform: rotate(-1.4deg); }
    .vira-ja { position: absolute; right: 56px; bottom: 30px; z-index: 2; display: flex; align-items: center; gap: 10px; margin: 0; font-size: 0.9375rem; transform: rotate(-1.4deg); color: var(--frente-texto); font-weight: 600; pointer-events: none; }
    .vira-ja kbd { color: inherit; border-color: color-mix(in srgb, currentColor 40%, transparent); }
    .ir { grid-area: 4 / 1; position: static; margin: 0; padding: 0 0 22px; background: none; }
    .ritmo { grid-area: 3 / 1; justify-self: start; margin-bottom: 26px; }
    /* feito: sem o botão, a semana é o pé da coluna */
    .livre .agora, .livre .agora:not(:has(.amanha)) { grid-template-rows: auto minmax(40px, 1fr) auto auto auto; }
    .livre .ritmo { margin-bottom: 0; }
    .semana-linha { gap: 22px; }
    .semana { gap: 14px; }
    .semana li { grid-template-rows: 19px auto; gap: 7px; }
    .semana .peca { width: 14px; height: 19px; border-radius: 3px; }
    .seguidos { display: grid; justify-items: center; gap: 5px; }
    .seguidos b { font-size: 1.3125rem; line-height: 19px; }
    .seguidos > span { font-size: 0.8125rem; line-height: 1.2; color: var(--grafite); }
    .semana-diz { margin: 12px 0 0; font-size: 0.90625rem; color: var(--grafite); }
    .semana-diz b { color: var(--tinta); font-weight: 650; }
    .montes { grid-area: 5 / 1 / 6 / -1; display: grid; grid-template-columns: subgrid; }
    .montes li { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; }
    .linha { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; align-items: start; margin-top: 14px; border-radius: 8px; }
    .junto { margin-top: 0; }
    .linha :global(.monte) { --jog: 6px; grid-area: 1 / 2; padding: 0 20px; }
    .txt { grid-area: 1 / 1; min-height: 46px; flex-wrap: wrap; align-content: start; gap: 2px 12px; }
    .txt b { width: 100%; font-size: 1.1875rem; line-height: 1.25; }
    .txt :global(.icone) { display: none; }
    .junto .txt { padding-top: 10px; }
    .muitas .linha { margin-top: 8px; }
    .muitas .txt { min-height: 26px; flex-wrap: nowrap; }
    .muitas .txt b { width: auto; font-size: 1.0625rem; }
    .amanha { grid-area: 1 / 2 / 5 / 3; align-self: start; margin: 8px 0 0; }
    .vazado { min-height: 200px; padding: 32px 64px 32px 36px; font-size: 2.25rem; }
    .depois { display: grid; grid-template-columns: minmax(0, 620px) minmax(280px, 420px); gap: 0 clamp(40px, 6vw, 96px); margin-top: 40px; align-items: start; }
    .livre .agora { min-height: 0; }
    /* só a língua: o cartão da lição de um lado; a semana e o que fazer, do outro */
    .inteira:has(> .da-licao) { max-width: 1120px; min-height: calc(100dvh - 176px); padding: 24px clamp(32px, 3.6vw, 56px); display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1fr); align-content: center; gap: 0 clamp(40px, 5vw, 80px); }
    .inteira > .da-licao { grid-area: 1 / 2 / 3 / 3; container-type: inline-size; max-height: none; min-height: min(56dvh, 480px); padding: 40px 68px 44px 40px; }
    .inteira .da-licao h1 { font-size: min(3.75rem, 12.6cqi); }
    .inteira .em-branco.da-licao p { font-size: 1.125rem; }
    .inteira:has(> .da-licao) > .ritmo { grid-area: 1 / 1; align-self: end; margin: 0 0 28px; }
    .inteira > .da-licao + .pe { grid-area: 2 / 1; align-self: start; margin: 0; }
  }
  @media (min-width: 68.75em) { .so-largo { display: block; } .inteira:has(> .da-licao) { min-height: min(calc(100dvh - 64px), 860px); padding-block: 40px; } }
  /* monitor grande: tudo cresce na mesma proporção, e o bloco fica no meio do espaço */
  @media (min-width: 112em) {
    .hoje { max-width: 1840px; margin: 0 auto; padding-top: 56px; }
    .agora { grid-template-columns: clamp(400px, 23vw, 580px) minmax(0, 1fr); }
    .com-cartoes .agora { min-height: min(calc(100dvh - 160px), 1180px); }
    h1 { font-size: clamp(4rem, 3.9vw, 6rem); }
    .sub, .sub:has(.elo) { font-size: 1.25rem; }
    .txt b { font-size: 1.375rem; }
    .txt > span { font-size: 1.0625rem; }
    .linha { margin-top: 20px; }
    .comecar { min-height: 64px; font-size: 1.25rem; }
    .ritmo { margin-bottom: 32px; }
    .inteira:has(> .da-licao) { max-width: 1480px; min-height: calc(100dvh - 64px); }
    .inteira > .da-licao { min-height: 600px; padding: 56px 110px 60px 56px; }
    .inteira .da-licao h1 { font-size: min(5.5rem, 12.6cqi); }
    .inteira .em-branco.da-licao p { font-size: 1.375rem; }
    .depois { grid-template-columns: minmax(0, 760px) minmax(320px, 620px); }
  }
  /* janela baixa: o título cede para o cartão e as matérias */
  @media (max-height: 41.25em) and (min-width: 60em) { .hoje { padding-top: 22px; } h1 { font-size: 2.5rem; } .ritmo { margin-bottom: 14px; } }
</style>
