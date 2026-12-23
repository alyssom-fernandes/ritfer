<!--
  A prova com data: quando é, os dias até lá (Faixa.svelte), o que fazer hoje e quanto falta. Até a reta final o
  estudo é o de sempre; nela, tudo o que já foi visto passa mais uma vez, um pouco por dia, sem mudar data nenhuma
  (conta.ts explica as contas, prova.rs faz no núcleo). Aqui só entra número contado.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import Faixa from "./Faixa.svelte";
  import { avisar } from "../desfazer.svelte";
  import { nucleo } from "../nucleo";
  import { diasDeNovos, diasNoRitmo, ehData, faixa, momento, novosPorDia, parteDeHoje, somar, type Contas } from "./conta";
  import { contasDe, lerProvas, marcar, mudarRitmo, provas, tirar } from "./provas.svelte";

  let { baralho, paraHoje = 0, abrindo = false, mudou = 0, onestudar, onrever }: {
    baralho: number;
    /** o que este baralho tem para hoje pelo estudo de sempre */
    paraHoje?: number;
    abrindo?: boolean;
    mudou?: number;
    onestudar: () => void;
    onrever: (r: { desde: number; cota: number; aquecer?: boolean }) => void;
  } = $props();

  const marcada = $derived(provas.de(baralho));
  const quando = $derived(marcada ? momento(marcada, provas.hoje) : null);
  let contas = $state.raw<Contas | null>(null);
  /** os novos por dia que valem agora neste baralho */
  let limite = $state(0);
  let erro = $state("");
  onMount(() => { if (!provas.pronto) void lerProvas(); });
  let vez = 0;
  $effect(() => {
    void mudou;
    const q = quando, id = baralho, n = ++vez;
    if (!q) return;
    Promise.all([contasDe(id, q), nucleo.provaRitmo(id)]).then(([c, r]) => { if (n === vez) { contas = c; limite = r.novos; erro = ""; } })
      .catch((e) => (erro = e instanceof Error ? e.message : String(e)));
  });

  // ---- a data
  let editando = $state(false), campo = $state(""), salvando = $state(false);
  let titulo = $state<HTMLElement>();
  function abrirData() { campo = marcada && marcada.data >= provas.hoje ? marcada.data : ""; erro = ""; editando = true; }
  async function salvar(e: SubmitEvent) {
    e.preventDefault();
    if (!ehData(campo) || campo < provas.hoje) { erro = "Escolha um dia de hoje em diante."; return; }
    salvando = true;
    try {
      await marcar(baralho, campo);
      editando = false; erro = "";
      await tick();
      titulo?.focus({ preventScroll: true });
    } catch (x) { erro = x instanceof Error ? x.message : String(x); }
    salvando = false;
  }
  async function tirarData() {
    const mudara = marcada && "antes" in marcada;
    try { await tirar(baralho); editando = false; avisar(mudara ? "Data tirada. Os novos por dia voltaram ao que eram." : "Data tirada.", false); }
    catch (x) { erro = x instanceof Error ? x.message : String(x); }
  }
  async function usarRitmo(n: number) {
    try { limite = await mudarRitmo(baralho, n); avisar(`${conta(n, "novo", "novos")} por dia até a prova.`, false); }
    catch (x) { erro = x instanceof Error ? x.message : String(x); }
  }

  // ---- o que a tela diz
  const num = (n: number) => n.toLocaleString("pt-BR");
  const conta = (n: number, um: string, mais: string) => `${num(n)} ${n === 1 ? um : mais}`;
  const porExtenso = (d: string, semana = true) => {
    const x = new Date(`${d}T12:00:00`), ano = x.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" as const };
    return new Intl.DateTimeFormat("pt-BR", { ...(semana ? { weekday: "long" as const } : {}), day: "numeric", month: "long", ...ano }).format(x).replace("-feira", "");
  };
  const noDia = (d: string) => `${[0, 6].includes(new Date(`${d}T12:00:00`).getDay()) ? "no" : "na"} ${porExtenso(d)}`;
  const parte = $derived(contas && quando ? parteDeHoje(contas, quando) : { cota: 0, feitos: 0, resta: 0 });
  const dias = $derived(contas && quando ? faixa(contas, quando, provas.hoje, limite) : []);
  const precisa = $derived(contas && quando ? novosPorDia(contas.novos, quando) : 0);
  /** a de amanhã, quando a de hoje acabou */
  const adiantar = $derived(contas && quando?.fase === "reta" && !parte.resta && contas.faltam ? Math.ceil(contas.faltam / Math.max(1, quando.dias - 1)) : 0);
  const comecaEm = $derived(marcada && quando ? somar(marcada.data, -quando.reta) : "");
  const naReta = $derived(quando?.fase === "reta");
  const rever = (cota: number) => onrever({ desde: untrack(() => quando!.naReta), cota });
