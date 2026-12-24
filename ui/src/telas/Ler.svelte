<!--
  Ritfer: Ler. A biblioteca de textos, o leitor (palavras pintadas pelo que a pessoa já
  sabe, toque para ver o significado, marcar "já sei" ou separar para a fábrica), o texto
  colado com a cobertura e o teste rápido que semeia as palavras conhecidas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lib/lingua/atual.svelte";
  import NaLingua from "../lib/lingua/NaLingua.svelte";
  import { onMount, tick, untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import Fabrica from "../lib/idioma/Fabrica.svelte";
  import Semente from "../lib/idioma/Semente.svelte";
  import Producao from "../lib/idioma/Producao.svelte";
  import Ordenar from "../lib/idioma/Ordenar.svelte";
  import PalavrasDoDia from "../lib/idioma/PalavrasDoDia.svelte";
  import { listaGuardada } from "../lib/idioma/palavrasDoDia";
  import { prepararTexto, type TextoDeFora } from "../lib/idioma/textoDeFora";
  import Icone from "../lib/Icone.svelte";
  import Folha from "../lib/Folha.svelte";
  import { imersao } from "../lib/imersao.svelte";
  import Dica from "../lib/Dica.svelte";
  import { fatias } from "../lib/fatias";
  import { appConhece, CONHECIDOS, cobertura, coberturaFixa, conhecimento, lema, marcar, recalcular, testeFeito, type Conhecimento, type EstadoPalavra } from "../lib/idioma/conhecidas";
  import { dicionario, formas, frequencia, textos, type Texto, type Verbete } from "../lib/idioma/pacote";
  import { apoioDaTela } from "../lib/lingua/apoio.svelte";
  import { nomeDaClasse } from "../lib/lingua/classes";
  import { antesDe, pelaFrase } from "../lib/lingua/sentido";
  import { achar, tokensDe } from "../lib/lingua/conteudo";
  import { mp3DaFala } from "../lib/lingua/som";
  import type { Token } from "../lib/lingua/texto";
  import TextoLingua from "../lib/lingua/TextoLingua.svelte";
  import { ouvirFala } from "../lib/lingua/tocador";
  import TocadorFrases from "../lib/pratica/TocadorFrases.svelte";
  import { EM_INGLES } from "../lib/idioma/ia";
  import ExplicarIa from "../lib/pratica/ExplicarIa.svelte";
  import { corridoDe, dividir, etiquetaDoTema, frasesDoTexto, type FraseTexto } from "../lib/pratica/leitura";
  import { NOME_NIVEL } from "../lib/pratica/conteudo";
  import { guardarCandidato, cronometro } from "../lib/pratica/armazem";
  import { destacar } from "../lib/pratica/destaques";
  import { parar as pararAudio } from "../lib/pratica/audio";
  import { adivinharSignificado, camposIdioma, frenteHtml, usarNotaIdioma, versoHtml, type Rascunho } from "../lib/idioma/fabrica";
  import { nucleo, type Baralho } from "../lib/nucleo";
  import { camada } from "../lib/voltar";
  import { rascunho } from "../lib/rascunho";
  import AvisoRascunho from "../lib/AvisoRascunho.svelte";
  import { lerObjetivo } from "../lib/objetivo";
  import { registrarMarco } from "../lib/marcos";

  let { onpraticar, abrirTexto = null, deFora = null, onrecebido }: {
    onpraticar?: (ex: string, arg?: string, texto?: string) => void; abrirTexto?: string | null;
    /** o texto que chegou de fora (#ler=, de um Atalho do iOS ou de um link), lido uma vez ao abrir */
    deFora?: TextoDeFora | null; onrecebido?: () => void;
  } = $props();
  type Vista = { nome: "biblioteca" } | { nome: "leitor"; texto: Texto } | { nome: "colar" } | { nome: "fabrica"; alvos: string[]; de?: "palavras" } | { nome: "semente" } | { nome: "producao" } | { nome: "ordenar" } | { nome: "palavras" };
  let vista = $state<Vista>({ nome: "biblioteca" });
  let k = $state.raw<Conhecimento | null>(null);
  let lista = $state.raw<Texto[]>([]);
  let erro = $state("");
  /** os textos e o que a pessoa sabe já chegaram: a biblioteca aparece inteira, de uma vez */
  let carregado = $state(false);
  onMount(async () => {
    // o texto de fora abre já, antes do pacote: as palavras ganham as cores quando o conhecimento chega
    const fora = untrack(() => deFora);
    if (fora) {
      if (fora.texto) abrirColado(fora.texto, "Texto recebido", fora.aviso);
      else { avisoEntrada = fora.aviso; vista = { nome: "colar" }; }
      onrecebido?.();
    }
    try {
      [k, lista, postos] = await Promise.all([conhecimento(), textos(), frequencia()]);
      // a volta de um exercício que saiu do leitor: o mesmo texto aberto de novo
      const t = abrirTexto ? lista.find((x) => x.id === abrirTexto) : undefined;
      if (t) abrir(t);
      carregado = true;
    } catch (e) {
      erro = `Não consegui abrir os textos de ${lingua.nome}: ${(e as Error).message}`;
    }
  });

  // ---------------------------------------------------------------- biblioteca
  // a biblioteca abre no nível do objetivo (Ajustes), quando houver
  let nivel = $state<string>(lerObjetivo()?.nivel?.slice(0, 2) ?? "todos");
  let fonte = $state("todas");
  let busca = $state("");
  let filtrando = $state(false);
  /** na tela larga os dois filtros cabem ao lado da busca, sempre à vista */
  const LARGA = new MediaQuery("(min-width: 68.75em)");
  let pagina = $state(1);
  const FONTES: Record<string, { nome: string; e: (t: Texto) => boolean }> = {
    todas: { nome: "Todos os tipos", e: () => true },
    ritfer: { nome: "Dia a dia", e: (t) => !t.fonte },
    historias: { nome: "Histórias", e: (t) => /^(StoryWeaver|African Storybook)/.test(t.fonte ?? "") },
    voa: { nome: "Notícias simples", e: (t) => (t.fonte ?? "").startsWith("VOA") },
  };
  /** só os tipos que a língua tem */
  const tipos = $derived(Object.entries(FONTES).filter(([, f]) => lista.some(f.e)));
  let ordem = $state<"facil" | "nivel">("facil");
  /** quantos filtros estão ligados, para dizer no botão do celular */
  const escolhas = $derived(Number(fonte !== "todas") + Number(ordem !== "facil"));
  const NIVEIS = ["A1", "A2", "B1", "B2"];
  const nivelDito = (n: string) => (NOME_NIVEL[n] ? `${n} (${NOME_NIVEL[n]})` : n);
  /** sem o teste e sem cartões que bastem, "17% conhecido" fala do app, não da pessoa: vale o nível */
  const conhece = $derived(!!k && appConhece(k));
  const teste = $derived(k ? testeFeito(k) : null);
  /** a cobertura de cada texto, para ordenar e mostrar. São centenas de textos: a primeira conta vai em fatias,
   *  sem travar a tela, e só para quem vê a porcentagem. A de antes vale até a nova chegar. */
  let coberturas = $state.raw<Map<string, number>>(new Map());
  $effect(() => {
    const quem = k, ls = lista;
    if (!quem || !conhece || !ls.length) return;
    let vale = true;
    void (async () => {
      const folga = fatias(), m = new Map<string, number>();
      for (const t of ls) {
        const p = folga(); if (p) { await p; if (!vale) return; }
        m.set(t.id, coberturaFixa(t, () => corridoDe(t), quem).pct);
      }
      coberturas = m;
    })();
    return () => { vale = false; };
  });
  /** o nível mais alto em que ao menos metade dos textos tem 90% das palavras conhecidas */
  const combina = $derived.by(() => {
    if (!teste) return null;
    let bom = "A1";
    for (const n of NIVEIS) {
      const l = lista.filter((t) => t.nivel === n);
      if (!l.length) continue;
      if (l.filter((t) => (coberturas.get(t.id) ?? 0) >= 90).length * 2 < l.length) break;
      bom = n;
    }
    return bom;
  });
  const porNivel = (a: Texto, b: Texto) => NIVEIS.indexOf(a.nivel) - NIVEIS.indexOf(b.nivel);
  /** do mais fácil ao mais difícil: pelo que a pessoa conhece ou, sem saber isso, pelo nível e tamanho */
  const maisFacil = (a: Texto, b: Texto) => conhece ? (coberturas.get(b.id) ?? 0) - (coberturas.get(a.id) ?? 0) : porNivel(a, b) || a.n - b.n;
  const filtrados = $derived(lista.filter((t) =>
    (nivel === "todos" || t.nivel === nivel) && FONTES[fonte].e(t) &&
    (!busca.trim() || `${t.titulo} ${t.titulo_pt} ${t.tema ?? ""}`.toLowerCase().includes(busca.trim().toLowerCase())))
    .sort((a, b) => ordem === "facil" ? maisFacil(a, b) : porNivel(a, b) || a.titulo.localeCompare(b.titulo)));
  const visiveis = $derived(filtrados.slice(0, pagina * 24));
  $effect(() => { void nivel; void fonte; void busca; pagina = 1; });
  const coberturaDe = (t: Texto) => coberturas.get(t.id) ?? null;
  const contagem = $derived(k?.contagem());
  /** o texto sugerido: o que ele mais entende entre os que ainda não leu */
  const sugerido = $derived.by(() => {
    if (!k || busca) return null;
    const l = filtrados.filter((t) => !lidos.has(t.id)).sort(maisFacil);
    // feito o teste, o convite é do nível que combina, e não o mais fácil de todos
    return l.find((t) => t.nivel === combina) ?? l[0] ?? null;
  });
  /** as primeiras palavras do texto, para o cartão mostrar o que se vai ler */
  const comeco = (t: string) => { const l = t.replace(/\s+/g, " ").trim(); return l.length <= 110 ? l : `${l.slice(0, 110).replace(/\s+\S*$/, "")}…`; };
  /** 120 palavras por minuto; em japonês, 250 letras */
  const minutosDe = (t: Texto) => Math.max(1, Math.round(t.n / (lingua.id === "ja" ? 250 : 120)));
  const tamanhoDe = (t: Texto) => `${t.n.toLocaleString("pt-BR")} ${lingua.id === "ja" ? "letras" : "palavras"}`;
  // o texto aberto ganha a tela: as barras saem, e o tocador e a palavra ficam embaixo
  let ajustando = $state(false);
  let maisPalavra = $state(false);
  $effect(() => { void escolhida?.lema; maisPalavra = false; });
  $effect(() => (vista.nome === "biblioteca" ? undefined : imersao.entrar()));
  // o voltar do sistema: primeiro fecha a palavra, depois a vista
  $effect(() => (vista.nome === "biblioteca" ? undefined : camada(sairDaVista)));
  /** onde a lista estava, para voltar ao mesmo lugar */
  let alturaLista = 0;
  function sairDaVista() {
    escolhida = null;
    if (vista.nome === "fabrica" && vista.de === "palavras") { vista = { nome: "palavras" }; return; }
    vista = { nome: "biblioteca" };
    void tick().then(() => scrollTo({ top: alturaLista, behavior: "instant" }));
  }
  /** o app ainda não sabe o bastante desta pessoa, ou nenhum texto passa de 90%, e o teste nunca foi feito: a tela começa por ele */
  let avisoDispensado = $state((() => { try { return !!localStorage.getItem("ritfer:aviso-nivel"); } catch { return false; } })());
  const nadaAlcancavel = $derived(!avisoDispensado && !!k && !teste && (!conhece || (coberturas.size > 0 && Math.max(...coberturas.values()) < 90)));
  function dispensarAviso() {
    avisoDispensado = true;
    try { localStorage.setItem("ritfer:aviso-nivel", "1"); } catch { /* vale só agora */ }
  }
  /** as palavras mais comuns continuam tocáveis, mas sem o sublinhado de "nova":
   *  sublinhar tudo é o mesmo que não sublinhar nada */
  const COMUNS = new Set("a an the i you he she it we they me him her us them my your his its our their this that these those is are was were be been am do does did have has had will would can could shall should may might must to of in on at by for with from up down out over into about as and or but so if not no yes there here then than when where what who which how why all some any one two very too also just only even lot lots much many more most get got go went come came see saw say said make made take took know think want like look".split(" "));

  /** nas outras línguas, as 120 primeiras da lista de frequência */
  let postos = $state.raw<Map<string, number>>(new Map());
  const comum = (w: string) => (lingua.id === "en" ? COMUNS.has(w) : (postos.get(w) ?? 1e9) <= 120);

  // ---------------------------------------------------------------- leitor
  let destacadas = $state(new Set<string>());
  let escolhida = $state<{ w: string; lema: string; verbete: Verbete | null; /** outras palavras com a mesma grafia */ tambem: { chave: string; verbete: Verbete }[]; formas: string[]; frase: number | null; pos: number } | null>(null);
  const temPalavra = $derived(vista.nome === "leitor" && !!escolhida);
  $effect(() => (temPalavra ? camada(() => (escolhida = null)) : undefined));
  let separadas = $state<string[]>([]);
  let guardadas = $state(new Set<string>());
  let mostrarTraducao = $state(false);
  /** as frases do texto aberto, com o áudio gravado de cada uma quando existe */
  let frasesLeitor = $state.raw<FraseTexto[]>([]);
  let fraseAtual = $state(-1);
  const paragrafosLeitor = $derived.by(() => {
    const ps: { f: FraseTexto; n: number }[][] = [];
    frasesLeitor.forEach((f, n) => (ps[f.p] ??= []).push({ f, n }));
    return ps.filter(Boolean);
  });
  // lema -> formas (o formas.json vai de forma para lema; aqui ao contrário, para mostrar a conjugação)
  let formasDoLema: Map<string, string[]> | null = null;
  async function formasDe(l: string): Promise<string[]> {
    if (!formasDoLema) {
      formasDoLema = new Map();
      for (const [forma, bases] of Object.entries(await formas())) for (const base of [bases].flat()) (formasDoLema.get(base) ?? formasDoLema.set(base, []).get(base)!).push(forma);
    }
    // só as formas que aparecem na lista de frequência: tira as raras ou erradas do dicionário (goed)
    const freq = await frequencia();
    const lista = (formasDoLema.get(l) ?? []).filter((x) => x !== l && freq.has(x));
    return [l, ...lista.sort((a, b) => a.length - b.length)].slice(0, 6);
  }
  const lemaDe = (tk: Token) => tk.lema ?? lema(tk.t);
  async function tocarPalavra(tk: Token, frase: number | null = null, el: HTMLElement | null = null, pos = -1) {
    const w = tk.t, l = lemaDe(tk), [d, fs] = await Promise.all([dicionario(), formas()]);
    // a forma de dicionário já vem escolhida pela frase ("she saw" é "see"); as outras leituras ficam em "também"
    const a = achar(d, fs, w, l);
    const v = a?.verbete ?? d[l] ?? d[w.toLowerCase()] ?? null, fr = frase === null ? undefined : frasesLeitor[frase];
    // o sentido que ela tem nesta frase vem na frente: "a cough" é tosse, e não tossir
    const aqui = v && fr ? pelaFrase(v, { lingua: lingua.id, palavra: w, lema: l, antes: antesDe(tokensDe(apoioDaTela(), fr.t), pos), pt: fr.pt }) : v;
    escolhida = { w, lema: l, verbete: aqui, tambem: a?.tambem ?? [], formas: await formasDe(l), frase, pos };
    tocada = el;
    void manterAVista();
  }
  /** a definição, que é em inglês, só ajuda quem estuda inglês; nas outras línguas ela aparece quando falta a tradução */
  const definicaoDe = (s: Verbete["sentidos"][number] | undefined) => (s && (lingua.id === "en" || !s.pt.length) ? s.defs?.[0] ?? "" : "");
  /** ela fica à vista sem tradução ou em texto de B1 para cima; senão, em "Mais sobre a palavra" */
  const defAVista = $derived(!escolhida?.verbete?.sentidos[0]?.pt.length || (vista.nome === "leitor" && !["A1", "A2"].includes(vista.texto.nivel)));
  let tocada: HTMLElement | null = null;
  /** A palavra tocada nunca sai da tela. No celular o painel ocupa a parte de baixo: a linha sobe
   *  até ficar acima dele. No computador ele fica ao lado, e só há o que rolar se a linha já
   *  estava cortada. A conta usa a coluna do painel (.lado), que não se mexe na animação dele. */
  async function manterAVista() {
    await tick();
    const lado = document.querySelector<HTMLElement>(".lado");
    if (!tocada?.isConnected || !lado) return;
    const r = tocada.getBoundingClientRect(), l = lado.getBoundingClientRect();
    const embaixo = l.left < r.right && l.right > r.left;
    const teto = (document.querySelector(".cab")?.getBoundingClientRect().bottom ?? 0) + 6;
    const chao = innerHeight - (embaixo ? lado.offsetHeight : 0) - 14;
    const anda = r.bottom > chao ? r.bottom - chao : r.top < teto ? r.top - teto : 0;
    if (anda) scrollBy({ top: anda, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
  /** toque entre duas palavras (no espaço ou na margem da linha): vale a palavra mais próxima,
   *  se estiver a até 20 px; palavras curtas como "I" e "is" têm poucos px de largura no celular */
  function tocarPerto(no: HTMLElement) {
    const aoTocar = (ev: MouseEvent) => {
      if ((ev.target as HTMLElement).closest(".palavra")) return;
      let melhor: HTMLElement | null = null, menor = 21;
      for (const b of no.querySelectorAll<HTMLElement>(".palavra")) {
        const r = b.getBoundingClientRect();
        if (ev.clientY < r.top - 4 || ev.clientY > r.bottom + 4) continue;
        const dx = ev.clientX < r.left ? r.left - ev.clientX : ev.clientX > r.right ? ev.clientX - r.right : 0;
        if (dx < menor) { menor = dx; melhor = b; }
      }
      melhor?.click();
    };
    no.addEventListener("click", aoTocar);
    return { destroy: () => no.removeEventListener("click", aoTocar) };
  }
  function ouvir(texto: string) { void ouvirFala(undefined, texto); }
  // o cartão com um toque: a frase do próprio texto, a palavra em negrito, o significado do
  // dicionário (nível 2) e o áudio da frase, quando o texto tem; vai para o baralho da fábrica
  /** palavra -> o aviso de quando o cartão dela aparece */
  let criadasJa = $state(new Map<string, string>());
  let criadasAqui = $state(0);
  let avisoCartao = $state("");
  /** O cartão novo entra hoje? Só se o limite de novos do baralho cobre todos os que esperam nele. */
  async function quandoAparece(deck: number): Promise<string> {
    try {
      const achar = (l: Baralho[]): Baralho | undefined => { for (const x of l) { const y = x.id === deck ? x : achar(x.filhos); if (y) return y; } };
      const [b, esperam] = await Promise.all([nucleo.baralhos(), nucleo.buscar(`did:${deck} is:new -is:suspended -is:buried`, 1)]);
      return (achar(b.baralhos)?.novos ?? 0) >= esperam.total ? "Guardada. Aparece no estudo de hoje." : "Guardada. Entra nos próximos dias, com os cartões novos.";
    } catch { return "Guardada."; }
  }
  let criandoJa = $state(false);
  async function cartaoJa() {
    if (!escolhida || escolhida.frase === null || vista.nome !== "leitor") return;
    const fr = frasesLeitor[escolhida.frase];
    const sentido = escolhida.verbete?.sentidos[0];
    if (!fr || !sentido) return;
    criandoJa = true;
    avisoCartao = "";
    try {
      const destaque = fr.pt ? adivinharSignificado(fr.pt, escolhida.verbete) : -1;
      const r: Rascunho = {
        alvo: escolhida.lema, forma: escolhida.w, destaquePt: destaque >= 0 ? [destaque] : [], nivel: 2, sentido: 0,
        frase: { t: fr.t, pt: fr.pt ?? "", id: "leitor", autor: "", ptId: "", ptAutor: "", nativo: true },
        definicao: definicaoDe(sentido), significados: sentido.pt.slice(0, 3).join(" / "), ipa: escolhida.verbete?.ipa ?? "",
      };
      let som: string | undefined;
      const mp3 = await mp3DaFala(lingua.id, fr.a).catch(() => null);
      if (mp3) {
        try {
          const bytes = new Uint8Array(await mp3.arrayBuffer());
          let bin = "";
          for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          const h = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(fr.t));
          const hex = [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
          som = await nucleo.midiaAdicionar(`ritfer-leitor-${hex.slice(0, 16)}.mp3`, btoa(bin));
        } catch { som = undefined; }
      }
      const baralho = localStorage.getItem("ritfer:fabrica-baralho") || "Ritfer::Fábrica";
      const tema = vista.texto.tema;
      const etq = ["ritfer-fabrica", "fonte::leitor", "nivel-2", ...(tema ? [etiquetaDoTema(tema)] : [])];
      const criada = usarNotaIdioma() ? await nucleo.notaIdiomaCriar(baralho, camposIdioma(r, som), etq)
        : await nucleo.notaCriar(baralho, frenteHtml(r, som), versoHtml(r), etq);
      criadasJa = new Map(criadasJa).set(r.alvo, await quandoAparece(criada.deck_id));
      criadasAqui++;
      k = await recalcular();
    } catch (e) {
      avisoCartao = `O cartão não foi criado: ${(e as Error).message}`;
    } finally {
      criandoJa = false;
      void manterAVista();
    }
  }
  async function guardarEscolhida() {
    if (!escolhida || vista.nome !== "leitor") return;
    const fr = escolhida.frase !== null ? frasesLeitor[escolhida.frase]?.t ?? "" : "";
    await guardarCandidato({ lema: escolhida.lema, forma: escolhida.w, frase: fr, fonte: `Texto: ${vista.texto.titulo}` });
    guardadas = new Set([...guardadas, escolhida.lema]);
  }
  // preferências de leitura deste aparelho
  interface PrefLeitura { tamanho: number; entrelinha: number; marcar: boolean; serifa: boolean; largura: number }
  const CHAVE_LEITURA = "ritfer:leitura";
  let prefLeitura = $state<PrefLeitura>((() => {
    const padrao: PrefLeitura = { tamanho: 1, entrelinha: 1.85, marcar: true, serifa: false, largura: 64 };
    try { return { ...padrao, ...JSON.parse(localStorage.getItem(CHAVE_LEITURA) ?? "{}") }; } catch { return padrao; }
  })());
  function mudarLeitura(m: Partial<PrefLeitura>) {
    prefLeitura = { ...prefLeitura, ...m };
    try { localStorage.setItem(CHAVE_LEITURA, JSON.stringify(prefLeitura)); } catch { /* vale só agora */ }
  }
  // textos lidos (abertos por 20 s ou mais), para as séries do mesmo tema; ficam neste aparelho
  const CHAVE_LIDOS = "ritfer:textos-lidos" + (lingua.id === "en" ? "" : `-${lingua.id}`);
  let lidos = $state(new Set<string>((() => { try { return JSON.parse(localStorage.getItem(CHAVE_LIDOS) ?? "[]") as string[]; } catch { return []; } })()));
  function marcarLido(id: string) {
    if (lidos.has(id)) return;
    lidos = new Set(lidos).add(id);
    try { localStorage.setItem(CHAVE_LIDOS, JSON.stringify([...lidos])); } catch { /* vale só agora */ }
  }
  // o tempo de leitura conta enquanto o leitor está aberto e a janela está à vista
  $effect(() => {
    if (vista.nome !== "leitor") return;
    const parar = cronometro("leitura");
    const id = vista.texto.id;
    const texto = vista.texto;
    const marca = setTimeout(() => {
      marcarLido(id);
      // marcos reais: o primeiro texto lido com 95% ou mais das palavras conhecidas; uma série completa
      const c = k ? coberturaFixa(texto, () => corridoDe(texto), k) : null;
      if (c && c.pct >= 95) registrarMarco("texto-95", `Primeiro texto lido com 95% das palavras conhecidas: ${texto.titulo}`);
      const sr = serie(texto);
      if (sr && sr.lidos >= sr.total) registrarMarco(`serie:${texto.tema}`, `Série completa: ${texto.tema}`);
    }, 20000);
    return () => { clearTimeout(marca); parar(); pararAudio(); };
  });
  /** a série do tema: quantos textos do mesmo tema (e fonte) há e quantos já foram lidos */
  function serie(t: Texto): { total: number; lidos: number } | null {
    if (!t.tema) return null;
    const mesmos = lista.filter((x) => x.tema === t.tema && x.fonte === t.fonte);
    return mesmos.length > 1 ? { total: mesmos.length, lidos: mesmos.filter((x) => lidos.has(x.id)).length } : null;
  }
  async function jaSei(l: string, sim: boolean) {
    k = await marcar([{ t: sim ? "ja_sei" : "nao_sei", lema: l }]);
    separadas = separadas.filter((x) => x !== l);
    escolhida = null;
  }
  /** o tema do texto de onde vieram as palavras separadas: os cartões ganham a etiqueta tema:: */
  let temaDasSeparadas = $state<string | null>(null);
  function separar(l: string) {
    if (vista.nome === "leitor" && vista.texto.tema) temaDasSeparadas = vista.texto.tema;
    separadas = separadas.includes(l) ? separadas.filter((x) => x !== l) : [...separadas, l];
  }
  const estadoDe = (tk: Token): EstadoPalavra => k?.estados.get(lemaDe(tk)) ?? "nova";
  function classeDe(tk: Token, atual: boolean): string {
    const e = estadoDe(tk);
    return `${e === "nova" && comum(tk.t.toLowerCase()) ? "comum" : e}${separadas.includes(lemaDe(tk)) ? " separada" : ""}${atual ? " atual" : ""}`;
  }
  const ROTULO: Record<EstadoPalavra, string> = {
    aprendida: "Você já aprendeu esta palavra num cartão", estudando: "Está num cartão que você estuda",
    sei: "Você marcou que já sabe", vista: "Aparece nos seus cartões", suposta: "Está entre as mais comuns que o teste indicou",
    nova: "Palavra nova para você",
  };

  /** o que se sabe da palavra, com a conta dos cartões na mesma frase */
  function sobrePalavra(e: EstadoPalavra, quantos = 0): string {
    if (e === "nova" && soNome) return "Nome próprio";
    if (quantos < 2) return ROTULO[e];
    return e === "aprendida" ? `Você já aprendeu esta palavra em ${quantos} cartões` : e === "estudando" ? `Está em ${quantos} cartões que você estuda` : e === "vista" ? `Aparece em ${quantos} cartões seus` : ROTULO[e];
  }
  /** O texto só pelo teclado: as setas andam pelas palavras e o Enter guarda a que está aberta. */
  const podeGuardar = $derived(!!escolhida && escolhida.frase !== null && !!escolhida.verbete?.sentidos[0] && !criadasJa.has(escolhida.lema));
  function teclaNoTexto(e: KeyboardEvent) {
    if (vista.nome !== "leitor" || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || document.querySelector("dialog[open]")) return;
    const alvo = e.target as HTMLElement, noTexto = !!alvo.closest?.(".corpo .palavra");
    if (!noTexto && alvo.closest?.("button, a, input, textarea, select, audio, [contenteditable], [role=radio]")) return;
    if (e.key === "Enter") {
      if (!podeGuardar || criandoJa || e.repeat || (noTexto && !alvo.classList.contains("atual"))) return;
      e.preventDefault();
      void cartaoJa();
      return;
    }
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const ps = [...document.querySelectorAll<HTMLElement>(".corpo .palavra")];
    const de = noTexto ? ps.indexOf(alvo.closest<HTMLElement>(".palavra")!) : ps.findIndex((x) => x.classList.contains("atual"));
    const cabeca = document.querySelector(".cab")?.getBoundingClientRect().bottom ?? 0;
    // sem palavra aberta, começa na primeira que está à vista
    const para = de < 0 ? ps.find((x) => x.getBoundingClientRect().top >= cabeca) : ps[de + (e.key === "ArrowRight" ? 1 : -1)];
    if (!para) return;
    e.preventDefault();
    para.focus({ preventScroll: true });
    para.click();
  }

  /** Kenta, Lisboa: nome de gente ou de lugar não é "palavra nova", e o cartão deixa de ser o passo principal. */
  const soNome = $derived(!!escolhida?.verbete?.sentidos.length && escolhida.verbete.sentidos.every((s) => s.classe === "name"));

  // ---------------------------------------------------------------- colar
  let colado = $state("");
  // o que foi colado e ainda não virou leitura volta ao reabrir (lib/rascunho.ts)
  const guardaColado = rascunho<string>("ler-colar");
  let coladoVoltou = $state(false);
  $effect(() => {
    if (vista.nome !== "colar") return;
    untrack(() => { const antes = colado ? null : guardaColado.ler(); if (antes) { colado = antes; coladoVoltou = true; } });
    return () => { coladoVoltou = false; guardaColado.soltar(); };
  });
  $effect(() => { const c = colado; if (untrack(() => vista.nome) === "colar") guardaColado.guardar(c.trim() ? c : null); });
  /** o aviso do texto colado ou recebido (vazio, cortado no limite, estragado no caminho) */
  let avisoEntrada = $state("");
  function lerColado() {
    if (!colado.trim()) return;
    const r = prepararTexto(colado);
    guardaColado.apagar();
    abrirColado(r.texto, "Texto colado", r.aviso);
  }
  function abrirColado(texto: string, titulo: string, aviso = "") {
    const paragrafos: Texto["paragrafos"] = [];
    for (const f of dividir(texto)) (paragrafos[f.p] ??= { f: [] }).f.push([f.t, ""]);
    abrir({ id: "colado", titulo, titulo_pt: "", nivel: "?" as Texto["nivel"], tema: "", capacidade: "", genero: "", paragrafos, palavras: [], perguntas: [], n: lingua.id === "ja" ? texto.replace(/\s/g, "").length : texto.split(/\s+/).length });
    avisoEntrada = aviso;
  }
  /** "Colar e ler": a área de transferência direto no leitor, num toque. O Safari mostra o balão
   *  "Colar" para confirmar; sem permissão ou sem texto, abre o campo para colar à mão. */
  let colando = $state(false);
  async function colarELer() {
    colando = true;
    try {
      const bruto = await navigator.clipboard.readText();
      const r = prepararTexto(bruto);
      if (r.texto) abrirColado(r.texto, "Texto colado", r.aviso);
      else { colado = ""; avisoEntrada = "A área de transferência está sem texto. Copie um texto e cole abaixo."; vista = { nome: "colar" }; }
    } catch {
      avisoEntrada = "";
      vista = { nome: "colar" };
    } finally {
      colando = false;
    }
  }
  /** leitura estreita: o próximo texto do mesmo tema, o mais fácil ainda não aberto agora */
  function proximoDoTema(t: Texto): Texto | null {
    if (!t.tema) return null;
    const mesmos = lista.filter((x) => x.id !== t.id && x.tema === t.tema && x.fonte === t.fonte);
    if (!mesmos.length) return null;
    // os ainda não lidos primeiro; entre eles, o mais fácil
    return [...mesmos].sort((a, b) => Number(lidos.has(a.id)) - Number(lidos.has(b.id)) || maisFacil(a, b) || a.n - b.n)[0];
  }
  /** o que ler depois: o mesmo tema ou, sem tema, o mais fácil ainda não lido do mesmo nível */
  const proximo = $derived.by(() => {
    if (vista.nome !== "leitor") return null;
    const t = vista.texto, tema = proximoDoTema(t);
    if (tema) return { t: tema, tema: true };
    const n = NIVEIS.includes(t.nivel) ? t.nivel : combina ?? "A1";
    const outro = lista.filter((x) => x.id !== t.id && x.nivel === n && !lidos.has(x.id)).sort(maisFacil)[0];
    return outro ? { t: outro, tema: false } : null;
  });
  let terminou = $state(false);
  function terminar(id: string) {
    terminou = true;
    if (id !== "colado") marcarLido(id);
    escolhida = null;
  }
  function abrir(t: Texto) {
    if (vista.nome === "biblioteca") alturaLista = scrollY;
    terminou = false; criadasAqui = 0; avisoCartao = "";
    vista = { nome: "leitor", texto: t }; escolhida = null; avisoEntrada = ""; mostrarTraducao = false; fraseAtual = -1; scrollTo(0, 0);
    frasesLeitor = frasesDoTexto(t);
  }
</script>

<svelte:window onkeydown={teclaNoTexto} />

<div class={vista.nome === "biblioteca" || vista.nome === "colar" ? "v-pagina ler" : "ler"}>
  {#if erro}
    <p class="v-erro" role="alert">{erro}</p>
  {:else if vista.nome === "biblioteca"}
    <h2 class="so-leitor">Ler em {lingua.nome}</h2>
    {#if !carregado || (conhece && !coberturas.size)}<p class="v-apoio" aria-busy="true">Carregando os textos…</p>{:else}
    {#if teste}
      <!-- o resultado do teste fica: quantas palavras, que texto combina e como refazer -->
      <p class="resultado"><span>{teste.faixa ? `Você conhece cerca de ${teste.faixa.toLocaleString("pt-BR")} palavras em ${lingua.nome}.` : "Você está começando."} Textos {combina} combinam com você.</span>
        <button class="v-elo" onclick={() => (vista = { nome: "semente" })}>Refazer</button></p>
    {/if}
    {#if nadaAlcancavel}
      <div class="convite" role="status">
        <strong>Quais palavras você já conhece?</strong>
        <p>Um teste de 2 minutos põe os textos na ordem certa para você.</p>
        <div class="acoes"><button class="v-grande" onclick={() => (vista = { nome: "semente" })}>Fazer o teste</button>
          <button class="v-quieto" onclick={dispensarAviso}>Agora não</button></div>
      </div>
    {:else if sugerido}
      <button class="v-destaque" onclick={() => abrir(sugerido)}><strong>{sugerido.titulo}</strong><q lang={lingua.id}><NaLingua t={comeco(corridoDe(sugerido))} /></q><span>{conhece ? `${Math.round(coberturaDe(sugerido) ?? 0)}% conhecido` : `Nível ${nivelDito(sugerido.nivel)}`}, {minutosDe(sugerido)} min{!sugerido.fonte || sugerido.audio ? ", com áudio" : ""}</span><b class="ir">Ler</b></button>
    {/if}

    <div class="v-niveis" role="radiogroup" aria-label="Nível">
      {#each ["todos", ...NIVEIS] as n (n)}
        <button role="radio" aria-checked={nivel === n} onclick={() => (nivel = n)} title={n === "A1" ? "Iniciante" : n === "A2" ? "Básico" : n === "B1" ? "Intermediário" : n === "B2" ? "Avançado" : "Todos os níveis"}>{n === "todos" ? "Todos" : n}{#if LARGA.current && NOME_NIVEL[n]}{" "}<small>{NOME_NIVEL[n]}</small>{/if}</button>
      {/each}
    </div>
    {#snippet filtros()}
      <label class="v-campo"><span class="so-leitor">Tipo de texto</span><select bind:value={fonte}>
        {#each tipos as [id, f] (id)}<option value={id}>{f.nome}</option>{/each}
      </select></label>
      <label class="v-campo"><span class="so-leitor">Ordem</span><select bind:value={ordem}><option value="facil">Mais fáceis</option><option value="nivel">Por nível</option></select></label>
    {/snippet}
    <div class="procura" class:larga={LARGA.current}><input class="v-busca" type="search" bind:value={busca} placeholder="Buscar tema ou título" aria-label="Buscar por tema ou título" autocomplete="off" />
      {#if LARGA.current}{@render filtros()}
      {:else}<button class="v-elo" onclick={() => (filtrando = !filtrando)} aria-expanded={filtrando}>Filtrar{escolhas ? ` (${escolhas})` : ""}</button>{/if}</div>
    {#if filtrando && !LARGA.current}<div class="dois">{@render filtros()}</div>{/if}

    <ul class="v-linhas textos">
      {#each visiveis as t (t.id)}
        {@const pct = coberturaDe(t)}
        <li><button class="texto" onclick={() => abrir(t)}><span>{t.titulo}<em>{t.titulo_pt ? `${t.titulo_pt}${/[.!?…]$/.test(t.titulo_pt) ? "" : "."} ` : ""}{nivel !== "todos" ? "" : LARGA.current ? `${t.nivel}, ` : `${nivelDito(t.nivel)}, `}{tamanhoDe(t)}{!t.fonte && t.tema ? `, ${t.tema}` : ""}{lidos.has(t.id) ? ". Lido" : ""}</em></span>{#if conhece && pct !== null}<small>{Math.round(pct)}% conhecido</small>{/if}</button></li>
      {/each}
    </ul>
    {#if !filtrados.length}<p class="v-apoio">Nenhum texto com esse filtro.</p>{/if}
    {#if visiveis.length < filtrados.length}<button class="v-quieto" onclick={() => pagina++}>Mostrar mais (há {filtrados.length.toLocaleString("pt-BR")} textos)</button>{/if}

    <h2 class="solto">Ferramentas</h2>
    <ul class="v-linhas">
      <li><button onclick={colarELer} disabled={colando}><span>Colar e ler um texto seu<em>O texto fica só neste aparelho</em></span><Icone nome="seta" tamanho={18} /></button></li>
      <li><button onclick={() => (vista = { nome: "palavras" })}><span>Palavras do dia<em>{listaGuardada()?.map((p) => p.lema).join(", ") || "As mais comuns que você ainda não sabe"}</em></span><Icone nome="seta" tamanho={18} /></button></li>
      <li><button onclick={() => (vista = { nome: "producao" })}><span>Treinar verbos<em>Do português para o {lingua.nome}</em></span><Icone nome="seta" tamanho={18} /></button></li>
      <li><button onclick={() => (vista = { nome: "ordenar" })}><span>Ordenar os cartões novos<em>Os mais úteis primeiro</em></span><Icone nome="seta" tamanho={18} /></button></li>
      <li><button onclick={() => (vista = { nome: "semente" })}><span>{teste ? "Refazer o teste de palavras" : "Teste de palavras"}<em>{teste ? `Feito em ${new Date(teste.em).toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}` : contagem && contagem.aprendida + contagem.sei > 0 ? `Você já sabe ${(contagem.aprendida + contagem.sei).toLocaleString("pt-BR")} palavras e estuda ${contagem.estudando.toLocaleString("pt-BR")}` : "Cerca de 2 minutos"}</em></span><Icone nome="seta" tamanho={18} /></button></li>
    </ul>
    {#if conhece}<p class="v-apoio">“Conhecido” é uma estimativa: a parte das palavras do texto que os seus cartões e o teste indicam que você sabe. Com 95% dá para ler bem; com 98%, sem esforço.</p>{/if}
    {/if}

  {:else if vista.nome === "colar"}
    <button class="v-voltar" onclick={() => (vista = { nome: "biblioteca" })}><Icone nome="voltar" tamanho={20} />Ler</button>
    <h1 tabindex="-1">Colar um texto</h1>
    <p class="v-intro">Em {lingua.nome}. O texto fica só neste aparelho.</p>
    {#if coladoVoltou}<AvisoRascunho texto="O texto que você tinha colado voltou." ondescartar={() => { colado = ""; coladoVoltou = false; guardaColado.apagar(); }} />{/if}
    {#if avisoEntrada}<p class="v-erro" role="status">{avisoEntrada}</p>{/if}
    <label class="v-campo"><span class="so-leitor">Texto em {lingua.nome}</span><textarea bind:value={colado} rows="10" placeholder="Cole aqui"></textarea></label>
    {#if k && colado.trim()}
      {@const c = cobertura(colado, k)}
      <p class="v-apoio conhece" aria-live="polite">{#if conhece}Você conhece <b>{Math.round(c.pct)}%</b> das {c.total} palavras.{:else}{c.total} {c.total === 1 ? "palavra" : "palavras"}.{/if}{#if conhece && c.novasLista.length}{" "}Novas: {c.novasLista.slice(0, 12).join(", ")}{c.novasLista.length > 12 ? "…" : ""}{/if}</p>
    {/if}
    <button class="v-grande" onclick={lerColado} disabled={!colado.trim()}>Ler este texto</button>

  {:else if vista.nome === "leitor"}
    {@const t = vista.texto}
    {@const c = k ? coberturaFixa(t, () => corridoDe(t), k) : null}
    <div class="mesa-leitura">
      <header class="cab">
        <button onclick={sairDaVista}><Icone nome="voltar" tamanho={20} />Ler</button>
        <button class="aa" onclick={() => (ajustando = true)} aria-label="Ajustar a letra">Aa</button>
      </header>
      <article class="leitor">
        <h1 tabindex="-1" lang={t.id === "colado" ? undefined : lingua.id}>{#if t.id === "colado"}{t.titulo}{:else}<NaLingua t={t.titulo} />{/if}</h1>
        {#if avisoEntrada && t.id === "colado"}<p class="v-erro" role="status">{avisoEntrada}</p>{/if}
        <p class="v-apoio sobre">{NIVEIS.includes(t.nivel) ? `Nível ${nivelDito(t.nivel)}, ` : ""}{tamanhoDe(t)}{#if c && conhece}. Você conhece {Math.round(c.pct)}%{/if}.{#if prefLeitura.marcar}{" "}<span class="ex-nova">Sublinhada</span> é nova; <span class="ex-estudo">pontilhada</span>, em estudo.{/if}</p>
        {#if t.audio}<audio controls preload="none" src={t.audio}><track kind="captions" /></audio>{/if}
        <!-- o estado de cada palavra, lido pelo leitor de tela só na palavra com foco (aria-describedby);
             no rótulo, ele interrompia a leitura corrida em cada palavra -->
        <div hidden>{#each Object.entries(ROTULO) as [id, txt] (id)}<span id="estado-palavra-{id}">{txt}</span>{/each}</div>
        <div class="corpo" use:tocarPerto class:sem-marcas={!prefLeitura.marcar} class:serifa={prefLeitura.serifa} lang={lingua.id}
          style="font-size: {1.31 * prefLeitura.tamanho}rem; line-height: {prefLeitura.entrelinha}; max-width: {prefLeitura.largura}ch">
          {#each paragrafosLeitor as par, i (i)}
            <p>
              {#if par[0].f.q}<span class="quem">{par[0].f.q}</span>{/if}
              {#each par as { f, n } (n)}
                <span class="frase-l" class:agora={fraseAtual === n}>
                  {#if k}
                    <TextoLingua a={apoioDaTela()} t={f.t} tocar={(tk, j, el) => tocarPalavra(tk, n, el, j)} descreve={(tk) => `estado-palavra-${estadoDe(tk)}`}
                      classe={(tk, j) => classeDe(tk, escolhida?.frase === n && escolhida.pos === j)} />
                  {:else}{f.t}{/if}
                </span>{" "}
              {/each}
            </p>
          {/each}
        </div>
        {#if frasesLeitor[0]?.pt}
          <button class="v-elo" onclick={() => (mostrarTraducao = !mostrarTraducao)} aria-expanded={mostrarTraducao}>{mostrarTraducao ? "Esconder a tradução" : "Ver a tradução"}</button>
          {#if mostrarTraducao}<div class="traducao" lang="pt-BR">{#each corridoDe(t, 1).split("\n\n") as p, i (i)}<p>{p}</p>{/each}</div>{/if}
        {/if}
        {#if terminou}<p class="feito" role="status">Texto lido.{criadasAqui ? ` ${criadasAqui} ${criadasAqui === 1 ? "palavra guardada" : "palavras guardadas"}.` : ""}</p>
        {:else}<button class="v-contorno terminei" onclick={() => terminar(t.id)}>Terminei de ler</button>{/if}
        <ul class="v-linhas depois" aria-label="O que fazer depois">
          {#if onpraticar && t.palavras.length >= 3}<li><button onclick={() => onpraticar("fala", `recontar:${t.id}`, t.id)}><span>Recontar com as minhas palavras<em>Em voz alta, com as palavras do texto</em></span><Icone nome="seta" tamanho={18} /></button></li>{/if}
          {#if proximo}
            {@const prox = proximo.t}
            {@const sr = proximo.tema ? serie(t) : null}
            <li><button onclick={() => abrir(prox)}><span>{prox.titulo}<em>{proximo.tema ? `Próximo de “${t.tema}”${sr ? `, ${sr.lidos} de ${sr.total} lidos` : ""}` : `Próximo texto, nível ${nivelDito(prox.nivel)}`}</em></span><Icone nome="seta" tamanho={18} /></button></li>
          {/if}
        </ul>
        {#if t.fonte}
          <p class="creditos">
            {t.fonte}{t.creditos?.length ? `: ${t.creditos.join("; ")}` : ""}. {t.licenca}.{t.corrigido ? " Digitação corrigida aqui." : ""}
            {#if t.url}<a href={t.url} target="_blank" rel="noopener noreferrer">Original</a>{/if}
          </p>
        {/if}
      </article>

      <aside class="lado" aria-label="Palavra e áudio">
        {#if escolhida}
          {@const e = k?.estados.get(escolhida.lema) ?? "nova"}
          {@const jaTem = e === "estudando" || e === "aprendida"}
          <section class="palavra-painel" aria-label="Palavra {escolhida.lema}">
            <div class="cab-palavra">
              <strong lang={lingua.id}><NaLingua t={escolhida.lema} /></strong>
              {#if escolhida.verbete?.ipa}<span class="ipa">{escolhida.verbete.ipa}</span>{/if}
              <button class="quadro" onclick={() => ouvir(escolhida!.lema)} aria-label="Ouvir {escolhida.lema}"><Icone nome="som" tamanho={22} /></button>
              <button class="fechar" data-esc onclick={() => (escolhida = null)} aria-label="Fechar"><Icone nome="fechar" tamanho={22} /></button>
            </div>
            {#if escolhida.verbete}
              {@const sentidos = escolhida.verbete.sentidos}
              <!-- só a primeira tradução à vista: a ordem do dicionário põe gíria em segundo ("ball":
                   bola / testículo); as outras ficam em "Mais sobre a palavra" -->
              {#if sentidos[0].pt.length}<p class="sentido">{sentidos[0].pt[0].replace(/\s*\([^)]*\)/g, "") || sentidos[0].pt[0]}</p>{/if}
              {#if defAVista && definicaoDe(sentidos[0])}<p class="v-apoio"><span lang="en">{definicaoDe(sentidos[0])}</span>{lingua.id === "en" ? "" : " (em inglês)"}</p>{/if}
            {:else}
              <p class="v-apoio">Esta palavra não está no dicionário do app.</p>
            {/if}
            {#if !criadasJa.has(escolhida.lema)}<p class="v-apoio estado-palavra">{sobrePalavra(e, k?.alvos.get(escolhida.lema))}.</p>{/if}

            {#if criadasJa.has(escolhida.lema)}<p class="feito" role="status">{criadasJa.get(escolhida.lema)}</p>
            {:else if escolhida.frase !== null && escolhida.verbete?.sentidos[0]}
              <button class={soNome || jaTem ? "v-contorno" : "v-grande"} onclick={cartaoJa} disabled={criandoJa} title="Com esta frase do texto, o significado do dicionário e o áudio">{#if criandoJa}Criando…{:else}{jaTem ? "Criar outro cartão" : "Criar o cartão"} <kbd>Enter</kbd>{/if}</button>
            {/if}
            {#if !criadasJa.has(escolhida.lema)}<div class="par">
              {#if e === "sei"}<button class="v-quieto" onclick={() => jaSei(escolhida!.lema, false)}>Não sei ainda</button>
              {:else if !CONHECIDOS.includes(e)}<button class="v-quieto" onclick={() => jaSei(escolhida!.lema, true)}>Já sei</button>{/if}
              {#if !jaTem}<button class="v-quieto" onclick={guardarEscolhida} disabled={guardadas.has(escolhida.lema)}>{guardadas.has(escolhida.lema) ? "Na lista" : "Ver depois"}</button>{/if}
            </div>{/if}
            {#if avisoCartao}<p class="v-erro" role="alert">{avisoCartao}</p>{/if}

            <button class="mais-palavra" onclick={() => { maisPalavra = !maisPalavra; void manterAVista(); }} aria-expanded={maisPalavra}>Mais sobre a palavra</button>
            {#if maisPalavra}
              {#if !defAVista && definicaoDe(escolhida.verbete?.sentidos[0])}<p class="v-apoio" lang="en">{definicaoDe(escolhida.verbete?.sentidos[0])}</p>{/if}
              {#each escolhida.tambem.filter((x) => x.verbete.sentidos[0]?.pt.length).slice(0, 2) as x (x.chave)}<p class="v-apoio">Pode ser também <b lang={lingua.id}>{x.verbete.t ?? x.chave}</b>: {x.verbete.sentidos[0].pt[0]}</p>{/each}
              {#if escolhida.verbete && (escolhida.verbete.sentidos.length > 1 || escolhida.verbete.sentidos[0].pt.length > 1)}
                <ul class="sentidos">
                  {#if escolhida.verbete.sentidos[0].pt.length > 1}<li>{escolhida.verbete.sentidos[0].pt.slice(1, 4).join(", ")}</li>{/if}
                  {#each escolhida.verbete.sentidos.slice(1, 4) as s, i (i)}<li>{s.pt.slice(0, 4).join(", ")} <span class="v-apoio">({nomeDaClasse(s)})</span>{#if definicaoDe(s)}<span class="v-apoio def" lang="en">{definicaoDe(s)}</span>{/if}</li>{/each}
                </ul>
              {/if}
              {#if escolhida.formas.length > 1}<p class="v-apoio">Formas: <span lang={lingua.id}>{escolhida.formas.join(", ")}</span></p>{/if}
              <ul class="v-linhas">
                <li><button onclick={() => separar(escolhida!.lema)}><span>{separadas.includes(escolhida.lema) ? "Tirar da lista de cartões" : "Escolher outra frase para o cartão"}</span></button></li>
                {#if escolhida.frase !== null && frasesLeitor[escolhida.frase]}
                  {@const fr = frasesLeitor[escolhida.frase]}
                  <li><button onclick={() => { fraseAtual = escolhida!.frase!; void ouvirFala(fr.a, fr.t); }}><span>Ouvir a frase</span></button></li>
                  <li><button disabled={destacadas.has(fr.t)} onclick={async () => { await destacar(fr.t, vista && "texto" in vista && vista.texto ? vista.texto.titulo : "Leitor", fr.a); destacadas = new Set(destacadas).add(fr.t); }}><span>{destacadas.has(fr.t) ? "Frase destacada" : "Destacar a frase"}<em>Ela volta no Praticar com uma palavra escondida</em></span></button></li>
                {/if}
              </ul>
              {#if escolhida.frase !== null && frasesLeitor[escolhida.frase]}
                {@const fr = frasesLeitor[escolhida.frase]}
                {#key fr.t + escolhida.w}<ExplicarIa frase={fr.t} certa="" tentativa="" pedido={`Explique em português o sentido desta frase e o papel da palavra "${escolhida.w}" nela.`} />{/key}
              {/if}
              <p class="v-apoio">Na boca de outras pessoas: <a href="https://youglish.com/pronounce/{encodeURIComponent(escolhida.w)}/{EM_INGLES[lingua.id].toLowerCase()}" target="_blank" rel="noopener noreferrer">YouGlish</a> e <a href="https://forvo.com/word/{encodeURIComponent(escolhida.lema)}/#{lingua.id}" target="_blank" rel="noopener noreferrer">Forvo</a>.</p>
            {/if}
          </section>
        {:else}
          <p class="v-apoio so-largo convida">Escolha uma palavra do texto para ver o que ela quer dizer.</p>
          {#if separadas.length}
            <button class="v-grande separadas" onclick={() => (vista = { nome: "fabrica", alvos: [...separadas] })}>Criar {separadas.length === 1 ? "o cartão" : `os ${separadas.length} cartões`} de {separadas.slice(0, 2).join(", ")}{separadas.length > 2 ? "…" : ""}</button>
          {/if}
        {/if}
        <!-- o tocador fica, com ou sem palavra aberta: o áudio não para ao consultar uma palavra -->
        {#if frasesLeitor.length}<div class="toca"><TocadorFrases frases={frasesLeitor} bind:atual={fraseAtual} mostrarTexto={false} /></div>{/if}
      </aside>
    </div>

    {#if ajustando}
      <Folha titulo="Letra e espaço" onfechar={() => (ajustando = false)}>
        <p class="v-rotulo">Tamanho</p>
        <div class="v-numero tamanho"><button onclick={() => mudarLeitura({ tamanho: Math.max(0.85, +(prefLeitura.tamanho - 0.1).toFixed(2)) })} aria-label="Letra menor">−</button><output>{Math.round(prefLeitura.tamanho * 100)}%</output><button onclick={() => mudarLeitura({ tamanho: Math.min(1.6, +(prefLeitura.tamanho + 0.1).toFixed(2)) })} aria-label="Letra maior">+</button></div>
        <p class="v-rotulo">Espaço entre as linhas</p>
        <div class="v-seg" role="radiogroup" aria-label="Espaço entre as linhas">{#each [[1.6, "Junto"], [1.85, "Normal"], [2.2, "Aberto"]] as [v, r] (v)}<button role="radio" aria-checked={prefLeitura.entrelinha === v} onclick={() => mudarLeitura({ entrelinha: Number(v) })}>{r}</button>{/each}</div>
        <div class="so-largo"><p class="v-rotulo">Largura da coluna</p>
          <div class="v-seg" role="radiogroup" aria-label="Largura da coluna">{#each [[52, "Estreita"], [64, "Normal"], [80, "Larga"]] as [v, r] (v)}<button role="radio" aria-checked={prefLeitura.largura === v} onclick={() => mudarLeitura({ largura: Number(v) })}>{r}</button>{/each}</div></div>
        <button class="v-op" role="switch" aria-checked={prefLeitura.marcar} onclick={() => mudarLeitura({ marcar: !prefLeitura.marcar })}><span>Marcar as palavras<em>Sublinha as novas e as que estão em estudo</em></span><i class="v-chave"></i></button>
        <button class="v-op" role="switch" aria-checked={prefLeitura.serifa} onclick={() => mudarLeitura({ serifa: !prefLeitura.serifa })}><span>Letra de livro</span><i class="v-chave"></i></button>
      </Folha>
    {/if}

  {:else if vista.nome === "fabrica" && k}
    {@const dePalavras = vista.de === "palavras"}
    <Fabrica alvos={vista.alvos} conhecimento={k} etiquetasExtras={!dePalavras && temaDasSeparadas ? [etiquetaDoTema(temaDasSeparadas)] : []}
      onfim={async (k2) => { k = k2; if (!dePalavras) separadas = []; vista = { nome: dePalavras ? "palavras" : "biblioteca" }; }}
      onvoltar={() => (vista = { nome: dePalavras ? "palavras" : "biblioteca" })} />

  {:else if vista.nome === "palavras" && k}
    <PalavrasDoDia conhecimento={k} onvoltar={() => (vista = { nome: "biblioteca" })}
      onfabrica={(l) => (vista = { nome: "fabrica", alvos: [l], de: "palavras" })} onmudou={(k2) => (k = k2)}
      onteste={() => (vista = { nome: "semente" })} />

  {:else if vista.nome === "ordenar" && k}
    <Ordenar conhecimento={k} onvoltar={() => (vista = { nome: "biblioteca" })} />

  {:else if vista.nome === "producao" && k}
    <Producao conhecimento={k} onvoltar={() => (vista = { nome: "biblioteca" })} />

  {:else if vista.nome === "semente"}
    <Semente onfim={(k2) => { if (k2) { k = k2; nivel = combina ?? nivel; alturaLista = 0; } sairDaVista(); }} />
  {/if}
</div>

<style>
  .quem { display: block; color: var(--texto-2); font-size: 0.72em; font-weight: 600; }
  .quem::first-letter { text-transform: uppercase; }
  .convite { position: relative; overflow: hidden; margin: 0 0 28px; padding: 22px 52px 22px 24px; border-radius: 22px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); --marca: var(--ir); --marca-tinta: var(--ir-texto); --tinta: var(--frente-texto); }
  .convite::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 26px) 0, 100% 0, 100% 100%, calc(100% - 13px) 100%); pointer-events: none; }
  .convite .acoes { display: flex; align-items: center; gap: 8px 18px; }
  .convite .acoes > * { width: auto; min-height: 46px; padding: 0 4px; font-size: 1rem; white-space: nowrap; }
  .convite .acoes .v-grande { padding: 0 20px; border-radius: 13px; font-weight: 720; }
  @media (max-width: 21.9em) { .convite { padding-inline: 20px 40px; } .convite .acoes { flex-wrap: wrap; } }
  @media (min-width: 45em) { .convite { padding: 28px 80px 28px 32px; } }
  /* tela grande: os níveis e a busca na mesma linha, e as ações do convite na ponta */
  @media (min-width: 112.5em) {
    .convite { min-height: 156px; padding-right: 96px; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-content: center; align-items: center; column-gap: 48px; }
    .convite > * { grid-column: 1; }
    .ler .convite p { margin-bottom: 0; }
    .convite .acoes { grid-column: 2; grid-row: 1 / span 2; }
    .procura.larga { max-width: 1000px; margin: -62px 0 14px auto; }
  }
  .convite strong { display: block; font-size: min(1.8125rem, 9.06vw); line-height: 1.08; font-weight: 760; font-stretch: 111%; letter-spacing: -0.02em; text-wrap: balance; }
  .convite p { margin: 10px 0 18px; color: color-mix(in srgb, var(--frente-texto) 84%, var(--frente)); }
  .resultado { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 18px; margin: 0 0 18px; color: var(--grafite); }
  .resultado span { flex: 1 1 16em; }
  .ler .v-busca { min-height: 48px; }
  .procura { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 14px; margin-bottom: 8px; }
  .dois { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 10px 0 6px; }
  .procura.larga { grid-template-columns: minmax(0, 1fr) 13.5rem 10.5rem; gap: 10px; margin-bottom: 14px; }
  :is(.dois, .procura) .v-campo { margin: 0; }
  :is(.dois, .procura) select { min-height: 48px; padding-block: 8px; }
  .textos { margin-bottom: 6px; }
  .conhece { margin: -4px 0 18px; font-size: 0.9375rem; }
  .conhece b { color: var(--tinta); }

  /* o leitor: o texto, e embaixo o tocador ou a palavra tocada */
  .mesa-leitura { max-width: var(--coluna); min-height: 100dvh; margin: 0 auto; display: flex; flex-direction: column; }
  .cab { position: sticky; top: 0; z-index: 3; display: flex; justify-content: space-between; padding: calc(8px + env(safe-area-inset-top)) 12px 4px; background: var(--papel); }
  .cab button { min-width: 44px; height: 44px; padding: 0 10px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; border: 0; background: none; color: var(--grafite); font-size: 1rem; font-weight: 620; cursor: pointer; }
  .cab .aa { font-size: 1.1875rem; font-weight: 680; }
  .leitor { flex: 1; padding: 8px 22px 32px; }
  .leitor h1 { margin: 0 0 10px; font-size: min(1.9375rem, 9.69vw); line-height: 1.1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.022em; text-wrap: balance; }
  .sobre { margin-bottom: 22px; }
  .ex-nova { text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 4px; }
  .ex-estudo { text-decoration: underline dotted; text-decoration-thickness: 2px; text-underline-offset: 4px; }
  audio { width: 100%; margin-bottom: 18px; }
  .corpo { font-weight: 480; }
  .corpo p { max-width: none; margin: 0 0 1em; }
  .corpo :global(.palavra) { display: inline; margin: 0; padding: 0; border: 0; border-radius: 5px; background: none; color: inherit; font: inherit; line-height: inherit; letter-spacing: inherit; cursor: pointer; }
  .corpo :global(.palavra.nova) { text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 6px; }
  .corpo :global(.palavra.estudando) { text-decoration: underline dotted; text-decoration-color: var(--grafite); text-decoration-thickness: 2px; text-underline-offset: 6px; }
  .corpo.sem-marcas :global(.palavra) { text-decoration: none; }
  .corpo :global(.palavra.separada) { box-shadow: 0 0 0 2px var(--ritmo); }
  .corpo :global(.palavra.atual) { background: var(--marca); color: var(--marca-tinta); /* dos lados só 2 px: com 4, o ponto final sumia embaixo da cor */ box-shadow: 0 -3px 0 2px var(--marca), 0 3px 0 2px var(--marca); text-decoration: none; }
  /* com a leitura em cima, a caixa acaba mais cedo: não cobre a leitura da linha de baixo */
  .corpo :global(.lida .palavra.atual) { position: relative; isolation: isolate; background: none; box-shadow: none; }
  .corpo :global(.lida .palavra.atual)::before { content: ""; position: absolute; inset: -5px -3px 0.2em; z-index: -1; border-radius: 6px; background: var(--marca); }
  @media (hover: hover) { .corpo :global(.palavra:hover:not(.atual)) { background: var(--superficie-2); } }
  /* no toque, a área da palavra cresce sem mudar o texto; na horizontal só 2 px, para não cobrir a
     palavra do lado (o espaço entre as duas fica com o tocarPerto) */
  @media (pointer: coarse) { .corpo :global(.palavra) { position: relative; } .corpo :global(.palavra)::after { content: ""; position: absolute; inset: -6px -2px; } }
  .corpo.serifa { font-family: Georgia, "Times New Roman", serif; }
  .frase-l { border-radius: 6px; transition: background-color 150ms; }
  .frase-l.agora { background: var(--superficie-2); box-shadow: 0 0 0 4px var(--superficie-2); }
  .traducao { margin: 10px 0 18px; font-size: 1.03125rem; line-height: 1.6; color: var(--grafite); }
  .traducao p { margin: 0 0 1em; }
  .terminei { margin-top: 10px; }
  .depois { margin: 18px 0 10px; }
  .creditos { margin: 14px 0 0; font-size: 0.875rem; color: var(--grafite); }
  .ler a { color: var(--tinta); text-decoration-color: var(--ritmo); text-underline-offset: 3px; }

  .lado { position: sticky; bottom: 0; z-index: 5; }
  .toca { padding: 8px 14px calc(8px + env(safe-area-inset-bottom)); border-top: 1px solid var(--linha); background: var(--papel); }
  .separadas { width: calc(100% - 28px); min-height: 54px; margin: 0 14px 10px; }
  .palavra-painel { max-height: 48dvh; overflow: auto; overscroll-behavior: contain; padding: 18px 22px; border-top: 1px solid var(--campo); border-radius: 22px 22px 0 0; background: var(--folha); }
  @media (prefers-reduced-motion: no-preference) { .palavra-painel { animation: sobe 220ms var(--mola); } @keyframes sobe { from { transform: translateY(40px); opacity: 0; } } }
  .cab-palavra { display: flex; align-items: center; gap: 4px 12px; flex-wrap: wrap; }
  .cab-palavra strong { font-size: min(1.8125rem, 9.06vw); line-height: 1.1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.02em; overflow-wrap: anywhere; }
  .ipa { color: var(--grafite); }
  .quadro, .fechar { width: 46px; height: 46px; display: grid; place-items: center; border: 0; border-radius: 13px; background: none; color: var(--tinta); cursor: pointer; }
  .quadro { border: 1.5px solid var(--campo); }
  .fechar { margin: 0 -10px 0 auto; color: var(--grafite); }
  .sentido { margin: 12px 0 2px; font-size: 1.25rem; line-height: 1.3; font-weight: 660; }
  .estado-palavra { margin: 8px 0 16px; }
  .feito { margin: 0 0 8px; color: var(--certo-texto); font-weight: 690; }
  .par { display: flex; gap: 8px; margin-top: 4px; }
  .par:empty { display: none; }
  .mais-palavra { width: 100%; min-height: 48px; margin-top: 6px; padding: 0; border: 0; border-top: 1px solid var(--linha); background: none; color: var(--tinta); font-weight: 640; text-align: left; cursor: pointer; }
  .sentidos { margin: 0 0 12px; padding-left: 1.1em; display: grid; gap: 8px; }
  .def { display: block; }
  .tamanho { margin-bottom: 20px; }
  .so-largo { display: none; }

  @media (min-width: 68.75em) {
    .so-largo { display: block; }
    .mesa-leitura { max-width: none; margin: 0; }
    .cab { padding: 24px clamp(30px, 4vw, 70px) 4px; }
    .leitor { width: 100%; max-width: 760px; margin: 0 auto; padding: 20px 40px 40px; }
    .leitor h1 { font-size: 2.375rem; }
    /* o lugar do painel existe sempre: tocar numa palavra não empurra o texto */
    .mesa-leitura { padding-right: 400px; }
    .lado { position: fixed; inset: 0 0 0 auto; width: 400px; display: flex; flex-direction: column; border-left: 1px solid var(--linha); background: var(--folha); }
    .palavra-painel { flex: 1; min-height: 0; max-height: none; padding-top: 26px; border: 0; border-radius: 0; animation: none; }
    .convida { margin: 0; padding: 32px 28px; }
    .toca { margin-top: auto; padding-inline: 22px; background: none; }
  }
</style>
