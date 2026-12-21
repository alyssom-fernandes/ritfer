<!--
  O palco do cartão: o pingo do i do logotipo, ampliado. Duas faces, cada uma no seu quadro isolado
  (FaceCartao.svelte). O verso é uma folha inteira parada quase toda fora, à direita: o que se vê
  dela na pergunta é a dobra. Ao revelar, a folha desliza até cobrir a frente.
  Para ficar liso no celular, só se anima deslocamento e opacidade, que a placa de vídeo faz sem
  redesenhar; a borda diagonal é fixa na folha. E o verso é desenhado assim que a frente fica
  pronta, antes do toque (menos no cartão de digitar, que espera a comparação).
  Cartão com modelo personalizado fica em fundo neutro, porque a cor dele foi feita para isso.
-->
<script lang="ts">
  import FaceCartao from "./FaceCartao.svelte";
  import { visualDeFabrica, type Cores } from "./cartao";
  import type { Cartao } from "./nucleo";
  import { tema } from "./tema.svelte";

  let { cartao, revelado, cheio = false, historia = true, ontocar }: {
    cartao: Cartao;
    revelado: boolean;
    /** ocupa a altura que o lugar der (o estudo); sem isso, cresce com o conteúdo */
    cheio?: boolean;
    /** mostra quantas vezes o cartão já voltou */
    historia?: boolean;
    /** toque no cartão fora de links, botões, campos e controles de mídia, ainda na pergunta */
    ontocar?: () => void;
  } = $props();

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

  let alturaFrente = $state(200), alturaVerso = $state(200);
  let frentePronta = $state(false), versoPronto = $state(false);
  // depois que a troca de cartão termina, para as duas coisas não disputarem o processador
  let espera: ReturnType<typeof setTimeout> | undefined;
  function adiantarVerso() { clearTimeout(espera); espera = setTimeout(() => (frentePronta = true), 460); }
  $effect(() => () => clearTimeout(espera));
  const montarVerso = $derived(revelado || (frentePronta && !cartao.digitar));
  $effect(() => { if (!montarVerso) versoPronto = false; });
  const virado = $derived(revelado && versoPronto);
  const altura = $derived(virado ? alturaVerso : alturaFrente);

  // a lateral guarda as voltas do cartão: cada marca mais longe da anterior, como os intervalos
  const voltas = $derived(historia ? cartao.voltas ?? [] : []);
  const marcas = $derived.by(() => {
    const soma: number[] = [];
    for (const d of voltas) soma.push((soma.at(-1) ?? 0) + d);
    const fim = Math.max(200, soma.at(-1) ?? 0);
    return soma.slice(-14).map((s) => Math.min(97, Math.sqrt(s / fim) * 100));
  });
  const texto = $derived.by(() => {
    if (!historia || !cartao.voltas) return "";
    const n = voltas.length, ultimo = voltas.at(-1) ?? 0;
    if (!n) return cartao.fila === "novo" ? "Primeira vez que você vê este." : "";
    return `Já voltou ${n} ${n === 1 ? "vez" : "vezes"}. O último intervalo foi de ${ultimo} ${ultimo === 1 ? "dia" : "dias"}.`;
  });
</script>

<div class="palco" class:virado class:cheio class:proprio={!ritfer} style:--altura="{altura + (texto ? 44 : 0)}px">
  <div class="face frente">
    <FaceCartao {cartao} lado="frente" {ritfer} cores={cores.frente} ativo={!virado} bind:altura={alturaFrente} {ontocar} onpronto={adiantarVerso} />
    {#if texto}<p class="historia">{texto}</p>{/if}
  </div>
  <div class="verso">
    <div class="folha-verso">
      {#if montarVerso}
        <FaceCartao {cartao} lado="verso" {ritfer} cores={cores.verso} ativo={virado} bind:altura={alturaVerso} onpronto={() => (versoPronto = true)} />
      {/if}
    </div>
    <i class="lombada" aria-hidden="true"></i>
    <i class="dobra" aria-hidden="true"></i>
  </div>
  {#if marcas.length}<span class="voltas" aria-hidden="true">{#each marcas as y, i (i)}<i style:top="{y}%"></i>{/each}</span>{/if}
</div>

<style>
  .palco {
    --cor-frente: var(--frente);
    --cor-verso: var(--verso);
    --vira: 420ms;
    position: relative;
    isolation: isolate;
    overflow: hidden;
    border-radius: 20px;
    background: var(--cor-frente);
    box-shadow: var(--sombra-cartao);
    height: min(var(--altura), max(260px, calc(100dvh - 330px)));
    transition: height var(--d-media) var(--mola);
  }
  .palco.cheio { height: 100%; }
  .palco.proprio { --cor-frente: var(--superficie); --cor-verso: var(--superficie); }
  .palco.proprio::after { content: ""; position: absolute; inset: 0; z-index: 4; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--linha); pointer-events: none; }

  .frente { position: absolute; inset: 0 26px 0 0; display: grid; grid-template-rows: minmax(0, 1fr) auto; }
  .historia { margin: 0; padding: 8px 20px 22px 24px; font-size: 14px; line-height: 1.4; font-weight: 560; color: color-mix(in srgb, var(--frente-texto) 82%, var(--frente)); }
  .proprio .historia { color: var(--grafite); }
  /* a frente só some depois de coberta */
  .virado .frente { visibility: hidden; transition: visibility 0s var(--vira); }

  /* a folha é 13 px mais larga que o cartão: a borda diagonal dela passa da esquerda no fim */
  .verso { position: absolute; z-index: 2; top: -1px; bottom: -1px; left: 0; width: calc(100% + 13px); overflow: hidden; clip-path: polygon(0 0, 100% 0, 100% 100%, 13px 100%); transform: translate3d(calc(100% - 39px), 0, 0); will-change: transform; pointer-events: none; }
  .virado .verso { transform: translate3d(-13px, 0, 0); transition: transform var(--vira) cubic-bezier(0.32, 0.72, 0, 1); pointer-events: auto; }
  .folha-verso { position: absolute; inset: 0; padding: 1px 1px 1px 31px; background: var(--cor-verso); }
  .lombada { position: absolute; inset: 0 auto 0 0; width: 31px; background: var(--lombada); clip-path: polygon(0 0, 20px 0, 30px 100%, 0 100%); }
  /* só o pedaço que aparece na pergunta: a folha inteira rosa seria um clarão à noite */
  .dobra { position: absolute; inset: 0 auto 0 0; width: 28px; background: var(--dobra); will-change: opacity; }
  .virado .dobra { opacity: 0; transition: opacity 200ms linear 40ms; }

  .voltas { position: absolute; z-index: 3; inset: 26px 0 26px auto; width: 15px; pointer-events: none; }
  .voltas i { position: absolute; right: 3px; width: 10px; height: 3px; border-radius: 2px; background: var(--marcas); }
  .virado .voltas { opacity: 0; }

  @media (min-width: 35.0625em) { .historia { padding-left: 50px; padding-bottom: 28px; } }
  @media (prefers-reduced-motion: reduce) { .palco { --vira: 0ms; } .palco, .virado .dobra { transition: none; } }
  :global(.sem-movimento) .palco { --vira: 0ms; transition: none; }
</style>
