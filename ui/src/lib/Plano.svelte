<!--
  Planejador de atraso (escopo 6 e 17.2), primeira versão: o usuário escolhe
  "terminar em N dias" ou "M minutos por dia"; a cota sai do acúmulo real e do
  tempo médio medido no revlog. A data é estimativa, nunca promessa. O plano fica
  na coleção (chave ritfer:plano), para valer em todos os aparelhos (17.9).
-->
<script lang="ts">
  import { Tween } from "svelte/motion";
  import { cubicOut } from "svelte/easing";
  import type { Plano, Resumo } from "./nucleo";

  let {
    resumo,
    plano = $bindable(),
    aviso,
    feitasHoje,
    oncomecar,
  }: {
    resumo: Resumo;
    plano: Plano;
    aviso: string;
    feitasHoje: number;
    oncomecar: (meta: number) => void;
  } = $props();

  const PRAZOS = [7, 14, 21, 30];
  const TEMPOS = [10, 15, 20, 30];
  const segPorResposta = $derived((resumo.media_ms_resposta ?? 8000) / 1000);
  const ritmo = $derived(segPorResposta.toFixed(1).replace(".", ","));

  const calculo = $derived.by(() => {
    // o que já foi feito hoje conta: a cota do dia não encolhe enquanto se estuda
    const v = Math.max(resumo.vencidos, 0) + feitasHoje;
    if (plano.modo === "prazo") {
      const cota = Math.ceil(v / plano.dias);
      return { v, cota, dias: plano.dias, minutos: Math.max(1, Math.ceil((cota * segPorResposta) / 60)) };
    }
    const cota = Math.max(1, Math.floor((plano.minutos * 60) / segPorResposta));
    return { v, cota, dias: Math.max(1, Math.ceil(v / cota)), minutos: plano.minutos };
  });

  const termino = $derived.by(() => {
    const d = new Date();
    d.setDate(d.getDate() + calculo.dias - 1);
    return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(d);
  });

  const falta = $derived(Math.max(0, calculo.cota - feitasHoje));
  const cotaAnimada = new Tween(0, { duration: 420, easing: cubicOut });
  $effect(() => { cotaAnimada.target = calculo.cota; });

  function escolher(modo: Plano["modo"], valor: number) {
    plano = modo === "prazo" ? { ...plano, modo, dias: valor } : { ...plano, modo, minutos: valor };
  }
</script>

