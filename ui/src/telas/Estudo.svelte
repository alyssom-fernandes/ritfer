<!--
  Estudo: denso, rápido e previsível (escopo 1 e 17.6). É um modo de foco: a barra
  do app some, e o topo tem só o caminho de volta, o baralho e o que falta.
  Teclas: Espaço/Enter mostram a resposta; depois, 1–4 respondem (Espaço = Bom);
  Ctrl+Z desfaz; R toca o áudio e a voz de novo; G grava a sua voz e toca o modelo em seguida
  (se o gravador estiver ligado em Dados > Preferências); "-" adia o cartão para amanhã; S suspende;
  E edita a nota (a edição entra no desfazer); I mostra as informações do cartão; Ctrl+Delete exclui a
  nota, depois de perguntar; Esc volta para Hoje. Como no Anki, também valem @ (suspender),
  Ctrl+1 a Ctrl+7 (bandeira) e * (marcar a nota). Cartão com resposta digitada ({{type:Campo}}): o campo de texto
  fica abaixo do cartão, fora do iframe, e o Enter confere e mostra a resposta.
  No toque, um toque no cartão (fora de links e controles) mostra a resposta.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { dur, fly, fade } from "../lib/movimento.svelte";
  import { cubicInOut } from "svelte/easing";
  import Compasso from "../lib/Compasso.svelte";
  import PalcoCartao from "../lib/PalcoCartao.svelte";
  import FraseAncora, { palavraDoCartao } from "../lib/pratica/FraseAncora.svelte";
  import Atalhos from "../lib/Atalhos.svelte";
  import EditarNota from "../lib/EditarNota.svelte";
  import Folha from "../lib/Folha.svelte";
  import Dialogo from "../lib/Dialogo.svelte";
  import ReverErrados from "../lib/ReverErrados.svelte";
  import { versoConferido } from "../lib/digitada";
  import { semFormulas } from "../lib/formulas";
  import Icone from "../lib/Icone.svelte";
  import { GIRO } from "../lib/giro";
  import { prepararLetra, sequenciaDeAudio, sons, type ItemAudio } from "../lib/cartao";
  import { tique } from "../lib/som";
  import { alternarSomDoEstudo, somDoEstudo } from "../lib/somDoEstudo.svelte";
  import {
    calar, falar, gravar, lerPrefVoz, ondeInstalarVoz, parteDaResposta, temGravador, textoFalado, tocarGravacao,
    type Gravacao,
  } from "../lib/voz";
  import { emPwa, navegador, nucleo, urlMidia, type Cartao, type CartaoInfo, type Contagens, type Fila } from "../lib/nucleo";
  import { acompanharGravacao, persistir } from "../lib/wasm";
  import { lerBotoes, notaDoEspaco, prefLocal, visiveis } from "../lib/botoes";
  import { aceitasDe, explicar } from "../lib/idioma/producao";
  import { aparelho, prepararLemas } from "../lib/idioma/conhecidas";
  import { linguaDe } from "../lib/lingua/baralhos";
  import { emQualLado } from "../lib/lingua/adivinhar";
  import { ehLingua, LINGUAS, type IdLingua } from "../lib/lingua/linguas";
  import { lerDias, nDias, sequenciaDe } from "../lib/dias";
  import { lerHabito } from "../lib/habito";
  import { MARCOS_SEQUENCIA, tituloDe } from "../lib/sequencia";
  import Chama from "../lib/Chama.svelte";
  import { somRetorno } from "../lib/sons";
  import { atualizarLembrete } from "../lib/lembrete";

  let { meta, baralho, origem, onsair, onbaralhos, onouvir, proximo, antes = 0, tempo }: {
    /** no fim da sessão de um baralho: o próximo que ainda tem cartões para hoje */
    proximo?: () => Promise<{ nome: string; faltam: number; ir: () => void } | null>;
    meta: number;
    /** revisões da mesma sessão do plano já feitas hoje (o placar continua de onde parou) */
    antes?: number;
    /** o plano por tempo: a cota é o tempo estudado hoje (ms), não um número de cartões; `antes` é o
     *  que já foi estudado hoje quando a sessão abriu */
    tempo?: { meta: number; antes: number };
    baralho: string;
    origem: "plano" | "baralho";
    onsair: () => void;
    onbaralhos?: () => void;
    /** ouvir os cartões respondidos hoje (a escuta, que não conta como revisão) */
    onouvir?: () => void;
  } = $props();

  let fila = $state<Fila | null>(null);
  let revelado = $state(false);
  let batidas = $state<number[]>([]);
  // reativo: o tempo do resumo acompanha o "Continuar estudando" e o desfazer
  let tempos = $state<number[]>([]);
  let ocupado = $state(false);
  let aviso = $state("");
  // o palco que falhou ao montar; depois de editar a nota, tenta de novo
  let refazerPalco: (() => void) | null = null;
  let continuar = $state(false);
  let inicioCartao = 0;
  const inicioSessao = performance.now();
  let fimSessao = $state(0);
  let tocando: HTMLAudioElement | null = null;
  // voz (texto-para-fala) e gravador, pelas preferências deste aparelho
  const prefVoz = lerPrefVoz();
  let gravacao = $state<Gravacao | null>(null);
  let abrindoMic = false;
  let gravandoCartao: NonNullable<Fila["cartao"]> | null = null;
  // a tela ainda está aberta (uma espera pelo microfone pode terminar depois de sair)
  let vivo = true;
  const gravadorVisivel = prefVoz.gravador && temGravador();
  const avisados = new Set<string>();
  let pressionado = $state<number | null>(null);
  const NOMES = ["De novo", "Difícil", "Bom", "Fácil"] as const;
  const SIGNIFICA = ["Não lembrei", "Lembrei, com esforço", "Lembrei", "Lembrei sem pensar"] as const;
  // botões à mostra (Dados > Preferências): os quatro, ou um "não lembrei" e um "lembrei";
  // as teclas 1 a 4 continuam valendo todas
  let botoes = $state(prefLocal());
  const notasVisiveis = $derived(visiveis(botoes));

  // leitor de tela: a data em que o cartão volta, por extenso ("quinta-feira, 19 de dezembro")
  const diaLongo = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const diaComAno = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  function quandoVolta(rotulo: string, voltaMs: number | null): string {
    const falado = rotulo.replace(/^</, "menos de ").replace(/\u00a0/g, " ");
    if (voltaMs === null || voltaMs - Date.now() < 20 * 3600_000) return `em ${falado}`;
    const d = new Date(voltaMs);
    const data = d.getFullYear() === new Date().getFullYear() ? diaLongo.format(d) : diaComAno.format(d);
    return `em ${falado}, ${data}`;
  }
  /** O texto da resposta (depois da linha), sem HTML, para o leitor de tela. */
  function textoDaResposta(html: string): string {
    const i = html.search(/<hr id=["']?answer["']?\s*\/?>/i);
    const doc = new DOMParser().parseFromString(semFormulas(i >= 0 ? html.slice(i) : html), "text/html");
    doc.querySelectorAll("style, script, .ritfer-q").forEach((e) => e.remove());
    const t = (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
    return t.length > 400 ? `${t.slice(0, 400)}…` : t;
  }
  /** A pergunta em uma linha, para a lista do que a pessoa errou. */
  function textoDaPergunta(html: string): string {
    const doc = new DOMParser().parseFromString(semFormulas(html).replace(/\[\[type:[^\]]*\]\]|\[sound:[^\]]*\]/g, ""), "text/html");
    doc.querySelectorAll("style, script, .ritfer-q").forEach((e) => e.remove());
    return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  }
  const cartao = $derived(fila?.cartao ?? null);
  // resposta digitada: o texto e o verso com a comparação do Anki no lugar da marca
  let digitado = $state("");
  let versoComparado = $state<string | null>(null);
  // cartões de digitar: "digitar" (campo) ou "revelar" (estudo mental; Dados > Preferências)
  const digitarAtivo = (() => { try { return localStorage.getItem("ritfer:producao-modo") !== "revelar"; } catch { return true; } })();
  const comCampo = $derived(!!cartao?.digitar && digitarAtivo);
  // produção guiada: a explicação do quase-acerto ("builded", o auxiliar que faltou)
  let explicacao = $state("");
  // mnemônico: a dica pessoal aparece só quando o cartão já foi errado de novo (2+ lapsos,
  // ou um "De novo" nesta sessão); fica no arquivo de marcas do aparelho e sincroniza
  let dicas = $state(new Map<number, string>());
  const erradas = new Set<number>();
  let escrevendoDica = $state(false);
  let novaDica = $state("");
  const dificil = $derived(!!cartao && ((cartao.lapsos ?? 0) >= 2 || erradas.has(cartao.id)));
  const precisaDica = $derived(dificil && revelado);
  const dicaAtual = $derived(cartao?.note_id ? dicas.get(cartao.note_id) ?? "" : "");
  async function guardarDica() {
    if (!cartao?.note_id || !novaDica.trim()) return;
    await nucleo.marcasGravar(aparelho(), [{ t: "dica", nid: cartao.note_id, texto: novaDica.trim(), em: Date.now() }]);
    dicas = new Map(dicas).set(cartao.note_id, novaDica.trim());
    novaDica = "";
    escrevendoDica = false;
  }
  const MARCA = /\[\[type:[^\]]*\]\]/g;
  const cartaoVisto = $derived(
    cartao && cartao.digitar
      ? { ...cartao, verso: versoComparado ?? cartao.verso.replace(MARCA, "") }
      : cartao,
  );
  const contagens = $derived<Contagens>(fila?.contagens ?? { novos: 0, aprendizado: 0, revisao: 0 });
  // A cota é do plano. No baralho, como no Anki, a sessão vai até a fila esvaziar: um "De novo"
  // devolve o cartão, e parar na contagem do começo deixaria cartões em aprendizado.
  // por tempo, a cota fecha na resposta em que o tempo de hoje chega aos minutos do plano
  const msSessao = $derived(tempos.reduce((a, b) => a + b, 0));
  const metaFeita = $derived(origem === "plano" && !continuar
    && (tempo ? tempo.antes + msSessao >= tempo.meta : meta > 0 && batidas.length >= meta));
  const acabou = $derived(!!fila && !cartao);
  // sem cota (no baralho; no plano, depois de "Continuar estudando"), o trilho diz o que falta
  const semCota = $derived(origem === "baralho" || continuar);
  const tipo = $derived(
    cartao ? { novo: "Novo", aprendizado: "Aprendendo", revisao: "Revisão" }[cartao.fila] : "",
  );

  // frase nova com a palavra do cartão (tecla F), a lista de atalhos (tecla ?)
  let fraseAberta = $state(false);
  let atalhosAbertos = $state(false);
  // as ações do cartão que não são responder (ouvir, gravar, editar, adiar, suspender)
  let maisAberto = $state(false);
  const restam = $derived(contagens.novos + contagens.aprendizado + contagens.revisao);
  const palavra = $derived(cartao ? palavraDoCartao(cartao.frente, cartao.verso) : null);
  function escolher(acao: () => void) { maisAberto = false; acao(); }
  // o que foi respondido nesta sessão, na ordem (o registro do fim)
  let vistos = $state<{ id: number; nota: number; lapsos: number; texto: string; cartao: Cartao }[]>([]);
  /** os que tiveram um "De novo", uma vez cada: a lista do fim e o "Rever agora" */
  const errados = $derived([...new Map(vistos.filter((v) => v.nota === 1).map((v) => [v.id, v])).values()]);
  let revendo = $state(false);
  let revistos = $state(false);
  let seguinte = $state<{ nome: string; faltam: number; ir: () => void } | null>(null);
  let pedido = false;
  $effect(() => {
    if (!acabou || !proximo || pedido) return;
    pedido = true;
    proximo().then((p) => { if (vivo) seguinte = p; }).catch(() => {});
  });
  const deNovo = $derived(batidas.filter((b) => b === 1).length);
  /** a frase que já foi esquecida 2 vezes ou mais e hoje saiu na primeira tentativa */
  const venceu = $derived.by(() => {
    const errados = new Set(vistos.filter((v) => v.nota === 1).map((v) => v.id));
    return vistos.filter((v) => v.lapsos >= 2 && v.nota >= 3 && !errados.has(v.id) && v.texto && v.texto.length <= 120)
      .sort((a, b) => b.lapsos - a.lapsos)[0] ?? null;
  });
  // quantos cartões da coleção voltam amanhã
  let voltamAmanha = $state<number | null>(null);
  $effect(() => {
    if (!(metaFeita || acabou) || voltamAmanha !== null) return;
    nucleo.buscar("prop:due=1 -is:suspended", 1).then((r) => (voltamAmanha = r.por === "cartao" ? r.total : null)).catch(() => {});
  });
  // o fim da sessão que fez o dia contar: "O dia contou: 48 dias seguidos" (e o som de marco nos
  // marcos, se os sons estiverem ligados). Uma sessão a mais no mesmo dia não repete a linha.
  // titulo: o título que o recorde ganhou nesta sessão (Faísca, Chama...), se ganhou
  let fimDia = $state<{ dias: number; marco: boolean; volta: "ontem" | "antes" | null; titulo: string | null } | null>(null);
  let fimDiaPedido = false;
  $effect(() => {
    if (!(metaFeita || acabou) || fimDiaPedido || batidas.length === 0) return;
    fimDiaPedido = true;
    void calcularFimDia(batidas.length);
  });
  async function calcularFimDia(respostas: number) {
    try {
      const [d, h] = await Promise.all([lerDias(), lerHabito()]);
      const depois = sequenciaDe(d, h);
      // o lembrete da noite fica sabendo que hoje já teve estudo
      void atualizarLembrete({ dias: d, seq: depois, habito: h });
      if (h.sequencia === false || !depois.hojeFeito) return;
      // antes desta sessão, o dia já contava? (respostas de antes ou prática)
      if ((d.cartoes.get(d.hoje) ?? 0) - respostas > 0 || d.pratica.has(d.hoje)) return;
      const semHoje = new Set(d.estudados);
      semHoje.delete(d.hoje);
      const antes = sequenciaDe({ ...d, estudados: semHoje }, h);
      const marco = MARCOS_SEQUENCIA.includes(depois.dias);
      // a volta guardou um dia: ontem, ou um anterior (com descanso no meio)
      const guardou = antes.espera && !depois.espera ? [...antes.estados].find(([, e]) => e === "espera")?.[0] : undefined;
      const titulo = tituloDe(depois.recorde).atual;
      fimDia = { dias: depois.dias, marco, volta: guardou === undefined ? null : guardou === d.hoje - 1 ? "ontem" : "antes", titulo: titulo !== tituloDe(antes.recorde).atual ? titulo : null };
      if (marco && !somDoEstudo.mudo) somRetorno("marco");
    } catch { /* sem a linha: o resto do fim continua */ }
  }
  // A cota do plano feita e a fila desta sessão no fim: ainda há atrasados? Então dá para seguir
  // daqui mesmo ("Estudar mais um pouco"), sem voltar ao Hoje: o plano monta mais um lote no mesmo
  // baralho filtrado, do tamanho da cota.
  let atrasadosNoFim = $state<number | null>(null);
  $effect(() => {
    if (!(metaFeita && acabou && origem === "plano") || atrasadosNoFim !== null) return;
    nucleo.resumo().then((r) => (atrasadosNoFim = r.vencidos)).catch(() => {});
  });
  async function maisUmPouco() {
    if (ocupado) return;
    ocupado = true;
    try {
      const r = await nucleo.planoAplicar(Math.max(meta, 10));
      if (r.encerrado || !r.cartoes) { atrasadosNoFim = 0; return; }
      continuar = true;
      fimSessao = 0;
      atrasadosNoFim = null;
      await carregar();
    } catch (e) {
      aviso = `Não deu para seguir: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }
  const duracao = $derived.by(() => {
    const total = tempos.reduce((a, b) => a + b, 0) / 1000;
    if (total < 10) return `${total.toFixed(1).replace(".", ",")} s`;
    const s = Math.round(total);
    if (s < 60) return `${s} s`;
    const m = Math.round(s / 60);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
  });
  // o que o leitor de tela ouve depois de cada resposta
  let anuncio = $state("");
  // "Desfazer Bom" logo depois de responder; depois de 5 s volta a "Desfazer"
  let ultimaNota = $state<number | null>(null);
  // o que o Ctrl+Z desfaz, na ordem: respostas e as ações de emergência
  // (reativa: o botão Desfazer acende também depois de adiar, suspender ou editar)
  let feitos = $state<("resposta" | "excluir" | "adiar" | "suspender" | "edicao" | "bandeira" | "marca")[]>([]);
  // edição da nota do cartão atual (tecla E); o tempo com a caixa aberta não conta na resposta
  let editando = $state(false);
  let abertoEm = 0;
  // o baralho já abriu sem nada para hoje (nenhuma resposta nesta sessão)
  const vazioDesdeOInicio = $derived(acabou && batidas.length === 0 && feitos.length === 0);
  let amanha = $state<number | null>(null);
  $effect(() => {
    if (!vazioDesdeOInicio || amanha !== null) return;
    nucleo.buscar("deck:current prop:due=1", 1)
      .then((r) => (amanha = r.por === "cartao" ? r.total : null))
      .catch(() => {});
  });
  // cartões adiados (à mão ou irmãos) deste baralho: no fim, como na tela de parabéns do Anki,
  // dá para trazê-los de volta para hoje
  let adiados = $state<number | null>(null);
  $effect(() => {
    if (!acabou || adiados !== null) return;
    nucleo.buscar("deck:current is:buried", 1).then((r) => (adiados = r.total)).catch(() => {});
  });
  async function trazerAdiados() {
    if (ocupado) return;
    ocupado = true;
    try {
      await nucleo.desenterrarBaralho(undefined, "todos");
      fimSessao = 0;
      amanha = null;
      await carregar();
      adiados = null;
      aviso = "Os adiados voltaram para hoje.";
    } catch (e) {
      aviso = `Não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }
  $effect(() => {
    if (ultimaNota === null) return;
    const t = setTimeout(() => (ultimaNota = null), 5000);
    return () => clearTimeout(t);
  });
  $effect(() => {
    if ((metaFeita || acabou) && !fimSessao) fimSessao = performance.now();
  });

  // cada cartão mostrado ganha um número: o mesmo cartão que volta logo também troca à vista
  let serie = $state(0);
  // ao desfazer, o cartão volta de onde saiu
  let voltando = $state(false);
  /** o cartão respondido sai do monte pela esquerda; o próximo sobe por baixo dele */
  function sai(_no: Element) {
    if (voltando) return { duration: dur(160), css: (t: number) => `opacity: ${t}` };
    return { duration: dur(380), easing: cubicInOut, css: (t: number, u: number) =>
      `z-index: 3; transform: translate3d(${-u * 86}%, ${u * 10}px, 0) rotate(${-u * 9}deg); opacity: ${Math.min(1, t * 3)}` };
  }

  function novoCartao(f: Fila, volta = false) {
    voltando = volta;
    semProximo = "";
    serie++;
    fila = f;
    revelado = false;
    digitado = "";
    versoComparado = null;
    explicacao = "";
    escrevendoDica = false;
    fraseAberta = false;
    inicioCartao = performance.now();
    if (f.cartao && !somDoEstudo.mudo && tocaSozinho(f.cartao)) tocar(audioDoLado(f.cartao, "frente"));
    // um minuto parado no mesmo cartão (a ideia do Speed Focus do Anki): um lembrete, sem decidir nada
    clearTimeout(lento);
    if (f.cartao) lento = setTimeout(() => {
      if (editando || document.hidden) return;
      aviso = revelado
        ? "Mais de um minuto neste cartão. Na dúvida entre duas notas, a mais baixa é a mais honesta."
        : "Mais de um minuto neste cartão. Se não vem, revele e marque De novo: ele volta logo, com a resposta fresca.";
    }, 60_000);
  }
  let lento: ReturnType<typeof setTimeout> | undefined;

  // No PWA a resposta vai primeiro para a memória e depois para o IndexedDB: o fim da sessão diz
  // quando tudo já está no aparelho, e o Voltar espera a gravação (até 3 s; ela segue sozinha depois).
  let gravando = $state(false);
  let saindo = $state(false);
  $effect(() => (emPwa ? acompanharGravacao((p) => (gravando = p)) : undefined));
  $effect(() => {
    if (emPwa && (metaFeita || acabou)) void persistir();
  });
  async function sair() {
    if (saindo) return;
    if (emPwa && gravando) {
      saindo = true;
      await Promise.race([persistir(), new Promise((ok) => setTimeout(ok, 3000))]);
    }
    onsair();
  }
  $effect(() => () => clearTimeout(lento));

  async function carregar(volta = false) {
    novoCartao(await nucleo.fila(), volta);
  }

  /**
   * O que se ouve num lado do cartão, na ordem do HTML, como no Anki: os [sound:] e as
   * marcas {{tts}} misturados. Sem {{tts}} e com a leitura automática ligada, o texto daquele
   * lado na voz escolhida (só se o lado não tiver áudio próprio).
   * No verso, ao revelar: os sons que não vieram da pergunta e as falas da parte da resposta.
   * Ao repetir (Ouvir de novo, R, gravador): `repetir` "tudo" (o baralho repete a pergunta) toca todo o
   * áudio do verso; "resposta", só o que vem depois da linha da resposta, como o `answer_av_tags` do Anki.
   */
  function audioDoLado(c: NonNullable<typeof cartao>, lado: "frente" | "verso", verso = c.verso, repetir?: "tudo" | "resposta"): ItemAudio[] {
    const html = lado === "frente" ? c.frente : verso;
    let itens = sequenciaDeAudio(html);
    if (lado === "verso") {
      const i = html.search(/<hr id=["']?answer["']?\s*\/?>/i);
      const daFrente = new Set(sons(c.frente));
      itens = itens.filter((it) => repetir === "tudo" || (repetir === "resposta" && i >= 0 ? it.pos >= i
        : "som" in it ? !daFrente.has(it.som) : i < 0 || it.pos >= i));
    }
    if (itens.some((it) => "fala" in it)) return itens;
    const parte = lado === "frente" ? html : parteDaResposta(verso);
    const voz = lado === "frente" ? prefVoz.pergunta : prefVoz.resposta;
    if (!prefVoz.automatica || !voz || sons(parte).length) return itens;
    const texto = textoFalado(parte), l = linguaDoCartao;
    // com a língua do baralho sabida, cada lado sai na voz da língua em que está escrito
    const lang = l && (emQualLado(texto, l) === l ? LINGUAS[l].vozes[0] : "pt-BR");
    return texto ? [...itens, { fala: { texto, voz, ...(lang ? { lang } : {}) }, pos: html.length }] : itens;
  }
  /** a língua do baralho do cartão; nula em outra matéria e na dúvida */
  let linguaDoCartao = $state<IdLingua | null>(null);
  $effect(() => {
    const id = cartao?.baralho;
    if (id === undefined) { linguaDoCartao = null; return; }
    let vale = true;
    void linguaDe([id]).then((m) => { const d = m.get(id); if (vale) linguaDoCartao = ehLingua(d) ? d : null; }).catch(() => {});
    return () => { vale = false; };
  });
  // As opções de áudio do baralho (Opções > Áudio, as do Anki). Sem elas (núcleo antigo), o padrão
  // do Anki: toca sozinho e, ao repetir no verso, repete também a pergunta.
  // "Não tocar sozinho" vale também para a leitura automática do app: no Anki, o {{tts}} segue a mesma opção.
  const tocaSozinho = (c: NonNullable<typeof cartao>) => c.audio?.tocar_sozinho ?? true;
  const repeticao = (c: NonNullable<typeof cartao>) => (c.audio?.repetir_pergunta ?? true ? "tudo" : "resposta") as "tudo" | "resposta";
  const ladoAtual = () => cartao ? audioDoLado(cartao, revelado ? "verso" : "frente", versoComparado ?? cartao.verso, repeticao(cartao)) : [];
  const temAudio = $derived(!!cartao && (sequenciaDeAudio(cartao.frente).length > 0 || sequenciaDeAudio(cartao.verso).length > 0 || ladoAtual().length > 0));

  /** idiomas sem voz neste aparelho: na leitura automática, só uma nota ao lado do "Ouvir de novo" */
  let semVoz = $state<string[]>([]);
  // cada chamada de tocar() ganha um número; uma nova interrompe a anterior
  let vez = 0;
  let pararSom: (() => void) | null = null;

  /** Toca um arquivo e resolve no fim. Arquivo que falta ou não toca é pulado, como no Anki;
   *  sem permissão para tocar (o iPhone sem toque recente) a sequência para. */
  function tocarSom(nome: string): Promise<"seguir" | "parar"> {
    return new Promise((pronto) => {
      let feito = false;
      const fim = (r: "seguir" | "parar") => { if (!feito) { feito = true; pararSom = null; pronto(r); } };
      const a = new Audio(urlMidia(nome));
      tocando = a;
      pararSom = () => { a.pause(); fim("parar"); };
      a.onended = () => fim("seguir");
      a.onerror = () => fim("seguir");
      a.play().catch((e) => fim(e instanceof DOMException && e.name === "NotAllowedError" ? "parar" : "seguir"));
    });
  }

  /** Liga ou desliga o som do estudo (botão do topo, tecla M); ao desligar, cala o que está tocando. */
  function mudar() {
    if (!alternarSomDoEstudo()) return;
    vez++;
    pararSom?.();
    tocando?.pause();
    calar();
  }

  async function tocar(itens: ItemAudio[], pedido = false) {
    const minha = ++vez;
    pararSom?.();
    tocando?.pause();
    calar();
    const faltam: string[] = [];
    for (const it of itens) {
      if (minha !== vez) return;
      if ("som" in it) {
        if ((await tocarSom(it.som)) === "parar") return;
      } else {
        faltam.push(...(await falar([it.fala], prefVoz.velocidade)));
      }
    }
    if (minha !== vez) return;
    // não lê com a voz errada; na leitura automática não interrompe: fica uma nota junto do
    // "Ouvir de novo". O aviso aparece quando a pessoa pede para ouvir (R ou o botão).
    if (faltam.length) semVoz = [...new Set([...semVoz, ...faltam])];
    const novos = faltam.filter((l) => !avisados.has(l));
    if (!pedido || !novos.length || metaFeita || acabou) return;
    novos.forEach((l) => avisados.add(l));
    aviso = `Este aparelho não tem voz para ${novos.join(", ")}. ${ondeInstalarVoz()}`;
  }

  async function mostrarVerso(c: NonNullable<typeof cartao>) {
    let conferencia = "";
    let verso = c.verso;
    if (c.digitar) {
      try {
        const r = await nucleo.comparar(c.id, digitado);
        const igual = versoConferido(r.verso, digitado);
        versoComparado = igual.verso;
        verso = igual.verso;
        if (digitado) {
          const aceitas = aceitasDe(c.frente);
          const ex = aceitas.length
            ? explicar(digitado, aceitas, (c.frente.match(/<i>\(([^)<]+)\)<\/i>/) ?? [, ""])[1], linguaDoCartao ?? "en")
            : null;
          explicacao = ex?.mensagem ?? "";
          conferencia = r.certo || ex?.certo || igual.certo
            ? (ex?.variante ? "Também está certo." : `Certo. ${igual.detalhe}`.trim())
            : "A resposta digitada tem diferenças; a comparação está no cartão.";
        }
      } catch (e) {
        aviso = `A comparação não saiu: ${e instanceof Error ? e.message : e}`;
      }
    }
    revelado = true;
    anuncio = `${conferencia} Resposta: ${textoDaResposta(verso)}`.trim();
  }

  async function revelar() {
    if (!cartao || revelado || ocupado) return;
    const c = cartao;
    ocupado = true;
    try {
      await mostrarVerso(c);
    } finally {
      ocupado = false;
    }
    if (!somDoEstudo.mudo && tocaSozinho(c)) tocar(audioDoLado(c, "verso", versoComparado ?? c.verso));
  }

  /** Treino de fala: grava (G), e ao parar toca a sua voz e logo depois o modelo do cartão. */
  async function alternarGravacao() {
    if (!gravadorVisivel || !cartao || abrindoMic) return;
    if (!gravacao) {
      pararSom?.();
      tocando?.pause();
      calar();
      // enquanto o navegador pede o microfone, um segundo toque não abre outro
      abrindoMic = true;
      try {
        const g = await gravar();
        // a tela fechou durante a espera: solta o microfone na hora
        if (!vivo) { void g.parar(); return; }
        gravacao = g;
        gravandoCartao = cartao;
        aviso = "Gravando. Fale e aperte G (ou o botão) para ouvir.";
      } catch {
        aviso = "O microfone não abriu. Confira a permissão do microfone para o Ritfer.";
      } finally {
        abrindoMic = false;
      }
      return;
    }
    const g = gravacao;
    // o modelo é o do cartão em que a gravação começou, mesmo que a tela já tenha passado dele
    const c = gravandoCartao ?? cartao;
    const ladoVerso = revelado && c.id === cartao.id;
    gravacao = null;
    gravandoCartao = null;
    const audio = await g.parar();
    aviso = "A sua voz, e depois o modelo.";
    await tocarGravacao(audio);
    if (!vivo) return;
    tocar(audioDoLado(c, ladoVerso ? "verso" : "frente", ladoVerso ? versoComparado ?? c.verso : c.verso, repeticao(c)));
  }

  /** Depois de editar ou desfazer uma edição: o mesmo cartão, no mesmo lado, sem tocar o áudio de novo. */
  async function redesenhar() {
    const lado = revelado;
    const antes = cartao?.id;
    const f = await nucleo.fila();
    if (f.cartao?.id !== antes) { novoCartao(f); return; }
    fila = f;
    versoComparado = null;
    // o cartão que tinha falhado ao abrir pode ter sido corrigido na edição: tenta de novo
    refazerPalco?.();
    refazerPalco = null;
    if (lado && f.cartao) await mostrarVerso(f.cartao);
  }

  /** Bandeira do Anki (Ctrl+1 a Ctrl+7); a mesma de novo tira (o app só sabe a que pôs nesta sessão). */
  const bandeiras = new Map<number, number>();
  /** as cores das bandeiras do Anki; o número dentro é o da tecla, para quem não distingue a cor */
  const TINTAS = ["#ff7b7b", "#f5aa41", "#86ce5d", "#6f9dff", "#f097e4", "#5ccfca", "#ab72dd"];
  const CORES = ["", "vermelha", "laranja", "verde", "azul", "rosa", "turquesa", "roxa"];
  async function porBandeira(n: number) {
    if (!cartao || ocupado) return;
    const id = cartao.id;
    const nova = bandeiras.get(id) === n ? 0 : n;
    ocupado = true;
    try {
      await nucleo.bandeira([id], nova);
      bandeiras.set(id, nova);
      feitos.push("bandeira");
      ultimaNota = null;
      aviso = nova ? `Bandeira ${CORES[nova]}.` : "Bandeira tirada.";
    } catch (e) {
      aviso = `Não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  /** Marca a nota (a etiqueta "marked" do Anki, tecla *); de novo desmarca. Entra no desfazer. */
  async function marcar() {
    if (!cartao || ocupado) return;
    ocupado = true;
    try {
      const n = await nucleo.notaLer({ card_id: cartao.id });
      const tem = n.etiquetas.some((t) => t.toLowerCase() === "marked");
      const etiquetas = tem ? n.etiquetas.filter((t) => t.toLowerCase() !== "marked") : [...n.etiquetas, "marked"];
      await nucleo.notaGravar(n.note_id, n.campos.map((c) => c.valor), etiquetas);
      feitos.push("marca");
      ultimaNota = null;
      aviso = tem ? "Nota desmarcada." : "Nota marcada.";
    } catch (e) {
      aviso = `Não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  function editar() {
    if (!cartao || ocupado || editando) return;
    editando = true;
    abertoEm = performance.now();
  }

  async function editou(mudou: boolean) {
    if (!mudou) return;
    feitos.push("edicao");
    ultimaNota = null;
    await redesenhar();
    aviso = "Nota salva. Ctrl+Z desfaz a edição.";
  }

  /** Foca o campo da resposta digitada quando o cartão aparece. */
  function focar(el: HTMLInputElement) {
    requestAnimationFrame(() => el.focus({ preventScroll: true }));
  }

  async function responder(nota: 1 | 2 | 3 | 4) {
    if (!cartao || !revelado || ocupado) return;
    const c = cartao;
    ocupado = true;
    try {
      pressionado = nota;
      setTimeout(() => (pressionado = null), 180);
      const ms = Math.round(performance.now() - inicioCartao);
      let resposta: Awaited<ReturnType<typeof nucleo.responder>>;
      try {
        resposta = await nucleo.responder(c.id, nota, ms);
      } catch (e) {
        aviso = `A resposta não foi gravada: ${e instanceof Error ? e.message : e}`;
        return;
      }
      // daqui em diante ela está gravada, aconteça o que acontecer com o próximo cartão
      if (nota === 1) erradas.add(c.id);
      if (!somDoEstudo.mudo) tique(nota, 0);
      anuncio = `${NOMES[nota - 1]}. Volta ${quandoVolta(c.rotulos[nota - 1] ?? "", resposta.volta_ms)}.`;
      ultimaNota = nota;
      feitos.push("resposta");
      vistos = [...vistos, { id: c.id, nota, lapsos: c.lapsos ?? 0, texto: textoDaResposta(cartaoVisto?.verso ?? c.verso), cartao: $state.snapshot(c) as Cartao }];
      batidas = [...batidas, nota];
      tempos = [...tempos, Math.min(ms, 60_000)];
      try {
        novoCartao(resposta.proximo ?? await nucleo.fila());
      } catch (e) {
        semProximo = e instanceof Error ? e.message : String(e);
      }
    } finally {
      ocupado = false;
    }
  }
  /** a resposta foi gravada, mas o cartão seguinte não abriu: o motivo. Responder de novo o mesmo
   *  cartão daria erro (ele já saiu do começo da fila), então a tela só oferece abrir o próximo. */
  let semProximo = $state("");
  async function tentarProximo() {
    if (ocupado) return;
    ocupado = true;
    try { await carregar(); } catch (e) { semProximo = e instanceof Error ? e.message : String(e); } finally { ocupado = false; }
  }

  // ---- as teclas do Anki que faltavam: informações (I) e excluir (Ctrl+Delete)
  let info = $state<CartaoInfo | null>(null);
  async function verInfo() {
    if (!cartao || ocupado) return;
    try { info = await nucleo.cartaoInfo(cartao.id); } catch (e) { aviso = `Não deu: ${e instanceof Error ? e.message : e}`; }
  }
  const dataCurta = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString("pt-BR") : "nunca");
  const linhasInfo = $derived<[string, string][]>(!info ? [] : [
    ["Baralho", info.baralho], ["Tipo", info.tipo === info.modelo ? info.tipo : `${info.tipo}, ${info.modelo}`],
    ["Criado em", dataCurta(info.criado_ms)], ["Primeira revisão", dataCurta(info.primeira_ms)], ["Última revisão", dataCurta(info.ultima_ms)],
    ...(info.vence_ms ? [["Volta em", dataCurta(info.vence_ms)] as [string, string]] : []),
    ["Intervalo", info.intervalo_dias === 1 ? "1 dia" : `${info.intervalo_dias} dias`], ["Revisões", String(info.revisoes)], ["Esquecido", info.lapsos === 1 ? "1 vez" : `${info.lapsos} vezes`],
    ["Tempo por revisão", `${info.media_s.toFixed(1).replace(".", ",")} s`],
  ]);
  let excluindo = $state<{ id: number; notas: number; cartoes: number } | null>(null);
  async function pedirExcluir() {
    if (!cartao || ocupado) return;
    const id = cartao.id;
    try { excluindo = { id, ...(await navegador.excluirPrevia({ card_ids: [id] })) }; } catch (e) { aviso = `Não deu: ${e instanceof Error ? e.message : e}`; }
  }
  async function excluir() {
    if (!excluindo || ocupado) return;
    const id = excluindo.id;
    excluindo = null;
    ocupado = true;
    try {
      await navegador.excluir({ card_ids: [id] });
      feitos.push("excluir");
      ultimaNota = null;
      await carregar();
      aviso = "Nota excluída. Desfazer traz de volta.";
    } catch (e) {
      aviso = `Não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  async function tirar(acao: "adiar" | "suspender") {
    if (!cartao || ocupado) return;
    ocupado = true;
    try {
      await (acao === "adiar" ? nucleo.adiar(cartao.id) : nucleo.suspender(cartao.id));
      feitos.push(acao);
      ultimaNota = null;
      await carregar();
      aviso = acao === "adiar" ? "Cartão adiado para amanhã." : "Cartão suspenso: não volta até você reativar.";
    } catch (e) {
      aviso = `Não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  async function desfazer() {
    if (ocupado || !feitos.length) return;
    ocupado = true;
    try {
      const r = await nucleo.desfazer();
      if (r.ok) {
        const ultimo = feitos.pop();
        ultimaNota = null;
        fimSessao = 0;
        if (ultimo === "resposta" || ultimo === "adiar" || ultimo === "suspender" || ultimo === "excluir") await carregar(true);
        if (ultimo === "resposta") {
          batidas = batidas.slice(0, -1);
          tempos = tempos.slice(0, -1);
          vistos = vistos.slice(0, -1);
          voltamAmanha = null;
          if (cartao) await mostrarVerso(cartao);
          aviso = "Resposta desfeita. Responda de novo.";
        } else if (ultimo === "edicao" || ultimo === "marca") {
          await redesenhar();
          aviso = ultimo === "marca" ? "A marca foi desfeita." : "A edição foi desfeita.";
        } else if (ultimo === "bandeira") {
          aviso = "A bandeira foi desfeita.";
        } else if (ultimo === "excluir") {
          aviso = "A nota voltou.";
        } else {
          aviso = ultimo === "adiar" ? "O cartão voltou para hoje." : "O cartão foi reativado.";
        }
      } else {
        // a pilha do Anki foi limpa (uma sincronização, a virada do dia): não há como voltar
        feitos = [];
        ultimaNota = null;
        aviso = "Não há mais o que desfazer.";
      }
    } catch (e) {
      aviso = `O desfazer não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  function tecla(e: KeyboardEvent) {
    if (e.repeat || e.altKey || e.metaKey || editando || maisAberto || info || excluindo || revendo) return;
    // num campo de texto as teclas são do texto (o campo trata o próprio Enter e Esc)
    if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (e.ctrlKey) {
      if (e.key.toLowerCase() === "z") { e.preventDefault(); desfazer(); }
      else if (e.key === "Delete" && !(metaFeita || acabou || semProximo)) { e.preventDefault(); pedirExcluir(); }
      else if (/^[1-7]$/.test(e.key) && !(metaFeita || acabou)) { e.preventDefault(); porBandeira(Number(e.key)); }
      return;
    }
    if (e.key === "?") { e.preventDefault(); atalhosAbertos = !atalhosAbertos; return; }
    if (e.key === "Escape") { if (atalhosAbertos) { atalhosAbertos = false; return; } sair(); return; }
    if (metaFeita || acabou) {
      // com o foco num botão, o Enter é dele
      if (e.key === "Enter" && !(e.target as HTMLElement | null)?.closest?.("button, a")) { e.preventDefault(); if (seguinte) seguinte.ir(); else sair(); }
      return;
    }
    if (semProximo) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tentarProximo(); } return; }
    if (e.key === "r" || e.key === "R") { if (cartao) tocar(ladoAtual(), true); return; }
    if (e.key === "m" || e.key === "M") { mudar(); return; }
    if ((e.key === "g" || e.key === "G") && gravadorVisivel) { e.preventDefault(); alternarGravacao(); return; }
    if (e.key === "-") { tirar("adiar"); return; }
    if (e.key === "s" || e.key === "S" || e.key === "@") { tirar("suspender"); return; }
    if (e.key === "*") { e.preventDefault(); marcar(); return; }
    if (e.key === "i" || e.key === "I") { e.preventDefault(); verInfo(); return; }
    if (e.key === "e" || e.key === "E") { e.preventDefault(); editar(); return; }
    if ((e.key === "f" || e.key === "F") && revelado) { e.preventDefault(); fraseAberta = true; return; }
    if (!revelado && (e.key === " " || e.key === "Enter")) { e.preventDefault(); revelar(); return; }
    if (revelado) {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); responder(notaDoEspaco(botoes)); return; }
      if (["1", "2", "3", "4"].includes(e.key)) responder(Number(e.key) as 1 | 2 | 3 | 4);
    }
  }

  $effect(() => {
    if (!aviso) return;
    const t = setTimeout(() => (aviso = ""), 3200);
    return () => clearTimeout(t);
  });

  onMount(() => {
    prepararLetra();
    carregar();
    lerBotoes().then((p) => (botoes = p));
    prepararLemas();
    nucleo.marcasLer().then((ms) => {
      const m = new Map<number, string>();
      for (const x of [...ms].sort((a, b) => a.em - b.em)) if (x.t === "dica" && x.nid) { if (x.texto) m.set(x.nid, x.texto); else m.delete(x.nid); }
      dicas = m;
    }).catch(() => {});
    return () => { vivo = false; vez++; pararSom?.(); tocando?.pause(); calar(); gravacao?.parar(); };
  });
</script>

<svelte:window onkeydown={tecla} />

{#snippet recado()}
  {#if aviso}
    <div class="aviso" role="status" transition:fly={{ y: 8, duration: 200 }}>{aviso}</div>
  {/if}
{/snippet}

<div class="estudo">
  <header class="cab">
    <button class="voltar" onclick={sair} aria-label="Voltar para Hoje (Esc)"><Icone nome="voltar" tamanho={20} /><span>Hoje</span></button>
    <div class="onde">
      <strong>{baralho}</strong>
      {#if tipo && !metaFeita && !acabou}<span class="so-leitor">{tipo}. Restam {contagens.novos} novos, {contagens.aprendizado} aprendendo e {contagens.revisao} para revisar.</span>{/if}
    </div>
    <div class="acoes-cab">
      {#if (metaFeita || acabou) && feitos.length}
        <!-- no fim, o desfazer fica onde estava no estudo (no celular não há Ctrl+Z): um toque errado
             no último cartão ainda tem volta, sem uma quarta linha de botão embaixo -->
        <button onclick={desfazer} disabled={ocupado} title="Desfazer a última resposta (Ctrl Z)"
          aria-label={feitos[feitos.length - 1] === "resposta" ? "Desfazer a última resposta" : "Desfazer"}><Icone nome="desfazer" tamanho={22} /></button>
      {:else if !(metaFeita || acabou)}
        <button onclick={desfazer} disabled={!feitos.length || ocupado}
          title={ultimaNota ? `Desfazer a resposta anterior (${NOMES[ultimaNota - 1]})` : "Desfazer a última ação (Ctrl Z)"}
          aria-label={ultimaNota ? `Desfazer a resposta anterior, ${NOMES[ultimaNota - 1]}` : "Desfazer"}><Icone nome="desfazer" tamanho={22} /></button>
        {#if gravacao}
          <button onclick={alternarGravacao} aria-label="Parar e comparar" title="Parar e comparar (G)"><span class="rec" aria-hidden="true"></span></button>
        {:else if temAudio || somDoEstudo.mudo}
          <!-- o som do topo silencia o que tocaria sozinho; ouvir de novo fica no menu e no R -->
          <button onclick={mudar} aria-pressed={somDoEstudo.mudo} aria-label="Silenciar os cartões"
            title={somDoEstudo.mudo ? "Som desligado: cartões e falas não tocam sozinhos (M)" : "Silenciar os cartões e as falas (M)"}><Icone nome={somDoEstudo.mudo ? "sem-som" : "som"} tamanho={22} /></button>
        {/if}
        <button onclick={() => (maisAberto = true)} disabled={!cartao} aria-label="Mais ações: gravar, editar, adiar, suspender" title="Mais ações"><Icone nome="pontos" tamanho={22} /></button>
      {/if}
    </div>
  </header>

  {#if !(metaFeita || acabou)}
    <Compasso {meta} {batidas} {antes} faltam={semCota ? contagens : undefined} tempo={tempo && !continuar ? { meta: tempo.meta, feito: tempo.antes + msSessao } : undefined} />
  {/if}

  {#if revendo}
    <ReverErrados cartoes={errados.map((v) => v.cartao)} onfim={() => { revendo = false; revistos = true; }} />
  {:else if metaFeita || acabou}
    {#if vazioDesdeOInicio}
    <section class="fim">
      <div class="corpo-fim">
      <h1>Este baralho não tem nada para hoje.</h1>
      {#if amanha !== null}
        <p>{#if amanha}Amanhã {amanha === 1 ? "vence 1 cartão" : `vencem ${amanha} cartões`} deste baralho.{:else}Amanhã também não vence nenhum.{/if}</p>
      {/if}
      </div>
      <div class="acoes">
        {@render recado()}
        {#if seguinte}
          <button class="primario" onclick={() => seguinte?.ir()}>Estudar {seguinte.nome} ({seguinte.faltam.toLocaleString("pt-BR")}) <kbd>Enter</kbd></button>
          <button onclick={sair} disabled={saindo}>{saindo ? "Salvando…" : "Voltar para Hoje"}</button>
        {:else}
          <button class="primario" onclick={sair} disabled={saindo}>{saindo ? "Salvando…" : "Voltar para Hoje"} <kbd>Enter</kbd></button>
        {/if}
        {#if adiados}<button onclick={trazerAdiados} disabled={ocupado}>Trazer os adiados de volta ({adiados})</button>{/if}
        {#if onbaralhos}<button onclick={onbaralhos}>Escolher outro baralho</button>{/if}
      </div>
    </section>
    {:else}
    <section class="fim">
      <div class="corpo-fim">
        {#if batidas.length}
          <div class="registro" class:muitos={batidas.length > 16} role="img" aria-label="As {batidas.length} respostas desta sessão, na ordem; {deNovo} com De novo">
            {#each batidas.slice(-120) as n, k (k)}<span class="peca feita" class:k1={n === 1} style:--g="{GIRO[n]}deg" style:--k={k}></span>{/each}
          </div>
        {/if}
        <h1>
          {#if fimDia?.marco}{nDias(fimDia.dias)}.
          {:else if metaFeita && origem === "plano"}Feito por hoje.
          {:else if batidas.length}Sessão concluída.
          {:else}Nada mais para hoje neste baralho.{/if}
        </h1>
        <!-- o placar: cada fato é um número com o rótulo embaixo, como os dias seguidos do Hoje, no
             lugar do parágrafo de quatro frases (rodada 12, 22/12/2026). No dia de marco, os dias
             seguidos já são o título. -->
        {#if batidas.length}
          <p class="placar">
            <span><b>{batidas.length.toLocaleString("pt-BR")}</b> {batidas.length === 1 ? "resposta" : "respostas"}</span>
            <span><b>{duracao}</b> de estudo</span>
            {#if voltamAmanha !== null}<span><b>{voltamAmanha.toLocaleString("pt-BR")}</b> {voltamAmanha === 1 ? "volta amanhã" : "voltam amanhã"}</span>{/if}
            {#if fimDia && !fimDia.marco}<span><b class="com-chama"><Chama acesa />{fimDia.dias.toLocaleString("pt-BR")}</b> {fimDia.dias === 1 ? "seguido" : "seguidos"}</span>{/if}
          </p>
        {/if}
        <!-- uma coisa a mais, no máximo: o título novo, que é raro, ou a frase que hoje saiu de primeira.
             O dia salvo pelo estudo de hoje não ganha frase à vista: o número dos seguidos já diz -->
        {#if fimDia?.volta}<p class="so-leitor">{fimDia.volta === "ontem" ? "Ontem não quebrou a sequência." : "O dia que faltou não quebrou a sequência."}</p>{/if}
        {#if fimDia?.titulo}
          <p class="extra">Novo título: <b>{fimDia.titulo}</b></p>
        {:else if venceu}
          <p class="lembranca">Você esqueceu {venceu.lapsos} vezes. Hoje saiu de primeira.<q>{venceu.texto}</q></p>
        {/if}
        {#if errados.length}
          <div class="errados">
            <h2>{errados.length === 1 ? "O que você errou" : `Os ${errados.length} que você errou`}</h2>
            <ul>{#each errados.slice(0, 4) as v (v.id)}{@const pergunta = textoDaPergunta(v.cartao.frente)}<li><b>{pergunta || v.texto || "Cartão só com imagem ou som"}</b>{#if pergunta && v.texto && v.texto !== pergunta}<span>{v.texto}</span>{/if}</li>{/each}</ul>
            {#if errados.length > 4}<p>e mais {errados.length - 4}</p>{/if}
            <button class="v-elo" onclick={() => (revendo = true)}>{revistos ? "Rever outra vez" : "Rever agora"}</button>
          </div>
        {/if}
        {#if emPwa && feitos.length}
          <!-- à vista só enquanto grava; depois, só o leitor de tela ouve que salvou -->
          <p class="gravacao" class:so-leitor={!gravando} role="status">{gravando ? "Salvando…" : "Salvo no aparelho."}</p>
        {/if}
      </div>
      <div class="acoes">
        {@render recado()}
        {#if seguinte}
          <button class="primario" onclick={() => seguinte?.ir()}>Continuar em {seguinte.nome} ({seguinte.faltam.toLocaleString("pt-BR")}) <kbd>Enter</kbd></button>
          <button onclick={sair} disabled={saindo}>{saindo ? "Salvando…" : "Voltar para Hoje"}</button>
        {:else}
          <button class="primario" onclick={sair} disabled={saindo}>{saindo ? "Salvando…" : "Voltar para Hoje"} <kbd>Enter</kbd></button>
        {/if}
        <!-- uma ação cheia só; as outras são elos, numa linha (rodada 13) -->
        {#if (metaFeita && (!acabou || atrasadosNoFim)) || (acabou && adiados) || (onouvir && batidas.length)}
          <p class="elos-fim">
            {#if metaFeita && !acabou}
              <button class="v-elo" onclick={() => { continuar = true; fimSessao = 0; }}>Continuar estudando</button>
            {:else if metaFeita && acabou && atrasadosNoFim}
              <button class="v-elo" onclick={maisUmPouco} disabled={ocupado}>Estudar mais um pouco</button>
            {/if}
            {#if acabou && adiados}<button class="v-elo" onclick={trazerAdiados} disabled={ocupado}>Trazer os adiados de volta ({adiados})</button>{/if}
            {#if onouvir && batidas.length}<button class="v-elo" onclick={onouvir}>Ouvir os cartões de hoje</button>{/if}
          </p>
        {/if}
      </div>
    </section>
    {/if}
  {:else if semProximo}
    <section class="fim" role="alert">
      <div class="corpo-fim">
        <h1>A resposta foi gravada. O próximo cartão não abriu.</h1>
        <p>{semProximo}</p>
      </div>
      <div class="acoes">
        <button class="primario" onclick={tentarProximo} disabled={ocupado}>Tentar de novo <kbd>Enter</kbd></button>
        <button onclick={sair} disabled={saindo}>Voltar para Hoje</button>
      </div>
    </section>
  {:else}
    <div class="miolo">
      <div class="cena">
        {#if restam > 2}<i class="monte" aria-hidden="true"></i>{/if}
        {#if restam > 1}<i class="monte perto" aria-hidden="true"></i>{/if}
        {#if cartao}
          {#key serie}
            <div class="cartao" class:volta={voltando} out:sai>
              <!-- um cartão que quebra ao montar (HTML estranho de um deck antigo) não trava a
                   sessão: aparece um aviso no lugar dele, e os botões continuam valendo -->
              <svelte:boundary onerror={(e, refazer) => { console.error("cartão não abriu", e); refazerPalco = refazer; }}>
                <PalcoCartao cartao={cartaoVisto ?? cartao} {revelado} cheio
                  ontocar={comCampo ? undefined : () => { if (!revelado) revelar(); }} />
                {#snippet failed()}
                  <div class="cartao-falhou" role="alert">
                    <p><strong>Este cartão não abriu.</strong> O HTML dele tem algo que o app não leu.</p>
                    <div class="clinica-acoes">
                      <button class="pedir-dica" onclick={editar} disabled={ocupado}>Editar</button>
                      <button class="pedir-dica" onclick={() => tirar("adiar")} disabled={ocupado}>Adiar para amanhã</button>
                    </div>
                  </div>
                {/snippet}
              </svelte:boundary>
            </div>
          {/key}
        {/if}
      </div>

      {#if cartao}
        <!-- o cartão difícil ganha uma linha a mais no verso: o lugar dela já fica reservado na frente,
             para o cartão não mudar de tamanho enquanto vira -->
        <div class="controles" class:dificil class:clinico={dificil && (cartao.lapsos ?? 0) >= 4 && !dicaAtual}>
          {@render recado()}
          {#if comCampo && !revelado}
            <label class="digitar" in:fade={{ duration: 120 }}>
              <span class="so-leitor">Digite a resposta e aperte Enter para conferir</span>
              <input
                bind:value={digitado}
                use:focar
                placeholder="Digite a resposta"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                enterkeyhint="done"
                disabled={ocupado}
                onkeydown={(e) => {
                  if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); revelar(); }
                  // o campo vazio não tem o que desfazer: o Ctrl+Z volta a resposta anterior, como no Anki
                  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !digitado) { e.preventDefault(); desfazer(); }
                  else if (e.key === "Escape") { e.preventDefault(); e.currentTarget.blur(); }
                }}
              />
            </label>
          {/if}
          {#if !revelado}
            <button class="mostrar" onclick={revelar} in:fade={{ duration: 120 }}>
              {comCampo ? "Conferir resposta" : "Mostrar resposta"} <kbd>{comCampo ? "Enter" : "Espaço"}</kbd>
            </button>
          {:else}
            {#if explicacao}<p class="explicacao" role="status">{explicacao}</p>{/if}
            {#key cartao.id}<FraseAncora frente={cartao.frente} verso={cartao.verso} abrir={fraseAberta} />{/key}
            {#if precisaDica && dicaAtual}
              <p class="explicacao dica" role="note"><strong>Sua dica:</strong> {dicaAtual}</p>
            {:else if precisaDica && cartao.note_id}
              {#if escrevendoDica}
                <form class="nova-dica" onsubmit={(e) => { e.preventDefault(); guardarDica(); }}>
                  <input bind:value={novaDica} use:focar placeholder="Uma associação, um som parecido, uma imagem mental" aria-label="Dica para lembrar este cartão" />
                  <button type="submit" disabled={!novaDica.trim()}>Guardar</button>
                </form>
              {:else if (cartao.lapsos ?? 0) >= 4}
                <!-- a clínica do cartão difícil: esquecido 4 vezes ou mais costuma ser o cartão, não a pessoa -->
                <div class="clinica" role="note">
                  <p>Esquecido {cartao.lapsos} vezes. Costuma ser o cartão, não você.</p>
                  <div class="clinica-acoes">
                    <button class="pedir-dica" onclick={editar} title="Uma pergunta só, mais contexto, ou dividir em dois cartões">Reescrever <kbd>E</kbd></button>
                    <button class="pedir-dica" onclick={() => (escrevendoDica = true)}>Criar uma dica</button>
                    <button class="pedir-dica" onclick={() => tirar("suspender")} title="Sai das revisões até você reativar (Baralhos, Suspensos)">Deixar de lado</button>
                  </div>
                </div>
              {:else}
                <button class="pedir-dica" onclick={() => (escrevendoDica = true)}>Criar uma dica para este cartão</button>
              {/if}
            {/if}
            <div class="notas" class:duas={notasVisiveis.length === 2} role="group" aria-label="Quão bem você lembrou">
              {#each notasVisiveis as n (n)}
                {@const i = n - 1}
                {@const nome = NOMES[i]}
                <button
                  class="nota"
                  class:pressionado={pressionado === i + 1}
                  data-nota={i + 1}
                  style:--cor="var(--nota-{notasVisiveis.length === 2 ? (i > 1 ? 3 : 1) : i + 1})"
                  disabled={ocupado}
                  onclick={() => responder((i + 1) as 1 | 2 | 3 | 4)}
                  title="{SIGNIFICA[i]}. Volta em {cartao.rotulos[i] ?? ''}."
                >
                  <span class="nome">{notasVisiveis.length === 2 ? (i > 1 ? "Lembrei" : "Não lembrei") : nome}</span>
                  <span class="intervalo">{cartao.rotulos[i] ?? ""}</span>
                  <kbd>{i + 1}</kbd>
                </button>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  {#if atalhosAbertos}
    <div class="atalhos-caixa" role="dialog" aria-label="Atalhos de teclado">
      <div class="atalhos-cab"><strong>Atalhos</strong><button onclick={() => (atalhosAbertos = false)}>Fechar <kbd>Esc</kbd></button></div>
      <Atalhos so="Estudo" />
    </div>
  {/if}

  {#if maisAberto && cartao}
    <Folha titulo="Este cartão" onfechar={() => (maisAberto = false)}>
      <ul class="acoes-lista">
        {#if temAudio}<li><button onclick={() => escolher(() => tocar(ladoAtual(), true))}><Icone nome="som" tamanho={22} /><span>Ouvir de novo{#if semVoz.length}<em>Este aparelho não tem voz para {semVoz.join(", ")}</em>{/if}</span><kbd>R</kbd></button></li>{/if}
        {#if gravadorVisivel}<li><button onclick={() => escolher(alternarGravacao)}><Icone nome="microfone" tamanho={22} /><span>{gravacao ? "Parar e comparar" : "Gravar a minha voz"}<em>Você ouve a sua e depois o modelo</em></span><kbd>G</kbd></button></li>{/if}
        {#if revelado && palavra}<li><button onclick={() => escolher(() => (fraseAberta = true))}><Icone nome="ler" tamanho={22} /><span>Frase nova com “{palavra}”<em>Não muda a data da revisão</em></span><kbd>F</kbd></button></li>{/if}
        <li><button onclick={() => escolher(editar)} disabled={ocupado}><Icone nome="lapis" tamanho={22} /><span>Editar</span><kbd>E</kbd></button></li>
        <li><button onclick={() => escolher(verInfo)} disabled={ocupado}><Icone nome="info" tamanho={22} /><span>Informações</span><kbd>I</kbd></button></li>
        <li><button onclick={() => escolher(() => tirar("adiar"))} disabled={ocupado}><Icone nome="amanha" tamanho={22} /><span>Adiar para amanhã<em>Sai só da sessão de hoje</em></span><kbd>-</kbd></button></li>
        <li><button onclick={() => escolher(() => tirar("suspender"))} disabled={ocupado}><Icone nome="pausar" tamanho={22} /><span>Suspender<em>Não volta até você reativar</em></span><kbd>S</kbd></button></li>
        <li><button onclick={() => escolher(pedirExcluir)} disabled={ocupado}><Icone nome="lixo" tamanho={22} /><span>Excluir<em>A nota e todos os cartões dela</em></span><kbd>Ctrl Delete</kbd></button></li>
      </ul>
      <div class="bandeiras" role="group" aria-label="Bandeira">
        {#each CORES.slice(1) as cor, k (cor)}
          <button onclick={() => escolher(() => porBandeira(k + 1))} disabled={ocupado} aria-pressed={bandeiras.get(cartao.id) === k + 1} aria-label="Bandeira {cor}" title="Bandeira {cor} (Ctrl {k + 1})"><i style:background={TINTAS[k]}>{k + 1}</i></button>
        {/each}
      </div>
    </Folha>
  {/if}
  {#if info}
    <Folha titulo="Informações do cartão" onfechar={() => (info = null)}>
      <dl class="info">{#each linhasInfo as [n, v] (n)}<div><dt>{n}</dt><dd>{v}</dd></div>{/each}</dl>
    </Folha>
  {/if}
  {#if excluindo}
    <Dialogo titulo="Excluir esta nota?" onfechar={() => (excluindo = null)}>
      <p>{excluindo.cartoes > 1 ? `Ela tem ${excluindo.cartoes} cartões, e todos saem.` : "O cartão dela sai junto."} Dá para desfazer nesta sessão.</p>
      <button class="v-grande v-perigo" onclick={excluir}>Excluir</button>
      <button class="v-quieto" onclick={() => (excluindo = null)}>Cancelar</button>
    </Dialogo>
  {/if}

  {#if editando && cartao}
    <EditarNota
      alvo={{ card_id: cartao.id }}
      onfechar={() => { editando = false; inicioCartao += performance.now() - abertoEm; }}
      onsalvou={editou}
    />
  {/if}

  <p class="so-leitor" aria-live="polite">{anuncio}</p>
</div>

<style>
  .estudo {
    max-width: 480px;
    height: 100dvh;
    margin: 0 auto;
    padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
    display: flex;
    flex-direction: column;
  }
  .estudo > :global(.trilho) { flex: none; padding: 8px 22px 0; }

  .cab { flex: none; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 8px 10px 0; }
  .cab button { min-width: 44px; height: 44px; padding: 0 10px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 0; border-radius: var(--r-controle); background: none; color: var(--grafite); font-size: 16px; font-weight: 620; cursor: pointer; }
  .cab button:disabled { opacity: 0.4; cursor: default; }
  @media (hover: hover) { .cab button:hover:not(:disabled) { color: var(--tinta); background: var(--ritmo-suave); } }
  .voltar { justify-self: start; }
  .onde { min-width: 0; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .onde strong { font-weight: 620; font-size: 15px; }
  .acoes-cab { justify-self: end; display: flex; }
  .acoes-cab button { padding: 0; }
  .rec { width: 14px; height: 14px; border-radius: 50%; background: var(--erro); }
  @media (prefers-reduced-motion: no-preference) { .rec { animation: rec 1s ease-in-out infinite alternate; } }
  @keyframes rec { to { opacity: 0.35; } }

  /* a mesa: o cartão ocupa o que sobra entre o trilho e os botões */
  .miolo { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .cena { position: relative; flex: 1; min-height: 200px; margin: 22px 22px 20px; display: grid; }
  .cartao { grid-area: 1 / 1; min-width: 0; z-index: 2; }
  /* o monte atrás: só enquanto ainda há cartão na fila */
  .monte { grid-area: 1 / 1; border-radius: 20px; border: 1px solid var(--linha); background: var(--superficie); transform: translateY(7px) rotate(2deg); }
  .monte.perto { background: color-mix(in srgb, var(--frente) 42%, var(--superficie)); transform: translateY(5px) rotate(-1.6deg); }
  /* cartão largo: o mesmo ângulo desceria até as notas */
  @media (min-width: 45em) { .monte { transform: translateY(5px) rotate(0.9deg); } .monte.perto { transform: translateY(4px) rotate(-0.7deg); } }
  @media (prefers-reduced-motion: no-preference) {
    .cartao { animation: sobe 380ms 40ms cubic-bezier(0.3, 0.7, 0.2, 1) backwards; }
    .cartao.volta { z-index: 3; animation: volta 380ms cubic-bezier(0.3, 0.7, 0.2, 1) backwards; }
    /* do lugar do monte de trás, com a cor dele, até a frente */
    @keyframes sobe { from { transform: translate3d(0, 5px, 0) rotate(-1.6deg) scale(0.97); opacity: 0.42; } }
    @keyframes volta { from { transform: translate3d(-86%, 10px, 0) rotate(-9deg); opacity: 0; } 40% { opacity: 1; } }
  }

  :global(.app.foco) { overflow-x: clip; }
  .controles { flex: none; display: grid; gap: var(--e2); align-content: end; min-height: 138px; padding: 0 22px 22px; }
  .nova-dica { display: flex; gap: var(--e2); }
  .nova-dica input { flex: 1; min-width: 0; min-height: 44px; font: inherit; color: var(--tinta); background: var(--superficie); border: 1px solid var(--campo); border-radius: var(--r-controle); padding: 8px 12px; }
  .nova-dica button, .pedir-dica { min-height: 44px; font: inherit; font-weight: 640; border: 0; background: none; color: var(--tinta); padding: 0 12px; cursor: pointer; text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 5px; }
  .pedir-dica { justify-self: center; font-size: 14px; }
  .clinica { display: grid; justify-items: center; text-align: center; }
  .clinica p { margin: 0; color: var(--grafite); font-size: 14px; font-weight: 560; }
  .clinica-acoes { display: flex; flex-wrap: wrap; justify-content: center; }
  .explicacao { margin: 0; max-width: none; padding: 10px 14px; background: var(--superficie); border: 1px solid var(--linha); border-radius: var(--r-controle); font-size: 15px; }
  .digitar { display: grid; }
  .digitar input { width: 100%; min-height: 54px; padding: 12px 16px; font: inherit; font-size: 18px; color: var(--tinta); background: var(--superficie); border: 1px solid var(--campo); border-radius: 15px; }
  .digitar input::placeholder { color: var(--grafite); }
  .digitar input:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }

  .mostrar, .primario { width: 100%; min-height: 68px; display: inline-flex; align-items: center; justify-content: center; gap: var(--e3); border: 0; border-radius: 15px; background: var(--marca); color: var(--marca-tinta); font-size: 18px; font-weight: 730; cursor: pointer; transition: transform 90ms; }
  .mostrar:active, .primario:active { transform: scale(0.98); }
  .mostrar kbd, .primario kbd { color: inherit; border-color: color-mix(in srgb, currentColor 40%, transparent); }

  .controles.dificil { min-height: 190px; }
  .controles.clinico { min-height: 212px; }
  /* uma barra só; a cor da nota no fundo, bem baixa, separa as partes. Com dois botões, vermelho
     é "Não lembrei" e verde é "Lembrei", qualquer que seja a nota escolhida em Ajustes */
  .notas { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px; border-radius: 15px; overflow: hidden; }
  .notas.duas { grid-template-columns: 1fr 1fr; }
  .nota { position: relative; min-width: 0; height: 68px; padding: 0 2px; display: grid; justify-items: center; align-content: center; gap: 4px; border: 0; background: color-mix(in srgb, var(--cor) 15%, var(--papel)); color: var(--tinta); cursor: pointer; transition: background-color 120ms; }
  .nota:active, .nota.pressionado { background: color-mix(in srgb, var(--cor) 32%, var(--papel)); }
  .nota:disabled { cursor: progress; }
  /* o contorno do foco cabe dentro: a barra corta o que passa dela */
  .nota:focus-visible { outline-offset: -4px; border-radius: 15px; }
  .nome { font-size: 16px; font-weight: 720; line-height: 1.1; white-space: nowrap; color: color-mix(in srgb, var(--cor) 74%, var(--tinta)); }
  .duas .nome { font-size: 17px; }
  .intervalo { font-size: 13.5px; font-weight: 560; line-height: 1.1; white-space: nowrap; }
  .nota kbd { display: none; }

  .atalhos-caixa { position: fixed; right: var(--e5); bottom: var(--e5); z-index: 30; width: min(460px, calc(100vw - 2 * var(--e4))); max-height: 80vh; overflow: auto; background: var(--folha); border: 1px solid var(--linha); border-radius: 22px; padding: var(--e4) var(--e5); }
  .atalhos-cab { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--e3); }
  .atalhos-cab button { font: inherit; border: 0; background: none; color: var(--grafite); cursor: pointer; }

  /* o fim: as peças da sessão, na ordem em que foram respondidas */
  .fim { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: auto; }
  .corpo-fim { margin: auto 0 0; padding: 24px 26px 30px; }
  .registro { display: flex; flex-wrap: wrap; gap: 12px 11px; margin: 0 0 30px; padding: 4px; }
  .registro .peca { width: 27px; height: 38px; border: 0; border-radius: 6px; background: var(--peca); }
  .registro .peca.k1 { background: var(--nota-1); }
  .registro.muitos { gap: 9px 8px; }
  .registro.muitos .peca { width: 16px; height: 23px; border-radius: 4px; }
  @media (prefers-reduced-motion: no-preference) {
    .registro .peca { animation: assenta 300ms calc(min(var(--k), 60) * 14ms) var(--mola) both; }
    @keyframes assenta { from { translate: 0 -14px; opacity: 0; } }
  }
  .fim h1 { margin: 0; font-size: clamp(32px, 10.2vw, 40px); line-height: 1.04; font-weight: 760; font-stretch: 112%; letter-spacing: -0.025em; text-wrap: balance; }
  .fim p { margin: 14px 0 0; font-size: 17px; line-height: 1.45; color: var(--grafite); text-wrap: pretty; }
  .fim p b { color: var(--tinta); font-weight: 680; }
  /* o placar: o número grande e o rótulo embaixo, lado a lado, como os dias seguidos do Hoje */
  /* quatro colunas no celular comum; no de 320 px, a quarta desce para uma segunda linha */
  .fim p.placar { display: grid; grid-template-columns: repeat(auto-fit, minmax(64px, 1fr)); gap: 16px 12px; margin-top: 26px; }
  .placar > span { min-width: 0; display: grid; align-content: start; justify-items: start; gap: 6px; font-size: 14px; line-height: 1.2; color: var(--grafite); }
  .fim .placar b { display: flex; align-items: center; gap: 3px; font-size: 26px; line-height: 1; font-weight: 730; font-stretch: 112%; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; white-space: nowrap; }
  /* o foguinho aceso antes dos dias seguidos: o dia contou */
  .placar .com-chama :global(.chama) { width: 0.85em; height: 0.85em; }
  .fim p.extra { margin-top: 22px; color: var(--grafite); }
  .fim .elos-fim { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 24px; margin: 6px 0 0; }
  .fim .elos-fim .v-elo { font-size: 15.5px; }
  .fim p.gravacao { font-size: 14px; }
  .fim p.lembranca { margin-top: 30px; padding-top: 20px; border-top: 1px solid var(--linha); }
  .lembranca q { display: block; margin-top: 4px; quotes: none; color: var(--tinta); font-size: 20px; line-height: 1.3; font-weight: 640; font-stretch: 106%; }
  .errados { margin-top: 26px; padding-top: 18px; border-top: 1px solid var(--linha); }
  .errados h2 { margin: 0 0 8px; font-size: 17px; font-weight: 680; }
  .errados ul { list-style: none; margin: 0; padding: 0; }
  .errados li { padding: 5px 0; font-size: 16px; line-height: 1.35; }
  .errados li b, .errados li span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .errados li b { font-weight: 600; }
  .errados li span { color: var(--grafite); }
  .fim .errados p { margin: 4px 0 0; font-size: 14px; }
  .info { margin: 0 0 12px; }
  .info div { display: flex; justify-content: space-between; gap: 16px; padding: 9px 0; border-bottom: 1px solid var(--linha); }
  .info dt { color: var(--grafite); }
  .info dd { margin: 0; text-align: right; font-weight: 620; }
  .bandeiras { display: flex; justify-content: space-between; padding: 8px 0 4px; }
  .bandeiras button { min-width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; cursor: pointer; }
  .bandeiras i { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 50%; color: #171a2c; font: 700 14px/1 inherit; font-style: normal; }
  .bandeiras [aria-pressed=true] i { box-shadow: 0 0 0 2px var(--papel), 0 0 0 4px var(--tinta); }
  .acoes { flex: none; display: grid; gap: 4px; padding: 0 22px 22px; }
  .acoes > button:not(.primario) { min-height: 48px; border: 0; background: none; color: var(--tinta); font-size: 16px; font-weight: 660; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: var(--e3); }

  .cartao-falhou { height: 100%; display: grid; align-content: center; justify-items: center; gap: var(--e3); padding: var(--e5); text-align: center; background: var(--superficie); border: 1px solid var(--linha); border-radius: 20px; }
  .cartao-falhou p { margin: 0; color: var(--grafite); max-width: 40ch; }
  .cartao-falhou strong { color: var(--tinta); }

  /* preso ao topo dos botões, e não ao pé da janela: no computador os botões ficam no meio da tela, e o
     aviso caía em cima de Difícil e Bom */
  .controles, .acoes { position: relative; }
  .aviso { position: absolute; z-index: 20; inset-inline: 22px; bottom: calc(100% + 6px); margin-inline: auto; width: fit-content; max-width: calc(100% - 44px); pointer-events: none; padding: 11px 16px; border-radius: 12px; background: var(--tinta); color: var(--papel); font-size: 14px; font-weight: 620; text-align: center; }

  /* no computador, o número da tecla no canto, sem moldura */
  @media (min-width: 45em) and (hover: hover) {
    .nota kbd { position: absolute; top: 8px; right: 10px; display: block; min-width: 0; padding: 0; border: 0; line-height: 1; font-size: 13px; color: inherit; opacity: 0.85; }
    .nota:hover:not(:active) { background: color-mix(in srgb, var(--cor) 23%, var(--papel)); }
  }
  @media (pointer: coarse), (max-width: 45em) { .mostrar kbd, .primario kbd, .acoes kbd { display: none; } }
  /* tela muito estreita (ou letra do sistema ampliada): as notas em duas linhas */
  @media (max-width: 21.9em) {
    .nome { font-size: 15px; }
  }
  /* celular deitado, zoom de 200%: a página rola em vez de espremer o cartão */
  @media (max-height: 34em) {
    .estudo { height: auto; min-height: 100dvh; }
    .cena { margin-block: 12px; }
    .controles { min-height: 0; padding-bottom: 12px; }
    .nota { height: 56px; }
  }
  @media (min-width: 45em) {
    .estudo { max-width: 844px; }
    .cab { padding: 16px 12px 0; }
    .miolo { flex: none; margin-bottom: auto; }
    .estudo > :global(.trilho) { margin-top: auto; }
    .cena { flex: none; height: min(clamp(430px, 54dvh, 560px), calc(100dvh - 290px)); }
    .controles { min-height: 140px; align-content: start; }
    .nota { height: 76px; }
    .nome { font-size: 17px; }
    .fim { width: 100%; max-width: 640px; margin: 0 auto; }
  }
</style>
