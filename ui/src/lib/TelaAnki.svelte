<!--
  Uma tela do próprio Anki (anki-upstream/ts/routes): os gráficos (graphs) ou as opções de um
  baralho (deck-options/<id>), calculados e gravados pelo mesmo núcleo.
  A tela roda num iframe: no app e no servidor de desenvolvimento, com origem própria
  (urlTelaAnki); no PWA, na mesma origem, com o service worker levando /_anki/ ao núcleo.
  O roteiro ui/telas-anki/ritfer-anki.js, posto na página do Anki pela cópia
  (ui/tools/telas-anki.mjs), manda a altura do conteúdo: o iframe cresce com ele e a página
  de Relatórios rola inteira, sem uma segunda barra de rolagem. O mesmo roteiro veste a tela com a
  letra, as cores e as palavras do app, que vão daqui por mensagem.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { tema } from "./tema.svelte";
  import { onMount } from "svelte";
  import { colecao } from "./mudancas";
  import { emPwa, urlTelaAnki } from "./nucleo";
  import { roupa } from "./vestirAnki";

  let { rota = "graphs", titulo = "Gráficos do Anki", carregando = "Carregando os gráficos…", onbuscar, onsalvo, baralho }: {
    rota?: string;
    titulo?: string;
    carregando?: string;
    /** clicar numa barra: no Anki do computador abre o navegador de cartões; aqui, a busca */
    onbuscar?: (consulta: string) => void;
    /** as opções do baralho foram salvas */
    onsalvo?: () => void;
    /** o nome do baralho atual, para o filtro dos gráficos dizer qual é */
    baralho?: string;
  } = $props();

  let iframe = $state<HTMLIFrameElement>();
  let altura = $state(0);
  let estado = $state<"carregando" | "pronto" | "falhou">("carregando");
  // o Anki liga o tema escuro pelo #night no endereço (ts/lib/tslib/nightmode.ts)
  const src = $derived(urlTelaAnki(rota) + (tema.escuro ? "#night" : ""));
  // no app e no servidor de desenvolvimento a tela tem origem própria, e o sandbox impede que ela
  // navegue a janela ou abra outras. No PWA ela é da mesma origem (precisa do service worker), e
  // allow-scripts com allow-same-origin não isolaria nada: lá fica sem sandbox
  const sandbox = emPwa ? undefined : "allow-scripts allow-same-origin allow-modals";

  let tentativa = $state(0);
  function tentarDeNovo() {
    estado = "carregando";
    tentativa++;
    esperar();
  }
  let espera: ReturnType<typeof setTimeout> | undefined;
  function esperar() {
    clearTimeout(espera);
    espera = setTimeout(() => {
      if (estado !== "carregando") return;
      estado = "falhou";
      // para quem desenvolve: a página do Anki não respondeu (cópia ausente ou núcleo sem a tela)
      console.warn(`ritfer: a tela ${rota} do Anki não mandou sinal; rode node ui/tools/telas-anki.mjs e recompile`);
    }, 20000);
  }

  // trocar o tema recarrega a tela do Anki
  let temaAntes = tema.escuro;
  $effect(() => {
    if (tema.escuro === temaAntes) return;
    temaAntes = tema.escuro;
    estado = "carregando";
    esperar();
  });

  onMount(() => {
    const ouvir = (e: MessageEvent) => {
      if (!iframe || e.source !== iframe.contentWindow) return;
      const d = e.data as { ritferTela?: string; altura?: number; comando?: string } | null;
      // "browserSearch: deck:current prop:ivl>=21": a busca do gráfico já vem na sintaxe do Anki
      if (d?.ritferTela === "comando" && typeof d.comando === "string" && d.comando.startsWith("browserSearch:")) {
        const consulta = d.comando.slice("browserSearch:".length).trim();
        if (consulta && onbuscar) onbuscar(consulta);
        return;
      }
      // ela fala direto com o núcleo: aqui se conta que a coleção mudou
      if (d?.ritferTela === "salvo") { colecao.mudancas++; onsalvo?.(); return; }
      // a tela chegou e pede a letra, as cores e as palavras do app (lib/vestirAnki.ts)
      if (d?.ritferTela === "pronta") { (e.source as Window).postMessage(roupa({ colecao: rota === "graphs", baralho }), "*"); return; }
      if (d?.ritferTela === "altura" && typeof d.altura === "number" && d.altura > 0) {
        altura = Math.ceil(d.altura);
        estado = "pronto";
      }
    };
    addEventListener("message", ouvir);
    esperar();
    return () => {
      removeEventListener("message", ouvir);
      clearTimeout(espera);
    };
  });
</script>

{#if estado === "carregando"}
  <p class="aviso" aria-busy="true">{carregando}</p>
{:else if estado === "falhou"}
  <div class="falha" role="alert">
    <p>{titulo}: a tela não abriu.</p>
    <button class="botao" onclick={tentarDeNovo}>Tentar de novo</button>
  </div>
{/if}
{#key `${src} ${tentativa}`}
  <iframe
    bind:this={iframe}
    {src}
    title={titulo}
    class:pronto={estado === "pronto"}
    style:height={altura ? `${altura}px` : undefined}
    {sandbox}
    referrerpolicy="no-referrer"
  ></iframe>
{/key}

<style>
  iframe {
    display: block;
    width: 100%;
    min-height: 480px;
    border: 0;
    background: transparent;
    color-scheme: normal;
    opacity: 0;
    transition: opacity var(--d-media);
  }
  iframe.pronto { opacity: 1; }
  .aviso { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .falha { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e3); border-left: 3px solid var(--nota-1); padding-left: var(--e3); }
  .falha p { margin: 0; }
</style>