<section class="plano" aria-labelledby="titulo-plano">
  <h2 id="titulo-plano">Retomar o ritmo</h2>

  <div class="modos" role="tablist" aria-label="Como planejar">
    <button role="tab" aria-selected={plano.modo === "prazo"} onclick={() => escolher("prazo", plano.dias)}>Por prazo</button>
    <button role="tab" aria-selected={plano.modo === "tempo"} onclick={() => escolher("tempo", plano.minutos)}>Por tempo diário</button>
    <span class="indicador" class:direita={plano.modo === "tempo"}></span>
  </div>

  <div class="opcoes" role="radiogroup" aria-label={plano.modo === "prazo" ? "Terminar em" : "Minutos por dia"}>
    {#each plano.modo === "prazo" ? PRAZOS : TEMPOS as valor (valor)}
      {@const ativo = plano.modo === "prazo" ? plano.dias === valor : plano.minutos === valor}
      <button role="radio" aria-checked={ativo} class:ativo onclick={() => escolher(plano.modo, valor)}>
        {valor}<small>{plano.modo === "prazo" ? "dias" : "min"}</small>
      </button>
    {/each}
  </div>

  <p class="cota">
    <span class="numero">{Math.round(cotaAnimada.current)}</span>
    <span class="unidade">revisões por dia</span>
  </p>
  <p class="detalhe">
    <span class="resultado">
      {#if plano.modo === "prazo"}Cerca de {calculo.minutos} min por dia.{:else}Em {calculo.dias} {calculo.dias === 1 ? "dia" : "dias"}.{/if}
      Termina por volta de {termino}.
    </span>
    <span class="premissa">
      {calculo.v} revisões{#if feitasHoje}{" "}(com as {feitasHoje} de hoje){/if} a {ritmo} s por resposta, fazendo a cota de cada dia.
    </span>
  </p>

  {#if feitasHoje > 0}
    <div class="feito" aria-label="Hoje: {feitasHoje} de {calculo.cota}">
      <span class="trilho"><span class="cheio" style:width="{Math.min(100, (feitasHoje / Math.max(1, calculo.cota)) * 100)}%"></span></span>
      <span>
        {#if feitasHoje >= calculo.cota}<strong>{feitasHoje}</strong> de {calculo.cota} hoje, cota feita{:else}<strong>{feitasHoje}</strong> de {calculo.cota} hoje{/if}
      </span>
    </div>
  {/if}

  <button class="comecar" onclick={() => oncomecar(falta > 0 ? falta : calculo.cota)}>
    <span>
      {#if feitasHoje === 0}Começar a sessão de hoje{:else if falta > 0}Continuar: faltam {falta}{:else}Estudar mais um pouco{/if}
    </span>
    <kbd>Enter</kbd>
  </button>
  {#if aviso}<p class="aviso-plano" role="status">{aviso}</p>{/if}
  <p class="nota-baralho">
    Monta o baralho filtrado Recuperação, com o que você tem mais chance de esquecer primeiro.
  </p>
</section>

<style>
  .plano {
    background: var(--superficie);
    border-radius: var(--r-palco);
    padding: var(--e5);
    box-shadow: var(--sombra-palco);
    display: grid;
    gap: var(--e4);
    align-content: start;
  }
  h2 {
    margin: 0;
    font-size: var(--t1);
    font-weight: 640;
    font-stretch: var(--largura-titulo);
    letter-spacing: -0.01em;
  }
  .modos {
    position: relative;
    display: grid;
    grid-template-columns: 1fr 1fr;
    box-shadow: inset 0 -1px 0 var(--linha);
  }
  .modos button {
    position: relative;
    z-index: 1;
    border: 0;
    background: none;
    padding: 8px 4px 10px;
    border-radius: 0;
    font-weight: 560;
    color: var(--grafite);
    cursor: pointer;
    transition: color var(--d-media);
  }
  .modos button[aria-selected="true"] { color: var(--tinta); }
  /* o traço de tinta desliza para a aba escolhida */
  .indicador {
    position: absolute;
    bottom: 0;
    left: 0;
    width: 50%;
    height: 2px;
    background: var(--tinta);
    transition: transform var(--d-media) var(--mola);
  }
  .indicador.direita { transform: translateX(100%); }
  .opcoes {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--e2);
  }
  .opcoes button {
    border: 1px solid var(--linha);
    background: none;
    border-radius: var(--r-controle);
    padding: 10px 0 8px;
    font-size: var(--t1);
    font-weight: 600;
    font-stretch: var(--largura-titulo);
    cursor: pointer;
    display: grid;
    justify-items: center;
    line-height: 1.1;
    transition: border-color var(--d-rapida), background var(--d-rapida), transform var(--d-rapida) var(--mola);
  }
  .opcoes button small { font-size: var(--t-1); font-weight: 500; font-stretch: 100%; color: var(--grafite); }
  @media (hover: hover) { .opcoes button:hover { border-color: var(--linha-forte); } }
  .opcoes button:active { transform: scale(0.97); }
  .opcoes button.ativo { border-color: var(--tinta); background: var(--superficie-2); box-shadow: inset 0 0 0 1px var(--tinta); }
  .opcoes button.ativo small { color: var(--tinta); }
  .cota { margin: var(--e2) 0 0; display: flex; align-items: baseline; gap: var(--e3); flex-wrap: wrap; }
  .numero {
    font-size: var(--t6);
    font-weight: 720;
    font-stretch: var(--largura-titulo);
    letter-spacing: -0.03em;
    line-height: 0.95;
  }
  .unidade { color: var(--grafite); font-weight: 520; }
  .detalhe { margin: 0; display: grid; gap: var(--e1); max-width: 42ch; }
  .resultado { color: var(--tinta); font-weight: 540; }
  .premissa { color: var(--grafite); font-size: var(--t-1); }
  .comecar {
    margin-top: var(--e2);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--e3);
    border: 0;
    border-radius: var(--r-controle);
    padding: 14px 14px 14px 18px;
    background: var(--marca);
    color: var(--marca-tinta);
    box-shadow: 0 3px 0 var(--marca-sombra);
    font-weight: 700;
    font-size: var(--t1);
    font-stretch: var(--largura-titulo);
    cursor: pointer;
    transition: transform var(--d-rapida) var(--mola), box-shadow var(--d-media);
  }
  @media (hover: hover) { .comecar:hover { background: color-mix(in srgb, var(--marca) 90%, #fff); } }
  /* ao apertar, o botão desce até a sombra, como uma tecla */
  .comecar:active { transform: translateY(3px); box-shadow: 0 0 0 var(--marca-sombra); }
  .comecar kbd { color: inherit; border-color: color-mix(in srgb, var(--marca-tinta) 45%, transparent); font-stretch: 100%; }
  .nota-baralho { margin: 0; font-size: var(--t-1); color: var(--grafite); }
  .aviso-plano { margin: 0; font-size: var(--t-1); color: var(--tinta); }
  .feito { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: var(--e3); font-size: var(--t-1); color: var(--grafite); }
  .feito strong { color: var(--tinta); font-weight: 680; }
  .trilho { height: 6px; border-radius: 999px; background: var(--superficie-2); overflow: hidden; }
  .cheio { display: block; height: 100%; border-radius: inherit; background: var(--nota-3); transition: width var(--d-lenta) var(--mola); }
</style>
