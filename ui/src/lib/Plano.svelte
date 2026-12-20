<!--
  Planejador de atraso (escopo 6 e 17.2), primeira versão: o usuário escolhe
  "terminar em N dias" ou "M minutos por dia"; a cota sai do acúmulo real e do
  tempo médio medido no revlog. A data é estimativa, nunca promessa. O plano fica
  na coleção (chave ritfer:plano), para valer em todos os aparelhos (17.9).
-->
<script lang="ts" module>
  import type { Plano, Resumo } from "./nucleo";

  /** A conta do plano, também usada no Hoje (o estado do topo e o número no ícone do app). */
  export function calcularPlano(resumo: Resumo, plano: Plano, feitasHoje: number) {
    const segPorResposta = (resumo.media_ms_resposta ?? 8000) / 1000;
    // o que já foi feito hoje conta: a cota do dia não encolhe enquanto se estuda
    const v = Math.max(resumo.vencidos, 0) + feitasHoje;
    let cota: number, dias: number, minutos: number;
    if (plano.modo === "prazo") {
      cota = Math.ceil(v / plano.dias);
      dias = plano.dias;
      minutos = Math.max(1, Math.ceil((cota * segPorResposta) / 60));
    } else {
      // a cota por tempo é o que cabe nos minutos, mas nunca mais do que há para revisar:
      // com 5 vencidos, a sessão é de 5, não de 112
      const cabe = Math.max(1, Math.floor((plano.minutos * 60) / segPorResposta));
      cota = Math.min(cabe, v);
      dias = Math.max(1, Math.ceil(v / cabe));
      minutos = cota < cabe ? Math.max(1, Math.ceil((cota * segPorResposta) / 60)) : plano.minutos;
    }
    const d = new Date();
    d.setDate(d.getDate() + dias - 1);
    const termino = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(d);
    return { v, cota, dias, minutos, termino, segPorResposta, falta: Math.max(0, cota - feitasHoje) };
  }
</script>

<script lang="ts">
  import { Tween } from "svelte/motion";
  import { cubicOut } from "svelte/easing";
  import Dica from "./Dica.svelte";

  let {
    resumo,
    plano = $bindable(),
    aviso,
    feitasHoje,
    novos = 0,
    ocupado = false,
    oncomecar,
  }: {
    resumo: Resumo;
    plano: Plano;
    aviso: string;
    feitasHoje: number;
    /** sem revisões vencidas: os cartões novos (e em aprendizado) que o "Estudar agora" abre */
    novos?: number;
    /** a sessão está abrindo (o núcleo pode estar preso numa sincronização) */
    ocupado?: boolean;
    oncomecar: (meta: number) => void;
  } = $props();

  const PRAZOS = [7, 14, 21, 30];
  const TEMPOS = [10, 15, 20, 30];
  const calculo = $derived(calcularPlano(resumo, plano, feitasHoje));
  const ritmo = $derived(calculo.segPorResposta.toFixed(1).replace(".", ","));
  const termino = $derived(calculo.termino);
  const falta = $derived(calculo.falta);
  // sem nada vencido, a sessão de hoje são os novos: o número em destaque e o botão passam a eles
  const soNovos = $derived(resumo.vencidos === 0 && falta === 0);
  const destaque = $derived(soNovos && feitasHoje === 0 ? novos : calculo.cota);
  let ajustando = $state(false);
  const numero = (n: number) => new Intl.NumberFormat("pt-BR").format(n);
  const cotaAnimada = new Tween(0, { duration: 420, easing: cubicOut });
  $effect(() => { cotaAnimada.target = destaque; });

  function escolher(modo: Plano["modo"], valor: number) {
    plano = modo === "prazo" ? { ...plano, modo, dias: valor } : { ...plano, modo, minutos: valor };
  }
</script>

