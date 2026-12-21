<!--
  O palco do cartão: o pingo do i do logotipo, ampliado. Duas faces, cada uma no seu quadro isolado
  (FaceCartao.svelte): na frente, o verso aparece só como a dobra da direita; ao revelar, a dobra
  corre até a esquerda e o verso fica à vista. O verso só é montado ao revelar e só vira depois de
  desenhado: até lá a pergunta continua na tela, sem piscar.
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
  let versoPronto = $state(false);
  $effect(() => { if (!revelado) versoPronto = false; });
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
    <FaceCartao {cartao} lado="frente" {ritfer} cores={cores.frente} ativo={!virado} bind:altura={alturaFrente} {ontocar} />
    {#if texto}<p class="historia">{texto}</p>{/if}
  </div>
  {#if marcas.length}<span class="voltas" aria-hidden="true">{#each marcas as y, i (i)}<i style:top="{y}%"></i>{/each}</span>{/if}
  <div class="face verso">
    {#if revelado}
      <FaceCartao {cartao} lado="verso" {ritfer} cores={cores.verso} ativo={virado} bind:altura={alturaVerso} onpronto={() => (versoPronto = true)} />
    {/if}
  </div>
</div>

<style>
  .palco {
    --cor-frente: var(--frente);
    --cor-verso: var(--verso);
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
  .virado .frente { visibility: hidden; }

  /* na pergunta, o verso é só a dobra; ao virar, ele corre até a lombada */
  .verso { position: absolute; inset: -1px; padding: 1px 1px 1px 18px; background: var(--dobra); clip-path: polygon(calc(100% - 26px) 0, 100% 0, 100% 100%, calc(100% - 13px) 100%); pointer-events: none; }
  .verso > :global(.quadro) { opacity: 0; }
  .virado { background: var(--lombada); }
  .virado .verso { pointer-events: auto; background: var(--cor-verso); clip-path: polygon(7px 0, 100% 0, 100% 100%, 17px 100%); transition: clip-path 220ms var(--mola), background-color 160ms; }
  .virado .verso > :global(.quadro) { opacity: 1; transition: opacity 160ms 80ms; }

  .voltas { position: absolute; z-index: 3; inset: 26px 0 26px auto; width: 15px; pointer-events: none; }
  .voltas i { position: absolute; right: 3px; width: 10px; height: 3px; border-radius: 2px; background: var(--marcas); }
  .virado .voltas { opacity: 0; }

  @media (min-width: 35.0625em) { .historia { padding-left: 50px; padding-bottom: 28px; } }
  @media (prefers-reduced-motion: reduce) { .palco, .virado .verso, .virado .verso > :global(.quadro) { transition: none; } }
  :global(.sem-movimento) .palco, :global(.sem-movimento) .virado .verso { transition: none; }
</style>
