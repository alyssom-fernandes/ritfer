<!--
  O palco do cartão: um iframe isolado (sem scripts do cartão) que cresce até a
  altura do conteúdo. `allow-same-origin` sem `allow-scripts` deixa o app medir a
  altura, e o cartão continua sem rodar nada (escopo 8 e 17.10).
-->
<script lang="ts">
  import { documento } from "./cartao";
  import type { Cartao } from "./nucleo";

  let { cartao, revelado }: { cartao: Cartao; revelado: boolean } = $props();

  const escuro = matchMedia("(prefers-color-scheme: dark)");
  const animar = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ehEscuro = $state(escuro.matches);
  $effect(() => {
    const mudar = () => (ehEscuro = escuro.matches);
    escuro.addEventListener("change", mudar);
    return () => escuro.removeEventListener("change", mudar);
  });

  const html = $derived(
    documento(revelado ? cartao.verso : cartao.frente, cartao.css, revelado ? "verso" : "frente", {
      escuro: ehEscuro,
      animar,
      // uma imagem nunca passa de 40% da tela: a pergunta e os botões continuam à vista
      imagemMax: Math.round(innerHeight * 0.4),
    }),
  );

  let quadro: HTMLIFrameElement;
  let altura = $state(200);
  // quando o cartão é maior que o palco, ele rola por dentro; o degradê embaixo avisa
  let temMais = $state(false);
  function conferirRolagem() {
    const el = quadro?.contentDocument?.scrollingElement;
    temMais = !!el && el.scrollTop + el.clientHeight < el.scrollHeight - 8;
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
    observador?.disconnect();
    const corpo = quadro.contentDocument?.body;
    if (corpo) {
      observador = new ResizeObserver(medir);
      observador.observe(corpo);
    }
    quadro.contentWindow?.addEventListener("scroll", conferirRolagem, { passive: true });
    // no verso, como no Anki, a resposta vem para a vista quando o cartão é comprido
    const hr = quadro.contentDocument?.getElementById("answer");
    const el = quadro.contentDocument?.scrollingElement;
    if (revelado && hr && el && el.scrollHeight > el.clientHeight + 4) {
      setTimeout(() => el.scrollTo({ top: Math.max(0, hr.offsetTop - 24), behavior: animar ? "smooth" : "auto" }), 60);
    }
  }
  $effect(() => () => observador?.disconnect());
</script>

<div class="palco" class:tem-mais={temMais} style:--altura="{altura}px">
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
  .palco::after {
    content: "";
    position: absolute;
    inset: auto 0 0 0;
    height: 56px;
    pointer-events: none;
    background: linear-gradient(transparent, var(--superficie));
    opacity: 0;
    transition: opacity var(--d-rapida);
  }
  .palco.tem-mais::after { opacity: 1; }
  @media (max-width: 560px) {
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