<section class="plano" aria-labelledby="titulo-plano">
  <h2 id="titulo-plano">Sessão de hoje <Dica rotulo="Como a sessão é montada" texto="Os cartões que você tem mais chance de esquecer vêm primeiro. Para isso o app monta o baralho Recuperação, que se desfaz sozinho quando o atraso acaba. A contagem é do dia: as revisões que você já fez hoje entram nela." /></h2>

  {#if soNovos && feitasHoje > 0}
    <!-- as revisões do dia acabaram: o número é o que foi feito -->
    <p class="cota">
      <span class="numero">{feitasHoje}</span>
      <span class="unidade">{feitasHoje === 1 ? "revisão feita" : "revisões feitas"}<br />hoje</span>
    </p>
  {:else}
    <p class="cota">
      <span class="numero">{Math.round(cotaAnimada.current)}</span>
      {#if soNovos}
        <span class="unidade">{destaque === 1 ? "cartão novo" : "cartões novos"}<br />{destaque ? "nada vencido hoje" : "tudo em dia"}</span>
      {:else}
        <span class="unidade">{calculo.cota === 1 ? "revisão" : "revisões"}<br />cerca de {calculo.minutos} min</span>
      {/if}
    </p>
  {/if}

  {#if feitasHoje > 0 && !soNovos}
    <div class="feito" aria-label={feitasHoje >= calculo.cota ? `Hoje: cota cumprida, ${feitasHoje} feitas` : `Hoje: ${feitasHoje} de ${calculo.cota}`}>
      <span class="trilho"><span class="cheio" style:width="{Math.min(100, (feitasHoje / Math.max(1, calculo.cota)) * 100)}%"></span></span>
      <span>
        {#if feitasHoje >= calculo.cota}Cota de hoje cumprida: <strong>{feitasHoje}</strong> {feitasHoje === 1 ? "feita" : "feitas"}{:else}<strong>{feitasHoje}</strong> de {calculo.cota} feitas{/if}
      </span>
    </div>
  {/if}

  {#if !soNovos || novos > 0}
    <button class="comecar" disabled={ocupado} aria-busy={ocupado} onclick={() => oncomecar(falta > 0 ? falta : calculo.cota)}>
      <span>
        {#if ocupado}Abrindo…{:else if soNovos}{feitasHoje === 0 ? "Estudar agora" : `Estudar ${novos} ${novos === 1 ? "novo" : "novos"}`}{:else if feitasHoje === 0}Estudar agora{:else if falta > 0}Continuar: faltam {falta}{:else}Estudar mais um pouco{/if}
      </span>
      <kbd>Enter</kbd>
    </button>
  {:else}
    <p class="em-dia">As próximas revisões aparecem amanhã.</p>
  {/if}
  {#if aviso}<p class="aviso-plano" role="status">{aviso}</p>{/if}


  <!-- o ritmo para pôr o atraso em dia: uma linha com o prazo e "Ajustar"; as escolhas só abrem a pedido,
       para não disputar com o botão de estudar. Sem atraso maior que a sessão do dia, nem aparece. -->
  {#if resumo.vencidos > calculo.cota}
    <div class="ajuste">
      <p class="resumo-ritmo">
        <span>{numero(resumo.vencidos)} revisões atrasadas: em dia por volta de <strong>{termino}</strong>.</span>
        <button class="ajustar" onclick={() => (ajustando = !ajustando)} aria-expanded={ajustando}>{ajustando ? "Fechar" : "Ajustar"}</button>
      </p>
      {#if ajustando}
        <div class="modos" role="tablist" aria-label="Como dividir">
          <button role="tab" aria-selected={plano.modo === "prazo"} onclick={() => escolher("prazo", plano.dias)}>Terminar em</button>
          <button role="tab" aria-selected={plano.modo === "tempo"} onclick={() => escolher("tempo", plano.minutos)}>Estudar por dia</button>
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
        <p class="premissa">Conta feita com o seu tempo médio por resposta: {ritmo} s.</p>
      {/if}
    </div>
  {/if}
</section>

<style>
  .plano {
    /* o cartão principal do dia: o único com o contorno em degradê */
    background: linear-gradient(var(--superficie), var(--superficie)) padding-box, linear-gradient(120deg, #4b6bfb, #9b6bf0 50%, #f08a6b) border-box;
    border: 1.5px solid transparent;
    border-radius: var(--r-palco);
    padding: var(--e5);
    box-shadow: 0 12px 32px -20px rgb(75 107 251 / 0.35);
    display: grid;
    gap: var(--e3);
    align-content: start;
  }
  h2 {
    margin: 0;
    font-size: var(--t1);
    font-weight: 680;
    font-stretch: var(--largura-titulo);
    letter-spacing: -0.01em;
  }
  .resumo-ritmo { margin: 0; display: flex; align-items: baseline; justify-content: space-between; gap: var(--e3); font-size: var(--t-1); color: var(--grafite); }
  .resumo-ritmo strong { color: var(--tinta); font-weight: 650; }
  .ajustar { flex: none; border: 0; background: none; padding: 4px 2px; font: inherit; font-weight: 650; color: var(--tinta); text-decoration: underline; text-decoration-color: var(--linha-forte); text-underline-offset: 3px; cursor: pointer; }
  .ajustar:hover { text-decoration-color: var(--tinta); }
  .premissa { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .ajuste {
    display: grid;
    gap: var(--e3);
    margin-top: var(--e2);
    padding-top: var(--e4);
    border-top: 1px solid var(--linha);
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
    padding: 6px 4px 8px;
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
    padding: 6px 0 5px;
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
  .cota { margin: 0; display: flex; align-items: center; gap: var(--e3); }
  .numero {
    font-size: var(--t6);
    font-weight: 720;
    font-stretch: var(--largura-titulo);
    letter-spacing: -0.03em;
    line-height: 0.95;
  }
  .unidade { color: var(--grafite); font-weight: 520; line-height: 1.3; }
  .comecar {
    margin-top: var(--e1);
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
  .comecar:disabled { cursor: progress; opacity: 0.75; transform: none; }
  .em-dia { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .aviso-plano { margin: 0; font-size: var(--t-1); color: var(--tinta); }
  /* toque: 44 px de alvo sem mudar o desenho (a área cresce para fora com margem negativa) */
  @media (pointer: coarse) {
    .ajustar { min-height: 44px; padding-inline: 10px; margin: -10px -10px -10px 0; }
    .modos button, .opcoes button { min-height: 44px; }
  }
  .feito { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: var(--e3); font-size: var(--t-1); color: var(--grafite); }
  .feito strong { color: var(--tinta); font-weight: 680; }
  .trilho { height: 6px; border-radius: 999px; background: var(--superficie-2); overflow: hidden; }
  .cheio { display: block; height: 100%; border-radius: inherit; background: var(--nota-3); transition: width var(--d-lenta) var(--mola); }
  @media (max-height: 28em) { .plano { gap: 6px; padding-block: 10px !important; } .plano h2 { font-size: var(--t0); } }
</style>
