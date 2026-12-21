<!--
  Ritfer: Ler. A biblioteca de textos, o leitor (palavras pintadas pelo que a pessoa já
  sabe, toque para ver o significado, marcar "já sei" ou separar para a fábrica), o texto
  colado com a cobertura e o teste rápido que semeia as palavras conhecidas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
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
  import { CONHECIDOS, cobertura, conhecimento, faltamPara, lema, marcar, recalcular, type Conhecimento, type EstadoPalavra } from "../lib/idioma/conhecidas";
  import { dicionario, formas, frequencia, textos, tokens, type Texto, type Verbete } from "../lib/idioma/pacote";
  import TocadorFrases from "../lib/pratica/TocadorFrases.svelte";
  import ExplicarIa from "../lib/pratica/ExplicarIa.svelte";
  import { dividir, etiquetaDoTema, frasesDoTexto, type FraseTexto } from "../lib/pratica/leitura";
  import { guardarCandidato, cronometro } from "../lib/pratica/armazem";
  import { destacar } from "../lib/pratica/destaques";
  import { ouvir as ouvirPratica, parar as pararAudio } from "../lib/pratica/audio";
  import { camposIdioma, frenteHtml, usarNotaIdioma, versoHtml, type Rascunho } from "../lib/idioma/fabrica";
  import { nucleo } from "../lib/nucleo";
  import { lerObjetivo } from "../lib/objetivo";
  import { registrarMarco } from "../lib/marcos";

  let { onpraticar, abrirTexto = null, deFora = null, onrecebido }: {
    onpraticar?: (ex: string, arg?: string, texto?: string) => void; abrirTexto?: string | null;
    /** o texto que chegou de fora (#ler=, de um Atalho do iOS ou de um link), lido uma vez ao abrir */
    deFora?: TextoDeFora | null; onrecebido?: () => void;
  } = $props();
  type Vista = { nome: "biblioteca" } | { nome: "leitor"; texto: Texto } | { nome: "colar" } | { nome: "fabrica"; alvos: string[]; de?: "palavras" } | { nome: "semente" } | { nome: "producao" } | { nome: "ordenar" } | { nome: "palavras" };
  let vista = $state<Vista>({ nome: "biblioteca" });
  let k = $state<Conhecimento | null>(null);
  let lista = $state<Texto[]>([]);
  let erro = $state("");
  onMount(async () => {
    // o texto de fora abre já, antes do pacote: as palavras ganham as cores quando o conhecimento chega
    const fora = untrack(() => deFora);
    if (fora) {
      if (fora.texto) abrirColado(fora.texto, "Texto recebido", fora.aviso);
      else { avisoEntrada = fora.aviso; vista = { nome: "colar" }; }
      onrecebido?.();
    }
    try {
      [k, lista] = await Promise.all([conhecimento(), textos()]);
      // a volta de um exercício que saiu do leitor: o mesmo texto aberto de novo
      const t = abrirTexto ? lista.find((x) => x.id === abrirTexto) : undefined;
      if (t) abrir(t);
    } catch (e) {
      erro = `Não consegui carregar o pacote de inglês: ${(e as Error).message}`;
    }
  });

  // ---------------------------------------------------------------- biblioteca
  // a biblioteca abre no nível do objetivo (Ajustes), quando houver
  let nivel = $state(lerObjetivo()?.nivel ?? "todos");
  let fonte = $state("todas");
  let busca = $state("");
  let filtrando = $state(false);
  let pagina = $state(1);
  const FONTES: Record<string, (t: Texto) => boolean> = {
    todas: () => true,
    ritfer: (t) => t.fonte === "Ritfer",
    historias: (t) => t.fonte.startsWith("StoryWeaver") || t.fonte === "African Storybook",
    voa: (t) => t.fonte.startsWith("VOA"),
  };
  let ordem = $state<"facil" | "nivel">("facil");
  // a cobertura de cada texto, calculada uma vez por conhecimento (para ordenar e mostrar)
  const coberturas = $derived(k ? new Map(lista.map((t) => [t.id, cobertura(t.texto_en, k!).pct])) : new Map<string, number>());
  const NIVEIS = ["A1", "A2", "B1", "B2+"];
  const filtrados = $derived(lista.filter((t) =>
    (nivel === "todos" || t.nivel === nivel) && FONTES[fonte](t) &&
    (!busca.trim() || `${t.titulo} ${t.tema ?? ""} ${t.situacao ?? ""}`.toLowerCase().includes(busca.trim().toLowerCase())))
    .sort((a, b) => ordem === "facil" ? (coberturas.get(b.id) ?? 0) - (coberturas.get(a.id) ?? 0)
      : NIVEIS.indexOf(a.nivel) - NIVEIS.indexOf(b.nivel) || a.titulo.localeCompare(b.titulo)));
  const visiveis = $derived(filtrados.slice(0, pagina * 24));
  $effect(() => { void nivel; void fonte; void busca; pagina = 1; });
  const coberturaDe = (t: Texto) => coberturas.get(t.id) ?? null;
  const contagem = $derived(k?.contagem());
  /** o texto sugerido: o que ele mais entende entre os que ainda não leu */
  const sugerido = $derived(!k || busca ? null : [...filtrados].filter((t) => !lidos.has(t.id)).sort((a, b) => (coberturaDe(b) ?? 0) - (coberturaDe(a) ?? 0))[0] ?? null);
  /** as primeiras palavras do texto, para o cartão mostrar o que se vai ler */
  const comeco = (t: string) => { const l = t.replace(/\s+/g, " ").trim(); return l.length <= 110 ? l : `${l.slice(0, 110).replace(/\s+\S*$/, "")}…`; };
  const minutosDe = (t: Texto) => Math.max(1, Math.round(t.num_palavras / 120));
  // o texto aberto ganha a tela: as barras saem, e o tocador e a palavra ficam embaixo
  let ajustando = $state(false);
  let maisPalavra = $state(false);
  $effect(() => { void escolhida?.lema; maisPalavra = false; });
  $effect(() => (vista.nome === "biblioteca" ? undefined : imersao.entrar()));
  /** nenhum texto passa de 85% de cobertura: a tela começa pelo teste, que marca as palavras comuns já sabidas */
  let avisoDispensado = $state((() => { try { return !!localStorage.getItem("ritfer:aviso-nivel"); } catch { return false; } })());
  const nadaAlcancavel = $derived(!avisoDispensado && !!k && !k.semente && coberturas.size > 0 && Math.max(...coberturas.values()) < 90);
  function dispensarAviso() {
    avisoDispensado = true;
    try { localStorage.setItem("ritfer:aviso-nivel", "1"); } catch { /* vale só agora */ }
  }
  /** as palavras mais comuns do inglês continuam tocáveis, mas sem o sublinhado de "nova":
   *  sublinhar tudo é o mesmo que não sublinhar nada */
  const COMUNS = new Set("a an the i you he she it we they me him her us them my your his its our their this that these those is are was were be been am do does did have has had will would can could shall should may might must to of in on at by for with from up down out over into about as and or but so if not no yes there here then than when where what who which how why all some any one two very too also just only even lot lots much many more most get got go went come came see saw say said make made take took know think want like look".split(" "));

  // ---------------------------------------------------------------- leitor
  let destacadas = $state(new Set<string>());
  let escolhida = $state<{ w: string; lema: string; verbete: Verbete | null; formas: string[]; frase: number | null; pos: number } | null>(null);
  let separadas = $state<string[]>([]);
  let guardadas = $state(new Set<string>());
  let mostrarTraducao = $state(false);
  /** as frases do texto aberto, com o áudio gravado de cada uma quando existe */
  let frasesLeitor = $state<FraseTexto[]>([]);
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
      for (const [forma, base] of Object.entries(await formas())) {
        const lista = formasDoLema.get(base) ?? [];
        lista.push(forma);
        formasDoLema.set(base, lista);
      }
    }
    // só as formas que aparecem na lista de frequência: tira as raras ou erradas do dicionário (goed)
    const freq = await frequencia();
    const lista = (formasDoLema.get(l) ?? []).filter((x) => x !== l && freq.has(x));
    return [l, ...lista.sort((a, b) => a.length - b.length)].slice(0, 6);
  }
  async function tocarPalavra(w: string, frase: number | null = null, el: HTMLElement | null = null, pos = -1) {
    const l = lema(w);
    const d = await dicionario();
    escolhida = { w, lema: l, verbete: d[l] ?? d[w.toLowerCase()] ?? null, formas: await formasDe(l), frase, pos };
    if (el) void mostrarAcimaDoPainel(el);
  }
  /** no celular o painel da palavra sobe de baixo: a linha tocada sobe para ficar à vista acima dele */
  async function mostrarAcimaDoPainel(el: HTMLElement) {
    await tick();
    const painel = document.querySelector<HTMLElement>(".palavra-painel");
    if (!painel || getComputedStyle(painel).position !== "fixed") return;
    const topoPainel = painel.getBoundingClientRect().top;
    const r = el.getBoundingClientRect();
    if (r.bottom > topoPainel - 12) scrollBy({ top: r.bottom - topoPainel + 48, behavior: "smooth" });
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
  function ouvir(texto: string) { void ouvirPratica(null, texto); }
  // o cartão com um toque: a frase do próprio texto, a palavra em negrito, o significado do
  // dicionário (nível 2) e o áudio da frase, quando o texto tem; vai para o baralho da fábrica
  let criadasJa = $state(new Set<string>());
  let avisoCartao = $state("");
  let criandoJa = $state(false);
  async function cartaoJa() {
    if (!escolhida || escolhida.frase === null || vista.nome !== "leitor") return;
    const fr = frasesLeitor[escolhida.frase];
    const sentido = escolhida.verbete?.sentidos[0];
    if (!fr || !sentido) return;
    criandoJa = true;
    avisoCartao = "";
    try {
      const r: Rascunho = {
        alvo: escolhida.lema, forma: escolhida.w, destaquePt: [], nivel: 2, sentido: 0,
        frase: { en: fr.t, pt: "", enId: "leitor", enAutor: "", ptId: "", ptAutor: "" },
        definicao: sentido.defs[0] ?? "", significados: sentido.pt.slice(0, 3).join(" / "), ipa: escolhida.verbete?.ipa ?? "",
      };
      let som: string | undefined;
      if (fr.url) {
        try {
          const bytes = new Uint8Array(await (await fetch(fr.url)).arrayBuffer());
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
      const idioma = usarNotaIdioma();
      if (idioma) await nucleo.notaIdiomaCriar(baralho, camposIdioma(r, som), etq);
      else await nucleo.notaCriar(baralho, frenteHtml(r, som), versoHtml(r), etq);
      criadasJa = new Set(criadasJa).add(escolhida.lema);
      avisoCartao = idioma
        ? `Nota criada em ${baralho}${som ? ", com o áudio da frase" : ""}. O cartão de reconhecer entra agora; lacuna, ouvir e produzir entram um de cada vez, quando o anterior chegar a 7 dias.`
        : `Cartão criado em ${baralho}${som ? ", com o áudio da frase" : ""}. Ele entra nos novos do baralho.`;
      k = await recalcular();
    } catch (e) {
      avisoCartao = `O cartão não foi criado: ${(e as Error).message}`;
    } finally {
      criandoJa = false;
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
  const CHAVE_LIDOS = "ritfer:textos-lidos";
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
      const c = k ? cobertura(texto.texto_en, k) : null;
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
  const ROTULO: Record<EstadoPalavra, string> = {
    aprendida: "Você já aprendeu esta palavra num cartão", estudando: "Está num cartão que você estuda",
    sei: "Você marcou que já sabe", vista: "Aparece nos seus cartões", suposta: "Está entre as mais comuns que o teste indicou",
    nova: "Palavra nova para você",
  };
  function paragrafos(t: string) { return t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean); }

  // ---------------------------------------------------------------- colar
  let colado = $state("");
  /** o aviso do texto colado ou recebido (vazio, cortado no limite, estragado no caminho) */
  let avisoEntrada = $state("");
  function lerColado() {
    if (!colado.trim()) return;
    const r = prepararTexto(colado);
    abrirColado(r.texto, "Texto colado", r.aviso);
  }
  function abrirColado(texto: string, titulo: string, aviso = "") {
    abrir({
      id: "colado", fonte: titulo, licenca: "", creditos: [], url: null, titulo, nivel: "?",
      nivel_estimado: "?", tema: null, situacao: null, texto_en: texto, texto_pt: null, palavras_chave: [], audio_mp3: null,
      num_palavras: texto.split(/\s+/).length,
    });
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
      else { colado = ""; avisoEntrada = "A área de transferência está sem texto. Copie um texto em inglês e cole abaixo."; vista = { nome: "colar" }; }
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
    return [...mesmos].sort((a, b) => Number(lidos.has(a.id)) - Number(lidos.has(b.id)) || (coberturas.get(b.id) ?? 0) - (coberturas.get(a.id) ?? 0) || a.num_palavras - b.num_palavras)[0];
  }
  function abrir(t: Texto) {
    vista = { nome: "leitor", texto: t }; escolhida = null; avisoEntrada = ""; mostrarTraducao = false; fraseAtual = -1; scrollTo(0, 0);
    frasesLeitor = dividir(t.texto_en).map((f) => ({ ...f, url: null }));
    if (t.fonte === "Ritfer") void frasesDoTexto(t).then((fs) => { if (vista.nome === "leitor" && vista.texto.id === t.id) frasesLeitor = fs; });
  }
</script>

<div class={vista.nome === "biblioteca" || vista.nome === "colar" ? "v-pagina ler" : "ler"}>
  {#if erro}
    <p class="v-erro" role="alert">{erro}</p>
  {:else if vista.nome === "biblioteca"}
    <h2 class="so-leitor">Ler em inglês</h2>
    {#if nadaAlcancavel}
      <div class="convite" role="status">
        <strong>Quais palavras você já conhece?</strong>
        <p>Um teste de 2 minutos põe os textos na ordem certa para você.</p>
        <div class="acoes"><button class="v-grande" onclick={() => (vista = { nome: "semente" })}>Fazer o teste</button>
          <button class="v-quieto" onclick={dispensarAviso}>Agora não</button></div>
      </div>
    {:else if sugerido}
      <button class="v-destaque" onclick={() => abrir(sugerido)}><strong>{sugerido.titulo}</strong><q lang="en">{comeco(sugerido.texto_en)}</q><span>{Math.round(coberturaDe(sugerido) ?? 0)}% conhecido, {minutosDe(sugerido)} min{sugerido.fonte === "Ritfer" || sugerido.audio_mp3 ? ", com áudio" : ""}</span><b class="ir">Ler</b></button>
    {/if}

    <div class="v-niveis" role="radiogroup" aria-label="Nível">
      {#each ["todos", "A1", "A2", "B1", "B2+"] as n (n)}
        <button role="radio" aria-checked={nivel === n} onclick={() => (nivel = n)} title={n === "A1" ? "Iniciante" : n === "A2" ? "Básico" : n === "B1" ? "Intermediário" : n === "B2+" ? "Avançado" : "Todos os níveis"}>{n === "todos" ? "Todos" : n}</button>
      {/each}
    </div>
    <div class="procura"><input class="v-busca" type="search" bind:value={busca} placeholder="Buscar tema ou título" aria-label="Buscar por tema ou título" autocomplete="off" />
      <button class="v-elo" onclick={() => (filtrando = !filtrando)} aria-expanded={filtrando}>Filtrar{fonte !== "todas" || ordem !== "facil" ? " (1)" : ""}</button></div>
    {#if filtrando}<div class="dois">
      <label class="v-campo"><span class="so-leitor">Tipo de texto</span><select bind:value={fonte}>
        <option value="todas">Todos os tipos</option><option value="ritfer">Dia a dia</option><option value="historias">Histórias</option><option value="voa">Notícias simples</option>
      </select></label>
      <label class="v-campo"><span class="so-leitor">Ordem</span><select bind:value={ordem}><option value="facil">Mais fáceis</option><option value="nivel">Por nível</option></select></label>
    </div>{/if}

    <ul class="v-linhas textos">
      {#each visiveis as t (t.id)}
        {@const pct = coberturaDe(t)}
        <li><button class="texto" onclick={() => abrir(t)}><span>{t.titulo}<em>{t.nivel}, {t.num_palavras} palavras{t.fonte === "Ritfer" && t.tema ? `, ${t.tema}` : ""}{lidos.has(t.id) ? ". Lido" : ""}</em></span>{#if pct !== null}<small>{Math.round(pct)}% conhecido</small>{/if}</button></li>
      {/each}
    </ul>
    {#if !filtrados.length}<p class="v-apoio">Nenhum texto com esse filtro.</p>{/if}
    {#if visiveis.length < filtrados.length}<button class="v-quieto" onclick={() => pagina++}>Mostrar mais (há {filtrados.length.toLocaleString("pt-BR")} textos)</button>{/if}

    <h2 class="solto">Ferramentas</h2>
    <ul class="v-linhas">
      <li><button onclick={colarELer} disabled={colando}><span>Colar e ler um texto seu<em>O texto não é guardado</em></span><Icone nome="seta" tamanho={18} /></button></li>
      <li><button onclick={() => (vista = { nome: "palavras" })}><span>Palavras do dia<em>{listaGuardada()?.map((p) => p.lema).join(", ") || "As mais comuns que você ainda não sabe"}</em></span><Icone nome="seta" tamanho={18} /></button></li>
      <li><button onclick={() => (vista = { nome: "producao" })}><span>Treinar verbos<em>Do português para o inglês</em></span><Icone nome="seta" tamanho={18} /></button></li>
      <li><button onclick={() => (vista = { nome: "ordenar" })}><span>Ordenar os cartões novos<em>Os mais úteis primeiro</em></span><Icone nome="seta" tamanho={18} /></button></li>
      <li><button onclick={() => (vista = { nome: "semente" })}><span>Teste de vocabulário<em>{contagem ? `Você já sabe ${(contagem.aprendida + contagem.sei).toLocaleString("pt-BR")} palavras e estuda ${contagem.estudando.toLocaleString("pt-BR")}` : "2 minutos"}</em></span><Icone nome="seta" tamanho={18} /></button></li>
    </ul>
    <p class="v-apoio">“Conhecido” é uma estimativa: a parte das palavras do texto que os seus cartões e o teste indicam que você sabe. Com 95% dá para ler bem; com 98%, sem esforço.</p>

  {:else if vista.nome === "colar"}
    <button class="v-voltar" onclick={() => (vista = { nome: "biblioteca" })}><Icone nome="voltar" tamanho={20} />Ler</button>
    <h1 tabindex="-1">Colar um texto</h1>
    <p class="v-intro">Em inglês. O texto não é guardado.</p>
    {#if avisoEntrada}<p class="v-erro" role="status">{avisoEntrada}</p>{/if}
    <label class="v-campo"><span class="so-leitor">Texto em inglês</span><textarea bind:value={colado} rows="10" placeholder="Cole aqui"></textarea></label>
    {#if k && colado.trim()}
      {@const c = cobertura(colado, k)}
      <p class="v-apoio conhece" aria-live="polite">Você conhece <b>{Math.round(c.pct)}%</b> das {c.total} palavras.{#if c.novasLista.length}{" "}Novas: {c.novasLista.slice(0, 12).join(", ")}{c.novasLista.length > 12 ? "…" : ""}{/if}</p>
    {/if}
    <button class="v-grande" onclick={lerColado} disabled={!colado.trim()}>Ler este texto</button>

  {:else if vista.nome === "leitor"}
    {@const t = vista.texto}
    {@const c = k ? cobertura(t.texto_en, k) : null}
    <div class="mesa-leitura" class:com-palavra={!!escolhida}>
      <header class="cab">
        <button onclick={() => { escolhida = null; vista = { nome: "biblioteca" }; }}><Icone nome="voltar" tamanho={20} />Ler</button>
        <button class="aa" onclick={() => (ajustando = true)} aria-label="Ajustar a letra">Aa</button>
      </header>
      <article class="leitor">
        <h1 tabindex="-1">{t.titulo}</h1>
        {#if avisoEntrada && t.id === "colado"}<p class="v-erro" role="status">{avisoEntrada}</p>{/if}
        <p class="v-apoio sobre">{t.nivel !== "?" ? `${t.nivel}, ` : ""}{t.num_palavras} palavras{#if c}. Você conhece {Math.round(c.pct)}%{/if}.{#if prefLeitura.marcar}{" "}<span class="ex-nova">Sublinhada</span> é nova; <span class="ex-estudo">pontilhada</span>, em estudo.{/if}</p>
        {#if t.audio_mp3}<audio controls preload="none" src={t.audio_mp3}><track kind="captions" /></audio>{/if}
        <!-- o estado de cada palavra, lido pelo leitor de tela só na palavra com foco (aria-describedby);
             no rótulo, ele interrompia a leitura corrida em cada palavra -->
        <div hidden>{#each Object.entries(ROTULO) as [id, txt] (id)}<span id="estado-palavra-{id}">{txt}</span>{/each}</div>
        <div class="corpo" use:tocarPerto class:sem-marcas={!prefLeitura.marcar} class:serifa={prefLeitura.serifa} lang="en"
          style="font-size: {1.31 * prefLeitura.tamanho}rem; line-height: {prefLeitura.entrelinha}; max-width: {prefLeitura.largura}ch">
          {#each paragrafosLeitor as par, i (i)}
            <p>
              {#each par as { f, n } (n)}
                <span class="frase-l" class:agora={fraseAtual === n}>
                  {#each tokens(f.t) as tk, j (j)}
                    {#if tk.palavra && k}
                      {@const e = k.estado(tk.t)}
                      {@const l = lema(tk.t)}
                      <button class="palavra {e}" class:nova={!CONHECIDOS.includes(e) && e !== "estudando" && !COMUNS.has(tk.t.toLowerCase())} class:separada={separadas.includes(l)}
                        class:atual={escolhida?.frase === n && escolhida.pos === j} onclick={(ev) => tocarPalavra(tk.t, n, ev.currentTarget, j)} aria-describedby="estado-palavra-{e}">{tk.t}</button>
                    {:else}{tk.t}{/if}
                  {/each}
                </span>{" "}
              {/each}
            </p>
          {/each}
        </div>
        {#if t.texto_pt}
          <button class="v-elo" onclick={() => (mostrarTraducao = !mostrarTraducao)} aria-expanded={mostrarTraducao}>{mostrarTraducao ? "Esconder a tradução" : "Ver a tradução"}</button>
          {#if mostrarTraducao}<div class="traducao" lang="pt-BR">{#each paragrafos(t.texto_pt) as p, i (i)}<p>{p}</p>{/each}</div>{/if}
        {/if}
        <ul class="v-linhas depois">
          {#if onpraticar && t.palavras_chave.length >= 3}<li><button onclick={() => onpraticar("fala", `recontar:${t.id}`, t.id)}><span>Recontar com as minhas palavras<em>Em voz alta, com as palavras do texto</em></span><Icone nome="seta" tamanho={18} /></button></li>{/if}
          {#if proximoDoTema(t)}
            {@const prox = proximoDoTema(t)!}
            {@const sr = serie(t)}
            <li><button onclick={() => abrir(prox)}><span>{prox.titulo}<em>Próximo de “{t.tema}”{sr ? `, ${sr.lidos} de ${sr.total} lidos` : ""}</em></span><Icone nome="seta" tamanho={18} /></button></li>
          {/if}
        </ul>
        {#if t.creditos.length || t.licenca}
          <p class="creditos">
            {t.fonte}{t.creditos.length && t.fonte !== "Ritfer" ? `: ${t.creditos.join("; ")}` : ""}. {t.licenca}.
            {#if t.url}<a href={t.url} target="_blank" rel="noopener noreferrer">Original</a>{/if}
          </p>
        {/if}
      </article>

      <aside class="lado" aria-label="Palavra e áudio">
        {#if escolhida}
          {@const e = k?.estado(escolhida.w) ?? "nova"}
          <section class="palavra-painel" aria-label="Palavra {escolhida.lema}">
            <div class="cab-palavra">
              <strong lang="en">{escolhida.lema}</strong>
              {#if escolhida.verbete?.ipa}<span class="ipa">{escolhida.verbete.ipa}</span>{/if}
              <button class="quadro" onclick={() => ouvir(escolhida!.lema)} aria-label="Ouvir {escolhida.lema}"><Icone nome="som" tamanho={22} /></button>
              <button class="fechar" onclick={() => (escolhida = null)} aria-label="Fechar"><Icone nome="fechar" tamanho={22} /></button>
            </div>
            {#if escolhida.verbete}
              {@const sentidos = escolhida.verbete.sentidos}
              <!-- só a primeira tradução à vista: a ordem do dicionário põe gíria em segundo ("ball":
                   bola / testículo); as outras ficam em "Mais sobre a palavra" -->
              {#if sentidos[0].pt.length}<p class="sentido">{sentidos[0].pt[0].replace(/\s*\([^)]*\)/g, "") || sentidos[0].pt[0]}</p>{/if}
              <p class="v-apoio" lang="en">{sentidos[0].defs[0]}</p>
            {:else}
              <p class="v-apoio">Esta palavra não está no dicionário do app.</p>
            {/if}
            <p class="v-apoio estado-palavra">{ROTULO[e]}{k?.alvos.get(escolhida.lema) ? `, em ${k.alvos.get(escolhida.lema)} ${k.alvos.get(escolhida.lema)! > 1 ? "cartões" : "cartão"}` : ""}.</p>

            {#if criadasJa.has(escolhida.lema)}<p class="feito" role="status">Cartão criado</p>
            {:else if escolhida.frase !== null && escolhida.verbete?.sentidos[0]}
              <button class="v-grande" onclick={cartaoJa} disabled={criandoJa} title="Com esta frase do texto, o significado do dicionário e o áudio">{criandoJa ? "Criando…" : "Criar o cartão"}</button>
            {/if}
            <div class="par">
              {#if e === "sei"}<button class="v-quieto" onclick={() => jaSei(escolhida!.lema, false)}>Não sei ainda</button>
              {:else if !CONHECIDOS.includes(e)}<button class="v-quieto" onclick={() => jaSei(escolhida!.lema, true)}>Já sei</button>{/if}
              <button class="v-quieto" onclick={guardarEscolhida} disabled={guardadas.has(escolhida.lema)}>{guardadas.has(escolhida.lema) ? "Guardada" : "Ver depois"}</button>
            </div>
            {#if avisoCartao}<p class="v-apoio" role="status">{avisoCartao}</p>{/if}

            <button class="mais-palavra" onclick={() => (maisPalavra = !maisPalavra)} aria-expanded={maisPalavra}>Mais sobre a palavra</button>
            {#if maisPalavra}
              {#if escolhida.verbete && (escolhida.verbete.sentidos.length > 1 || escolhida.verbete.sentidos[0].pt.length > 1)}
                <ul class="sentidos">
                  {#if escolhida.verbete.sentidos[0].pt.length > 1}<li>{escolhida.verbete.sentidos[0].pt.slice(1, 4).join(", ")}</li>{/if}
                  {#each escolhida.verbete.sentidos.slice(1, 4) as s, i (i)}<li>{s.pt.slice(0, 4).join(", ")} <span class="v-apoio">({s.classe})</span><span class="v-apoio def" lang="en">{s.defs[0]}</span></li>{/each}
                </ul>
              {/if}
              {#if escolhida.formas.length > 1}<p class="v-apoio">Formas: <span lang="en">{escolhida.formas.join(", ")}</span></p>{/if}
              <ul class="v-linhas">
                <li><button onclick={() => separar(escolhida!.lema)}><span>{separadas.includes(escolhida.lema) ? "Tirar da lista de cartões" : "Escolher outra frase para o cartão"}</span></button></li>
                {#if escolhida.frase !== null && frasesLeitor[escolhida.frase]}
                  {@const fr = frasesLeitor[escolhida.frase]}
                  <li><button onclick={() => { fraseAtual = escolhida!.frase!; void ouvirPratica(fr.url, fr.t); }}><span>Ouvir a frase</span></button></li>
                  <li><button disabled={destacadas.has(fr.t)} onclick={async () => { await destacar(fr.t, vista && "texto" in vista && vista.texto ? vista.texto.titulo : "Leitor", fr.url); destacadas = new Set(destacadas).add(fr.t); }}><span>{destacadas.has(fr.t) ? "Frase destacada" : "Destacar a frase"}<em>Ela volta no Praticar com uma palavra escondida</em></span></button></li>
                {/if}
              </ul>
              {#if escolhida.frase !== null && frasesLeitor[escolhida.frase]}
                {@const fr = frasesLeitor[escolhida.frase]}
                {#key fr.t + escolhida.w}<ExplicarIa frase={fr.t} certa="" tentativa="" pedido={`Explique em português o sentido desta frase e o papel da palavra "${escolhida.w}" nela.`} />{/key}
              {/if}
              <p class="v-apoio">Na boca de outras pessoas: <a href="https://youglish.com/pronounce/{encodeURIComponent(escolhida.w)}/english" target="_blank" rel="noopener noreferrer">YouGlish</a> e <a href="https://forvo.com/word/{encodeURIComponent(escolhida.lema)}/#en" target="_blank" rel="noopener noreferrer">Forvo</a>.</p>
            {/if}
          </section>
        {:else}
          {#if separadas.length}
            <button class="v-grande separadas" onclick={() => (vista = { nome: "fabrica", alvos: [...separadas] })}>Criar {separadas.length === 1 ? "o cartão" : `os ${separadas.length} cartões`} de {separadas.slice(0, 2).join(", ")}{separadas.length > 2 ? "…" : ""}</button>
          {/if}
          {#if frasesLeitor.length}<div class="toca"><TocadorFrases frases={frasesLeitor} bind:atual={fraseAtual} mostrarTexto={false} /></div>{/if}
        {/if}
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
    <Semente onfim={(k2) => { if (k2) k = k2; vista = { nome: "biblioteca" }; }} />
  {/if}
</div>

<style>
  .convite { position: relative; overflow: hidden; margin: 0 0 28px; padding: 22px 52px 22px 24px; border-radius: 22px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); --marca: var(--ir); --marca-tinta: var(--ir-texto); --tinta: var(--frente-texto); }
  .convite::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 26px) 0, 100% 0, 100% 100%, calc(100% - 13px) 100%); pointer-events: none; }
  .convite .acoes { display: flex; align-items: center; gap: 8px 18px; }
  .convite .acoes > * { width: auto; min-height: 46px; padding: 0 4px; font-size: 16px; white-space: nowrap; }
  .convite .acoes .v-grande { padding: 0 20px; border-radius: 13px; font-weight: 720; }
  @media (max-width: 21.9em) { .convite { padding-inline: 20px 40px; } .convite .acoes { flex-wrap: wrap; } }
  @media (min-width: 45em) { .convite { padding: 28px 80px 28px 32px; } }
  .convite strong { display: block; font-size: 29px; line-height: 1.08; font-weight: 760; font-stretch: 111%; letter-spacing: -0.02em; text-wrap: balance; }
  .convite p { margin: 10px 0 18px; color: color-mix(in srgb, var(--frente-texto) 84%, var(--frente)); }
  .ler .v-busca { min-height: 48px; }
  .procura { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 14px; margin-bottom: 8px; }
  .dois { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 10px 0 6px; }
  .dois .v-campo { margin: 0; }
  .dois select { min-height: 48px; padding-block: 8px; }
  .textos { margin-bottom: 6px; }
  .conhece { margin: -4px 0 18px; font-size: 15px; }
  .conhece b { color: var(--tinta); }

  /* o leitor: o texto, e embaixo o tocador ou a palavra tocada */
  .mesa-leitura { max-width: 480px; min-height: 100dvh; margin: 0 auto; display: flex; flex-direction: column; }
  .cab { position: sticky; top: 0; z-index: 3; display: flex; justify-content: space-between; padding: calc(8px + env(safe-area-inset-top)) 12px 4px; background: var(--papel); }
  .cab button { min-width: 44px; height: 44px; padding: 0 10px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; border: 0; background: none; color: var(--grafite); font-size: 16px; font-weight: 620; cursor: pointer; }
  .cab .aa { font-size: 19px; font-weight: 680; }
  .leitor { flex: 1; padding: 8px 22px 32px; }
  .leitor h1 { margin: 0 0 10px; font-size: 31px; line-height: 1.1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.022em; text-wrap: balance; }
  .sobre { margin-bottom: 22px; }
  .ex-nova { text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 4px; }
  .ex-estudo { text-decoration: underline dotted; text-decoration-thickness: 2px; text-underline-offset: 4px; }
  audio { width: 100%; margin-bottom: 18px; }
  .corpo { font-weight: 480; }
  .corpo p { max-width: none; margin: 0 0 1em; }
  .palavra { display: inline; margin: 0; padding: 0; border: 0; border-radius: 5px; background: none; color: inherit; font: inherit; line-height: inherit; letter-spacing: inherit; cursor: pointer; }
  .palavra.nova { text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 6px; }
  .palavra.estudando { text-decoration: underline dotted; text-decoration-color: var(--grafite); text-decoration-thickness: 2px; text-underline-offset: 6px; }
  .sem-marcas .palavra { text-decoration: none; }
  .palavra.separada { box-shadow: 0 0 0 2px var(--ritmo); }
  .palavra.atual { background: var(--marca); color: var(--marca-tinta); box-shadow: 0 0 0 4px var(--marca); text-decoration: none; }
  @media (hover: hover) { .palavra:hover:not(.atual) { background: var(--superficie-2); } }
  /* no toque, a área da palavra cresce sem mudar o texto; na horizontal só 2 px, para não cobrir a
     palavra do lado (o espaço entre as duas fica com o tocarPerto) */
  @media (pointer: coarse) { .palavra { position: relative; } .palavra::after { content: ""; position: absolute; inset: -6px -2px; } }
  .corpo.serifa { font-family: Georgia, "Times New Roman", serif; }
  .frase-l { border-radius: 6px; transition: background-color 150ms; }
  .frase-l.agora { background: var(--superficie-2); box-shadow: 0 0 0 4px var(--superficie-2); }
  .traducao { margin: 10px 0 18px; font-size: 16.5px; line-height: 1.6; color: var(--grafite); }
  .traducao p { margin: 0 0 1em; }
  .depois { margin: 18px 0 10px; }
  .creditos { margin: 14px 0 0; font-size: 14px; color: var(--grafite); }
  .ler a { color: var(--tinta); text-decoration-color: var(--ritmo); text-underline-offset: 3px; }

  .lado { position: sticky; bottom: 0; z-index: 5; }
  .toca { padding: 8px 14px calc(8px + env(safe-area-inset-bottom)); border-top: 1px solid var(--linha); background: var(--papel); }
  .separadas { width: calc(100% - 28px); min-height: 54px; margin: 0 14px 10px; }
  .palavra-painel { max-height: 58dvh; overflow: auto; overscroll-behavior: contain; padding: 18px 22px calc(18px + env(safe-area-inset-bottom)); border-top: 1px solid var(--campo); border-radius: 22px 22px 0 0; background: var(--folha); }
  @media (prefers-reduced-motion: no-preference) { .palavra-painel { animation: sobe 220ms var(--mola); } @keyframes sobe { from { transform: translateY(40px); opacity: 0; } } }
  .cab-palavra { display: flex; align-items: center; gap: 4px 12px; flex-wrap: wrap; }
  .cab-palavra strong { font-size: 29px; line-height: 1.1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.02em; overflow-wrap: anywhere; }
  .ipa { color: var(--grafite); }
  .quadro, .fechar { width: 46px; height: 46px; display: grid; place-items: center; border: 0; border-radius: 13px; background: none; color: var(--tinta); cursor: pointer; }
  .quadro { border: 1.5px solid var(--campo); }
  .fechar { margin: 0 -10px 0 auto; color: var(--grafite); }
  .sentido { margin: 12px 0 2px; font-size: 20px; line-height: 1.3; font-weight: 660; }
  .estado-palavra { margin: 8px 0 16px; }
  .feito { margin: 0 0 8px; color: var(--certo-texto); font-weight: 690; }
  .par { display: flex; gap: 8px; margin-top: 4px; }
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
    .leitor h1 { font-size: 38px; }
    .com-palavra { padding-right: 400px; }
    .palavra-painel { position: fixed; inset: 0 0 0 auto; width: 400px; max-height: none; padding-top: 26px; border: 0; border-left: 1px solid var(--linha); border-radius: 0; animation: none; }
    .toca { padding-inline: 28px; }
    .toca :global(.controles) { max-width: 680px; margin: 0 auto; }
    .separadas { width: auto; margin-inline: auto; padding-inline: 28px; }
  }
</style>