</script>

{#snippet escolher(rotulo: string)}
  <form class="quando" onsubmit={salvar}>
    <div class="cartao">
      <label for="dia-da-prova">Quando é a prova?</label>
      <input id="dia-da-prova" type="date" min={provas.hoje} bind:value={campo} oninput={() => (erro = "")} required />
    </div>
    <p class="v-apoio">Até lá, o app divide os cartões. No fim, você revisa tudo.</p>
    {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
    <button class="v-grande" disabled={!campo || salvando}>{rotulo}</button>
    {#if editando}<button type="button" class="v-quieto" onclick={() => { editando = false; erro = ""; }}>Cancelar</button>{/if}
  </form>
{/snippet}

{#if !provas.pronto}
  <div class="abrindo" aria-busy="true"><span class="so-leitor">Abrindo a prova</span></div>
{:else if !marcada || !quando || editando}
  {@render escolher(marcada ? "Mudar a data" : "Marcar a data")}
{:else}
  <div class="prova" class:reta={naReta}>
    <section class="esq">
      <header>
        <h2 tabindex="-1" bind:this={titulo}>{quando.fase === "passou" ? "A prova passou" : quando.fase === "hoje" ? "É hoje" : quando.dias === 1 ? "Amanhã" : `${num(quando.dias)} dias`}</h2>
        <p>{quando.fase === "passou" ? `Foi ${noDia(marcada.data)}` : quando.fase === "hoje" ? "Boa prova" : `Prova ${noDia(marcada.data)}`}</p>
        <div class="elos"><button class="v-elo" onclick={abrirData}>{quando.fase === "passou" ? "Marcar outra" : "Mudar a data"}</button><button class="v-elo" onclick={tirarData}>Tirar</button></div>
      </header>
      {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
      {#if contas && dias.length}<Faixa {dias} data={marcada.data} />{/if}
      {#if contas}
        <div class="acoes">
          {#if quando.fase === "hoje"}
            {#if contas.vistos}<button class="v-grande" disabled={abrindo} onclick={() => onrever({ desde: 1, cota: Math.min(10, contas!.vistos), aquecer: true })}>Aquecer com {conta(Math.min(10, contas.vistos), "cartão", "cartões")}</button>{/if}
          {:else if quando.fase !== "passou"}
            {#if paraHoje}
              <button class="v-grande" disabled={abrindo} onclick={onestudar}>{abrindo ? "Abrindo…" : `Estudar ${num(paraHoje)} de hoje`}</button>
              {#if parte.resta}<button class="v-quieto" disabled={abrindo} onclick={() => rever(parte.resta)}>Rever {num(parte.resta)} da revisão final</button>{/if}
            {:else if parte.resta}
              <button class="v-grande" disabled={abrindo} onclick={() => rever(parte.resta)}>Rever {conta(parte.resta, "cartão", "cartões")}</button>
            {:else}
              <p class="feito">{naReta && !contas.faltam && contas.vistos ? "Tudo já passou na revisão final." : naReta && parte.cota ? "A parte de hoje está feita." : "Nada para hoje."}</p>
              {#if adiantar}<button class="v-quieto" disabled={abrindo} onclick={() => rever(adiantar)}>Adiantar {num(adiantar)} de amanhã</button>{/if}
            {/if}
          {/if}
        </div>
      {/if}
    </section>
    {#if contas}
      <aside class="dir">
        {#if naReta && contas.vistos}
          <div class="final"><p><b>{num(contas.vistos - contas.faltam)}</b> de {num(contas.vistos)} já na revisão final</p>
            <span class="fio" aria-hidden="true"><i style:transform="scaleX({(contas.vistos - contas.faltam) / contas.vistos})"></i></span></div>
        {/if}
        <dl class="fatos">
          <div><dt>vistos</dt><dd>{num(contas.vistos)}</dd></div>
          <div><dt>firmes<small>voltam em 21 dias ou mais</small></dt><dd>{num(contas.firmes)}</dd></div>
          <div><dt>novos</dt><dd>{num(contas.novos)}</dd></div>
        </dl>
        {#if contas.novos && precisa}
          <div class="ritmo">
            {#if limite >= precisa}<p>Com {num(limite)} novos por dia, você vê todos até {porExtenso(somar(provas.hoje, diasNoRitmo(contas.novos, limite) - 1), false)}.</p>
            {:else}<p>Para ver todos a tempo, são {num(precisa)} novos por dia.{#if diasDeNovos(quando) > 0}<small>Hoje o limite é {num(limite)}.</small>{/if}</p>
              <button class="v-contorno" onclick={() => usarRitmo(precisa)}>Usar {num(precisa)} por dia</button>{/if}
          </div>
        {/if}
        {#if quando.fase === "caminho"}<p class="depois">Revisão final a partir de {porExtenso(comecaEm, false)}: tudo passa mais uma vez, sem mudar datas.</p>
        {:else if quando.fase !== "passou"}<p class="depois">A revisão final não muda a data de nenhum cartão.</p>{/if}
        {#if contas.suspensos}<p class="depois">{conta(contas.suspensos, "suspenso fica", "suspensos ficam")} de fora.</p>{/if}
      </aside>
    {/if}
  </div>
{/if}

<style>
  .abrindo { height: 40vh; }
  /* sem data: a pergunta é um cartão, e a resposta é o dia */
  .quando { display: grid; gap: 14px; }
  .cartao { position: relative; display: grid; align-content: center; gap: 22px; min-height: 264px; padding: 28px 54px 28px 24px; overflow: hidden; border-radius: 20px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); }
  .cartao::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 38px) 0, 100% 0, 100% 100%, calc(100% - 20px) 100%); pointer-events: none; }
  .cartao label { font-size: 36px; line-height: 1.08; font-weight: 730; font-stretch: 108%; letter-spacing: -0.024em; text-wrap: balance; }
  .cartao input { width: 100%; max-width: 300px; min-height: 58px; padding: 0 16px; border: 2px solid color-mix(in srgb, currentColor 50%, transparent); border-radius: 14px; background: color-mix(in srgb, #000 18%, var(--frente)); color: inherit; font: inherit; font-size: 20px; font-weight: 640; color-scheme: dark; }
  .cartao input:focus-visible { outline: 3px solid var(--dobra); outline-offset: 2px; }
  .quando .v-apoio, .quando .v-erro { margin: 0; }

  .prova { display: grid; gap: 30px; }
  .esq { min-width: 0; display: grid; gap: 26px; align-content: start; }
  header h2 { margin: 0; font-size: clamp(50px, 15vw, 64px); line-height: 0.98; font-weight: 760; font-stretch: 112%; letter-spacing: -0.035em; outline: 0; }
  header p { margin: 10px 0 0; font-size: 18px; line-height: 1.35; font-weight: 560; }
  .elos { display: flex; gap: 22px; margin-top: 2px; }
  .acoes { display: grid; gap: 8px; }
  .acoes .v-grande { margin: 0; }
  .feito { margin: 0; font-size: 18px; font-weight: 640; }
  .dir { display: grid; gap: 22px; align-content: start; }
  .fatos { margin: 0; border-top: 1px solid var(--linha); }
  .fatos div { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; min-height: 52px; padding: 13px 0; border-bottom: 1px solid var(--linha); }
  .fatos dt { font-size: 16px; font-weight: 580; }
  .fatos small, .ritmo small { display: block; margin-top: 2px; font-size: 14px; font-weight: 500; color: var(--grafite); }
  .fatos dd { margin: 0; font-size: 24px; line-height: 1; font-weight: 720; font-stretch: 106%; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .ritmo { display: grid; gap: 12px; }
  .ritmo p, .depois, .final p { margin: 0; font-size: 16px; line-height: 1.45; text-wrap: pretty; }
  .depois { color: var(--grafite); }
  .depois + .depois { margin-top: -12px; }
  .final b { font-size: 30px; line-height: 1; font-weight: 740; font-stretch: 108%; letter-spacing: -0.02em; }
  .fio { display: block; height: 7px; margin-top: 12px; border-radius: 4px; background: var(--linha); overflow: hidden; }
  .fio i { display: block; height: 100%; background: var(--marca); transform-origin: 0 0; transition: transform var(--d-media) var(--mola); }

  @media (min-width: 45em) { .quando { max-width: 560px; } }
  @media (min-width: 68.75em) {
    .quando { max-width: 640px; }
    .quando .v-grande, .acoes .v-grande { justify-self: start; width: auto; min-width: 280px; padding-inline: 30px; }
    .quando .v-quieto, .acoes .v-quieto { justify-self: start; width: auto; }
    .cartao { min-height: 340px; padding: 40px 84px 40px 44px; }
    .cartao::after { clip-path: polygon(calc(100% - 52px) 0, 100% 0, 100% 100%, calc(100% - 28px) 100%); }
    .cartao label { font-size: 50px; }
    .prova { grid-template-columns: minmax(0, 1fr) clamp(300px, 25vw, 460px); gap: 0 clamp(40px, 5vw, 110px); align-items: start; }
    .esq { gap: 34px; }
    header { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: end; gap: 0 26px; }
    header h2 { grid-row: 1 / 3; font-size: clamp(72px, 6.4vw, 124px); }
    header p { margin: 0; align-self: end; }
    .elos { align-self: start; margin-bottom: 6px; }
    .dir { padding-top: 6px; }
  }
</style>
