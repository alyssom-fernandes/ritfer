<!--
  Estudo: denso, rápido e previsível (escopo 1 e 17.6). É um modo de foco: a barra
  do app some, e o topo tem só o caminho de volta, a matéria e o que falta. Embaixo do cartão, o monte
  (lib/Monte.svelte) perde um traço por resposta. No computador, as ações do cartão ficam à esquerda e as
  matérias que vêm depois, à direita. O fim (a pausa entre matérias, o dia completo) é de lib/Fecho.svelte.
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
  import { onMount, untrack } from "svelte";
  import { dur, fly, fade } from "../lib/movimento.svelte";
  import { comVoo } from "../lib/voo";
  import { quadOut } from "svelte/easing";
  import Fecho from "../lib/Fecho.svelte";
  import Monte from "../lib/Monte.svelte";
  import { materias, nomeDoBaralho } from "../lib/materias.svelte";
  import type { DepoisDaqui, ProximoPasso } from "../lib/materias";
  import { guardarResposta, respostasDe, tirarResposta } from "../lib/respostas";
  import { ultimoDia } from "../lib/hoje";
  import { textoDaPergunta, textoDaResposta } from "../lib/textoDoCartao";
  import PalcoCartao from "../lib/PalcoCartao.svelte";
  import FraseAncora, { palavraDoCartao } from "../lib/pratica/FraseAncora.svelte";
  import Atalhos from "../lib/Atalhos.svelte";
  import EditarNota from "../lib/EditarNota.svelte";
  import Folha from "../lib/Folha.svelte";
  import Dialogo from "../lib/Dialogo.svelte";
  import ReverErrados from "../lib/ReverErrados.svelte";
  import { versoConferido } from "../lib/digitada";
  import Icone from "../lib/Icone.svelte";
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
  import { notaEnsinada, notasPorEnsinar } from "../lib/notasNovas";
  import { aparelho, prepararLemas } from "../lib/idioma/conhecidas";
  import { linguaDe } from "../lib/lingua/baralhos";
  import { emQualLado } from "../lib/lingua/adivinhar";
  import { ehLingua, LINGUAS, type IdLingua } from "../lib/lingua/linguas";
  import { lerDias, nDias, sequenciaDe } from "../lib/dias";
  import { lerHabito } from "../lib/habito";
  import { MARCOS_SEQUENCIA, tituloDe } from "../lib/sequencia";
  import CartaoTitulo from "../lib/CartaoTitulo.svelte";
  import Chama from "../lib/Chama.svelte";
  import { somRetorno } from "../lib/sons";
  import { atualizarLembrete } from "../lib/lembrete";

  let { meta, baralho, origem, onsair, onbaralhos, onouvir, proximo, antes = 0, tempo, materia, parte, virado = false, volta, aquecer = false }: {
    /** aberto na tela da prova: ao sair, volta para ela */
    volta?: "prova";
    /** no dia da prova: uns poucos cartões, só para esquentar */
    aquecer?: boolean;
    /** no fim da fila: o que vem depois (outro baralho da mesma matéria, outra matéria ou nada) */
    proximo?: () => Promise<DepoisDaqui>;
    /** a matéria em estudo (lib/materias.ts) e o baralho dela que está na fila */
    materia?: string;
    parte?: number;
    /** veio do Hoje pela tecla Espaço, com a pergunta já lida: abre com a resposta */
    virado?: boolean;
    meta: number;
    /** revisões da mesma sessão do plano já feitas hoje (o placar continua de onde parou) */
    antes?: number;
    /** o plano por tempo: a cota é o tempo estudado hoje (ms), não um número de cartões; `antes` é o
     *  que já foi estudado hoje quando a sessão abriu */
    tempo?: { meta: number; antes: number };
    baralho: string;
    /** "prova": a revisão final, em que responder não muda data nenhuma */
    origem: "plano" | "baralho" | "prova";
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
  /** nas primeiras respostas de quem começou aqui, o botão diz o que a nota quer dizer */
  let ensina = $state(notasPorEnsinar());
  const EM_CURTO = ["Não lembrei", "Com esforço", "Lembrei", "Sem pensar"] as const;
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
  /** na revisão final, lembrar tira o cartão da sessão e mais nada: o Anki escreve "(fim)" */
  const PRONTO = "pronto";
  const intervalo = (c: Cartao, i: number) => (origem === "prova" && /^\(|^$/.test(c.rotulos[i] ?? "") ? PRONTO : c.rotulos[i] ?? "");
  const idDoDia = untrack(() => (origem === "prova" ? `prova-${parte}` : materia ?? origem));
  /** onde a resposta entra no desenho do dia. O plano junta as matérias: cada cartão conta na dele */
  const donoDaResposta = (c: Cartao) => { const m = origem === "plano" ? materias.doBaralho(c.baralho) : null; return m ? { id: m.id, nome: m.nome } : { id: idDoDia, nome: baralho }; };
  const paraOnde = $derived(volta ? "Voltar à prova" : "Voltar para Hoje");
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
  const semCota = $derived(origem !== "plano" || continuar);
  // ---- o que falta: na matéria inteira (os outros baralhos dela vêm em seguida) ou na cota do plano
  const daMateria = $derived(materias.achar(materia));
  /** o nome no alto: a matéria em estudo e, no plano, que junta todas, a do cartão à vista */
  const deOnde = $derived.by(() => (origem === "plano" && cartao && !noFim ? materias.doBaralho(cartao.baralho)?.nome : null) ?? baralho);
  const nosOutros = $derived(origem === "prova" || volta ? 0 : daMateria?.partes.reduce((s, p) => s + (p.id === parte ? 0 : p.n), 0) ?? 0);
  const faltam = $derived.by(() => (semCota || tempo ? restam + nosOutros : Math.max(0, meta - batidas.length)));
  const resta = $derived.by(() => {
    if (tempo && !continuar) return { n: `${Math.max(1, Math.ceil((tempo.meta - tempo.antes - msSessao) / 60_000))} min`, o: "" };
    return { n: faltam.toLocaleString("pt-BR"), o: faltam === 1 ? "cartão" : "cartões" };
  });
  /** as matérias que vêm depois desta, na ordem da lista */
  const depoisDesta = $derived.by(() => {
    const l = materias.lista, i = l.findIndex((m) => m.id === materia);
    return i < 0 ? [] : [...l.slice(i + 1), ...l.slice(0, i)].filter((m) => m.n > 0).slice(0, 3);
  });
  /** de que parte da matéria é o cartão, quando ela tem mais de uma */
  const assunto = $derived.by(() => { const n = cartao?.baralho ? nomeDoBaralho(cartao.baralho) : null; return n && n !== deOnde ? n : ""; });
  const tipo = $derived(
    cartao ? { novo: "Novo", aprendizado: "Aprendendo", revisao: "Revisão" }[cartao.fila] : "",
  );

  // frase nova com a palavra do cartão (tecla F), a lista de atalhos (tecla ?)
  let fraseAberta = $state(false);
  let atalhosAbertos = $state(false);
  // as ações do cartão que não são responder (ouvir, gravar, editar, adiar, suspender)
  let maisAberto = $state(false);
  const restam = $derived(contagens.novos + contagens.aprendizado + contagens.revisao);
  // só em cartão de língua: num de Direito, a palavra em negrito não pede frase nova
  const palavra = $derived.by(() => (cartao && linguaDoCartao ? palavraDoCartao(cartao.frente, cartao.verso) : null));
  function escolher(acao: () => void) { maisAberto = false; acao(); }
  // o que foi respondido nesta sessão, na ordem (o registro do fim)
  let vistos = $state<{ id: number; nota: number; lapsos: number; texto: string; cartao: Cartao }[]>([]);
  /** os que tiveram um "De novo", uma vez cada: a lista do fim e o "Rever agora" */
  const errados = $derived([...new Map(vistos.filter((v) => v.nota === 1).map((v) => [v.id, v])).values()]);
  let revendo = $state(false);
  let revistos = $state(false);
  /** o que vem depois: nulo enquanto não se sabe; até lá, a mesa fica vazia em vez de um fim que pisca */
  let depois = $state.raw<DepoisDaqui | null>(null);
  const seguinte = $derived<ProximoPasso | null>(depois?.passo ?? null);
  let pedido = false;
  $effect(() => {
    if (acabou) void verDepois();
  });
  async function verDepois() {
    if (pedido) return;
    pedido = true;
    const nada: DepoisDaqui = { passo: null, maisTarde: 0, feitasHoje: 0, msHoje: 0 };
    if (!proximo) { depois = nada; return; }
    try {
      const p = await proximo();
      if (!vivo) return;
      // outro baralho da mesma matéria: segue sem parar
      if (p.passo?.mesma) p.passo.ir(); else depois = p;
    } catch { depois = nada; }
  }
  const noFim = $derived(metaFeita || (acabou && !!depois));
  // ---- o fim: a pausa entre matérias, o dia completo ou só esta sessão
  const forma = $derived<"pausa" | "dia" | "sessao">(seguinte ? "pausa" : acabou && origem !== "plano" && !volta && !aquecer && depois && !depois.maisTarde && depois.feitasHoje > 0 ? "dia" : "sessao");
  const listar = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l.at(-1)}` : l[0] ?? "");
  const tituloFim = $derived.by(() =>
    fimDia?.marco ? `${nDias(fimDia.dias)}.` : forma === "pausa" && origem !== "prova" ? `${baralho} em dia.` : forma === "dia" ? "Dia completo."
      : origem === "prova" ? (aquecer ? "Aquecimento feito." : "Revisão final feita.") : metaFeita && origem === "plano" ? "Feito por hoje." : batidas.length ? "Sessão concluída." : "Nada mais para hoje.");
  const minutos = (ms: number) => Math.max(1, Math.round(ms / 60_000));
  const subFim = $derived.by(() => {
    if (forma === "pausa") {
      const o = seguinte!.outras, n = o.reduce((s, m) => s + m.n, 0), nomes = o.length > 3 ? [...o.slice(0, 2).map((m) => m.nome), `outras ${o.length - 2}`] : o.map((m) => m.nome);
      return `${o.length === 1 ? "Falta" : "Faltam"} ${listar(nomes)}: ${n.toLocaleString("pt-BR")} ${n === 1 ? "cartão" : "cartões"}.`;
    }
    if (forma === "dia") return `${depois!.feitasHoje.toLocaleString("pt-BR")} ${depois!.feitasHoje === 1 ? "resposta" : "respostas"} em ${minutos(depois!.msHoje)} min.`;
    if (origem === "prova") return aquecer ? "Boa prova." : "Nenhuma data mudou.";
    return depois?.maisTarde ? `${depois.maisTarde === 1 ? "1 cartão volta" : `${depois.maisTarde} cartões voltam`} ainda hoje.` : "";
  });
  const blocosFim = $derived(!noFim || !batidas.length ? [] : forma === "dia" ? respostasDe(ultimoDia()) : [{ id: "s", nome: baralho, notas: batidas }]);
  const feitosAqui = $derived(new Set(vistos.map((v) => v.id)).size);
  /** a pergunta de um dos cartões que voltam amanhã, sem a resposta */
  let perguntaAmanha = $state("");
  $effect(() => {
    if (forma !== "dia" || !noFim || perguntaAmanha) return;
    navegador.buscarPagina("prop:due=1 -is:suspended", 0, 6, { coluna: "vencimento" })
      .then((r) => (perguntaAmanha = r.itens.map((i) => textoDaPergunta(i.pergunta)).find((t) => t.length > 3) ?? "")).catch(() => {});
  });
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
  let fimDia = $state<{ dias: number; marco: boolean; volta: "ontem" | "antes" | null; titulo: string | null; antes: string | null } | null>(null);
  let fimDiaPedido = false;
  /** quantos dias seguidos, com o de hoje: na pausa, só quando foi esta sessão que fez o dia contar */
  let sequencia = $state(0);
  const seguidos = $derived(fimDia?.marco || sequencia < 2 || (forma === "pausa" && !fimDia) ? 0 : sequencia);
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
      sequencia = depois.dias;
      // antes desta sessão, o dia já contava? (respostas de antes ou prática)
      if ((d.cartoes.get(d.hoje) ?? 0) - respostas > 0 || d.pratica.has(d.hoje)) return;
      const semHoje = new Set(d.estudados);
      semHoje.delete(d.hoje);
      const antes = sequenciaDe({ ...d, estudados: semHoje }, h);
      const marco = MARCOS_SEQUENCIA.includes(depois.dias);
      // a volta guardou um dia: ontem, ou um anterior (com descanso no meio)
      const guardou = antes.espera && !depois.espera ? [...antes.estados].find(([, e]) => e === "espera")?.[0] : undefined;
      const titulo = tituloDe(depois.recorde).atual, tinha = tituloDe(antes.recorde).atual;
      fimDia = { dias: depois.dias, marco, volta: guardou === undefined ? null : guardou === d.hoje - 1 ? "ontem" : "antes", titulo: titulo !== tinha ? titulo : null, antes: tinha };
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
  /** a última ação do Anki é uma resposta de antes de abrir esta sessão: quem saiu e voltou ainda a desfaz */
  let deAntes = $state(false);
  const haVolta = $derived(feitos.length > 0 || deAntes);
  const verAntes = () => nucleo.desfazerEstado().then((d) => (deAntes = d.acao === "Responder"), () => (deAntes = false));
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
    // parte na hora: com começo lento, o cartão ficava uns 100 ms parado depois do toque
    return { duration: dur(340), easing: quadOut, css: (t: number, u: number) =>
      `z-index: 3; transform: translate3d(${-u * 86}%, ${u * 10}px, 0) rotate(${-u * 9}deg); opacity: ${Math.min(1, t * 3)}` };
  }

  function novoCartao(f: Fila, deVolta = false) {
    // a revisão final se guardou no meio da sessão (outra aba, uma sincronização): acaba aqui, sem responder cartão com data
    if (origem === "prova" && f.cartao && !f.prova) f = { ...f, cartao: null };
    voltando = deVolta;
    semProximo = "";
    if (f.cartao) { depois = null; pedido = false; }
    serie++;
    fila = f;
    revelado = false;
    digitado = "";
    versoComparado = null;
    explicacao = "";
    escrevendoDica = false;
    fraseAberta = false;
    bandeira = f.cartao?.bandeira ?? 0;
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
    if (virado && serie === 1) void revelar();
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

  /** Avanço automático do Anki (Shift+A): cada lado espera os segundos das opções do baralho e segue sozinho.
   *  Vale só nesta sessão, como lá; uma janela aberta por cima ou outra aba na frente param a conta. */
  let avanca = $state(false);
  const temTempo = $derived(!!cartao?.tempo && (cartao.tempo.pergunta_s > 0 || cartao.tempo.resposta_s > 0));
  function avancarSozinho() {
    if (!avanca && !temTempo) { aviso = "Escolha os segundos nas opções do baralho, em Avanço automático."; return; }
    avanca = !avanca;
    aviso = avanca ? "Os cartões avançam sozinhos." : "Os cartões esperam você.";
  }
  const soando = () => !!(tocando && !tocando.paused && !tocando.ended) || !!globalThis.speechSynthesis?.speaking;
  $effect(() => {
    void serie;
    const t = cartao?.tempo, verso = revelado;
    if (!avanca || !t || noFim || semProximo || maisAberto || info || editando || excluindo || revendo || fraseAberta || escrevendoDica || atalhosAbertos) return;
    const s = verso ? t.resposta_s : t.pergunta_s;
    if (!(s > 0)) return;
    let r = setTimeout(function fim() {
      if (document.hidden) { avanca = false; return; }
      if (ocupado || (t.espera_audio && soando())) { r = setTimeout(fim, 250); return; }
      const faz = verso ? t.na_resposta : t.na_pergunta;
      if (faz === "aviso") aviso = verso ? "Acabou o tempo da resposta." : "Acabou o tempo da pergunta.";
      else if (faz === "resposta") void revelar();
      else if (faz === "adiar") void tirar("adiar");
      else void responder(Number(faz) as 1 | 2 | 3);
    }, s * 1000);
    return () => clearTimeout(r);
  });

  /** O cronômetro do Anki, quando a opção do baralho pede: conta até o teto e para (na resposta, se for o caso). */
  let segundos = $state(0);
  $effect(() => {
    void serie;
    const t = cartao?.tempo;
    if (!t?.mostrar || (revelado && t.parar_na_resposta)) return;
    const conta = () => (segundos = Math.min(t.teto_s || 3600, Math.floor((performance.now() - inicioCartao) / 1000)));
    conta();
    const r = setInterval(conta, 1000);
    return () => clearInterval(r);
  });

  /** Bandeira do Anki (Ctrl+1 a Ctrl+7); a mesma de novo tira. */
  let bandeira = $state(0);
  let bandeirasAntes: number[] = [];
  /** as cores das bandeiras do Anki; o número dentro é o da tecla, para quem não distingue a cor */
  const TINTAS = ["#ff7b7b", "#f5aa41", "#86ce5d", "#6f9dff", "#f097e4", "#5ccfca", "#ab72dd"];
  const CORES = ["", "vermelha", "laranja", "verde", "azul", "rosa", "turquesa", "roxa"];
  async function porBandeira(n: number) {
    if (!cartao || ocupado) return;
    const id = cartao.id, nova = bandeira === n ? 0 : n;
    ocupado = true;
    try {
      await nucleo.bandeira([id], nova);
      bandeirasAntes.push(bandeira);
      bandeira = nova;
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
      anuncio = `${NOMES[nota - 1]}. ${intervalo(c, nota - 1) === PRONTO ? "Pronto, sem mudar a data" : `Volta ${quandoVolta(c.rotulos[nota - 1] ?? "", resposta.volta_ms)}`}.`;
      ultimaNota = nota;
      feitos.push("resposta");
      vistos = [...vistos, { id: c.id, nota, lapsos: c.lapsos ?? 0, texto: textoDaResposta(cartaoVisto?.verso ?? c.verso), cartao: $state.snapshot(c) as Cartao }];
      guardarResposta(ultimoDia(), donoDaResposta(c), nota);
      const contar = () => { batidas = [...batidas, nota]; tempos = [...tempos, Math.min(ms, 60_000)]; if (ensina) ensina = notaEnsinada(); };
      let f: Fila;
      try {
        f = resposta.proximo ?? await nucleo.fila();
      } catch (e) {
        contar();
        semProximo = e instanceof Error ? e.message : String(e);
        return;
      }
      // o último cartão, ou o que fecha a cota: fica na mesa até o fim estar pronto, e então sai como os outros
      const fecha = origem === "plano" && !continuar && (tempo ? tempo.antes + msSessao + Math.min(ms, 60_000) >= tempo.meta : meta > 0 && batidas.length + 1 >= meta);
      if (!f.cartao) await Promise.race([verDepois(), new Promise((ok) => setTimeout(ok, 600))]);
      const passar = () => { contar(); novoCartao(f); };
      if ((fecha || !f.cartao) && vivo) await comVoo(passar, undefined, "despedindo"); else passar();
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

  async function tirar(acao: "adiar" | "suspender", nota?: number) {
    if (!cartao || ocupado) return;
    ocupado = true;
    try {
      const r = await (acao === "adiar" ? nucleo.adiar(cartao.id, nota) : nucleo.suspender(cartao.id, nota)), n = r.cartoes ?? 1;
      feitos.push(acao);
      ultimaNota = null;
      await carregar();
      aviso = n > 1 ? (acao === "adiar" ? `${n} cartões da nota adiados para amanhã.` : `${n} cartões da nota suspensos: não voltam até você reativar.`)
        : acao === "adiar" ? "Cartão adiado para amanhã." : "Cartão suspenso: não volta até você reativar.";
    } catch (e) {
      aviso = `Não deu: ${e instanceof Error ? e.message : e}`;
    } finally {
      ocupado = false;
    }
  }

  async function desfazer() {
    if (ocupado || !haVolta) return;
    ocupado = true;
    try {
      const r = await nucleo.desfazer();
      if (r.ok) {
        const ultimo = feitos.pop() ?? "resposta";
        if (!feitos.length) void verAntes();
        ultimaNota = null;
        fimSessao = 0;
        if (ultimo === "resposta" || ultimo === "adiar" || ultimo === "suspender" || ultimo === "excluir") await carregar(true);
        if (ultimo === "resposta") {
          batidas = batidas.slice(0, -1);
          // quem saiu e voltou não viu nenhum cartão nesta visita: a resposta desfeita é a do que acaba de voltar
          const desfeito = vistos.at(-1)?.cartao ?? cartao;
          if (desfeito) tirarResposta(ultimoDia(), donoDaResposta(desfeito).id);
          tempos = tempos.slice(0, -1);
          vistos = vistos.slice(0, -1);
          voltamAmanha = null;
          if (cartao) await mostrarVerso(cartao);
          aviso = "Resposta desfeita. Responda de novo.";
        } else if (ultimo === "edicao" || ultimo === "marca") {
          await redesenhar();
          aviso = ultimo === "marca" ? "A marca foi desfeita." : "A edição foi desfeita.";
        } else if (ultimo === "bandeira") {
          bandeira = bandeirasAntes.pop() ?? 0;
          aviso = "A bandeira foi desfeita.";
        } else if (ultimo === "excluir") {
          aviso = "A nota voltou.";
        } else {
          aviso = ultimo === "adiar" ? "O cartão voltou para hoje." : "O cartão foi reativado.";
        }
      } else {
        // a pilha do Anki foi limpa (uma sincronização, a virada do dia): não há como voltar
        feitos = [];
        deAntes = false;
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
    if (acabou && !noFim) return;
    if (noFim) {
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
    if (e.key === "=" || e.key === "!") { tirar(e.key === "=" ? "adiar" : "suspender", cartao?.note_id); return; }
    if (e.key === "A" && e.shiftKey) { e.preventDefault(); avancarSozinho(); return; }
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
    void verAntes();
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

<div class="estudo" class:acabou={noFim}>
  <!-- o dia completo é a tela inteira: a volta e o desfazer ficam nos botões de baixo -->
  {#if !(noFim && forma === "dia" && batidas.length && !revendo)}
  <header class="cab">
    <button class="voltar" onclick={sair} aria-label="{paraOnde} (Esc)" title="{paraOnde} (Esc)"><Icone nome="voltar" tamanho={20} /><span>{volta ? "Prova" : "Hoje"}</span></button>
    <div class="onde">
      <span class="par"><strong>{deOnde}</strong>{#if !noFim && cartao}<b class="resta" title="{contagens.novos} {contagens.novos === 1 ? "novo" : "novos"}, {contagens.aprendizado} aprendendo e {contagens.revisao} para rever">{resta.n}</b>{/if}</span>
      {#if !noFim && cartao}{#if resta.o}<i class="oque">{resta.o}</i>{/if}
        <span class="so-leitor">{tipo}. Restam {contagens.novos} novos, {contagens.aprendizado} aprendendo e {contagens.revisao} para revisar.</span>{/if}
    </div>
    <div class="acoes-cab">
      {#if !noFim && cartao?.tempo?.mostrar}<span class="relogio" aria-hidden="true">{Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, "0")}</span>{/if}
      {#if noFim && feitos.length}
        <!-- no fim, o desfazer fica onde estava no estudo (no celular não há Ctrl+Z): um toque errado
             no último cartão ainda tem volta, sem uma quarta linha de botão embaixo -->
        <button onclick={desfazer} disabled={ocupado} title="Desfazer a última resposta (Ctrl Z)"
          aria-label={feitos[feitos.length - 1] === "resposta" ? "Desfazer a última resposta" : "Desfazer"}><Icone nome="desfazer" tamanho={22} /></button>
      {:else if !noFim}
        <button onclick={desfazer} disabled={!haVolta || ocupado}
          title={ultimaNota ? `Desfazer a resposta anterior (${NOMES[ultimaNota - 1]})` : "Desfazer a última ação (Ctrl Z)"}
          aria-label={ultimaNota ? `Desfazer a resposta anterior, ${NOMES[ultimaNota - 1]}` : "Desfazer"}><Icone nome="desfazer" tamanho={22} /></button>
        {#if gravacao}
          <button onclick={alternarGravacao} aria-label="Parar e comparar" title="Parar e comparar (G)"><span class="rec" aria-hidden="true"></span></button>
        {:else if temAudio || somDoEstudo.mudo}
          <!-- o som do topo silencia o que tocaria sozinho; ouvir de novo fica no menu e no R -->
          <button onclick={mudar} aria-pressed={somDoEstudo.mudo} aria-label="Silenciar os cartões"
            title={somDoEstudo.mudo ? "Som desligado: cartões e falas não tocam sozinhos (M)" : "Silenciar os cartões e as falas (M)"}><Icone nome={somDoEstudo.mudo ? "sem-som" : "som"} tamanho={22} /></button>
        {/if}
        {#if avanca}<button onclick={avancarSozinho} aria-label="Parar de avançar sozinho" title="Parar de avançar sozinho (Shift A)"><Icone nome="pausar" tamanho={22} /></button>{/if}
        <button onclick={() => (maisAberto = true)} disabled={!cartao} aria-label="Mais ações: gravar, editar, adiar, suspender" title="Mais ações"><Icone nome="pontos" tamanho={22} /></button>
      {/if}
    </div>
  </header>
  {/if}

  {#if revendo}
    <ReverErrados cartoes={errados.map((v) => v.cartao)} onfim={() => { revendo = false; revistos = true; }} />
  {:else if noFim && vazioDesdeOInicio}
    <section class="vazia">
      <h1 tabindex="-1">Nada para hoje em {baralho}.</h1>
      {#if amanha !== null}
        <p>{#if amanha}Amanhã {amanha === 1 ? "volta 1 cartão" : `voltam ${amanha} cartões`}.{:else}Amanhã também não volta nenhum.{/if}</p>
      {/if}
      <div class="acoes-vazia">
        {@render recado()}
        {#if seguinte}
          <button class="primario" onclick={() => seguinte?.ir()}>Estudar {seguinte.nome} ({seguinte.faltam.toLocaleString("pt-BR")}) <kbd>Enter</kbd></button>
          <button class="v-quieto" onclick={sair} disabled={saindo}>{saindo ? "Salvando…" : paraOnde}</button>
        {:else}
          <button class="primario" onclick={sair} disabled={saindo}>{saindo ? "Salvando…" : paraOnde} <kbd>Enter</kbd></button>
        {/if}
        {#if adiados}<button class="v-quieto" onclick={trazerAdiados} disabled={ocupado}>Trazer os adiados de volta ({adiados})</button>{/if}
        {#if onbaralhos}<button class="v-quieto" onclick={onbaralhos}>Escolher outra matéria</button>{/if}
      </div>
    </section>
  {:else if noFim}
    <Fecho {forma} titulo={tituloFim} sub={subFim} blocos={blocosFim} amanha={forma === "dia" && !fimDia?.titulo ? perguntaAmanha : ""}
      amanhaDiz={(voltamAmanha ?? 0) > 1 ? `Amanhã voltam ${voltamAmanha!.toLocaleString("pt-BR")}. Um deles:` : "Volta amanhã"}
      montes={forma === "pausa" ? [{ id: "feita", nome: baralho, n: feitosAqui, feito: true }, ...(seguinte?.outras ?? []).slice(0, 2).map((m) => ({ ...m, feito: false }))] : []}>
      <!-- o placar: cada fato é um número com o rótulo embaixo, como os dias seguidos do Hoje. No dia de
           marco, os dias seguidos já são o título -->
      {#if batidas.length && (forma === "sessao" || seguidos)}
        <p class="placar">
          {#if forma === "sessao"}
            <span><b>{batidas.length.toLocaleString("pt-BR")}</b> {batidas.length === 1 ? "resposta" : "respostas"}</span>
            <span><b>{duracao}</b> de estudo</span>
          {/if}
          {#if seguidos}<span><b class="com-chama"><Chama acesa />{seguidos.toLocaleString("pt-BR")}</b> dias seguidos</span>{/if}
          {#if forma === "sessao" && voltamAmanha}<span><b>{voltamAmanha.toLocaleString("pt-BR")}</b> {voltamAmanha === 1 ? "volta amanhã" : "voltam amanhã"}</span>{/if}
        </p>
      {/if}
      <!-- uma coisa a mais, no máximo: o título novo, que é raro, ou a frase que hoje saiu de primeira.
           O dia salvo pelo estudo de hoje não ganha frase à vista: o número dos seguidos já diz -->
      {#if fimDia?.volta}<p class="so-leitor">{fimDia.volta === "ontem" ? "Ontem não quebrou a sequência." : "O dia que faltou não quebrou a sequência."}</p>{/if}
      {#if fimDia?.titulo}
        <CartaoTitulo antes={fimDia.antes} novo={fimDia.titulo} />
      {:else if venceu}
        <p class="lembranca">Você esqueceu {venceu.lapsos} vezes. Hoje saiu de primeira.<q>{venceu.texto}</q></p>
      {/if}
      {#if errados.length}
        <div class="errados">
          <h2>{errados.length === 1 ? "O que você errou" : `Os ${errados.length} que você errou`}</h2>
          <ul>{#each errados.slice(0, 4) as v (v.id)}{@const pergunta = textoDaPergunta(v.cartao.frente)}<li><b>{pergunta || v.texto || "Cartão só com imagem ou som"}</b>{#if pergunta && v.texto && v.texto !== pergunta}<span>{v.texto}</span>{/if}</li>{/each}</ul>
          {#if errados.length > 4}<p>e mais {errados.length - 4}</p>{/if}
        </div>
      {/if}
      {#if emPwa && feitos.length}
        <!-- à vista só enquanto grava; depois, só o leitor de tela ouve que salvou -->
        <p class="gravacao" class:so-leitor={!gravando} role="status">{gravando ? "Salvando…" : "Salvo no aparelho."}</p>
      {/if}
      {#snippet botoes()}
        {@render recado()}
        {#if seguinte}
          <button class="primario" onclick={() => seguinte?.ir()}><span class="para">Estudar {seguinte.nome}</span> <kbd>Enter</kbd></button>
        {:else}
          <button class="primario" onclick={sair} disabled={saindo}>{saindo ? "Salvando…" : paraOnde} <kbd>Enter</kbd></button>
        {/if}
        <!-- uma ação cheia só; as outras são elos, numa linha (rodada 13) -->
        {#if seguinte || errados.length || (metaFeita && (!acabou || atrasadosNoFim)) || (acabou && adiados) || (onouvir && batidas.length)}
          <p class="elos-fim">
            {#if seguinte}<button class="v-elo" onclick={sair} disabled={saindo}>{saindo ? "Salvando…" : "Parar por hoje"}</button>{/if}
            {#if errados.length}<button class="v-elo rever" onclick={() => (revendo = true)}>{revistos ? "Rever outra vez" : errados.length === 1 ? "Rever o que errei" : `Rever os ${errados.length} que errei`}</button>{/if}
            {#if metaFeita && !acabou}
              <button class="v-elo" onclick={() => { continuar = true; fimSessao = 0; }}>Continuar estudando</button>
            {:else if metaFeita && acabou && atrasadosNoFim}
              <button class="v-elo" onclick={maisUmPouco} disabled={ocupado}>Estudar mais um pouco</button>
            {/if}
            {#if acabou && adiados}<button class="v-elo" onclick={trazerAdiados} disabled={ocupado}>Trazer os adiados de volta ({adiados})</button>{/if}
            {#if onouvir && batidas.length && !seguinte && !errados.length}<button class="v-elo" onclick={onouvir}>Ouvir os cartões de hoje</button>{/if}
            {#if forma === "dia" && feitos.length}<button class="v-elo" onclick={desfazer} disabled={ocupado}>Desfazer a última</button>{/if}
          </p>
        {/if}
      {/snippet}
    </Fecho>
  {:else if semProximo}
    <section class="vazia" role="alert">
      <h1 tabindex="-1">A resposta foi gravada. O próximo cartão não abriu.</h1>
      <p>{semProximo}</p>
      <div class="acoes-vazia">
        <button class="primario" onclick={tentarProximo} disabled={ocupado}>Tentar de novo <kbd>Enter</kbd></button>
        <button class="v-quieto" onclick={sair} disabled={saindo}>{paraOnde}</button>
      </div>
    </section>
  {:else}
    <div class="miolo">
      <!-- no computador: de onde é o cartão e o que dá para fazer com ele, à mão, sem abrir menu -->
      <aside class="do-cartao">
        {#if assunto}<p>{assunto}</p>{/if}
        {#if cartao}
          <ul>
            {#if temAudio}<li><button onclick={() => tocar(ladoAtual(), true)}>Ouvir de novo <kbd>R</kbd></button></li>{/if}
            <li><button onclick={editar} disabled={ocupado}>Editar <kbd>E</kbd></button></li>
            <li><button onclick={() => tirar("adiar")} disabled={ocupado}>Adiar para amanhã <kbd>-</kbd></button></li>
            <li><button onclick={() => tirar("suspender")} disabled={ocupado}>Suspender <kbd>S</kbd></button></li>
            <li><button onclick={verInfo} disabled={ocupado}>Informações <kbd>I</kbd></button></li>
          </ul>
        {/if}
      </aside>
      <div class="cena">
        {#if cartao}
          {#key serie}
            <div class="cartao" class:cartao-que-voa={serie === 1} class:volta={voltando} out:sai>
              <!-- um cartão que quebra ao montar (HTML estranho de um deck antigo) não trava a
                   sessão: aparece um aviso no lugar dele, e os botões continuam valendo -->
              <svelte:boundary onerror={(e, refazer) => { console.error("cartão não abriu", e); refazerPalco = refazer; }}>
                <PalcoCartao cartao={cartaoVisto ?? cartao} {revelado} cheio pe={assunto}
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
      <!-- o que ainda falta nesta matéria, visto de lado: cada resposta leva um traço -->
      <div class="embaixo"><Monte n={Math.max(0, faltam - 1)} /></div>
      <!-- no computador: as matérias que vêm depois -->
      {#if depoisDesta.length}
        <aside class="adiante" aria-label="Depois desta matéria">
          {#each depoisDesta as m, i (m.id)}<div><Monte n={m.n} max={6} semente={i + 5} /><b>{m.nome}</b><span>{m.n.toLocaleString("pt-BR")} {m.n === 1 ? "cartão" : "cartões"}</span></div>{/each}
        </aside>
      {/if}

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
            <button class="mostrar" onclick={revelar}>
              {comCampo ? "Conferir resposta" : "Mostrar resposta"} <kbd>{comCampo ? "Enter" : "Espaço"}</kbd>
            </button>
          {:else}
            {#if explicacao}<p class="explicacao" role="status">{explicacao}</p>{/if}
            {#if linguaDoCartao}{#key cartao.id}<FraseAncora l={linguaDoCartao} frente={cartao.frente} verso={cartao.verso} abrir={fraseAberta} />{/key}{/if}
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
                    <button class="pedir-dica" onclick={() => tirar("suspender")} title="Sai das revisões até você reativar (Matérias, Suspensos)">Deixar de lado</button>
                  </div>
                </div>
              {:else}
                <button class="pedir-dica" onclick={() => (escrevendoDica = true)}>Criar uma dica para este cartão</button>
              {/if}
            {/if}
            <div class="notas" class:duas={notasVisiveis.length === 2} class:ensina={!!ensina} role="group" aria-label="Quão bem você lembrou">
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
                  title="{SIGNIFICA[i]}. {intervalo(cartao, i) === PRONTO ? 'A data não muda' : `Volta em ${cartao.rotulos[i] ?? ''}`}."
                >
                  <span class="nome">{notasVisiveis.length === 2 ? (i > 1 ? "Lembrei" : "Não lembrei") : nome}</span>
                  <span class="intervalo">{ensina && notasVisiveis.length > 2 ? EM_CURTO[i] : intervalo(cartao, i)}</span>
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
        {#if temTempo}<li><button onclick={() => escolher(avancarSozinho)} aria-pressed={avanca}><Icone nome="tocar" tamanho={22} /><span>{avanca ? "Parar de avançar sozinho" : "Avançar sozinho"}<em>No tempo das opções do baralho</em></span><kbd>Shift A</kbd></button></li>{/if}
        <li><button onclick={() => escolher(() => tirar("adiar"))} disabled={ocupado}><Icone nome="amanha" tamanho={22} /><span>Adiar para amanhã<em>Sai só da sessão de hoje</em></span><kbd>-</kbd></button></li>
        <li><button onclick={() => escolher(() => tirar("suspender"))} disabled={ocupado}><Icone nome="pausar" tamanho={22} /><span>Suspender<em>Não volta até você reativar</em></span><kbd>S</kbd></button></li>
        <li><button onclick={() => escolher(pedirExcluir)} disabled={ocupado}><Icone nome="lixo" tamanho={22} /><span>Excluir<em>A nota e todos os cartões dela</em></span><kbd>Ctrl Delete</kbd></button></li>
      </ul>
      <div class="bandeiras" role="group" aria-label="Bandeira">
        {#each CORES.slice(1) as cor, k (cor)}
          <button onclick={() => escolher(() => porBandeira(k + 1))} disabled={ocupado} aria-pressed={bandeira === k + 1} aria-label="Bandeira {cor}" title="Bandeira {cor} (Ctrl {k + 1})"><i style:background={TINTAS[k]}>{k + 1}</i></button>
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

  /* de onde é e quanto falta, ao lado do voltar; o que se pode fazer, à direita */
  .cab { position: relative; z-index: 5; flex: none; display: flex; align-items: center; min-height: 44px; padding: 4px 6px 0; }
  .cab button { min-width: 44px; height: 44px; padding: 0 10px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 0; border-radius: var(--r-controle); background: none; color: var(--grafite); font-size: 1rem; font-weight: 620; cursor: pointer; }
  .cab button:disabled { opacity: 0.4; cursor: default; }
  @media (hover: hover) { .cab button:hover:not(:disabled) { color: var(--tinta); background: var(--ritmo-suave); } }
  .voltar span { display: none; }
  /* uma linha só: com o nome comprido e a tela estreita, a palavra "cartões" cai para a de baixo, que não aparece */
  .onde { flex: 1; min-width: 0; height: 1.35em; overflow: hidden; display: flex; flex-wrap: wrap; column-gap: 0.28em; line-height: 1.35; padding-left: 2px; font-size: 0.9375rem; }
  .par { max-width: 100%; min-width: 0; display: flex; gap: 9px; }
  .onde strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 660; }
  .onde :is(.resta, .oque) { flex: none; color: var(--grafite); font: inherit; white-space: nowrap; }
  .acoes-cab { flex: none; display: flex; }
  .relogio { align-self: center; min-width: 2.6em; padding: 0 6px; text-align: right; color: var(--grafite); font-size: 0.9375rem; }
  .acoes-cab button { padding: 0; }
  .acabou .onde { visibility: hidden; }
  .rec { width: 14px; height: 14px; border-radius: 50%; background: var(--erro); }
  @media (prefers-reduced-motion: no-preference) { .rec { animation: rec 1s ease-in-out infinite alternate; } }
  @keyframes rec { to { opacity: 0.35; } }

  /* a mesa: o cartão ocupa o que sobra entre o alto e os botões; o monte fica embaixo dele */
  .miolo { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .cena { position: relative; flex: 1; min-height: 200px; margin: 8px 16px 0; display: grid; z-index: 2; }
  .cartao { grid-area: 1 / 1; min-width: 0; z-index: 2; }
  /* a altura do monte é sempre a do monte cheio: o cartão não muda de tamanho quando ele baixa */
  .embaixo { flex: none; height: 48px; margin: -2px 24px 0; --fio: var(--campo); }
  .do-cartao, .adiante { display: none; }
  @media (prefers-reduced-motion: no-preference) {
    .cartao { animation: sobe 260ms cubic-bezier(0.2, 0, 0, 1) backwards; }
    .cartao.volta { z-index: 3; animation: volta 300ms cubic-bezier(0.2, 0, 0, 1) backwards; }
    /* do alto do monte até a frente */
    @keyframes sobe { from { transform: translate3d(0, 14px, 0) scale(0.975); opacity: 0.35; } }
    @keyframes volta { from { transform: translate3d(-86%, 10px, 0) rotate(-9deg); opacity: 0; } 40% { opacity: 1; } }
    /* o primeiro veio voando (lib/voo.ts) e já está no lugar: tirar a classe do voo não pode fazê-lo entrar de novo */
    .cartao.cartao-que-voa:not(.volta) { animation: none; }
  }

  :global(.app.foco) { overflow-x: clip; }
  .controles { container-type: inline-size; position: relative; flex: none; display: grid; gap: 8px; align-content: end; min-height: 96px; padding: 12px 16px 20px; }
  .nova-dica { display: flex; gap: var(--e2); }
  .nova-dica input { flex: 1; min-width: 0; min-height: 44px; font: inherit; color: var(--tinta); background: var(--superficie); border: 1px solid var(--campo); border-radius: var(--r-controle); padding: 8px 12px; }
  .nova-dica button, .pedir-dica { min-height: 44px; font: inherit; font-weight: 640; border: 0; background: none; color: var(--tinta); padding: 0 12px; cursor: pointer; text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 5px; }
  .pedir-dica { justify-self: center; font-size: 0.875rem; }
  .clinica { display: grid; justify-items: center; text-align: center; }
  .clinica p { margin: 0; color: var(--grafite); font-size: 0.875rem; font-weight: 560; }
  .clinica-acoes { display: flex; flex-wrap: wrap; justify-content: center; }
  .explicacao { margin: 0; max-width: none; padding: 10px 14px; background: var(--superficie); border: 1px solid var(--linha); border-radius: var(--r-controle); font-size: 0.9375rem; }
  .digitar { display: grid; }
  .digitar input { width: 100%; min-height: 54px; padding: 12px 16px; font: inherit; font-size: 1.125rem; color: var(--tinta); background: var(--superficie); border: 1px solid var(--campo); border-radius: 13px; }
  .digitar input::placeholder { color: var(--grafite); }
  .digitar input:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }

  .mostrar, .primario { width: 100%; min-height: 56px; display: inline-flex; align-items: center; justify-content: center; gap: var(--e3); padding: 0 20px; border: 0; border-radius: 13px; background: var(--marca); color: var(--marca-tinta); font-size: 1.125rem; font-weight: 720; cursor: pointer; transition: transform 90ms; }
  .mostrar { min-height: 64px; }
  .mostrar:active, .primario:active { transform: scale(0.98); }
  .mostrar kbd, .primario kbd { color: inherit; border-color: color-mix(in srgb, currentColor 40%, transparent); }
  .primario .para { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .controles.dificil { min-height: 148px; }
  .controles.clinico { min-height: 170px; }
  /* quatro botões separados: o dedo erra menos. Com dois, vermelho é "Não lembrei" e verde é "Lembrei",
     qualquer que seja a nota escolhida em Ajustes */
  .notas { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .notas.duas { grid-template-columns: 1fr 1fr; }
  /* com a letra do aparelho maior, quatro nomes não cabem na linha: duas de duas */
  @container (max-width: 16.6rem) { .notas { grid-template-columns: 1fr 1fr; } }
  .nota { position: relative; min-width: 0; min-height: 64px; padding: 8px 2px; display: grid; justify-items: center; align-content: center; gap: 4px; border: 0; border-radius: 11px; background: color-mix(in srgb, var(--cor) 15%, var(--papel)); color: var(--tinta); cursor: pointer; transition: background-color 90ms, transform 90ms; }
  .nota:active, .nota.pressionado { background: color-mix(in srgb, var(--cor) 36%, var(--papel)); transform: scale(0.97); }
  .nota:disabled { cursor: progress; }
  .nome { font-size: 1rem; font-weight: 720; line-height: 1.1; white-space: nowrap; color: color-mix(in srgb, var(--cor) 74%, var(--tinta)); }
  .duas .nome { font-size: 1.0625rem; }
  .intervalo { font-size: 0.8125rem; font-weight: 560; line-height: 1.1; white-space: nowrap; }
  .ensina .intervalo { font-stretch: 92%; }
  @container (max-width: 22.9rem) { .ensina .intervalo { font-size: 0.75rem; font-stretch: 80%; } }
  .nota kbd { display: none; }

  .atalhos-caixa { position: fixed; right: var(--e5); bottom: var(--e5); z-index: 30; width: min(460px, calc(100vw - 2 * var(--e4))); max-height: 80vh; overflow: auto; background: var(--folha); border: 1px solid var(--linha); border-radius: 22px; padding: var(--e4) var(--e5); }
  .atalhos-cab { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--e3); }
  .atalhos-cab button { font: inherit; border: 0; background: none; color: var(--grafite); cursor: pointer; }

  /* o fim (a forma é de lib/Fecho.svelte): o número grande e o rótulo embaixo, lado a lado */
  .placar { display: flex; flex-wrap: wrap; gap: 14px 28px; margin: 22px 0 0; }
  .placar > span { min-width: 0; display: grid; align-content: start; justify-items: start; gap: 6px; font-size: 0.875rem; line-height: 1.2; color: var(--grafite); }
  .placar b { display: flex; align-items: center; gap: 3px; color: var(--tinta); font-size: 1.5625rem; line-height: 1; font-weight: 720; font-stretch: 112%; letter-spacing: -0.02em; white-space: nowrap; }
  /* o foguinho aceso antes dos dias seguidos: o dia contou */
  .placar .com-chama :global(.chama) { width: 0.85em; height: 0.85em; }
  .elos-fim { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 24px; margin: 0; }
  .elos-fim .v-elo { font-size: 0.96875rem; }
  .gravacao { margin: 14px 0 0; font-size: 0.875rem; color: var(--grafite); }
  .lembranca { margin: 22px 0 0; padding-top: 16px; border-top: 1px solid var(--linha); font-size: 0.9375rem; line-height: 1.4; color: var(--grafite); }
  .lembranca q { display: block; margin-top: 4px; quotes: none; color: var(--tinta); font-size: 1.1875rem; line-height: 1.3; font-weight: 640; }
  /* a lista do que errou só onde sobra tela; no celular, "Rever" mostra os mesmos cartões */
  .errados { display: none; }
  .vazia { width: 100%; max-width: 520px; margin: auto; padding: 24px 20px; }
  .vazia h1 { margin: 0; font-size: clamp(min(2.125rem, 10.63vw), 10vw, 2.875rem); line-height: 1.04; font-weight: 740; font-stretch: 112%; letter-spacing: -0.025em; text-wrap: balance; }
  .vazia p { margin: 14px 0 0; font-size: 1.0625rem; color: var(--grafite); }
  .acoes-vazia { position: relative; display: grid; gap: 4px; margin-top: 34px; }
  .info { margin: 0 0 12px; }
  .info div { display: flex; justify-content: space-between; gap: 16px; padding: 9px 0; border-bottom: 1px solid var(--linha); }
  .info dt { color: var(--grafite); }
  .info dd { margin: 0; text-align: right; font-weight: 620; }
  .bandeiras { display: flex; justify-content: space-between; padding: 8px 0 4px; }
  :global(:root[data-apertada]) .bandeiras { margin-inline: -16px; }
  .bandeiras button { min-width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; cursor: pointer; }
  .bandeiras i { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 50%; color: #171a2c; font: 700 min(0.875rem, 5vw)/1 inherit; font-style: normal; }
  .bandeiras [aria-pressed=true] i { box-shadow: 0 0 0 2px var(--papel), 0 0 0 4px var(--tinta); }

  .cartao-falhou { height: 100%; display: grid; align-content: center; justify-items: center; gap: var(--e3); padding: var(--e5); text-align: center; background: var(--superficie); border: 1px solid var(--linha); border-radius: 16px; }
  .cartao-falhou p { margin: 0; color: var(--grafite); max-width: 40ch; }
  .cartao-falhou strong { color: var(--tinta); }

  /* preso ao topo dos botões, e não ao pé da janela: no computador os botões ficam no meio da tela, e o
     aviso caía em cima de Difícil e Bom */
  .aviso { position: absolute; z-index: 20; inset-inline: 16px; bottom: calc(100% + 6px); margin-inline: auto; width: fit-content; max-width: calc(100% - 32px); pointer-events: none; padding: 11px 16px; border-radius: 12px; background: var(--tinta); color: var(--papel); font-size: 0.875rem; font-weight: 620; text-align: center; }

  /* no computador, o número da tecla no canto, sem moldura */
  @media (min-width: 45em) and (hover: hover) {
    .nota kbd { position: absolute; top: 7px; right: 9px; display: block; min-width: 0; padding: 0; border: 0; line-height: 1; font-size: 0.8125rem; color: inherit; opacity: 0.85; }
    .nota:hover:not(:active) { background: color-mix(in srgb, var(--cor) 23%, var(--papel)); }
  }
  @media (pointer: coarse), (max-width: 45em) { .mostrar kbd, .primario kbd { display: none; } }
  /* tela muito estreita (ou letra do sistema ampliada) */
  @media (max-width: 21.9em) { .nome { font-size: 0.9375rem; } .cena { margin-inline: 12px; } .embaixo { margin-inline: 18px; } .controles { padding-inline: 12px; } }
  /* celular deitado, zoom de 200%: a página rola em vez de espremer o cartão */
  @media (max-height: 34em) {
    .estudo { height: auto; min-height: 100dvh; }
    .embaixo { height: 24px; overflow: hidden; }
    .controles { min-height: 0; padding-bottom: 12px; }
    .nota { height: 56px; }
    .mostrar { min-height: 56px; }
  }
  @media (min-width: 45em) {
    .estudo { max-width: 752px; }
    .cab { padding: 12px 10px 0; }
    .miolo { flex: none; margin-block: auto; }
    .cena { flex: none; height: min(clamp(400px, 56dvh, 620px), calc(100dvh - 250px)); }
    .controles { min-height: 100px; align-content: start; padding-top: 14px; }
    .mostrar { justify-self: center; width: auto; min-width: 300px; min-height: 56px; }
    .nota { height: 60px; border-radius: 12px; }
    .nome { font-size: 1.03125rem; }
  }
  /* computador: três colunas. À esquerda, de onde é o cartão e o que fazer com ele; à direita, o que vem depois */
  @media (min-width: 60em) {
    .estudo { max-width: none; }
    .cab { padding: 14px clamp(14px, 1.8vw, 28px) 0; }
    .voltar span { display: inline; }
    .onde { padding-left: 10px; }
    .miolo { width: 100%; display: grid; grid-template-columns: minmax(140px, 220px) minmax(0, 720px) minmax(140px, 220px); grid-template-rows: auto auto auto; column-gap: clamp(20px, 2.6vw, 44px); justify-content: center; padding: 0 clamp(14px, 1.8vw, 28px) 2vh; }
    .cena { grid-area: 1 / 2; margin: 0; }
    /* aqui o assunto está na coluna da esquerda */
    .cena :global(.pe) { display: none; }
    .embaixo { grid-area: 2 / 2; margin: -2px 12px 0; --jog: 6px; }
    .controles { grid-area: 3 / 2; padding: 14px 0 0; }
    .do-cartao { grid-area: 1 / 1; display: flex; flex-direction: column; justify-content: space-between; padding: 26px 0 6px; text-align: right; }
    .do-cartao p { margin: 0; font-size: 0.9375rem; font-weight: 600; overflow-wrap: anywhere; }
    .do-cartao ul { list-style: none; margin: auto 0 0; padding: 0; }
    .do-cartao button { width: 100%; min-height: 34px; display: flex; align-items: center; justify-content: flex-end; gap: 10px; padding: 0 4px 0 0; border: 0; border-radius: 7px; background: none; color: var(--grafite); font-size: 0.90625rem; font-weight: 560; white-space: nowrap; cursor: pointer; }
    .do-cartao button:hover:not(:disabled) { color: var(--tinta); }
    .do-cartao kbd { min-width: 24px; text-align: center; }
    .adiante { grid-area: 1 / 3 / 3 / 4; display: flex; flex-direction: column; justify-content: flex-end; gap: 22px; padding-bottom: 6px; --fio: var(--campo); }
    .adiante div { display: grid; font-size: 0.90625rem; }
    .adiante :global(.monte) { width: min(150px, 100%); margin-bottom: 10px; }
    .adiante b { font-weight: 640; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .adiante span { color: var(--grafite); }
    .errados { display: block; margin-top: 26px; max-width: 560px; }
    .errados h2 { margin: 0 0 6px; font-size: 1rem; font-weight: 680; }
    .errados ul { list-style: none; margin: 0; padding: 0; }
    .errados li { display: flex; gap: 16px; padding: 7px 0; border-bottom: 1px solid var(--linha); font-size: 0.9375rem; line-height: 1.35; }
    .errados li b, .errados li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .errados li b { font-weight: 600; }
    .errados li span { color: var(--grafite); }
    .errados p { margin: 6px 0 0; font-size: 0.875rem; color: var(--grafite); }
    .primario { width: auto; min-width: 220px; }
    .elos-fim { justify-content: flex-start; gap: 0 28px; }
    /* entre duas matérias, o que errou fica no elo: a tela é dos montes */
    :global(.fim.pausa) .errados { display: none; }
  }
  /* monitor grande: o cartão cresce com a janela, na mesma proporção que tem num notebook */
  @media (min-width: 120em) {
    .miolo { grid-template-columns: minmax(200px, 300px) minmax(0, clamp(720px, 37.5vw, 1040px)) minmax(200px, 300px); }
    .cena { height: min(clamp(400px, 58dvh, 900px), calc(100dvh - 250px)); }
  }
  @media (min-width: 60em) and (max-height: 41.25em) { .errados { display: none; } .cena { height: calc(100dvh - 214px); } }
</style>
