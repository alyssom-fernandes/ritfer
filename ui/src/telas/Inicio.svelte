<!-- Hoje: um cartão com tudo o que há para hoje (lib/conta.ts: novos no limite, aprendendo e para
     rever, no total e em cada baralho), o que o limite segurou, com como liberar, e, só para quem
     escolheu, a cota do plano de atrasados. Depois, a semana com a sequência pequena embaixo e o que vem
     depois das revisões. O ano de estudo, o recorde e o total ficam em Progresso; a árvore
     inteira, com a busca, em Baralhos. -->
<script lang="ts">
  import { lingua } from "../lib/lingua/atual.svelte";
  import { onMount, tick, untrack } from "svelte";
  import Plano from "../lib/Plano.svelte";
  import { avisaNovosDemais, minutosDe, type PlanoDeAtrasados } from "../lib/conta";
  import { desfazerPlanoSozinho, gravarPlanoDeAtrasados, quantoHoje, type Hoje } from "../lib/hoje";
  import { atualizarEmblema } from "../lib/emblema";
  import Icone from "../lib/Icone.svelte";
  import Chama from "../lib/Chama.svelte";
  import Carga from "../lib/Carga.svelte";
  import { nucleo, type Saude } from "../lib/nucleo";
  import { contaDoPlano, lerHabito, HABITO_PADRAO, type Habito } from "../lib/habito";
  import { recomendacaoAgora } from "../lib/pratica/catalogo";
  import { vencidos as destaquesVencidos } from "../lib/pratica/destaques";
  import { lerObjetivo } from "../lib/objetivo";
  import { temChaveIa } from "../lib/idioma/ia";
  import { descansoDe, lerDias, semanaDe, sequenciaDe, type Dias } from "../lib/dias";
  import { sequenciaQueAcabou } from "../lib/sequencia";
  import { atualizarLembrete } from "../lib/lembrete";

  let { onestudar, onbaralhos, ondados, onbackups, onouvir, onler, onpraticar, onnovo, onbuscar, mudou = 0, comecarJa = false, sincroniza = false, online = true }: {
    onestudar: (meta: number, baralho: string, origem: "plano" | "baralho", antes?: number, tempo?: { meta: number; antes: number }) => void;
    onbaralhos: () => void;
    ondados: () => void;
    /** abre Ajustes, Dados e backups (a saída quando a coleção não abre) */
    onbackups?: () => void;
    onouvir?: () => void;
    onler?: () => void;
    /** abre um exercício da prática (a continuação da sessão do dia) */
    onpraticar?: (ex: string) => void;
    onnovo?: () => void;
    /** abre os cartões de uma busca do Anki */
    onbuscar?: (busca: string) => void;
    /** cresce quando algo muda por fora (cartão criado, sincronização, desfazer): relê no lugar */
    mudou?: number;
    /** veio do "Estudar agora" de outra área: começa a sessão assim que o Hoje carrega */
    comecarJa?: boolean;
    /** a sincronização está ligada: o Hoje diz, numa linha, quando foi a última */
    sincroniza?: boolean;
    online?: boolean;
  } = $props();

  let hoje = $state<Hoje | null>(null);
  const resumo = $derived(hoje?.resumo ?? null);
  const conta = $derived(hoje?.conta ?? null);
  const feitasHoje = $derived(hoje?.feitasHoje ?? 0);
  let erro = $state("");
  let saude = $state<Saude | null>(null);
  let avisoPlano = $state("");
  // o hábito sem culpa: a meta mínima, o plano por data e o aviso de novos demais
  let habito = $state<Habito>({ ...HABITO_PADRAO });
  let contaData = $state<{ dias: number; novos: number; porDia: number } | null>(null);
  let novosRapido = $state<{ novos: number; antigos: number } | null>(null);
  /** Os cartões de exemplo, a pedido, na coleção vazia: o app explicado em cartões (etiqueta ritfer-ajuda). */
  const PRIMEIROS: [string, string][] = [
    ["Como funciona um cartão?", "Você lê a pergunta, tenta lembrar, mostra a resposta e diz como foi."],
    ["O que fazer quando não lembro a resposta?", "Aperte De novo: o cartão volta daqui a pouco, até ficar firme."],
    ["Quando um cartão volta?", "Perto do dia em que você o esqueceria. Quanto mais você acerta, mais longe fica a próxima revisão."],
    ["Como crio um cartão?", "No + do topo (Novo cartão): a pergunta na frente e a resposta no verso."],
    [`Como transformo palavras em ${lingua.nome} em cartões?`, `Em ${lingua.titulo}, abra um texto na aba Ler, toque na palavra e em Criar o cartão.`],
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
  let ultimaSync = $state<number | null | undefined>(undefined);
  let falhou = $state(false);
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
  let recomendada = $state<{ ex: string; titulo: string; min: number; motivo: string } | null>(null);
  let destaquesHoje = $state(0);
  // os dias de estudo pelo dia do Anki (cartões ou prática; lib/dias.ts) e a sequência
  let diasEst = $state<Dias | null>(null);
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
  let proximos = $state<{ nome: string; n: number }[]>([]);
  async function verProximos() {
    if (!matchMedia("(min-width: 68.75em)").matches) return;
    const nomes = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
    const lista: { nome: string; n: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const r = await nucleo.buscar(i ? `prop:due=${i} -is:suspended` : "is:due -is:suspended -is:buried", 1);
      if (r.por !== "cartao") return;
      const t = new Date(); t.setDate(t.getDate() + i);
      // hoje é o que se vai fazer (com plano, a cota), e não o atraso inteiro
      lista.push({ nome: i ? nomes.format(t).replace(".", "") : "hoje", n: i || !conta ? r.total : conta.rever + conta.aprendendo });
    }
    proximos = lista;
  }
  onMount(async () => {
    try {
      const [r, d] = await Promise.all([recomendacaoAgora(!temChaveIa()), destaquesVencidos()]);
      recomendada = r ? { ex: r.c.ex, titulo: r.c.titulo, min: r.c.min, motivo: r.motivo } : null;
      destaquesHoje = d.length;
    } catch { /* sem a prática neste aparelho: a seção fica como era */ }
  });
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
      if (!l.conta.plano && await desfazerPlanoSozinho().catch(() => false)) l = await quantoHoje();
      if (l.plano && !l.conta.plano) await gravarPlanoDeAtrasados({ ...l.plano, modo: "tudo" }).catch(() => {}); // acabaram os atrasados
      else if (l.plano && l.plano.inicio_dia === undefined) await gravarPlanoDeAtrasados({ ...l.plano, inicio_dia: l.resumo.dia_do_anki }).catch(() => {});
      void liberar.then(async (x) => { if (x?.liberados) hoje = await quantoHoje(); }).catch(() => {});
      hoje = l;
      const r = l.resumo;
      void verProximos().catch(() => {});
      nucleo.saude().then((x) => (saude = x)).catch(() => {});
      lerHabito().then(async (x) => { habito = x; contaData = await contaDoPlano(x).catch(() => null); }).catch(() => {});
      // os dias de estudo (cartões e prática) para a semana e a sequência; depois, o lembrete da
      // noite fica sabendo se hoje já teve estudo
      Promise.all([lerDias(r, { dia_do_anki: r.dia_do_anki, dias: l.dias }), lerHabito()]).then(([d, x]) => {
        diasEst = d;
        void atualizarLembrete({ dias: d, seq: sequenciaDe(d, x), habito: x });
      }).catch(() => {});
      // novos rápido demais: a regra é de lib/conta.ts
      Promise.all([nucleo.buscar("introduced:7", 1), nucleo.buscar("rated:7 -introduced:7", 1)]).then(([a, b]) => {
        novosRapido = avisaNovosDemais({ novos7: a.total, antigos7: b.total, diasComEstudo: l.dias.filter((d) => d.revisoes > 0).length, atrasados: l.conta.atrasados, mediaPorDia: l.mediaPorDia })
          ? { novos: a.total, antigos: b.total } : null;
      }).catch(() => {});
      erradosHoje = 0;
      if (l.conta.feito && l.feitasHoje) nucleo.buscar("rated:1:1 -is:suspended", 1).then((x) => (erradosHoje = x.total)).catch(() => {});
      if (sincroniza) nucleo.historicoSync().then((h) => {
        ultimaSync = h.find((i) => i.resultado === "feita")?.quando_ms ?? null;
        falhou = h[0]?.resultado === "erro";
      }).catch(() => {});
      if (comecarJa && r.cartoes > 0) { await tick(); document.querySelector<HTMLButtonElement>(".comecar")?.click(); }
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

  let erradosHoje = $state(0);
  const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
  let nome = $state(lerObjetivo()?.nome ?? "");
  $effect(() => { if (conta) atualizarEmblema(conta.total); });

  const folha = (b: { nome: string }) => b.nome.split("::").at(-1)!;
  /** o baralho por onde a sessão começa: o atual, se tem algo para hoje, ou o que tem mais */
  const primeiro = $derived(conta?.baralhos.find((b) => b.id === hoje!.atual) ?? conta?.baralhos[0] ?? null);
  const contar = (n: number, s1: string, sn: string) => `${numero.format(n)} ${n === 1 ? s1 : sn}`;
  const juntar = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l.at(-1)}` : l[0] ?? "");
  type Dia = { titulo: string; sub: string; onde?: string; botao?: string; meta: number; tempo?: { meta: number; antes: number } };
  /** o cartão do dia: o que ele diz e o que o botão faz */
  const dia = $derived.by((): Dia | null => {
    if (!conta || !hoje) return null;
    const partes = juntar([conta.rever && `${numero.format(conta.rever)} para rever`, conta.aprendendo && `${numero.format(conta.aprendendo)} aprendendo`,
      conta.novos && contar(conta.novos, "novo", "novos")].filter(Boolean) as string[]);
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
    if (conta.total) {
      const varios = !conta.plano && conta.baralhos.length > 1;
      const l = conta.baralhos, resto = l.length > 4 ? l.slice(3).reduce((s, b) => s + b.n, 0) : 0;
      return {
        titulo: !feitasHoje ? `${contar(conta.total, "cartão", "cartões")} para hoje` : conta.total === 1 ? "Falta 1 cartão" : `Faltam ${numero.format(conta.total)} cartões`,
        sub: `${partes}. Cerca de ${conta.minutos} min.`,
        onde: varios ? `${juntar([...l.slice(0, resto ? 3 : 4).map((b) => `${numero.format(b.n)} em ${folha(b)}`), ...(resto ? [`${numero.format(resto)} em outros ${l.length - 3}`] : [])])}.` : undefined,
        botao: varios ? `Começar por ${folha(primeiro!)}` : feitasHoje ? "Continuar" : "Estudar",
        meta: conta.plano && conta.rever ? conta.rever : primeiro?.n ?? conta.total,
      };
    }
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
      for (const b of hoje.baralhos) {
        if (oque === "novos" && b.novos_segurados) await nucleo.novosHoje(b.novos_segurados, b.id);
        else if (oque === "revisoes" && b.revisoes_seguradas) {
          const l = await nucleo.limiteHojeLer(b.id);
          await nucleo.limiteHoje(b.id, { revisoes: l.revisoes + b.revisoes_seguradas });
        }
      }
      hoje = await quantoHoje();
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
  const quando = (dias: number) => { const d = new Date(); d.setDate(d.getDate() + dias - 1); return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(d); };

  let voltamAmanha = $state<number | null>(null);
  $effect(() => {
    if (!conta?.feito || voltamAmanha !== null) return;
    nucleo.buscar("prop:due=1 -is:suspended", 1).then((r) => (voltamAmanha = r.por === "cartao" ? r.total : null)).catch(() => {});
  });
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

  // sem plano, a sessão é a de um baralho, com tudo o que ele tem para hoje; com o plano, um baralho
  // filtrado com a cota que falta (escopo 17.2)
  async function comecar(meta: number, tempo?: { meta: number; antes: number }) {
    if (comecando || !conta) return;
    if (!conta.plano || (!tempo && conta.total && !conta.rever)) {
      if (primeiro) await estudarBaralho(primeiro, primeiro.n);
      return;
    }
    comecando = true;
    avisoPlano = "";
    try {
      const r = await nucleo.planoAplicar(meta);
      if (r.encerrado) {
        comecando = false;
        if (primeiro) return await estudarBaralho(primeiro, primeiro.n);
        avisoPlano = "Nada vencido agora. As próximas revisões aparecem amanhã.";
        return;
      }
      if (r.em_outros_filtrados) {
        avisoPlano = `${r.em_outros_filtrados} cartões vencidos estão noutros baralhos filtrados e ficaram fora do plano.`;
      }
      onestudar(Math.min(meta, r.cartoes ?? meta), r.nome ?? "Recuperação", "plano", feitasHoje, tempo);
    } catch (e) {
      avisoPlano = `A sessão não abriu: ${e instanceof Error ? e.message : e}`;
    } finally {
      comecando = false;
    }
  }

  function tecla(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.repeat && document.activeElement === document.body) {
      e.preventDefault();
      (document.querySelector(".comecar") as HTMLButtonElement | null)?.click();
    }
  }
</script>

<svelte:window onkeydown={tecla} />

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
{:else if resumo}
  <div class="hoje">
    <div class="agora">
      <!-- só o que pede atenção: sem internet é uso normal, e "sincronizado" fica em Ajustes -->
      {#if sincroniza && !online}
        <p class="faixa">Sem internet. Pode estudar; sincroniza depois.</p>
      {:else if sincroniza && falhou}
        <p class="faixa">A última sincronização não terminou. <button class="elo" onclick={ondados}>Ver</button></p>
      {:else if sincroniza && ultimaSync === null}
        <p class="faixa">Ainda não sincronizou neste aparelho. <button class="elo" onclick={ondados}>Ver</button></p>
      {/if}
      {#if (resumo.dias_sem_estudar ?? 0) >= 3 && feitasHoje === 0}
        <p class="recado">Bom te ver de volta{nome ? `, ${nome}` : ""}.{#if conta && conta.total > habito.meta}{" "}Se hoje estiver corrido, {habito.meta} {habito.meta === 1 ? "cartão já vale a pena" : "cartões já valem a pena"}.{/if}</p>
      {:else if habito.porque}
        <p class="recado">{habito.porque}</p>
      {/if}

      {#if dia}
        <div class="heroi">
          <i class="monte" aria-hidden="true"></i><i class="monte perto" aria-hidden="true"></i>
          <div class="cartao">
            <h1 tabindex="-1">{dia.titulo}</h1>
            <p>{dia.sub}{#if dia.onde}<span class="onde">{dia.onde}</span>{/if}</p>
            {#if dia.botao}<button class="comecar" disabled={comecando} aria-busy={comecando} onclick={() => comecar(dia!.meta, dia!.tempo)}><span>{comecando ? "Abrindo…" : dia.botao}</span> <kbd>Enter</kbd></button>
            {:else if voltamAmanha && conta?.feito}<p class="amanha">Amanhã {voltamAmanha === 1 ? "volta" : "voltam"} {contar(voltamAmanha, "cartão", "cartões")}.</p>{/if}
          </div>
        </div>
      {:else}
        <div class="em-dia">
          <h1 tabindex="-1">Tudo em dia</h1>
          {#if voltamAmanha !== null}<p>{#if voltamAmanha}Amanhã {voltamAmanha === 1 ? "volta" : "voltam"} <b>{numero.format(voltamAmanha)} {voltamAmanha === 1 ? "cartão" : "cartões"}</b>.{:else}Amanhã também está livre.{/if}</p>{/if}
        </div>
      {/if}
      {#if avisoPlano}<p class="recado" role="status">{avisoPlano}</p>{/if}
      {#if conta?.novosSegurados}
        <div class="atraso"><span>{conta.novosSegurados === 1 ? "Mais 1 novo espera" : `Mais ${numero.format(conta.novosSegurados)} novos esperam`}</span><button class="elo" disabled={liberando} onclick={() => liberarHoje("novos")}>Liberar hoje</button></div>
      {/if}
      {#if conta?.revisoesSeguradas}
        <div class="atraso"><span>{conta.revisoesSeguradas === 1 ? "Mais 1 para rever espera" : `Mais ${numero.format(conta.revisoesSeguradas)} para rever esperam`}</span><button class="elo" disabled={liberando} onclick={() => liberarHoje("revisoes")}>Liberar hoje</button></div>
      {/if}
      {#if conta?.plano}
        <div class="atraso"><span>{#if conta.plano.diasRestantes}Sem atrasados por volta de <b>{quando(conta.plano.diasRestantes)}</b>{:else}Neste ritmo os atrasados não diminuem{/if}</span><button class="elo" onclick={() => (ritmoAberto = true)}>Ajustar</button></div>
      {:else if conta?.oferecePlano}
        <div class="atraso"><span>{numero.format(conta.atrasados)} atrasados: tudo hoje são cerca de {minutosDe(conta.atrasados, resumo.media_ms_resposta)} min</span><button class="elo" onclick={() => (ritmoAberto = true)}>Fazer aos poucos</button></div>
      {/if}

      <!-- a semana e, na mesma linha, os dias seguidos: um número com o rótulo na altura dos dias,
           sem frase. Com a sequência em zero, nada aparece (a quebra não se destaca); o recorde, as
           folgas e o total ficam em Progresso. -->
      <div class="semana-linha">
        <ul class="semana" aria-label="Sua semana">
          {#each semana as d (d.dia)}
            <li class:e-hoje={d.hoje} class:parada={d.estado === "parado" || d.estado === "espera"} class:descanso={d.estado === "descanso"}>
              <span class="peca" class:cheia={d.estado === "estudado"} class:guardada={d.estado === "folga" || d.estado === "volta"}></span>{d.nome}<span class="so-leitor">{rotuloDia[d.estado]}</span>
            </li>
          {/each}
        </ul>
        {#if mostrarSeq && seq && seq.dias > 0}
          <p class="seguidos"><b><Chama acesa={seq.hojeFeito} />{seq.dias.toLocaleString("pt-BR")}<span class="so-leitor"> {seq.dias === 1 ? "dia" : "dias"}{seq.hojeFeito ? "" : ", hoje ainda sem estudo"}</span></b><span>{seq.dias === 1 ? "seguido" : "seguidos"}</span></p>
        {/if}
      </div>
      <!-- embaixo da semana, uma linha curta: o que pede algo hoje (a sequência à espera) ou a meta
           da semana, que as peças não dizem. A data do plano, quando há, vem numa linha própria. -->
      <p class="semana-diz">{#if esperaTexto || daVolta}{esperaTexto || daVolta}{:else if diasSemana >= metaSemana}Meta da semana feita.{:else}Meta da semana: <b>{diasSemana} de {metaSemana} dias</b>.{/if}</p>
      {#if contaData && habito.data}
        <p class="semana-diz data">{habito.data.oque || "A data"} {contaData.dias === 0 ? "é hoje" : `em ${contaData.dias} ${contaData.dias === 1 ? "dia" : "dias"}`}{contaData.novos ? `: ${contaData.porDia} novos por dia` : ""}.</p>
      {/if}
    </div>

    <div class="depois">
      {#if novosRapido}
        <aside class="conselho"><strong>Muitos cartões novos nesta semana</strong>
          Você começou {numero.format(novosRapido.novos)} novos em 7 dias. Se o tempo for curto, diminua os novos por dia.</aside>
      {:else if saude?.aviso}
        <aside class="conselho"><strong>O “Difícil” parece fazer o papel do “De novo”</strong>
          Depois de um “Difícil”, a revisão seguinte passou em {pct(saude.passou_depois_dificil)}; depois de um “Bom”, em {pct(saude.passou_depois_bom)}. Se não lembrou, use “De novo”.</aside>
      {/if}
      <h2>Depois dos cartões</h2>
      <ul class="linhas">
        {#if erradosHoje && onbuscar}
          <li><button onclick={() => onbuscar("rated:1:1 -is:suspended")}><span>{erradosHoje === 1 ? "Repassar o que você errou hoje" : `Repassar os ${erradosHoje} que você errou hoje`}</span><Icone nome="seta" tamanho={18} /></button></li>
        {/if}
        {#if recomendada && onpraticar}
          <li><button onclick={() => onpraticar(recomendada!.ex)}><span>{recomendada.titulo}<em>{recomendada.motivo}</em></span><small>{recomendada.min} min</small></button></li>
        {/if}
        {#if destaquesHoje && onpraticar}
          <li><button onclick={() => onpraticar("destaques")}><span>{destaquesHoje} {destaquesHoje === 1 ? "destaque volta" : "destaques voltam"} hoje</span><Icone nome="seta" tamanho={18} /></button></li>
        {/if}
        {#if onouvir}<li><button onclick={onouvir}><span>Ouvir as revisões em voz alta</span><Icone nome="seta" tamanho={18} /></button></li>{/if}
        {#if onler}<li><button onclick={onler}><span>{lingua.escolhida ? `Ler um texto em ${lingua.nome}` : "Estudar uma língua"}</span><Icone nome="seta" tamanho={18} /></button></li>{/if}
      </ul>
      {#if proximos.length}
        <div class="so-largo">
          <h2>Próximos sete dias</h2>
          <Carga dias={proximos} />
        </div>
      {/if}
      {#if !sincroniza}
        <p class="so-aqui">Os cartões estão só neste aparelho. <button class="elo" onclick={ondados}>Ligar a sincronização</button></p>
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
  .hoje { max-width: 480px; margin: 0 auto; padding: 14px 22px 26px; }
  .recado { margin: 0 0 18px; font-size: 16px; color: var(--grafite); text-wrap: pretty; }

  /* o cartão do dia: o mesmo do estudo, com a dobra à direita */
  .heroi { position: relative; display: grid; margin: 10px 0 34px; }
  .monte { grid-area: 1 / 1; border-radius: 20px; border: 1px solid var(--linha); background: var(--superficie); transform: translateY(9px) rotate(5deg); }
  .monte.perto { background: color-mix(in srgb, var(--frente) 42%, var(--superficie)); transform: translateY(5px) rotate(-3.5deg); }
  .cartao { grid-area: 1 / 1; position: relative; overflow: hidden; padding: 26px 48px 22px 24px; border-radius: 20px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); }
  .cartao::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 26px) 0, 100% 0, 100% 100%, calc(100% - 13px) 100%); pointer-events: none; }
  h1 { margin: 0; font-size: clamp(34px, 11vw, 43px); line-height: 1.02; font-weight: 760; font-stretch: 112%; letter-spacing: -0.025em; text-wrap: balance; overflow-wrap: break-word; }
  .cartao p { margin: 12px 0 26px; font-size: 16px; }
  .comecar { width: 100%; min-height: 56px; display: flex; align-items: center; justify-content: center; gap: var(--e3); border: 0; border-radius: 13px; background: var(--ir); color: var(--ir-texto); font-size: 18px; font-weight: 720; cursor: pointer; transition: transform 90ms; }
  .comecar span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cartao .onde { display: block; margin-top: 4px; overflow-wrap: break-word; }
  .cartao .amanha { margin: -14px 0 4px; }
  .comecar:focus-visible { outline-color: var(--frente-texto); }
  .comecar:active { transform: scale(0.98); }
  .comecar:disabled { cursor: progress; opacity: 0.8; }
  .comecar kbd { color: inherit; border-color: color-mix(in srgb, currentColor 40%, transparent); }
  @media (pointer: coarse), (max-width: 45em) { .comecar kbd { display: none; } }
  .em-dia { margin: 20px 2px 34px; }
  .em-dia p { margin: 14px 0 0; font-size: 17px; color: var(--grafite); }
  .em-dia b { color: var(--tinta); font-weight: 680; }

  .atraso { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 26px; font-size: 15px; color: var(--grafite); }
  .atraso b { color: var(--tinta); font-weight: 650; white-space: nowrap; }
  .elo { min-height: 44px; padding: 0; border: 0; background: none; color: var(--tinta); font: inherit; font-weight: 680; white-space: nowrap; cursor: pointer; text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 5px; }
  .faixa { max-width: none; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 50px; margin: 0 0 18px; padding: 4px 14px; border: 1.5px solid var(--campo); border-radius: 14px; font-size: 15px; line-height: 1.35; }

  .semana { display: grid; grid-template-columns: repeat(7, 1fr); margin: 0 0 14px; padding: 0; list-style: none; }
  .semana li { display: grid; grid-template-rows: 1fr auto; justify-items: center; gap: 9px; font-size: 13px; color: var(--grafite); }
  .semana .peca { align-self: center; width: 22px; height: 30px; border-radius: 5px; border: 2px solid var(--linha-forte); }
  .semana .cheia { background: var(--peca); border-color: var(--peca); }
  .semana .e-hoje { color: var(--tinta); font-weight: 700; }
  .semana .e-hoje .peca { border-color: var(--marca); }
  /* o contorno claro quer dizer "falta hoje": feito, hoje fica só cheio, com o nome em negrito */
  .semana .e-hoje .cheia { border-color: var(--peca); }
  /* dia sem estudo é um traço, sem cobrança */
  .semana .parada .peca { height: 4px; border: 0; border-radius: 2px; background: var(--campo); }
  .semana-diz { margin: 0 0 32px; font-size: 14.5px; color: var(--grafite); }
  .semana-diz:has(+ .data) { margin-bottom: 6px; }
  .semana-diz b { color: var(--tinta); font-weight: 650; }
  /* o dia que conta sem estudo (folga ou volta): a peça meio cheia, a metade de baixo */
  .semana .guardada { background: linear-gradient(to top, var(--peca) 50%, transparent 50%); border-color: var(--peca); }
  /* o descanso planejado: um traço curto, para não se confundir com o dia que faltou */
  .semana .descanso .peca { width: 14px; height: 4px; border: 0; border-radius: 2px; background: var(--campo); }
  /* a semana e os dias seguidos na mesma linha: o número na altura da peça, o rótulo na dos dias */
  .semana-linha { display: flex; align-items: flex-start; margin: 0 0 14px; }
  .semana-linha .semana { flex: 1; margin: 0; }
  .seguidos { display: grid; grid-template-rows: 30px auto; justify-items: center; align-items: center; gap: 9px; margin: 0 0 0 8px; padding-left: 12px; border-left: 1px solid var(--linha); }
  .seguidos b { display: flex; align-items: center; gap: 3px; font-size: 22px; line-height: 1; font-weight: 730; font-stretch: 112%; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; color: var(--tinta); }
  .seguidos > span { font-size: 13px; color: var(--grafite); white-space: nowrap; }
  /* o foguinho acompanha o número: apagado até estudar hoje, aceso depois */
  .seguidos :global(.chama) { width: 0.9em; height: 0.9em; }
  /* celular estreito (320 px): peças, nomes e número menores, para os oito caberem com folga */
  @media (max-width: 22.4375em) {
    .semana li { font-size: 12px; gap: 8px; }
    .semana .peca { width: 19px; height: 27px; }
    .semana .descanso .peca { width: 12px; }
    .seguidos { grid-template-rows: 27px auto; gap: 8px; margin-left: 4px; padding-left: 8px; }
    .seguidos b { font-size: 20px; }
    .seguidos > span { font-size: 12px; }
  }

  h2 { margin: 0 0 4px; font-size: 19px; font-weight: 700; font-stretch: 104%; letter-spacing: -0.01em; }
  .linhas { list-style: none; margin: 0 0 26px; padding: 0; }
  .linhas button { width: 100%; min-height: 58px; padding: 10px 0; display: flex; align-items: center; gap: 14px; border: 0; border-bottom: 1px solid var(--linha); background: none; color: var(--tinta); font-size: 16px; text-align: left; cursor: pointer; }
  .linhas button > span:first-child { flex: 1; min-width: 0; font-weight: 620; overflow-wrap: anywhere; }
  .linhas em { display: block; margin-top: 2px; font-style: normal; font-size: 14px; font-weight: 500; color: var(--grafite); }
  .linhas small { font-size: 14px; color: var(--grafite); text-align: right; }
  .linhas :global(.icone) { color: var(--grafite); }
  @media (hover: hover) { .linhas button:hover { background: var(--ritmo-suave); box-shadow: -8px 0 0 var(--ritmo-suave), 8px 0 0 var(--ritmo-suave); } }
  .conselho { margin: 0 0 28px; padding: 16px 18px; border: 1px solid var(--linha); border-radius: 14px; background: var(--superficie); font-size: 14.5px; line-height: 1.45; color: var(--grafite); }
  .conselho strong { display: block; margin-bottom: 4px; color: var(--tinta); font-size: 16px; }
  .so-aqui { margin: 0; font-size: 14.5px; color: var(--grafite); }

  .so-largo { display: none; }
  /* uma tela com um assunto só: coleção vazia, falha */
  .inteira { max-width: 480px; min-height: calc(100dvh - 160px); margin: 0 auto; padding: 14px 22px 24px; display: flex; flex-direction: column; justify-content: center; }
  .em-branco { flex: 1; max-height: 330px; position: relative; display: flex; flex-direction: column; justify-content: flex-end; padding: 28px 56px 30px 24px; border: 2px solid var(--campo); border-radius: 22px; overflow: hidden; }
  .em-branco::after { content: ""; position: absolute; inset: 0; background: var(--superficie-2); clip-path: polygon(calc(100% - 30px) 0, 100% 0, 100% 100%, calc(100% - 15px) 100%); }
  .em-branco + .pe { margin-top: 18px; }
  .inteira h1 { font-size: 35px; line-height: 1.05; }
  .inteira p { margin: 14px 0 0; font-size: 17px; color: var(--grafite); text-wrap: pretty; }
  .pe { display: grid; gap: 4px; margin-top: 34px; }
  .grande { min-height: 62px; border: 0; border-radius: 15px; background: var(--marca); color: var(--marca-tinta); font-size: 18px; font-weight: 730; cursor: pointer; }
  .quieto { min-height: 52px; border: 0; background: none; color: var(--tinta); font-size: 16px; font-weight: 660; cursor: pointer; }
  .detalhe { margin-top: 16px; }
  .detalhe summary { cursor: pointer; color: var(--grafite); font-size: 14px; }
  .detalhe p { font-size: 14px; overflow-wrap: anywhere; }
  .carregando { height: 60vh; }

  @media (max-width: 21.9em) { .atraso { flex-wrap: wrap; } }
  /* computador: o que fazer agora à esquerda, o que vem depois à direita */
  @media (min-width: 60em) {
    .hoje { max-width: none; margin: 0; padding: 46px clamp(32px, 4vw, 80px) 60px; display: grid; grid-template-columns: minmax(380px, 640px) minmax(280px, 420px); gap: 0 clamp(36px, 5vw, 72px); align-content: start; }
    .cartao { padding: 46px 84px 40px 44px; }
    h1 { font-size: clamp(44px, 4.6vw, 62px); }
    .comecar { width: fit-content; min-width: 260px; padding-inline: 24px; }
    .heroi { margin-bottom: 40px; }
    .atraso { font-size: 16px; }
    .semana-linha { margin: 34px 0 16px; }
    .semana-linha .semana { margin: 0; }
    .seguidos { grid-template-rows: 46px auto; gap: 11px; margin-left: 12px; padding-left: 16px; }
    .seguidos b { font-size: 34px; }
    .seguidos > span { font-size: 15px; }
    .semana li { font-size: 15px; gap: 11px; }
    .semana .peca { width: 34px; height: 46px; border-radius: 8px; }
    .semana .descanso .peca { width: 20px; }
  }
  @media (min-width: 68.75em) { .so-largo { display: block; } }
  @media (max-height: 41.25em) and (min-width: 60em) { .hoje { padding-top: 26px; } .cartao { padding-block: 30px 28px; } h1 { font-size: 42px; } }
</style>
