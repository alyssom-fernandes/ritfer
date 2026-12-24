<!--
  Um lado do cartão: um iframe isolado (sem scripts do cartão) que mede a altura do conteúdo.
  `allow-same-origin` sem `allow-scripts` deixa o app medir, e o cartão continua sem rodar nada
  (escopo 8 e 17.10). As duas faces e o virar ficam em PalcoCartao.svelte.
  Como o cartão não roda script, o app trata por ele os cliques que o Anki trata com script:
  a dica ({{hint:}}) abre no lugar, um link https abre fora do app (no próprio quadro, ele
  trocaria o cartão pela página) e um toque fora dos controles revela a resposta (`ontocar`).
-->
<script lang="ts">
  import { documento, ehVideo, esperaDaLetra, imagensAMedir, medirImagens, sons, type Cores } from "./cartao";
  import type { Cartao } from "./nucleo";
  import { comFormulas, temFormula } from "./formulas";
  import { tema } from "./tema.svelte";
  import { letra } from "./letra.svelte";
  import { somDoEstudo } from "./somDoEstudo.svelte";

  let { cartao, lado, ritfer, cores, ativo = true, encaixar = false, teto = 0, rodape = 0, altura = $bindable(200), ontocar, onpronto, onampliar }: {
    cartao: Cartao;
    lado: "frente" | "verso";
    /** a letra do Ritfer, no cartão com o visual de fábrica */
    ritfer: boolean;
    cores: Cores;
    /** a face à vista: a outra sai do leitor de tela e do teclado */
    ativo?: boolean;
    /** o texto no tamanho do cartão (o palco cheio do estudo e da consulta) */
    encaixar?: boolean;
    /** a maior letra (0 = 46 px no celular e 60 no computador) e o espaço que o pé do cartão usa */
    teto?: number; rodape?: number;
    /** a altura do conteúdo, em px */
    altura?: number;
    /** o cartão desenhado, com a letra já carregada */
    onpronto?: () => void;
    /** toque no cartão fora de links, botões, campos e controles de mídia, ainda na pergunta */
    ontocar?: () => void;
    /** toque na imagem com partes (nas duas faces) ou em qualquer imagem do verso: o HTML dela */
    /** a imagem tocada e a largura que ela tem no cartão */
    onampliar?: (html: string, largura: number) => void;
  } = $props();

  const revelado = $derived(lado === "verso");

  const emTauri = "__TAURI_INTERNALS__" in window;
  /** Link do cartão: só https (e http) sai, para o navegador do sistema; o resto não faz nada. */
  function abrirFora(url: string) {
    if (!/^https?:\/\//i.test(url)) return;
    if (emTauri) {
      void import("@tauri-apps/api/core").then(({ invoke }) => invoke("abrir_link", { url })).catch(() => {});
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }
  const INTERATIVO = "a, button, input, textarea, select, label, summary, details, audio, video, [contenteditable], [tabindex]";

  function clique(ev: MouseEvent, doc: Document) {
    const alvo = ev.target as Element | null;
    const el = alvo?.nodeType === 1 ? alvo : (alvo as Node | null)?.parentElement ?? null;
    // {{hint:Campo}}: o Anki gera <a class=hint href="#" onclick=...> e a <div id="hint…"> escondida
    const dica = el?.closest<HTMLAnchorElement>("a.hint");
    if (dica) {
      ev.preventDefault();
      const id = dica.getAttribute("onclick")?.match(/getElementById\(\s*['"]([^'"]+)['"]/)?.[1];
      const texto = (id && doc.getElementById(id)) || dica.nextElementSibling;
      // o elemento é do documento do quadro: `instanceof HTMLElement` (do app) daria falso
      if (texto && "style" in texto) {
        dica.style.display = "none";
        (texto as HTMLElement).style.display = "block";
      }
      return;
    }
    const link = el?.closest<HTMLAnchorElement>("a[href]");
    if (link) {
      ev.preventDefault();
      const href = link.getAttribute("href") ?? "";
      if (href.startsWith("#")) {
        if (href.length > 1) doc.getElementById(decodeURIComponentSeguro(href.slice(1)))?.scrollIntoView({ block: "start" });
        return;
      }
      abrirFora(link.href);
      return;
    }
    const imagem = el?.closest<HTMLElement>(".ritfer-io, .ritfer-ampliavel");
    if (imagem && onampliar) {
      const copia = imagem.cloneNode(true) as HTMLElement;
      copia.removeAttribute("style");
      onampliar(copia.matches("img") ? `<div class="so-imagem">${copia.outerHTML}</div>` : copia.outerHTML, imagem.getBoundingClientRect().width);
      return;
    }
    if (revelado || !ontocar || el?.closest(INTERATIVO)) return;
    // quem arrasta para selecionar um trecho não quer revelar
    const sel = doc.getSelection();
    if (sel && !sel.isCollapsed) return;
    ontocar();
  }
  function decodeURIComponentSeguro(s: string): string {
    try { return decodeURIComponent(s); } catch { return s; }
  }

  // o aparelho de toque, para as classes do body (o CSS de modelos para celular usa .mobile)
  const movel = matchMedia("(pointer: coarse)").matches
    ? /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
      ? "iphone" as const
      : /Android/.test(navigator.userAgent) ? "android" as const : "outro" as const
    : undefined;
  // oclusão com máscaras antigas, em pixels: mede a imagem antes e desenha de novo
  let medidas = $state(0);
  $effect(() => {
    const faltam = imagensAMedir(revelado ? cartao.verso : cartao.frente);
    if (faltam.length) medirImagens(faltam).then(() => medidas++);
  });

  // fórmulas: o cartão espera o desenho delas (o MathJax carrega uma vez); se ele não vier, aparece como foi escrito
  const cru = $derived(revelado ? cartao.verso : cartao.frente);
  let desenhado = $state.raw<{ de: string; html: string } | null>(null);
  $effect(() => {
    const de = cru;
    if (!temFormula(de)) return;
    const desistir = setTimeout(() => { if (desenhado?.de !== de) desenhado = { de, html: de }; }, 6000);
    comFormulas(de).then((h) => (desenhado = { de, html: h }), () => (desenhado = { de, html: de })).finally(() => clearTimeout(desistir));
    return () => clearTimeout(desistir);
  });
  const esperaFormula = $derived(temFormula(cru) && desenhado?.de !== cru);
  const conteudo = $derived(esperaFormula ? "" : desenhado?.de === cru ? desenhado.html : cru);

  /** a largura do cartão: medida antes do primeiro desenho */
  let largura = $state(0);
  const html = $derived.by(() => {
    void medidas;
    if (!largura) return "";
    return documento(conteudo, cartao.css, revelado ? "verso" : "frente", {
      escuro: tema.escuro,
      cores,
      ritfer,
      // a letra e o tamanho escolhidos em Ajustes > Aparência
      letra: letra.ritfer,
      escala: letra.escala,
      largura,
      // uma imagem nunca passa de 40% da tela: a pergunta e os botões continuam à vista
      imagemMax: Math.round(innerHeight * 0.4),
      ord: cartao.ord,
      frente: cartao.frente,
      movel,
    });
  });

  // Cada desenho do cartão entra num quadro novo, e o de antes fica à vista até ele estar pronto. Trocar o
  // srcdoc do mesmo quadro é uma navegação: no Safari ela entrava no histórico, e fechar uma folha (que
  // volta uma entrada) trocava o app inteiro pelo cartão, uma tela branca
  let serie = 0;
  const nova = $derived({ n: ++serie, html });
  let vista = $state.raw<{ n: number; html: string } | null>(null);
  const folhas = $derived(!largura ? [] : vista && vista.n !== nova.n ? [vista, nova] : [nova]);
  /** o quadro mais novo, e a caixa dos dois */
  let quadro: HTMLIFrameElement | undefined, doQuadro: { n: number; html: string } | null = null;
  let caixa: HTMLDivElement;
  function ligarQuadro(el: HTMLIFrameElement, f: { n: number; html: string }) {
    quadro = el; doQuadro = f;
    return { destroy() { if (quadro === el) quadro = undefined; } };
  }
  let aparece = $state(false), trocou = $state(false);
  // com um palpite no lugar da medida, o cartão do computador era desenhado duas vezes. De novo, só quando a
  // largura muda de faixa: redesenhar a cada pixel recarregaria o quadro. E tudo no quadro de tela seguinte:
  // mudar tamanhos dentro do aviso de tamanho dá erro no Safari
  $effect(() => {
    largura = caixa.clientWidth || 360;
    let alturaVista = caixa.clientHeight;
    const ro = new ResizeObserver(() => {
      const w = caixa.clientWidth;
      if (w && Math.abs(w - largura) > 24) requestAnimationFrame(() => (largura = w));
      // o cartão ficou mais alto ou mais baixo (a janela, o teclado): a frase se ajusta de novo
      const h = caixa.clientHeight;
      const doc = quadro?.contentDocument;
      if (Math.abs(h - alturaVista) <= 8 || !doc || !mostrados.has(doc)) return;
      alturaVista = h;
      requestAnimationFrame(() => { if (doc === quadro?.contentDocument) { encaixarFrase(doc); ajustarImagem(doc); caberFoto(doc); } });
    });
    ro.observe(caixa);
    return () => ro.disconnect();
  });

  /** O texto no tamanho do cartão: a maior letra em que ele cabe inteiro, sem partir palavra, entre 20 e
   *  46 px no celular (60 no computador), vezes o tamanho escolhido em Aparência. Curto, vira cartaz;
   *  comprido, diminui, e a letra se estreita antes de ficar pequena. Nos dois lados: no verso, a pergunta
   *  repetida fica como está e quem cresce é a resposta. Só no texto com a letra do Ritfer: com imagem,
   *  vídeo, campo, tabela ou a comparação do que foi digitado, o cartão fica como o modelo pede. */
  function encaixarFrase(doc: Document) {
    if (!encaixar || !ritfer || !letra.ritfer) return;
    const corpo = doc.body, raiz = doc.documentElement;
    const conteudo = doc.querySelector<HTMLElement>(".ritfer-zoom");
    if (!corpo || !raiz || !conteudo || conteudo.querySelector("img, video, input, textarea, select, table, #typeans, .ritfer-digitado")) return;
    const cs = doc.defaultView?.getComputedStyle(corpo);
    if (!cs) return;
    const alto = raiz.clientHeight - parseFloat(cs.paddingTop) - Math.max(rodape, parseFloat(cs.paddingBottom));
    const largo = raiz.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (alto < 60 || largo < 80) return;
    const escala = letra.escala;
    // com `teto` é a amostra do Hoje, que não rola: com a letra do aparelho no máximo, ela ainda cabe inteira
    // a conta é sem a resposta da lacuna: a frente e o verso ficam com a mesma letra
    const texto = conteudo.querySelector(".ritfer-resposta") ?? conteudo;
    const lacuna = [...texto.querySelectorAll(".cloze, .ritfer-nota")].reduce((n, e) => n + (e.textContent?.length ?? 0), 0);
    const corrido = !teto && !conteudo.querySelector(".ritfer-pt") && (texto.textContent ?? "").trim().length - lacuna > 150;
    raiz.classList.toggle("corrido", corrido);
    const min = Math.round((corrido ? 17 : 20) * (teto ? Math.min(escala, 1) : escala)), max = Math.round((teto || (corrido ? (largo >= 460 ? 30 : 26) : largo >= 760 ? 80 : largo >= 460 ? 60 : 46)) * escala);
    // durante a medida a palavra não parte: se não cabe na linha, a letra diminui
    const hifen = (v: string) => { for (const p of ["hyphens", "-webkit-hyphens"]) corpo.style.setProperty(p, v); };
    corpo.style.overflowWrap = "normal";
    hifen("manual");
    const cabe = (px: number) => {
      corpo.style.fontSize = `${px}px`;
      // contra a largura do cartão, e não a do conteúdo: ele cresce junto com a palavra que não coube
      return conteudo.scrollHeight <= alto && conteudo.scrollWidth <= largo + 1;
    };
    const maior = () => {
      if (cabe(max)) return max;
      // busca binária: `baixo` sempre cabe (ou é o mínimo), `cima` não cabe
      let baixo = min, cima = max;
      while (cima - baixo > 1) { const m = (baixo + cima) >> 1; if (cabe(m)) baixo = m; else cima = m; }
      return baixo;
    };
    let melhor = { px: 0, largura: 106 };
    for (const largura of corrido ? [100] : [106, 98, 90]) {
      corpo.style.fontStretch = `${largura}%`;
      const px = maior();
      if (px > melhor.px * 1.05) melhor = { px, largura };
      if (px >= max * 0.86) break;
    }
    corpo.style.fontStretch = `${melhor.largura}%`;
    // com a letra do aparelho no dobro, a palavra pode não caber na linha nem no menor tamanho: ela cede até o menor
    // de sempre, em vez de passar por baixo da dobra (o que sobra na altura rola)
    for (cabe(melhor.px); melhor.px > Math.min(20, min) && conteudo.scrollWidth > largo + 1; cabe(melhor.px)) melhor.px = Math.max(Math.min(20, min), melhor.px - 2);
    // coube com até 1 px de sobra: a quebra fica desligada, senão a última letra (ou o "?") cai sozinha na linha de baixo
    const coube = cabe(melhor.px) || conteudo.scrollWidth <= largo + 1;
    corpo.style.overflowWrap = coube ? "normal" : "";
    hifen(coube ? "manual" : "");
  }
  /** A foto comum cede altura para o texto aparecer junto dela, sem rolar (a bandeira quadrada escondia a pergunta).
   *  Com menos de 120 px não se vê mais nada: aí ela fica do tamanho que tem, e o cartão rola. */
  function caberFoto(doc: Document) {
    const raiz = doc.documentElement, zoom = doc.querySelector<HTMLElement>(".ritfer-zoom");
    if (!encaixar || !raiz || !zoom) return;
    const fotos = [...zoom.querySelectorAll("img")].filter((i) => i.naturalWidth && !i.closest(".ritfer-io, table"));
    for (const i of fotos) i.style.maxHeight = "";
    const sobra = raiz.scrollHeight - raiz.clientHeight, maior = fotos.sort((a, b) => b.clientHeight - a.clientHeight)[0];
    if (!maior || sobra <= 0) return;
    const alto = maior.clientHeight - Math.ceil(sobra / (Number(doc.defaultView?.getComputedStyle(zoom).zoom) || 1));
    if (alto >= 120) maior.style.maxHeight = `${alto}px`;
  }

  /** A imagem com partes inteira no que o título e o nome deixam livre. Num cartão deitado, a prancha em pé vai para
   *  o lado do texto, na altura toda. Onde ela ainda ficaria miúda, cresce até o dobro com a parte perguntada no
   *  meio, e o dedo ou a roda do mouse corre o resto. A caixa e a imagem têm sempre a mesma medida, senão as partes
   *  tapadas saem do lugar. */
  function ajustarImagem(doc: Document) {
    const caixa = doc.querySelector<HTMLElement>(".ritfer-io"), janela = caixa?.parentElement, img = caixa?.querySelector("img"), raiz = doc.documentElement;
    const zoom = doc.querySelector<HTMLElement>(".ritfer-zoom"), jan = doc.defaultView;
    if (!caixa || !janela || !img?.naturalWidth || !raiz || !zoom || !jan) return;
    const cs = jan.getComputedStyle(doc.body), z = Number(jan.getComputedStyle(zoom).zoom) || 1;
    const proporcao = img.naturalWidth / img.naturalHeight, maximo = img.naturalWidth * 3;
    const aoLado = encaixar && raiz.clientWidth >= 560 && proporcao < 1.25 && !!doc.querySelector(".ritfer-io-titulo");
    raiz.classList.toggle("com-lado", aoLado);
    let largo: number;
    janela.style.minHeight = "";
    if (aoLado) largo = Math.min((janela.clientWidth - 12) / z, ((raiz.clientHeight - 24) / z) * proporcao * 1.9, maximo);
    else {
      janela.style.display = "none";
      const outros = zoom.getBoundingClientRect().height;
      janela.style.display = "";
      const livre = encaixar ? raiz.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - outros : innerHeight * 0.45;
      const alto = Math.max(160, livre) / z;
      largo = Math.min((raiz.clientWidth - 12) / z, alto * proporcao, maximo);
      if (raiz.clientWidth < 480 && alto * proporcao > largo * 1.35) largo = Math.min(alto * proporcao, largo * 1.9);
      // o que sobra na altura se divide em cima e embaixo da imagem
      if (encaixar) janela.style.minHeight = `${Math.floor(livre / z)}px`;
    }
    caixa.style.width = `${Math.floor(largo)}px`;
    const parte = caixa.querySelector<HTMLElement>(".ritfer-m.ativa, .ritfer-m.destaque")?.getBoundingClientRect();
    if (!parte) return;
    if (aoLado) janela.scrollTop += parte.top + parte.height / 2 - raiz.clientHeight / 2;
    else janela.scrollLeft += parte.left + parte.width / 2 - raiz.clientWidth / 2;
  }
  // quando o cartão é maior que o palco, ele rola por dentro; o degradê embaixo avisa
  let temMais = $state(false);
  let temAntes = $state(false);
  function conferirRolagem() {
    const el = quadro?.contentDocument?.scrollingElement;
    temMais = !!el && el.scrollTop + el.clientHeight < el.scrollHeight - 8;
    temAntes = !!el && el.scrollTop > 4;
  }
  let observador: ResizeObserver | undefined;

  /** [sound:video.mp4] virou <video> no cartão: toca sozinho quando a face aparece, como no Anki
   *  (no verso, só os que não vieram da pergunta). O verso é desenhado antes, sem tocar. */
  function tocarVideo() {
    const doc = quadro?.contentDocument;
    if (!doc || somDoEstudo.mudo || !(cartao.audio?.tocar_sozinho ?? true)) return;
    const daFrente = revelado ? new Set(sons(cartao.frente).filter(ehVideo)) : new Set<string>();
    [...doc.querySelectorAll<HTMLVideoElement>("video.ritfer-video")]
      .find((v) => !daFrente.has(v.dataset.nome ?? ""))?.play().catch(() => {});
  }
  $effect(() => { if (ativo && aparece) tocarVideo(); });

  function medir() {
    const doc = quadro?.contentDocument;
    if (!doc) return;
    // a altura do conteúdo, não a do quadro: no palco cheio o body ocupa a janela inteira
    const zoom = doc.querySelector<HTMLElement>(".ritfer-zoom");
    altura = Math.max(200, zoom ? Math.ceil(zoom.getBoundingClientRect().bottom + (doc.scrollingElement?.scrollTop ?? 0) + 32) : 200);
    requestAnimationFrame(conferirRolagem);
  }

  // O `load` do quadro espera a letra e as imagens: com a letra lenta (aparelho lento, primeira
  // abertura sem cache), o cartão ficava escondido até ela chegar. O app olha o quadro a cada quadro
  // de tela e liga o documento (cliques, teclas e medida) assim que o texto está lá. A face aparece no
  // `load`, com a letra e as imagens; se ele demora, aparece 250 ms depois do srcdoc, com a letra do
  // sistema até a do Ritfer chegar (font-display: swap).
  const preparados = new WeakSet<Document>();
  const mostrados = new WeakSet<Document>();
  const ajustados = new WeakSet<Document>();
  $effect(() => {
    void nova;
    const inicio = performance.now();
    let id = requestAnimationFrame(function olhar() {
      const doc = quadro?.contentDocument;
      // lido até o fim: o documento recém-criado chega a dizer "complete" antes de o HTML entrar, ainda sem corpo
      if (doc?.body && doc.URL === "about:srcdoc" && doc.readyState !== "loading") {
        if (!preparados.has(doc)) preparar(doc);
        if (performance.now() - inicio >= esperaDaLetra()) mostrar(doc);
        if (mostrados.has(doc)) return;
      }
      if (performance.now() - inicio < 10_000) id = requestAnimationFrame(olhar);
    });
    return () => cancelAnimationFrame(id);
  });

  /** liga o documento novo do quadro: a medida, os cliques e as teclas */
  function preparar(doc: Document) {
    preparados.add(doc);
    medir();
    doc.addEventListener("click", (ev) => clique(ev, doc));
    // um clique no cartão leva o foco para dentro do quadro; as teclas do estudo (Espaço, 1 a 4)
    // continuam valendo: o app recebe uma cópia de cada tecla apertada ali
    doc.addEventListener("keydown", (ev) => {
      if ((ev.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
      const copia = new KeyboardEvent("keydown", {
        key: ev.key, code: ev.code, ctrlKey: ev.ctrlKey, shiftKey: ev.shiftKey, altKey: ev.altKey,
        metaKey: ev.metaKey, repeat: ev.repeat, isComposing: ev.isComposing, cancelable: true,
      });
      window.dispatchEvent(copia);
      if (copia.defaultPrevented) ev.preventDefault();
    });
    if (!revelado && ontocar) doc.documentElement?.classList.add("revelar-toque");
    observador?.disconnect();
    observador = new ResizeObserver(() => requestAnimationFrame(medir));
    if (doc.body) observador.observe(doc.body);
    // o conteúdo também: o corpo tem pelo menos a altura do quadro, e a letra que chega depois
    // muda só o tamanho do texto
    const zoom = doc.querySelector(".ritfer-zoom");
    if (zoom) observador.observe(zoom);
    quadro?.contentWindow?.addEventListener("scroll", conferirRolagem, { passive: true });
    // a letra do Ritfer que chega depois muda a largura do texto: a frase se ajusta de novo
    void doc.fonts?.ready.then(() => requestAnimationFrame(() => { if (mostrados.has(doc)) encaixarFrase(doc); }));
  }

  /** a face aparece uma vez por documento, já medida */
  function mostrar(doc: Document) {
    if (doc !== quadro?.contentDocument || mostrados.has(doc) || esperaFormula) return;
    mostrados.add(doc);
    if (revelado && onampliar) for (const i of doc.querySelectorAll("img")) if (!i.closest(".ritfer-io, a")) i.classList.add("ritfer-ampliavel");
    encaixarFrase(doc);
    ajustarImagem(doc);
    caberFoto(doc);
    medir();
    ajustarVerso(doc);
    trocou = aparece;
    vista = doQuadro;
    aparece = true;
    onpronto?.();
  }

  /** Verso comprido: a pergunta fica recolhida no topo (toque abre) e a resposta começa logo abaixo
   *  dela; nada some, e ninguém precisa rolar para achar a resposta. Uma vez por documento e só
   *  enquanto ninguém rolou: no `load` (imagens e letra prontas) ele pode ter ficado comprido. */
  function ajustarVerso(doc: Document) {
    const el = doc.scrollingElement;
    const pergunta = doc.querySelector<HTMLElement>(".ritfer-pergunta");
    const raiz = doc.documentElement;
    if (!revelado || ajustados.has(doc) || !raiz || !el || !pergunta || el.scrollTop > 4 || el.scrollHeight <= el.clientHeight + 4) return;
    ajustados.add(doc);
    // pergunta com imagem ou vídeo não é recolhida (cortaria a mídia); só rola até a resposta
    if (pergunta.querySelector("img, video")) {
      requestAnimationFrame(() => {
        const hr = doc.getElementById("answer");
        if (hr) el.scrollTo({ top: Math.max(0, hr.offsetTop - 120) });
        conferirRolagem();
      });
      return;
    }
    raiz.classList.add("longo");
    pergunta.title = "Ver a pergunta inteira";
    pergunta.addEventListener("click", () => raiz.classList.toggle("pergunta-aberta"));
    requestAnimationFrame(() => {
      const hr = doc.getElementById("answer");
      if (hr) el.scrollTo({ top: Math.max(0, hr.offsetTop - pergunta.offsetHeight - 8) });
      conferirRolagem();
    });
  }

  function carregou(de: HTMLIFrameElement) {
    if (de !== quadro) return;
    const doc = de.contentDocument;
    if (!doc?.body || doc.URL !== "about:srcdoc") return;
    if (!preparados.has(doc)) preparar(doc);
    if (mostrados.has(doc)) ajustarImagem(doc);
    medir();
    ajustarVerso(doc);
    // a face espera a letra (ou 250 ms; no primeiro cartão, até 1 s), para o texto não trocar de forma à vista
    const pronto = () => mostrar(doc);
    void Promise.race([doc.fonts?.ready, new Promise((ok) => setTimeout(ok, esperaDaLetra()))]).then(pronto, pronto);
  }
  $effect(() => () => observador?.disconnect());
</script>

<div class="quadro" bind:this={caixa} class:tem-mais={temMais && ativo} class:tem-antes={temAntes && ativo} class:aparece class:trocou inert={!ativo}>
  {#each folhas as f (f.n)}
    <iframe
      use:ligarQuadro={f}
      class:espera={f.n !== vista?.n}
      aria-hidden={f.n !== nova.n}
      title={f.n !== nova.n ? "" : revelado ? "Resposta do cartão" : "Pergunta do cartão"}
      sandbox="allow-same-origin"
      srcdoc={f.html}
      onload={(e) => carregou(e.currentTarget as HTMLIFrameElement)}
    ></iframe>
  {/each}
</div>

<style>
  .quadro { position: relative; width: 100%; height: 100%; min-height: 0; }
  iframe { position: absolute; inset: 0; display: block; width: 100%; height: 100%; border: 0; background: transparent; opacity: 0; }
  .aparece iframe:not(.espera) { opacity: 1; transition: opacity 120ms; }
  /* quem entra no lugar de outro já entra inteiro: apagar e acender piscava */
  .trocou iframe:not(.espera) { transition: none; }
  /* "há mais": uma etiqueta no canto, sem apagar o texto que está à vista */
  .quadro::after, .quadro::before {
    position: absolute;
    right: 10px;
    z-index: 2;
    pointer-events: none;
    font-size: 0.75rem;
    font-weight: 620;
    line-height: 1;
    padding: 6px 9px;
    border-radius: var(--r-mini);
    color: var(--tinta);
    background: var(--superficie-2);
    opacity: 0;
    transition: opacity var(--d-rapida);
  }
  .quadro::after { content: "mais abaixo ↓"; bottom: 10px; }
  .tem-mais::after { opacity: 1; }
  .quadro::before { content: "mais acima ↑"; top: 10px; }
  .tem-antes::before { opacity: 1; }
</style>
