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
  let escolhida = $state<{ w: string; lema: string; verbete: Verbete | null; formas: string[]; frase: number | null } | null>(null);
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
  async function tocarPalavra(w: string, frase: number | null = null, el: HTMLElement | null = null) {
    const l = lema(w);
    const d = await dicionario();
    escolhida = { w, lema: l, verbete: d[l] ?? d[w.toLowerCase()] ?? null, formas: await formasDe(l), frase };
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

<div class="pagina ler">
  {#if erro}
    <p class="erro" role="alert">{erro}</p>
  {:else if vista.nome === "biblioteca"}
    <h2 class="so-leitor">Ler em inglês</h2>

    <div class="com-painel">
      <div class="coluna">
        <div class="atalhos" role="group" aria-label="Outras ferramentas">
          <button class="botao" onclick={() => (vista = { nome: "palavras" })}>Palavras do dia</button>
          <button class="botao" onclick={colarELer} disabled={colando}>Colar e ler</button>
          <button class="botao" onclick={() => (vista = { nome: "producao" })}>Verbos</button>
          <button class="botao" onclick={() => (vista = { nome: "ordenar" })}>Ordenar novos</button>
          <button class="botao" onclick={() => (vista = { nome: "semente" })}>Teste</button>
        </div>
        <div class="filtros" role="group" aria-label="Filtros">
          <div class="chips" role="radiogroup" aria-label="Nível">
            {#each ["todos", "A1", "A2", "B1", "B2+"] as n (n)}
              <button role="radio" aria-checked={nivel === n} class:marcado={nivel === n} onclick={() => (nivel = n)}
                title={n === "A1" ? "Iniciante" : n === "A2" ? "Básico" : n === "B1" ? "Intermediário" : n === "B2+" ? "Avançado" : "Todos os níveis"}>{n === "todos" ? "Todos" : n}</button>
            {/each}
          </div>
          <select bind:value={fonte} aria-label="Tipo de texto">
            <option value="todas">Todos os tipos</option>
            <option value="ritfer">Dia a dia</option>
            <option value="historias">Histórias</option>
            <option value="voa">Notícias simples</option>
          </select>
          <select bind:value={ordem} aria-label="Ordem">
            <option value="facil">Mais fáceis</option>
            <option value="nivel">Por nível</option>
          </select>
          <input type="search" bind:value={busca} placeholder="Buscar tema ou título" aria-label="Buscar por tema ou título" />
        </div>
        {#if nadaAlcancavel}
          <div class="aviso-nivel" role="status">
            <p><strong>Faça o teste de 2 minutos</strong> para o app saber quais palavras você já conhece e ordenar os textos.</p>
            <button class="botao principal" onclick={() => (vista = { nome: "semente" })}>Fazer o teste</button>
            <button class="botao" onclick={dispensarAviso}>Agora não</button>
          </div>
        {/if}
        <p class="linha-estado com-dica">{filtrados.length.toLocaleString("pt-BR")} textos <Dica rotulo="O que a porcentagem mede" texto="A parte das palavras de cada texto (contando as repetições) que o app estima que você já sabe, pelos seus cartões, pelo teste de vocabulário e pelas palavras marcadas como já sei. É uma estimativa. Costuma-se citar 95% para ler com compreensão e 98% para ler com conforto; entre 90% e 95%, a leitura pede consultas." /></p>

        <ul class="grade">
          {#each visiveis as t (t.id)}
            {@const pct = coberturaDe(t)}
            <li>
              <button class="texto" onclick={() => abrir(t)}>
                <span class="titulo">{t.titulo}</span>
                <span class="meta">{t.nivel}, {t.num_palavras} palavras, {t.fonte === "Ritfer" ? t.tema : t.fonte.replace(/ \(.*\)$/, "")}{#if lidos.has(t.id)}<span class="lido"> · lido ✓</span>{/if}</span>
                {#if pct !== null}
                  <span class="cob" title="Você conhece {pct.toLocaleString('pt-BR')}% das palavras deste texto">
                    <span class="barra" style:--p="{pct}%"></span><span class="rotulo-cob">{pct >= 98 ? "confortável, " : pct >= 95 ? "dá para ler, " : pct >= 90 ? "com consultas, " : ""}</span>{pct.toLocaleString("pt-BR")}%
                  </span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>
        {#if visiveis.length < filtrados.length}
          <button class="botao mais" onclick={() => pagina++}>Mostrar mais 24</button>
        {/if}
      </div>

      <aside class="painel" aria-label="Seu vocabulário e outras ferramentas">
        {#if contagem}
          <section class="bloco" aria-labelledby="t-voc">
            <h2 id="t-voc">Seu vocabulário</h2>
            <dl class="numeros">
              <div><dt>{(contagem.aprendida + contagem.sei).toLocaleString("pt-BR")}</dt><dd>palavras que você já sabe (dos cartões firmes e das marcadas)</dd></div>
              <div><dt>{contagem.estudando.toLocaleString("pt-BR")}</dt><dd>em estudo nos cartões</dd></div>
              <div><dt>{(contagem.vista + contagem.suposta).toLocaleString("pt-BR")}</dt><dd>já vistas ou indicadas pelo teste</dd></div>
            </dl>
            {#if !k?.semente && contagem.aprendida + contagem.sei < 300 && !nadaAlcancavel}
              <p>Um teste rápido estima o resto do seu vocabulário.</p>
              <button class="botao" onclick={() => (vista = { nome: "semente" })}>Fazer o teste de 2 minutos</button>
            {/if}
          </section>
        {/if}
        {#if k}
          {@const doDia = listaGuardada()}
          <section class="bloco ferramentas-bloco" aria-labelledby="t-dia">
            <h2 id="t-dia">Palavras do dia</h2>
            <p>{doDia?.length ? doDia.map((p) => p.lema).join(", ") : "As mais frequentes que você ainda não sabe, com o cartão num toque."}</p>
            <button class="botao" onclick={() => (vista = { nome: "palavras" })}>{doDia?.length ? "Ver e criar os cartões" : "Ver as palavras"}</button>
          </section>
        {/if}
        <section class="bloco ferramentas-bloco" aria-labelledby="t-ferr">
          <h2 id="t-ferr">Outras ferramentas</h2>
          <ul class="ferramentas">
            <li><button onclick={colarELer} disabled={colando}>Colar e ler um texto seu</button></li>
            <li><button onclick={() => (vista = { nome: "producao" })}>Treinar verbos (português → inglês)</button></li>
            <li><button onclick={() => (vista = { nome: "ordenar" })}>Ordenar os cartões novos</button></li>
            {#if k?.semente || (contagem && contagem.aprendida + contagem.sei >= 300)}
              <li><button onclick={() => (vista = { nome: "semente" })}>Refazer o teste de vocabulário</button></li>
            {/if}
          </ul>
        </section>
      </aside>
    </div>

  {:else if vista.nome === "colar"}
    <button class="voltar-pagina" onclick={() => (vista = { nome: "biblioteca" })}><Icone nome="voltar" tamanho={18} /> Biblioteca</button>
    <header class="pagina-cabeca">
      <div>
        <h1 tabindex="-1">Colar um texto</h1>
        <p class="sub">Em inglês. O texto não é guardado.</p>
      </div>
    </header>
    {#if avisoEntrada}<p class="aviso-entrada" role="status">{avisoEntrada}</p>{/if}
    <div class="com-painel">
      <div class="coluna">
        <textarea bind:value={colado} rows="14" aria-label="Texto em inglês" placeholder="Cole aqui (Ctrl+V)"></textarea>
        <div><button class="botao principal" onclick={lerColado} disabled={!colado.trim()}>Ler este texto</button></div>
      </div>
      <aside class="painel">
        <section class="bloco" aria-live="polite">
          <h2 class="com-dica">Quanto você conhece <Dica rotulo="O que a porcentagem mede" texto="É a cobertura de palavras, não de compreensão. Para ler com conforto, costuma-se citar 95% ou mais." /></h2>
          {#if k && colado.trim()}
            {@const c = cobertura(colado, k)}
            <p class="grande"><strong>{c.pct.toLocaleString("pt-BR")}%</strong> das {c.total} palavras</p>
            {#if c.novasLista.length}<p>Novas: {c.novasLista.slice(0, 12).join(", ")}{c.novasLista.length > 12 ? "…" : ""}</p>{/if}
          {:else}
            <p>Aparece aqui assim que você colar.</p>
          {/if}
        </section>
      </aside>
    </div>

  {:else if vista.nome === "leitor"}
    {@const t = vista.texto}
    {@const c = k ? cobertura(t.texto_en, k) : null}
    <button class="voltar-pagina" onclick={() => (vista = { nome: "biblioteca" })}><Icone nome="voltar" tamanho={18} /> Biblioteca</button>
    <div class="com-painel leitor-grade">
      <article class="leitor" class:com-folha={!!escolhida}>
        <header>
          <h1 tabindex="-1">{t.titulo}</h1>
          {#if avisoEntrada && t.id === "colado"}<p class="aviso-entrada" role="status">{avisoEntrada}</p>{/if}
          <p class="meta">
            {t.nivel !== "?" ? `${t.nivel} · ` : ""}{t.num_palavras} palavras{#if c}{" · "}você conhece <strong>{c.pct.toLocaleString("pt-BR")}%</strong>{/if}{#if c && c.pct < 98 && c.novasVezes.length}{@const f98 = faltamPara(c, 98)}{@const f95 = c.pct < 95 ? faltamPara(c, 95) : 0}<span class="faltam">{f95 ? ` · faltam ${f95} para 95%` : ` · faltam ${f98} para 98%`}</span>{/if}
          </p>
        </header>
        {#if t.audio_mp3}
          <audio controls preload="none" src={t.audio_mp3}><track kind="captions" /></audio>
        {/if}
        {#if frasesLeitor.length}
          <div class="tocador-leitor"><TocadorFrases frases={frasesLeitor} bind:atual={fraseAtual} mostrarTexto={false} /></div>
        {/if}
        <details class="ajuste-leitura">
          <summary>Ajustar a leitura</summary>
          <div class="ajustes-linha">
            <span>Letra</span>
            <button class="botao pequeno" onclick={() => mudarLeitura({ tamanho: Math.max(0.85, +(prefLeitura.tamanho - 0.1).toFixed(2)) })} aria-label="Letra menor">A−</button>
            <button class="botao pequeno" onclick={() => mudarLeitura({ tamanho: Math.min(1.6, +(prefLeitura.tamanho + 0.1).toFixed(2)) })} aria-label="Letra maior">A+</button>
            <span>Linhas</span>
            <select value={prefLeitura.entrelinha} onchange={(e) => mudarLeitura({ entrelinha: Number((e.target as HTMLSelectElement).value) })} aria-label="Espaço entre as linhas">
              <option value={1.6}>juntas</option><option value={1.85}>normais</option><option value={2.2}>espaçadas</option>
            </select>
            <span>Largura</span>
            <select value={prefLeitura.largura} onchange={(e) => mudarLeitura({ largura: Number((e.target as HTMLSelectElement).value) })} aria-label="Largura da coluna de texto">
              <option value={52}>estreita</option><option value={64}>normal</option><option value={80}>larga</option>
            </select>
            <label><input type="checkbox" checked={prefLeitura.marcar} onchange={(e) => mudarLeitura({ marcar: (e.target as HTMLInputElement).checked })} /> Sublinhar as novas</label>
            <label><input type="checkbox" checked={prefLeitura.serifa} onchange={(e) => mudarLeitura({ serifa: (e.target as HTMLInputElement).checked })} /> Letra com serifa</label>
          </div>
        </details>
        <!-- o estado de cada palavra, lido pelo leitor de tela só na palavra com foco (aria-describedby);
             no rótulo, ele interrompia a leitura corrida em cada palavra -->
        <div hidden>{#each Object.entries(ROTULO) as [id, txt] (id)}<span id="estado-palavra-{id}">{txt}</span>{/each}</div>
        <div class="corpo" use:tocarPerto class:sem-marcas={!prefLeitura.marcar} class:serifa={prefLeitura.serifa} lang="en"
          style="font-size: {1.22 * prefLeitura.tamanho}rem; line-height: {prefLeitura.entrelinha}; max-width: {prefLeitura.largura}ch">
          {#each paragrafosLeitor as par, i (i)}
            <p>
              {#each par as { f, n } (n)}
                <span class="frase-l" class:agora={fraseAtual === n}>
                  {#each tokens(f.t) as tk, j (j)}
                    {#if tk.palavra && k}
                      {@const e = k.estado(tk.t)}
                      {@const l = lema(tk.t)}
                      <button class="palavra {e}" class:nova={!CONHECIDOS.includes(e) && e !== "estudando" && !COMUNS.has(tk.t.toLowerCase())} class:separada={separadas.includes(l)}
                        class:atual={escolhida?.lema === l} onclick={(ev) => tocarPalavra(tk.t, n, ev.currentTarget)} aria-describedby="estado-palavra-{e}">{tk.t}</button>
                    {:else}{tk.t}{/if}
                  {/each}
                </span>{" "}
              {/each}
            </p>
          {/each}
        </div>
        {#if t.texto_pt}
          <button class="botao" onclick={() => (mostrarTraducao = !mostrarTraducao)} aria-expanded={mostrarTraducao}>
            {mostrarTraducao ? "Esconder a tradução" : "Ver a tradução"}
          </button>
          {#if mostrarTraducao}
            <div class="traducao" lang="pt-BR">{#each paragrafos(t.texto_pt) as p, i (i)}<p>{p}</p>{/each}</div>
          {/if}
        {/if}
        {#if onpraticar && t.palavras_chave.length >= 3}
          <!-- recontar o que leu, com as palavras-chave do texto: transforma a leitura em fala -->
          <p class="proximo">
            <button class="botao" onclick={() => onpraticar("fala", `recontar:${t.id}`, t.id)} title="Conte o texto de novo com as suas palavras, usando as palavras-chave; grave e, se quiser, escreva para corrigir">Recontar este texto</button>
          </p>
        {/if}
        {#if proximoDoTema(t)}
          {@const prox = proximoDoTema(t)!}
          {@const sr = serie(t)}
          {#if sr}<p class="serie">Série "{t.tema}": {sr.lidos} de {sr.total} lidos{sr.lidos >= sr.total ? ". Série completa ✓" : ""}</p>{/if}
          <p class="proximo">
            <button class="botao" onclick={() => abrir(prox)} title="Ler vários textos do mesmo tema repete as palavras em contexto (leitura estreita)">
              Próximo do mesmo tema: {prox.titulo}{#if coberturas.get(prox.id) !== undefined}{` · ${Math.round(coberturas.get(prox.id) ?? 0)}% conhecido`}{/if}</button>
          </p>
        {/if}
        {#if t.creditos.length || t.licenca}
          <p class="creditos">
            {t.fonte}{t.creditos.length && t.fonte !== "Ritfer" ? `: ${t.creditos.join("; ")}` : ""}. {t.licenca}.
            {#if t.url}<a href={t.url} target="_blank" rel="noopener noreferrer">Original</a>{/if}
          </p>
        {/if}
      </article>

      <aside class="painel" aria-label="Palavras">
        {#if escolhida}
          {@const e = k?.estado(escolhida.w) ?? "nova"}
          <section class="bloco palavra-painel" aria-label="Palavra {escolhida.lema}">
            <div class="cab">
              <strong lang="en">{escolhida.lema}</strong>
              {#if escolhida.verbete?.ipa}<span class="ipa">{escolhida.verbete.ipa}</span>{/if}
              <button class="botao pequeno" onclick={() => ouvir(escolhida!.lema)}><Icone nome="ouvir" tamanho={16} /> Ouvir</button>
              <button class="fechar" onclick={() => (escolhida = null)} aria-label="Fechar"><Icone nome="fechar" tamanho={18} /></button>
            </div>
            <p class="estado-palavra">{ROTULO[e]}{k?.alvos.get(escolhida.lema) ? ` (${k.alvos.get(escolhida.lema)} cartão${k.alvos.get(escolhida.lema)! > 1 ? "ões" : ""})` : ""}.</p>
            {#if escolhida.verbete}
              {@const sentidos = escolhida.verbete.sentidos}
              <!-- na linha curta, só a primeira tradução: a ordem do dicionário põe gíria em segundo
                   ("ball": bola / testículo); as outras ficam em "Outros sentidos" -->
              <div class="sentido">
                {#if sentidos[0].pt.length}<strong>{sentidos[0].pt[0]}</strong>{/if}
                <span class="def" lang="en">{sentidos[0].defs[0]}</span>
              </div>
              {#if sentidos.length > 1 || sentidos[0].pt.length > 1}
                <details class="outros-sentidos">
                  <summary>Outros sentidos</summary>
                  <ul class="sentidos">
                    {#if sentidos[0].pt.length > 1}<li><span class="classe">também</span><strong>{sentidos[0].pt.slice(1, 4).join(" / ")}</strong></li>{/if}
                    {#each sentidos.slice(1, 4) as s, i (i)}
                      <li>
                        <span class="classe">{s.classe}</span>
                        {#if s.pt.length}<strong>{s.pt.slice(0, 4).join(" / ")}</strong>{/if}
                        <span class="def" lang="en">{s.defs[0]}</span>
                      </li>
                    {/each}
                  </ul>
                </details>
              {/if}
            {:else}
              <p>Esta palavra não está no dicionário do app.</p>
            {/if}
            {#if escolhida.formas.length > 1}
              <p class="formas"><span>Formas:</span> <span lang="en">{escolhida.formas.join(", ")}</span></p>
            {/if}
            <!-- a palavra dita por pessoas reais, em vídeos (YouGlish) e gravações (Forvo): só um link de busca -->
            <p class="formas"><span>Ouvir em uso real:</span>
              <a href="https://youglish.com/pronounce/{encodeURIComponent(escolhida.w)}/english" target="_blank" rel="noopener noreferrer">YouGlish</a> ·
              <a href="https://forvo.com/word/{encodeURIComponent(escolhida.lema)}/#en" target="_blank" rel="noopener noreferrer">Forvo</a></p>
            {#if escolhida.frase !== null && frasesLeitor[escolhida.frase]}
              {@const fr = frasesLeitor[escolhida.frase]}
              <div class="acoes-painel">
                <button class="botao pequeno" onclick={() => { fraseAtual = escolhida!.frase!; void ouvirPratica(fr.url, fr.t); }}>Ouvir a frase</button>
                <button class="botao pequeno" onclick={guardarEscolhida} disabled={guardadas.has(escolhida.lema)}>{guardadas.has(escolhida.lema) ? "Guardada ✓" : "Guardar para depois"}</button>
                <button class="botao pequeno" disabled={destacadas.has(fr.t)} title="A frase volta em 1, 3, 7, 14… dias no Praticar, com uma palavra escondida (não vira cartão)"
                  onclick={async () => { await destacar(fr.t, vista && "texto" in vista && vista.texto ? vista.texto.titulo : "Leitor", fr.url); destacadas = new Set(destacadas).add(fr.t); }}>{destacadas.has(fr.t) ? "Destacada ✓" : "Destacar a frase"}</button>
              </div>
              {#key fr.t + escolhida.w}<ExplicarIa frase={fr.t} certa="" tentativa="" pedido={`Explique em português o sentido desta frase e o papel da palavra "${escolhida.w}" nela.`} />{/key}
            {/if}
            <div class="acoes-painel">
              {#if escolhida.frase !== null && escolhida.verbete?.sentidos[0] && !criadasJa.has(escolhida.lema)}
                <button class="botao principal" onclick={cartaoJa} disabled={criandoJa}
                  title="Cria já o cartão com esta frase do texto, o significado do dicionário e o áudio da frase">Criar o cartão agora</button>
              {/if}
              <button class="botao" class:principal={escolhida.frase === null || !escolhida.verbete?.sentidos[0]} class:marcada={separadas.includes(escolhida.lema)} onclick={() => separar(escolhida!.lema)}
                title="Separa a palavra para escolher outra frase na fábrica de cartões">
                {separadas.includes(escolhida.lema) ? "Na lista da fábrica ✓" : criadasJa.has(escolhida.lema) ? "Outro cartão na fábrica" : "Escolher a frase na fábrica"}
              </button>
              {#if criadasJa.has(escolhida.lema)}<span class="feito" role="status">Cartão criado ✓</span>{/if}
              {#if e === "sei"}
                <button class="botao" onclick={() => jaSei(escolhida!.lema, false)}>Desfazer o "já sei"</button>
              {:else if !CONHECIDOS.includes(e)}
                <button class="botao" onclick={() => jaSei(escolhida!.lema, true)} title="Some do destaque de palavras novas">Já sei</button>
              {/if}
            </div>
            {#if avisoCartao}<p class="aviso-cartao" role="status">{avisoCartao}</p>{/if}
          </section>
        {:else}
          <section class="bloco como-ler">
            <h2>Como ler</h2>
            <p>Toque numa palavra para ver o que ela quer dizer.</p>
            <p class="legenda" aria-hidden="true"><span class="nova">sublinhada: nova</span> <span class="estudando">fundo: em estudo</span> <span>sem marca: conhecida</span></p>
          </section>
        {/if}
        <section class="bloco separadas" class:com-itens={separadas.length > 0} class:sob-palavra={!!escolhida} aria-label="Palavras separadas">
          <h2>Para virar cartão</h2>
          {#if separadas.length}
            <p class="lista-separadas" lang="en">{separadas.join(", ")}</p>
            <button class="botao principal" onclick={() => (vista = { nome: "fabrica", alvos: [...separadas] })}>
              Criar {separadas.length === 1 ? "o cartão" : `os ${separadas.length} cartões`}
            </button>
          {:else}
            <p>Toque numa palavra e escolha "Adicionar aos cartões".</p>
          {/if}
        </section>
      </aside>
    </div>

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
  button { font: inherit; }
  .coluna { display: grid; gap: var(--e3); align-content: start; min-width: 0; }
  .erro { color: var(--nota-1-texto, var(--tinta)); }
  .filtros { display: flex; gap: var(--e2); flex-wrap: wrap; align-items: center; }
  .chips { display: flex; gap: 4px; }
  .chips button { border: 1px solid var(--linha-forte); background: var(--superficie); color: var(--tinta); border-radius: 999px; padding: 6px 12px; cursor: pointer; font-weight: 600; }
  .chips button.marcado { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); }
  select, input[type="search"], textarea {
    font: inherit; color: var(--tinta); background: var(--superficie); border: 1px solid var(--linha-forte);
    border-radius: var(--r-controle); padding: 8px 10px;
  }
  input[type="search"] { flex: 1; min-width: 160px; }
  input::placeholder, textarea::placeholder { color: var(--grafite); }
  textarea { width: 100%; line-height: 1.55; font-size: max(1rem, var(--t0)); resize: vertical; }
  .linha-estado { color: var(--grafite); font-size: var(--t-1); margin: 0; }
  .grade { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: var(--e2); }
  .texto {
    width: 100%; height: 100%; text-align: left; display: grid; gap: 4px; padding: 10px var(--e3) var(--e3); align-content: start;
    border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta); border-radius: var(--r-controle); cursor: pointer;
  }
  .texto:hover { border-color: var(--marca); }
  .titulo { font-weight: 650; }
  .meta { color: var(--grafite); font-size: var(--t-1); }
  .cob { display: flex; align-items: center; gap: 8px; font-size: var(--t-1); color: var(--grafite); margin-top: 2px; }
  .cob .barra { flex: 1; height: 4px; border-radius: 2px; background: linear-gradient(90deg, var(--marca) var(--p), var(--superficie-2) var(--p)); }
  .mais { justify-self: center; }
  .aviso-nivel { display: flex; align-items: center; gap: var(--e4); padding: var(--e3) var(--e4); border-radius: var(--r-controle); background: var(--superficie); box-shadow: inset 3px 0 0 var(--marca), inset 0 0 0 1px var(--linha); }
  .aviso-nivel p { margin: 0; color: var(--grafite); flex: 1; }
  .aviso-nivel strong { color: var(--tinta); display: block; }
  /* em tela estreita, os atalhos numa faixa só, que rola de lado */
  .atalhos { display: none; gap: var(--e2); overflow-x: auto; scrollbar-width: none; margin-inline: calc(-1 * var(--e4)); padding-inline: var(--e4); }
  .atalhos::-webkit-scrollbar { display: none; }
  .atalhos .botao { white-space: nowrap; padding: 8px 12px; }
  @media (max-width: 68.6875em) {
    .atalhos { display: flex; }
    .ferramentas-bloco { display: none; }
  }

  .numeros { margin: 0 0 var(--e2); display: grid; gap: 6px; }
  .numeros div { display: grid; grid-template-columns: 4.2em 1fr; align-items: baseline; gap: var(--e2); }
  .numeros dt { font-size: var(--t2); font-weight: 720; font-stretch: var(--largura-titulo); text-align: right; line-height: 1; }
  .numeros dd { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .ferramentas { list-style: none; margin: 0 calc(var(--e3) * -1); padding: 0; display: grid; }
  .ferramentas li { display: flex; align-items: center; gap: 2px; padding-right: var(--e2); }
  .ferramentas button {
    flex: 1; display: block; text-align: left; border: 0; background: none; color: var(--tinta); font-weight: 620;
    padding: var(--e2) var(--e3); border-radius: var(--r-controle); cursor: pointer;
  }
  .ferramentas button:hover { background: var(--ritmo-suave); }
  .ferramentas li + li { border-top: 1px solid var(--linha); }
  .grande { color: var(--tinta) !important; font-size: var(--t0) !important; }
  .grande strong { font-size: var(--t3); font-stretch: var(--largura-titulo); }

  /* leitor: o texto numa coluna de leitura; ao lado, a palavra tocada e as separadas */
  .leitor { min-width: 0; }
  .leitor header { margin-bottom: var(--e4); }
  .leitor h1 { margin: 0; font-size: var(--t4); line-height: 1.05; letter-spacing: -0.01em; }
  .leitor .meta { margin: var(--e2) 0 0; font-size: var(--t0); }
  .leitor .meta strong { color: var(--tinta); }
  audio { width: 100%; max-width: 68ch; margin-bottom: var(--e3); }
  .corpo { font-size: 1.22rem; line-height: 1.85; max-width: 64ch; }
  .corpo p { margin: 0 0 1em; }
  .palavra {
    font: inherit; color: inherit; background: none; border: 0; padding: 0 1px; margin: 0; cursor: pointer; border-radius: 3px;
  }
  .palavra.nova { text-decoration: underline 2px dotted var(--ritmo); text-underline-offset: 5px; }
  .palavra.estudando { background: var(--marca-suave); }
  .palavra.separada { background: var(--marca); color: var(--marca-tinta); text-decoration: none; }
  .palavra.atual { outline: 2px solid var(--foco); outline-offset: 1px; }
  .palavra:hover { background: var(--superficie-2); }
  /* no toque, a área da palavra cresce sem mudar o texto ("I" tinha 7 px de largura) */
  @media (pointer: coarse) {
    .palavra { position: relative; }
    /* na horizontal só 2 px: mais que isso cobre a palavra do lado; o espaço entre as duas fica com o tocarPerto */
    .palavra::after { content: ""; position: absolute; inset: -6px -2px; }
  }
  .tocador-leitor { max-width: 64ch; margin-bottom: var(--e3); }
  .ajuste-leitura { margin-bottom: var(--e3); max-width: 64ch; }
  .ajuste-leitura summary { cursor: pointer; color: var(--grafite); font-weight: 600; font-size: var(--t-1); }
  .ajustes-linha { display: flex; flex-wrap: wrap; gap: var(--e2) var(--e3); align-items: center; margin-top: var(--e2); color: var(--grafite); }
  .ajustes-linha label { display: inline-flex; gap: 6px; align-items: center; }
  .corpo.sem-marcas .palavra.nova { text-decoration: none; }
  .corpo.serifa { font-family: Georgia, "Times New Roman", serif; }
  .frase-l { border-radius: 4px; transition: background var(--d-rapida); }
  .frase-l.agora { background: var(--marca-suave); box-shadow: 0 0 0 3px var(--marca-suave); }
  .formas { margin: 0; font-size: var(--t-1); }
  .formas span:first-child { color: var(--grafite); }
  .traducao { color: var(--grafite); max-width: 64ch; margin-top: var(--e3); border-left: 3px solid var(--linha); padding-left: var(--e3); }
  .creditos { color: var(--grafite); font-size: var(--t-1); margin-top: var(--e5); max-width: 60ch; }
  .creditos a { color: var(--ritmo); }
  .legenda { display: flex; flex-wrap: wrap; gap: var(--e1) var(--e3); }
  .legenda .nova { text-decoration: underline 2px dotted var(--ritmo); text-underline-offset: 4px; }
  .legenda .estudando { background: var(--marca-suave); padding: 0 4px; border-radius: 3px; color: var(--tinta); }

  .palavra-painel .cab { display: flex; align-items: center; gap: var(--e2); flex-wrap: wrap; }
  .palavra-painel .cab strong { font-size: var(--t3); font-stretch: var(--largura-titulo); line-height: 1; }
  .ipa { color: var(--grafite); }
  .pequeno { padding: 5px 10px; font-size: var(--t-1); }
  .fechar { margin-left: auto; background: none; border: 0; color: var(--grafite); cursor: pointer; padding: 6px; border-radius: var(--r-controle); display: grid; }
  .fechar:hover { color: var(--tinta); background: var(--superficie-2); }
  .estado-palavra { color: var(--grafite); font-size: var(--t-1); margin: 0; }
  .sentidos { list-style: none; padding: 0; margin: var(--e2) 0 0; display: grid; gap: var(--e2); }
  .sentido { display: grid; gap: 2px; }
  .sentido strong { font-size: var(--t1); }
  .outros-sentidos summary { cursor: pointer; font-size: var(--t-1); color: var(--grafite); font-weight: 600; }
  .sentidos li { display: grid; gap: 2px; }
  .classe { font-size: var(--t-1); color: var(--grafite); }
  .def { color: var(--grafite); font-size: var(--t-1); }
  .acoes-painel { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .acoes-painel .marcada { filter: saturate(0.6); }
  .acoes-painel .feito { align-self: center; color: var(--certo-texto); font-weight: 600; }
  .lido { color: var(--certo-texto); font-weight: 600; }
  .serie { margin: var(--e4) 0 0; color: var(--grafite); font-size: var(--t-1); }
  .aviso-entrada { margin: var(--e2) 0 0; padding: var(--e2) var(--e3); border-radius: var(--r-controle); background: var(--superficie); box-shadow: inset 3px 0 0 var(--ritmo), inset 0 0 0 1px var(--linha); color: var(--tinta); font-size: var(--t-1); max-width: 64ch; }
  .aviso-cartao { margin: var(--e2) 0 0; font-size: var(--t-1); color: var(--grafite); }
  .lista-separadas { color: var(--tinta) !important; font-size: var(--t0) !important; }

  /* abaixo de 1100 px o painel desce; a palavra tocada vira uma folha presa embaixo da tela */
  @media (max-width: 68.6875em) {
    .palavra-painel {
      position: fixed; right: var(--e4); bottom: var(--e4); width: min(400px, calc(100vw - 2 * var(--e4)));
      z-index: 20; max-height: 70vh; overflow: auto; box-shadow: 0 12px 40px rgb(0 0 0 / 0.3), 0 0 0 1px var(--linha);
    }
    .como-ler { display: none; }
    /* com palavras separadas, o botão de criar fica preso embaixo, à vista */
    .separadas { display: none; }
    .separadas.com-itens { display: flex; align-items: center; gap: var(--e3); position: fixed; left: var(--e4); right: var(--e4); bottom: var(--e4); z-index: 15; box-shadow: 0 10px 30px rgb(0 0 0 / 0.3), 0 0 0 1px var(--linha-forte); padding: var(--e3) var(--e3) var(--e3) var(--e4); }
    .separadas.com-itens h2 { display: none; }
    .separadas.com-itens .lista-separadas { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .separadas.sob-palavra { display: none; }
  }
  @media (max-width: 44.9375em) {
    /* no celular: a busca numa linha; níveis, tipo e ordem numa faixa que rola de lado */
    .filtros { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin-inline: calc(-1 * var(--e4)); padding-inline: var(--e4); }
    .filtros::-webkit-scrollbar { display: none; }
    .filtros select { flex: 0 0 auto; min-height: 40px; }
    .filtros input[type="search"] { order: -1; flex: 0 0 60vw; min-height: 40px; }
    .chips button { min-height: 40px; }
    .aviso-nivel { flex-wrap: wrap; gap: var(--e3); }
    .aviso-nivel p { flex-basis: 100%; }
    .palavra-painel { right: 0; left: 0; bottom: calc(64px + env(safe-area-inset-bottom)); width: auto; border-radius: 14px 14px 0 0; max-height: 55vh; }
    /* o subtítulo do texto aberto quebra a linha (a regra de .meta da lista cortava o "faltam") */
    .leitor .meta { white-space: normal; overflow: visible; }
    /* com a folha da palavra aberta, sobra rolagem para a última linha subir acima dela */
    .leitor.com-folha { padding-bottom: 60vh; }
    .separadas.com-itens { left: var(--e2); right: var(--e2); bottom: calc(72px + env(safe-area-inset-bottom)); }
    /* no celular, os textos numa lista de linhas, como nos apps nativos: título e dados à esquerda, a cobertura à direita */
    .grade { grid-template-columns: 1fr; gap: 0; border: 1px solid var(--linha); border-radius: var(--r-controle); background: var(--superficie); overflow: hidden; }
    .grade li + li .texto { border-top: 1px solid var(--linha); }
    .texto { border: 0; border-radius: 0; background: none; grid-template-columns: minmax(0, 1fr) auto; gap: 2px var(--e3); padding: 10px var(--e3); min-height: 56px; align-content: center; }
    .titulo { grid-column: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .meta { grid-column: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cob { grid-column: 2; grid-row: 1 / span 2; align-self: center; margin: 0; font-weight: 650; color: var(--tinta); font-variant-numeric: tabular-nums; }
    .cob .barra, .rotulo-cob { display: none; }
  }
  .proximo { margin: var(--e4) 0 0; }
</style>
