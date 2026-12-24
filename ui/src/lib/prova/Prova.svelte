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
  import { diasDeNovos, diasNoRitmo, ehData, faixa, momento, novosPorDia, parteDeHoje, somar, type Contas, type DiaDaFaixa, type Momento } from "./conta";
  import { contasDe, lerProvas, marcar, mudarRitmo, provas, tirar } from "./provas.svelte";

  let { baralho, paraHoje = 0, assuntos = [], abrindo = false, mudou = 0, onestudar, onrever, onassunto }: {
    baralho: number;
    /** o que este baralho tem para hoje pelo estudo de sempre */
    paraHoje?: number;
    /** os baralhos de dentro dele */
    assuntos?: { id: number; nome: string }[];
    abrindo?: boolean;
    mudou?: number;
    onestudar: () => void;
    onrever: (r: { desde: number; cota: number; aquecer?: boolean }) => void;
    onassunto?: (id: number) => void;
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

  // ---- como está cada assunto, do mais fraco ao mais firme: é onde pôr o tempo que resta
  let porAssunto = $state.raw<{ id: number; nome: string; total: number; vistos: number; firmes: number }[]>([]);
  let vezAssunto = 0;
  $effect(() => {
    void mudou;
    const l = assuntos, n = ++vezAssunto;
    if (!marcada || l.length < 2) { porAssunto = []; return; }
    Promise.all(l.map(async (a) => { const c = await nucleo.provaContas(a.id, 0, 0); return { ...a, total: c.novos + c.vistos, vistos: c.vistos, firmes: c.firmes }; })).then((r) => {
      if (n !== vezAssunto) return;
      const parte = (x: { total: number; vistos: number; firmes: number }) => (x.firmes + x.vistos / 1000) / x.total;
      porAssunto = r.filter((x) => x.total).sort((a, b) => parte(a) - parte(b));
    }).catch(() => {});
  });

  // ---- a data; escolhido o dia, a faixa já mostra como fica, antes de marcar
  let editando = $state(false), campo = $state(""), salvando = $state(false);
  let previa = $state.raw<{ dias: DiaDaFaixa[]; quando: Momento; data: string } | null>(null);
  let vezPrevia = 0;
  $effect(() => {
    const d = campo, n = ++vezPrevia;
    if ((marcada && !editando) || !ehData(d) || d < provas.hoje) { previa = null; return; }
    const q = momento({ data: d, desde: provas.hoje }, provas.hoje);
    Promise.all([contasDe(baralho, q), nucleo.provaRitmo(baralho)]).then(([c, r]) => {
      if (n === vezPrevia) previa = { dias: faixa(c, q, provas.hoje, Math.max(r.novos, novosPorDia(c.novos, q))), quando: q, data: d };
    }).catch(() => {});
  });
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
    const x = new Date(`${d}T12:00:00`), ano = Math.abs(x.getTime() - Date.now()) < 300 * 864e5 ? {} : { year: "numeric" as const };
    return new Intl.DateTimeFormat("pt-BR", { ...(semana ? { weekday: "long" as const } : {}), day: "numeric", month: "long", ...ano }).format(x).replace("-feira", "");
  };
  /** em quantos dias, contando hoje */
  const ate = (n: number) => (n <= 1 ? "hoje" : n === 2 ? "até amanhã" : `até ${porExtenso(somar(provas.hoje, n - 1), false)}`);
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
    {#if previa}
      <div class="previa">
        <Faixa dias={previa.dias} data={previa.data} />
        <p>{previa.quando.dias ? `${previa.quando.dias === 1 ? "Falta 1 dia" : `Faltam ${num(previa.quando.dias)} dias`}. Revisão final ${previa.quando.fase === "reta" ? "a partir de hoje" : `a partir de ${porExtenso(somar(previa.data, -previa.quando.reta), false)}`}.` : "É hoje."}</p>
      </div>
    {:else}
      <div class="previa vazia">
        <div class="trilho" aria-hidden="true"><span></span><i></i></div>
        <p class="v-apoio">Até lá, o app divide os cartões. No fim, você revisa tudo.</p>
      </div>
    {/if}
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
        <h2 tabindex="-1" bind:this={titulo}>{quando.fase === "passou" ? "Passou" : quando.fase === "hoje" ? "É hoje" : quando.dias === 1 ? "Amanhã" : `${num(quando.dias)} dias`}</h2>
        <div class="qual"><p>{quando.fase === "passou" ? `A prova foi ${noDia(marcada.data)}` : quando.fase === "hoje" ? "Boa prova" : `Prova ${noDia(marcada.data)}`}</p>
        <div class="elos">{#if quando.fase !== "passou"}<button class="v-elo" onclick={abrirData}>Mudar a data</button>{/if}<button class="v-elo" onclick={tirarData}>{quando.fase === "passou" ? "Tirar a data" : "Tirar"}</button></div></div>
      </header>
      {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
      {#if contas && dias.length}<Faixa {dias} data={marcada.data} />{/if}
      {#if contas}
        <div class="acoes">
          {#if quando.fase === "hoje"}
            {#if contas.faltam}<button class="v-grande" disabled={abrindo} onclick={() => onrever({ desde: 1, cota: Math.min(10, contas!.faltam), aquecer: true })}>Aquecer com {conta(Math.min(10, contas.faltam), "cartão", "cartões")}</button>
            {:else if contas.vistos}<p class="feito">Você já viu tudo hoje.</p>{/if}
          {:else if quando.fase === "passou"}
            <button class="v-grande" onclick={abrirData}>Marcar outra data</button>
            {#if paraHoje}<button class="v-quieto" disabled={abrindo} onclick={onestudar}>Estudar {num(paraHoje)} de hoje</button>{/if}
          {:else}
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
            {#if limite >= precisa}<p>Com {num(limite)} novos por dia, você vê todos {ate(diasNoRitmo(contas.novos, limite))}.</p>
            {:else}<p>Para ver todos a tempo, são {num(precisa)} novos por dia.{#if diasDeNovos(quando) > 0}<small>Hoje o limite é {num(limite)}.</small>{/if}</p>
              <button class="v-contorno" onclick={() => usarRitmo(precisa)}>Usar {num(precisa)} por dia</button>{/if}
          </div>
        {/if}
        {#if quando.fase === "caminho"}<p class="depois">Revisão final a partir de {porExtenso(comecaEm, false)}: tudo passa mais uma vez, sem mudar datas.</p>
        {:else if quando.fase !== "passou"}<p class="depois">A revisão final não muda a data de nenhum cartão.</p>{/if}
        {#if contas.suspensos}<p class="depois">{conta(contas.suspensos, "suspenso fica", "suspensos ficam")} de fora.</p>{/if}
      </aside>
      {#if porAssunto.length > 1}
        <section class="assuntos" aria-labelledby="t-assuntos">
          <h3 id="t-assuntos">{contas.vistos ? "Do assunto mais fraco ao mais firme" : "Assuntos"}</h3>
          <div class="colunas" aria-hidden="true"><span class="firme">firmes</span><span class="visto">vistos</span><span>cartões</span></div>
          <ul>
            {#each porAssunto as a (a.id)}
              <li>
                <button onclick={() => onassunto?.(a.id)}>{a.nome}</button>
                <span class="fio" aria-hidden="true"><i class="visto" style:transform="scaleX({a.vistos / a.total})"></i><i style:transform="scaleX({a.firmes / a.total})"></i></span>
                <b>{num(a.firmes)}<i class="so-leitor"> firmes, </i></b><b>{num(a.vistos)}<i class="so-leitor"> vistos, </i></b><span class="total">{num(a.total)}<i class="so-leitor"> cartões</i></span>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .abrindo { height: 40vh; }
  /* sem data: a pergunta é um cartão, e a resposta é o dia */
  .quando { display: grid; gap: 14px; }
  .cartao { position: relative; display: grid; align-content: center; gap: 22px; min-height: 264px; padding: 28px 54px 28px 24px; overflow: hidden; border-radius: 20px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); }
  .cartao::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 38px) 0, 100% 0, 100% 100%, calc(100% - 20px) 100%); pointer-events: none; }
  .cartao label { font-size: min(2.25rem, 11.25vw); line-height: 1.08; font-weight: 730; font-stretch: 108%; letter-spacing: -0.024em; text-wrap: balance; }
  .cartao input { width: 100%; max-width: 300px; min-height: 58px; padding: 0 16px; border: 2px solid color-mix(in srgb, currentColor 50%, transparent); border-radius: 14px; background: color-mix(in srgb, #000 18%, var(--frente)); color: inherit; font: inherit; font-size: 1.25rem; font-weight: 640; color-scheme: dark; }
  .cartao input:focus-visible { outline: 3px solid var(--dobra); outline-offset: 2px; }
  .quando .v-apoio, .quando .v-erro, .previa p { margin: 0; }
  .previa { display: grid; gap: 10px; padding-top: 12px; }
  .previa p { font-size: 1rem; line-height: 1.4; }
  .vazia { padding-top: 0; }
  .vazia p { font-size: 0.9375rem; }
  .trilho { display: none; }

  .prova { display: grid; gap: 30px; }
  .esq { min-width: 0; display: grid; gap: 26px; align-content: start; }
  header h2 { margin: 0; font-size: clamp(min(3.125rem, 15.63vw), 15vw, 4rem); line-height: 0.98; font-weight: 760; font-stretch: 112%; letter-spacing: -0.035em; outline: 0; }
  header p { margin: 10px 0 0; font-size: 1.125rem; line-height: 1.35; font-weight: 560; }
  .elos { display: flex; flex-wrap: wrap; gap: 0 22px; margin-top: 2px; }
  .acoes { display: grid; gap: 8px; }
  .acoes .v-grande { margin: 0; }
  .feito { margin: 0; font-size: 1.125rem; font-weight: 640; }
  .dir { display: grid; gap: 22px; align-content: start; }
  .fatos { margin: 0; border-top: 1px solid var(--linha); }
  .fatos div { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; min-height: 52px; padding: 13px 0; border-bottom: 1px solid var(--linha); }
  .fatos dt { font-size: 1rem; font-weight: 580; }
  .fatos small, .ritmo small { display: block; margin-top: 2px; font-size: 0.875rem; font-weight: 500; color: var(--grafite); }
  .fatos dd { margin: 0; font-size: 1.5rem; line-height: 1; font-weight: 720; font-stretch: 106%; letter-spacing: -0.02em; }
  .ritmo { display: grid; gap: 12px; }
  .ritmo p, .depois, .final p { margin: 0; font-size: 1rem; line-height: 1.45; text-wrap: pretty; }
  .depois { color: var(--grafite); }
  .depois + .depois { margin-top: -12px; }
  .final b { font-size: min(1.875rem, 9.38vw); line-height: 1; font-weight: 740; font-stretch: 108%; letter-spacing: -0.02em; }
  .fio { position: relative; display: block; height: 7px; margin-top: 12px; border-radius: 4px; background: var(--linha); overflow: hidden; }
  .fio i { position: absolute; inset: 0; background: var(--marca); transform-origin: 0 0; transition: transform var(--d-media) var(--mola); }

  .fio .visto { background: var(--visto); }

  /* os assuntos: uma linha cada um, com a parte vista e a firme (no celular, elas são o traço de baixo da linha); o
     toque em qualquer ponto abre os cartões dele */
  .prova { --visto: color-mix(in srgb, var(--marca) 38%, var(--linha)); }
  .assuntos { min-width: 0; --colunas: minmax(0, 1fr) repeat(3, auto); --larga: 58px; }
  .assuntos h3 { margin: 0 0 6px; font-size: 1.1875rem; line-height: 1.3; font-weight: 700; font-stretch: 104%; letter-spacing: -0.01em; text-wrap: balance; }
  .colunas, .assuntos li { display: grid; grid-template-columns: var(--colunas); align-items: center; }
  .colunas span, .assuntos li > b, .total { min-width: var(--larga); text-align: right; white-space: nowrap; }
  .colunas span:first-child { grid-column: -4; }
  .colunas { min-height: 30px; font-size: 0.875rem; color: var(--grafite); }
  .colunas .firme::before, .colunas .visto::before { content: ""; display: inline-block; width: 9px; height: 9px; margin-right: 5px; border-radius: 3px; background: var(--marca); }
  .colunas .visto::before { background: var(--visto); }
  .assuntos ul { margin: 0; padding: 0; list-style: none; }
  .assuntos li { position: relative; min-height: 56px; }
  .assuntos button { min-height: 44px; padding: 10px 12px 12px 0; border: 0; background: none; color: inherit; font: inherit; font-size: 1rem; line-height: 1.3; font-weight: 600; text-align: left; cursor: pointer; }
  .assuntos button::after { content: ""; position: absolute; inset: 0; }
  .assuntos button:focus-visible { outline: 0; }
  .assuntos button:focus-visible::after { outline: 2.5px solid var(--foco); outline-offset: 2px; border-radius: 8px; }
  .assuntos b, .total { font-size: 1rem; font-weight: 680; }
  .total { font-weight: 500; color: var(--grafite); }
  .assuntos .fio { position: absolute; inset: auto 0 0; height: 4px; margin: 0; border-radius: 2px; }
  @media (hover: hover) { .assuntos li:hover { background: var(--superficie-2); } }
  /* 320 px: os números se apertam para "fundamentais" caber inteira no nome */
  @media (max-width: 21.875em) {
    .assuntos { --larga: 50px; }
    .assuntos button { padding-right: 8px; font-size: min(0.9375rem, 4.69vw); }
    .colunas { font-size: min(0.8125rem, 4.06vw); }
    .assuntos b, .total { font-size: min(1rem, 5vw); }
    .colunas .firme::before, .colunas .visto::before { width: 7px; height: 7px; margin-right: 4px; }
  }

  @media (min-width: 45em) {
    .quando { max-width: 560px; }
    .assuntos { --colunas: minmax(0, 34%) minmax(0, 1fr) repeat(3, auto); --larga: 92px; }
    .assuntos li { border-bottom: 1px solid var(--linha); }
    .assuntos .fio { position: relative; inset: auto; height: 7px; margin-left: 16px; border-radius: 4px; }
  }
  @media (min-width: 68.75em) {
    /* o cartão da pergunta de um lado; do outro, os dias que a data escolhida desenha */
    .quando { max-width: 1240px; grid-template-columns: minmax(0, 640px) minmax(0, 1fr); gap: 18px clamp(40px, 5vw, 80px); }
    .quando > :global(*) { grid-column: 1; }
    .previa { grid-area: 1 / 2; align-self: center; gap: 16px; padding: 0; }
    /* sem data, os dias ainda vazios e o cartão da prova em contorno, no lugar em que vão aparecer */
    .vazia p { font-size: 1rem; }
    .trilho { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 16px; margin-bottom: 8px; }
    .trilho span { border-bottom: 1.5px solid var(--linha-forte); }
    .trilho i { width: 5.125rem; height: 6.75rem; margin-bottom: -2px; border: 2px solid var(--campo); border-radius: 12px; }
    .quando .v-grande, .acoes .v-grande { justify-self: start; width: auto; min-width: 280px; padding-inline: 30px; }
    .quando .v-quieto, .acoes .v-quieto { justify-self: start; width: auto; }
    .cartao { min-height: 340px; padding: 40px 84px 40px 44px; }
    .cartao::after { clip-path: polygon(calc(100% - 52px) 0, 100% 0, 100% 100%, calc(100% - 28px) 100%); }
    .cartao label { font-size: 3.125rem; }
    .prova { grid-template-columns: minmax(0, 1fr) clamp(300px, 25vw, 460px); gap: 0 clamp(40px, 5vw, 110px); align-items: start; }
    .esq { gap: 34px; }
    /* a data fica ao lado do número; com a letra do aparelho grande, desce para baixo dele */
    header { display: flex; flex-wrap: wrap; align-items: end; gap: 8px 26px; }
    .qual { flex: 1 1 12.5rem; min-width: 0; }
    header h2 { flex: none; max-width: 100%; font-size: clamp(4.5rem, 6.4vw, 7.75rem); }
    header p { margin: 0; }
    .elos { margin-bottom: 6px; }
    .dir { padding-top: 6px; }
    .assuntos { grid-column: 1 / -1; margin-top: 52px; }
    .assuntos li { min-height: 46px; padding-inline: 10px; }
    .colunas { padding-inline: 10px; }
  }
</style>
