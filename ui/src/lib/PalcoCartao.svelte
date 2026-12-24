<!--
  O palco do cartão: o pingo do i do logotipo, ampliado. Duas faces, cada uma no seu quadro isolado
  (FaceCartao.svelte). O verso é uma folha inteira parada quase toda fora, à direita: o que se vê
  dela na pergunta é a dobra. Ao revelar, a folha desliza até cobrir a frente.
  Para ficar liso no celular, só se anima deslocamento e opacidade, que a placa de vídeo faz sem
  redesenhar; a borda diagonal é fixa na folha. E o verso é desenhado junto com a frente, antes do
  toque (menos no cartão de digitar, que espera a comparação).
  Cartão com modelo personalizado fica em fundo neutro, porque a cor dele foi feita para isso.
-->
<script lang="ts">
  import FaceCartao from "./FaceCartao.svelte";
  import { visualDeFabrica, type Cores } from "./cartao";
  import AmpliarImagem from "./AmpliarImagem.svelte";
  import { nucleo, type Cartao } from "./nucleo";
  import { tema } from "./tema.svelte";

  // A linha "Já voltou N vezes" saiu do pé do cartão (22/12/2026, pedido do dono: tirava o foco
  // da frase). O cartão fica só com a pergunta e a resposta.
  let { cartao, revelado, cheio = false, soFrente = false, teto = 0, rodape = 0, pe = "", ontocar }: {
    cartao: Cartao;
    revelado: boolean;
    /** ocupa a altura que o lugar der (o estudo): a frase da frente se ajusta ao tamanho do cartão */
    cheio?: boolean;
    /** só a pergunta, parada: o cartão do Hoje, que é um convite e não uma resposta */
    soFrente?: boolean;
    teto?: number; rodape?: number;
    /** no pé da pergunta, de onde é o cartão ("Administração pública"); some se a pergunta chega até lá */
    pe?: string;
    /** toque no cartão fora de links, botões, campos e controles de mídia, ainda na pergunta */
    ontocar?: () => void;
  } = $props();

  // fora do estudo (Consultar) não há o que digitar: a marca {{type:Campo}} vira a resposta, e não
  // "[[type:Verso]]" na tela
  const MARCA = /\[\[type:[^\]]*\]\]/g;
  let comResposta = $state.raw<{ id: number; verso: string } | null>(null);
  $effect(() => {
    const c = cartao;
    if (c.digitar || c.verso.search(MARCA) < 0) return;
    nucleo.comparar(c.id, "").then((r) => (comResposta = { id: c.id, verso: r.verso })).catch(() => {});
  });
  const visto = $derived.by(() => {
    if (cartao.verso.search(MARCA) < 0 && cartao.frente.search(MARCA) < 0) return cartao;
    const verso = comResposta?.id === cartao.id ? comResposta.verso : cartao.verso;
    return { ...cartao, frente: cartao.frente.replace(MARCA, ""), verso: verso.replace(MARCA, "") };
  });
  let ampliada = $state.raw<{ html: string; largura: number } | null>(null);

  const ritfer = $derived(visualDeFabrica(cartao.css));
  /** as cores de cada face, lidas de tokens.css */
  const cores = $derived.by((): { frente: Cores; verso: Cores } => {
    void tema.escuro;
    const e = getComputedStyle(document.documentElement);
    const c = (n: string) => e.getPropertyValue(`--${n}`).trim();
    const neutra: Cores = { texto: c("tinta"), suave: c("grafite"), fundo: c("superficie"), fio: c("linha-forte") };
    if (!ritfer) return { frente: neutra, verso: neutra };
    return {
      frente: { texto: c("frente-texto"), suave: c("dobra"), fundo: c("frente"), fio: c("dobra") },
      verso: { texto: c("verso-texto"), suave: c("verso-sec"), fundo: c("verso"), fio: `color-mix(in srgb, ${c("grifo")} 40%, transparent)` },
    };
  });

  let alturaFrente = $state(200), alturaVerso = $state(200), alto = $state(0);
  const comPe = $derived(!!pe && ritfer);
  let versoPronto = $state(false);
  /** antes de a frente ser medida não se sabe se o assunto do pé cabe: ele espera, em vez de aparecer e sumir */
  let frentePronta = $state(false);
  // as duas faces juntas: esperar a frente deixava os botões de nota na tela antes da resposta
  const montarVerso = $derived(!soFrente && (revelado || !cartao.digitar));
  $effect(() => { if (!montarVerso) versoPronto = false; });
  const virado = $derived(revelado && versoPronto);
  const altura = $derived(virado ? alturaVerso : alturaFrente);
</script>

