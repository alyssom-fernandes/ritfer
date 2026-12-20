<!--
  O palco do cartão: um iframe isolado (sem scripts do cartão) que cresce até a
  altura do conteúdo. `allow-same-origin` sem `allow-scripts` deixa o app medir a
  altura, e o cartão continua sem rodar nada (escopo 8 e 17.10).
  Como o cartão não roda script, o app trata por ele os cliques que o Anki trata com script:
  a dica ({{hint:}}) abre no lugar, um link https abre fora do app (no próprio quadro, ele
  trocaria o cartão pela página) e um toque fora dos controles revela a resposta (`ontocar`).
-->
<script lang="ts">
  import { documento, ehVideo, imagensAMedir, medirImagens, sons } from "./cartao";
  import type { Cartao } from "./nucleo";

  let { cartao, revelado, ontocar }: {
    cartao: Cartao;
    revelado: boolean;
    /** toque no cartão fora de links, botões, campos e controles de mídia, ainda na pergunta */
    ontocar?: () => void;
  } = $props();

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
    if (revelado || !ontocar || el?.closest(INTERATIVO)) return;
    // quem arrasta para selecionar um trecho não quer revelar
    const sel = doc.getSelection();
    if (sel && !sel.isCollapsed) return;
    ontocar();
  }
  function decodeURIComponentSeguro(s: string): string {
    try { return decodeURIComponent(s); } catch { return s; }
  }

  const escuro = matchMedia("(prefers-color-scheme: dark)");
  // o aparelho de toque, para as classes do body (o CSS de modelos para celular usa .mobile)
  const movel = matchMedia("(pointer: coarse)").matches
    ? /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
      ? "iphone" as const
      : /Android/.test(navigator.userAgent) ? "android" as const : "outro" as const
    : undefined;
  const animar = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ehEscuro = $state(escuro.matches);
  $effect(() => {
    const mudar = () => (ehEscuro = escuro.matches);
    escuro.addEventListener("change", mudar);
    return () => escuro.removeEventListener("change", mudar);
  });

  // oclusão com máscaras antigas, em pixels: mede a imagem antes e desenha de novo
  let medidas = $state(0);
  $effect(() => {
    const faltam = imagensAMedir(revelado ? cartao.verso : cartao.frente);
    if (faltam.length) medirImagens(faltam).then(() => medidas++);
  });

  const html = $derived.by(() => {
    void medidas;
    return documento(revelado ? cartao.verso : cartao.frente, cartao.css, revelado ? "verso" : "frente", {
      escuro: ehEscuro,
      animar,
      // uma imagem nunca passa de 40% da tela: a pergunta e os botões continuam à vista
      imagemMax: Math.round(innerHeight * 0.4),
      ord: cartao.ord,
      movel,
    });
  });

  let quadro: HTMLIFrameElement;
  let altura = $state(200);
  // quando o cartão é maior que o palco, ele rola por dentro; o degradê embaixo avisa
  let temMais = $state(false);
  let temAntes = $state(false);
  function conferirRolagem() {
    const el = quadro?.contentDocument?.scrollingElement;
    temMais = !!el && el.scrollTop + el.clientHeight < el.scrollHeight - 8;
    temAntes = !!el && el.scrollTop > 4;
  }
  let observador: ResizeObserver | undefined;

  function medir() {
    const doc = quadro?.contentDocument;
    if (!doc) return;
    altura = Math.max(200, Math.ceil(doc.documentElement.scrollHeight));
    requestAnimationFrame(conferirRolagem);
  }
  function carregou() {
    medir();
    const docAtual = quadro.contentDocument;
    if (docAtual) {
      docAtual.addEventListener("click", (ev) => clique(ev, docAtual));
      // um clique no cartão leva o foco para dentro do quadro; as teclas do estudo (Espaço, 1 a 4)
      // continuam valendo: o app recebe uma cópia de cada tecla apertada ali
      docAtual.addEventListener("keydown", (ev) => {
        if ((ev.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
        const copia = new KeyboardEvent("keydown", {
          key: ev.key, code: ev.code, ctrlKey: ev.ctrlKey, shiftKey: ev.shiftKey, altKey: ev.altKey,
          metaKey: ev.metaKey, repeat: ev.repeat, isComposing: ev.isComposing, cancelable: true,
        });
        window.dispatchEvent(copia);
        if (copia.defaultPrevented) ev.preventDefault();
      });
      if (!revelado && ontocar) docAtual.documentElement.classList.add("revelar-toque");
      // [sound:video.mp4] virou <video> no cartão: toca sozinho, como o Anki (no verso, só os
      // que não vieram da pergunta)
      const daFrente = revelado ? new Set(sons(cartao.frente).filter(ehVideo)) : new Set<string>();
      const video = [...docAtual.querySelectorAll<HTMLVideoElement>("video.ritfer-video")]
        .find((v) => !daFrente.has(v.dataset.nome ?? ""));
      // "Não tocar o áudio sozinho" do baralho vale também para o vídeo
      if (cartao.audio?.tocar_sozinho ?? true) video?.play().catch(() => {});
    }
    observador?.disconnect();
    const corpo = quadro.contentDocument?.body;
    if (corpo) {
      observador = new ResizeObserver(medir);
      observador.observe(corpo);
    }
    quadro.contentWindow?.addEventListener("scroll", conferirRolagem, { passive: true });
    // verso comprido: a pergunta fica recolhida no topo (toque abre) e a resposta começa
    // logo abaixo dela; nada some, e ninguém precisa rolar para achar a resposta
    const doc = quadro.contentDocument;
    const el = doc?.scrollingElement;
    const pergunta = doc?.querySelector<HTMLElement>(".ritfer-pergunta");
    // pergunta com imagem ou vídeo não é recolhida (cortaria a mídia); só rola até a resposta
    const comMidia = !!pergunta?.querySelector("img, video");
    if (revelado && doc && el && pergunta && comMidia && el.scrollHeight > el.clientHeight + 4) {
      requestAnimationFrame(() => {
        const hr = doc.getElementById("answer");
        if (hr) el.scrollTo({ top: Math.max(0, hr.offsetTop - 120) });
        conferirRolagem();
      });
    } else if (revelado && doc && el && pergunta && el.scrollHeight > el.clientHeight + 4) {
      doc.documentElement.classList.add("longo");
      pergunta.title = "Ver a pergunta inteira";
      pergunta.addEventListener("click", () => doc.documentElement.classList.toggle("pergunta-aberta"));
      requestAnimationFrame(() => {
        const hr = doc.getElementById("answer");
        if (hr) el.scrollTo({ top: Math.max(0, hr.offsetTop - pergunta.offsetHeight - 8) });
        conferirRolagem();
      });
    }
  }
  $effect(() => () => observador?.disconnect());
</script>

<div class="palco" class:tem-mais={temMais} class:tem-antes={temAntes} style:--altura="{altura}px">
  <iframe
    bind:this={quadro}
    title={revelado ? "Resposta do cartão" : "Pergunta do cartão"}
    sandbox="allow-same-origin"
    srcdoc={html}
    onload={carregou}
  ></iframe>
</div>

<style>
  .palco {
    background: var(--superficie);
    border-radius: var(--r-palco);
    box-shadow: var(--sombra-palco);
    overflow: hidden;
    position: relative;
    /* o palco usa a altura que sobra entre o topo e os botões */
    height: min(var(--altura), max(260px, calc(100dvh - 330px)));
    transition: height var(--d-media) var(--mola);
  }
  /* "há mais": uma etiqueta no canto, sem apagar o texto que está à vista */
  .palco::after, .palco::before {
    position: absolute;
    right: 12px;
    z-index: 2;
    pointer-events: none;
    font-size: 11px;
    font-weight: 560;
    line-height: 1;
    padding: 5px 9px;
    border-radius: 999px;
    color: var(--grafite);
    background: var(--superficie-2);
    box-shadow: 0 0 0 1px var(--linha);
    opacity: 0;
    transition: opacity var(--d-rapida);
  }
  .palco::after { content: "mais abaixo ↓"; bottom: 10px; }
  .palco.tem-mais::after { opacity: 1; }
  .palco::before { content: "↑"; top: 10px; }
  .palco.tem-antes::before { opacity: 1; }
  @media (max-width: 35em) {
    .palco { height: min(var(--altura), max(220px, calc(100dvh - 300px))); }
  }
  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
    background: transparent;
  }
</style>
