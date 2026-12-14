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
    }),
  );

  let quadro: HTMLIFrameElement;
  let altura = $state(200);
  let observador: ResizeObserver | undefined;

  function medir() {
    const doc = quadro?.contentDocument;
    if (!doc) return;
    altura = Math.max(200, Math.ceil(doc.documentElement.scrollHeight));
  }
  function carregou() {
    medir();
    observador?.disconnect();
    const corpo = quadro.contentDocument?.body;
    if (corpo) {
      observador = new ResizeObserver(medir);
      observador.observe(corpo);
    }
  }
  $effect(() => () => observador?.disconnect());
</script>

<div class="palco" style:--altura="{altura}px">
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
    height: min(var(--altura), 58vh);
    transition: height var(--d-media) var(--mola);
  }
  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
    background: transparent;
  }
</style>