<div class="palco" class:virado class:cheio class:proprio={!ritfer} style:--altura="{altura}px" bind:clientHeight={alto}>
  <div class="face frente">
    <FaceCartao cartao={visto} lado="frente" {ritfer} cores={cores.frente} ativo={!virado && !soFrente} encaixar={cheio} {teto} rodape={comPe ? Math.max(rodape, 50) : rodape} bind:altura={alturaFrente} onpronto={() => (frentePronta = true)} {ontocar} onampliar={(html, largura) => (ampliada = { html, largura })} />
    {#if comPe}<p class="pe" class:coberto={!frentePronta || alturaFrente > alto - 14}>{pe}</p>{/if}
  </div>
  <div class="verso">
    <div class="folha-verso">
      {#if montarVerso}
        <FaceCartao cartao={visto} lado="verso" {ritfer} cores={cores.verso} ativo={virado} encaixar={cheio} bind:altura={alturaVerso} onampliar={(html, largura) => (ampliada = { html, largura })} onpronto={() => (versoPronto = true)} />
      {/if}
    </div>
    <i class="lombada" aria-hidden="true"></i>
    <i class="dobra" aria-hidden="true"></i>
  </div>
</div>
{#if ampliada}<AmpliarImagem {...ampliada} onfechar={() => (ampliada = null)} />{/if}

<style>
  .palco {
    --cor-frente: var(--frente);
    --cor-verso: var(--verso);
    --vira: 320ms;
    position: relative;
    isolation: isolate;
    overflow: hidden;
    container-type: inline-size;
    border-radius: 16px;
    background: var(--cor-frente);
    box-shadow: var(--sombra-cartao);
    height: min(var(--altura), max(260px, calc(100dvh - 330px)));
    transition: height var(--d-media) var(--mola);
  }
  .palco.cheio { height: 100%; }
  /* coberto o papel da frente, o fundo passa a ser o do verso: com a tela a 125%, a cor de baixo vazava num fio em volta */
  .palco { background-image: linear-gradient(var(--lombada), var(--lombada)); background-repeat: no-repeat; background-size: 0 100%; }
  .palco.virado { background-color: var(--cor-verso); background-size: 4px 100%; transition: height var(--d-media) var(--mola), background-color 0s var(--vira), background-size 0s var(--vira); }
  .palco.proprio.virado { background-size: 0 100%; }
  /* no tema claro o verso é quase da cor do fundo */
  .palco.virado:not(.proprio)::after { content: ""; position: absolute; inset: 0; z-index: 4; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--fio-verso); clip-path: polygon(5px 0, 100% 0, 100% 100%, 13px 100%); pointer-events: none; }
  .palco.proprio { --cor-frente: var(--superficie); --cor-verso: var(--superficie); }
  .palco.proprio::after { content: ""; position: absolute; inset: 0; z-index: 4; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--linha); pointer-events: none; }

  .frente { position: absolute; inset: 0 19px 0 0; display: grid; grid-template-rows: minmax(0, 1fr); }
  .pe { position: absolute; left: 25px; right: 20px; bottom: 16px; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.875rem; line-height: 1.3; color: var(--dobra); pointer-events: none; }
  .coberto { visibility: hidden; }
  /* a mesma medida do quadro da frente (cartao.ts): a margem segue a largura do cartão, não a da janela */
  @container (min-width: 579px) { .pe { left: 42px; bottom: 22px; font-size: 0.9375rem; } }
  /* a frente só some depois de coberta */
  .virado .frente { visibility: hidden; transition: visibility 0s var(--vira); }

  /* a folha é 10 px mais larga que o cartão: a borda diagonal dela passa da esquerda no fim */
  .verso { position: absolute; z-index: 2; top: -1px; bottom: -1px; left: 0; width: calc(100% + 10px); overflow: hidden; clip-path: polygon(0 0, 100% 0, 100% 100%, 10px 100%); transform: translate3d(calc(100% - 29px), 0, 0); will-change: transform; pointer-events: none; }
  .virado .verso { transform: translate3d(-10px, 0, 0); transition: transform var(--vira) cubic-bezier(0.32, 0.72, 0, 1); pointer-events: auto; }
  .folha-verso { position: absolute; inset: 0; padding: 1px 1px 1px 24px; background: var(--cor-verso); }
  .lombada { position: absolute; inset: 0 auto 0 0; width: 24px; background: var(--lombada); clip-path: polygon(0 0, 15px 0, 23px 100%, 0 100%); }
  /* só o pedaço que aparece na pergunta: a folha inteira rosa seria um clarão à noite */
  .dobra { position: absolute; inset: 0 auto 0 0; width: 21px; background: var(--dobra); will-change: opacity; }
  .virado .dobra { opacity: 0; transition: opacity 200ms linear 40ms; }

  @media (prefers-reduced-motion: reduce) { .palco { --vira: 0ms; } .palco, .palco.virado, .virado .dobra { transition: none; } }
  :global(.sem-movimento) .palco, :global(.sem-movimento) .palco.virado { --vira: 0ms; transition: none; }
</style>
