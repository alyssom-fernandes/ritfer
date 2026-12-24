<!--
  Ritfer: escuta mãos-livres. Toca as revisões do dia como um podcast: a frase (o áudio
  gravado do cartão ou, sem áudio, a voz do sistema), uma pausa para repetir em voz baixa
  e a resposta. NÃO conta como revisão e não mexe no agendamento. "Esqueci" (botão ou
  voltar faixa duas vezes no fone) põe a bandeira vermelha no cartão, para ele ser visto
  com atenção no estudo. Os botões do fone e da tela bloqueada passam pela Media Session.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Mesa from "../lib/pratica/Mesa.svelte";
  import Icone from "../lib/Icone.svelte";
  import { imersao } from "../lib/imersao.svelte";
  import Dica from "../lib/Dica.svelte";
  import { onMount, untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { sons } from "../lib/cartao";
  import { nucleo, urlMidia } from "../lib/nucleo";
  import { calar, falar, ondeInstalarVoz, parteDaResposta, textoFalado } from "../lib/voz";
  import { trechos } from "../lib/trechos";
  import { quantoHoje } from "../lib/hoje";
  import { linguaDe, type DeQue } from "../lib/lingua/baralhos";
  import { emQualLado } from "../lib/lingua/adivinhar";
  import { ehLingua, LINGUAS, type IdLingua } from "../lib/lingua/linguas";

  let { onsair, modoInicial }: { onsair: () => void; modoInicial?: "vencidos" | "hoje" } = $props();

  interface Item { id: number; frente: string; verso: string; baralho?: number }
  let itens = $state<Item[]>([]);
  let carregando = $state(true);
  let modo = $state<"vencidos" | "hoje" | "revisados">(untrack(() => modoInicial) ?? "vencidos");
  let i = $state(0);
  let tocando = $state(false);
  let fase = $state<"frase" | "pausa" | "resposta" | "">("");
  let esquecidos = $state<number[]>([]);
  let terminou = $state(false);

  const PREF = "ritfer:escuta";
  const pref = $state(lerPref());
  function lerPref() {
    const p = { velocidade: 1, pausaBase: 2.5, repetir: 1, resposta: "ler" as "ler" | "nao", ordem: "frente" as "frente" | "pt-en", graduado: false };
    try { return { ...p, ...JSON.parse(localStorage.getItem(PREF) ?? "{}") }; } catch { return p; }
  }
  $effect(() => localStorage.setItem(PREF, JSON.stringify($state.snapshot(pref))));

  /** os novos do dia, que o Hoje conta e a escuta não: a tela diz por que o número é menor */
  let novosFora = $state(0);
  async function carregar() {
    carregando = true;
    terminou = false;
    i = 0;
    // "De hoje" é a mesma conta do Hoje (lib/conta.ts), sem os novos, que ainda não foram vistos
    novosFora = 0;
    const limite = modo !== "vencidos" ? 80 : await quantoHoje().then(({ conta }) => { novosFora = conta.novos; return Math.max(1, conta.total - conta.novos); }).catch(() => 80);
    const vieram = (await nucleo.filaEscuta(modo, limite).catch(() => ({ cartoes: [] as Item[] }))).cartoes;
    donos = await linguaDe(vieram.flatMap((x) => (x.baralho === undefined ? [] : [x.baralho]))).catch(() => new Map());
    itens = vieram;
    carregando = false;
  }
  /** de quem é o baralho de cada cartão; "outra" e nulo leem tudo em português */
  let donos = $state.raw(new Map<number, DeQue | null>());
  const linguaDoItem = (it: Item): IdLingua | null => { const d = it.baralho === undefined ? null : donos.get(it.baralho); return ehLingua(d) ? d : null; };
  /** cartões invertidos têm o português na frente: o idioma de cada lado sai das palavras dele */
  const estudada = (l: IdLingua | null, texto: string) => !!l && emQualLado(texto, l) === l;
  const nomeDaVez = $derived.by(() => { const l = itens[seq[i]] ? linguaDoItem(itens[seq[i]]) : null; return l ? LINGUAS[l].nome : ""; });
  const marcaDe = (html: string) => { const l = itens[seq[i]] ? linguaDoItem(itens[seq[i]]) : null; return estudada(l, textoFalado(html)) ? l! : "pt-BR"; };
  /** no computador os ajustes e a fila ficam ao lado, à vista */
  const LARGA = new MediaQuery("(min-width: 68.75em)");
  let lista = $state<HTMLOListElement>();
  $effect(() => {
    const b = lista?.children[i] as HTMLElement | undefined;
    // só a lista anda: scrollIntoView moveria a página junto
    if (lista && b && (b.offsetTop < lista.scrollTop || b.offsetTop + b.offsetHeight > lista.scrollTop + lista.clientHeight)) lista.scrollTop = b.offsetTop - lista.clientHeight / 3;
  });
  function tecla(e: KeyboardEvent) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !itens.length || document.querySelector("dialog[open]")) return;
    const alvo = e.target as HTMLElement;
    if (alvo.closest?.("input, textarea, select, summary, [role=radio], [role=switch]") || (e.key === " " && alvo.closest?.("button, a"))) return;
    if (e.key === " ") { if (tocando) parar(); else comecar(); }
    else if (e.key === "ArrowLeft") { if (i > 0) pular(-1); }
    else if (e.key === "ArrowRight") { if (i < seq.length - 1) pular(1); }
    else if (e.key.toLowerCase() === "m") { if (!terminou) esqueci(); }
    else return;
    e.preventDefault();
  }
  function comecar() {
    if (terminou) { i = 0; terminou = false; }
    void tocar();
  }
  onMount(() => imersao.entrar());
  onMount(() => {
    carregar();
    return () => parar();
  });

  /** idiomas sem voz neste aparelho: sem o aviso, a tela andava calada */
  let semVoz = $state<string[]>([]);
  let audio: HTMLAudioElement | null = null;
  let geracao = 0;
  const esperar = (ms: number, g: number) => new Promise<void>((ok) => {
    const t = setTimeout(ok, ms);
    const v = setInterval(() => { if (g !== geracao) { clearTimeout(t); clearInterval(v); ok(); } }, 100);
    setTimeout(() => clearInterval(v), ms + 50);
  });
  function tocarArquivo(nome: string, g: number): Promise<void> {
    return new Promise((ok) => {
      if (g !== geracao) return ok();
      audio ??= new Audio();
      audio.src = urlMidia(nome);
      audio.playbackRate = pref.velocidade;
      audio.onended = () => ok();
      audio.onerror = () => ok();
      audio.play().catch(() => ok());
    });
  }
  /** Fala um lado: os arquivos de áudio do cartão; sem eles, o texto com a voz do sistema. */
  async function lado(html: string, g: number, l: IdLingua | null) {
    const arquivos = sons(html);
    if (arquivos.length) { for (const a of arquivos) await tocarArquivo(a, g); return; }
    for (const t of trechos(html, textoFalado, (x) => estudada(l, x), l ? LINGUAS[l].vozes[0] : "pt-BR")) {
      if (g !== geracao) return;
      const faltam = await falar([t], pref.velocidade);
      if (faltam.length && g === geracao) semVoz = [...new Set([...semVoz, ...faltam])];
    }
  }

  /** Recall graduado: cada cartão volta duas vezes, depois de 2 e de 6 outros, com o
   *  intervalo crescendo (o lembrar com espaço dentro da própria sessão). */
  function graduar(n: number): number[] {
    const fila: (number | null)[] = [];
    const por = (pos: number, k: number) => { while (fila[pos] != null) pos++; fila[pos] = k; };
    let pos = 0;
    for (let k = 0; k < n; k++) {
      while (fila[pos] != null) pos++;
      fila[pos] = k;
      por(pos + 3, k);
      por(pos + 9, k);
      pos++;
    }
    return fila.filter((x): x is number => x != null);
  }
  const seq = $derived(pref.graduado ? graduar(itens.length) : itens.map((_, k) => k));
  /** Os dois lados na ordem de tocar: no modo português primeiro, primeiro o lado em português. */
  function ordemDosLados(it: Item): [string, string] {
    const frente = it.frente, verso = parteDaResposta(it.verso), l = linguaDoItem(it);
    if (pref.ordem === "pt-en" && estudada(l, textoFalado(frente)) && !estudada(l, textoFalado(verso))) return [verso, frente];
    return [frente, verso];
  }
  async function tocar() {
    if (!itens.length) return;
    tocando = true;
    const g = ++geracao;
    while (i < seq.length && g === geracao) {
      const it = itens[seq[i]];
      const [primeiro, segundo] = ordemDosLados(it);
      anunciar(it);
      fase = "frase";
      for (let r = 0; r < pref.repetir && g === geracao; r++) {
        await lado(primeiro, g, linguaDoItem(it));
        if (r + 1 < pref.repetir) await esperar(700, g);
      }
      if (g !== geracao) break;
      fase = "pausa";
      const palavras = textoFalado(primeiro).split(/\s+/).length;
      await esperar((pref.pausaBase + palavras * 0.25) * 1000 / pref.velocidade, g);
      if (g !== geracao) break;
      if (pref.resposta === "ler") {
        fase = "resposta";
        await lado(segundo, g, linguaDoItem(it));
        await esperar(900, g);
      }
      if (g === geracao) i++;
    }
    if (g === geracao) { tocando = false; fase = ""; if (i >= seq.length) await fim(); }
  }
  function parar() {
    geracao++;
    tocando = false;
    fase = "";
    audio?.pause();
    calar();
  }
  function pular(n: number) {
    parar();
    terminou = false;
    i = Math.max(0, Math.min(seq.length - 1, i + n));
    tocar();
  }
  function esqueci() {
    const id = atual?.id;
    if (id && !esquecidos.includes(id)) esquecidos = [...esquecidos, id];
  }
  async function fim() {
    terminou = true;
    if (esquecidos.length) await nucleo.bandeira(esquecidos, 1).catch(() => {});
  }
  async function sair() {
    parar();
    if (!terminou && esquecidos.length) await nucleo.bandeira(esquecidos, 1).catch(() => {});
    onsair();
  }

  // botões do fone e da tela bloqueada
  let ultimoVoltar = 0;
  function anunciar(it: Item) {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: textoFalado(it.frente).slice(0, 90), artist: "Ritfer · escuta", album: `${posicao} de ${itens.length}` });
    navigator.mediaSession.setActionHandler("play", () => tocar());
    navigator.mediaSession.setActionHandler("pause", () => parar());
    navigator.mediaSession.setActionHandler("nexttrack", () => pular(1));
    navigator.mediaSession.setActionHandler("previoustrack", () => {
      // voltar duas vezes seguidas (em 1,5 s) = "esqueci"; uma vez = repetir
      const agora = Date.now();
      if (agora - ultimoVoltar < 1500) esqueci(); else pular(0);
      ultimoVoltar = agora;
    });
  }
  const atual = $derived(itens[seq[i]]);
  // conta cartões, não vezes: na lembrança espaçada cada um toca três vezes, e 3 cartões viravam "1 de 9"
  const posicao = $derived((seq[Math.min(i, seq.length - 1)] ?? 0) + 1);
  const ladosAtuais = $derived(atual ? ordemDosLados(atual) : ["", ""]);
</script>

{#snippet ajustes()}
  <div class="ajustes">
    <label class="v-faixa-valor" for="esc-vel"><span>Velocidade</span><output>{pref.velocidade.toFixed(2).replace(".", ",")}×</output></label>
    <input id="esc-vel" class="v-faixa" type="range" min="0.7" max="1.4" step="0.05" bind:value={pref.velocidade} style:--p="{((pref.velocidade - 0.7) / 0.7) * 100}%" />
    <label class="v-faixa-valor" for="esc-pausa"><span>Pausa para lembrar</span><output>{pref.pausaBase.toFixed(1).replace(".", ",")} s</output></label>
    <input id="esc-pausa" class="v-faixa" type="range" min="1" max="8" step="0.5" bind:value={pref.pausaBase} style:--p="{((pref.pausaBase - 1) / 7) * 100}%" />
    <p class="v-rotulo">Ordem</p>
    <div class="v-seg" role="radiogroup" aria-label="Ordem"><button role="radio" aria-checked={pref.ordem === "frente"} onclick={() => { pref.ordem = "frente"; parar(); i = 0; }}>Frente e verso</button><button role="radio" aria-checked={pref.ordem === "pt-en"} onclick={() => { pref.ordem = "pt-en"; parar(); i = 0; }}>Português primeiro</button></div>
    <p class="v-rotulo">Repetir a frase</p>
    <div class="v-seg" role="radiogroup" aria-label="Repetir a frase">{#each [1, 2, 3] as n (n)}<button role="radio" aria-checked={pref.repetir === n} onclick={() => (pref.repetir = n)}>{n} {n === 1 ? "vez" : "vezes"}</button>{/each}</div>
    <button class="v-op" role="switch" aria-checked={pref.resposta === "ler"} onclick={() => (pref.resposta = pref.resposta === "ler" ? "nao" : "ler")}><span>Ler a resposta<em>Depois da pausa</em></span><i class="v-chave"></i></button>
    <button class="v-op" role="switch" aria-checked={pref.graduado} onclick={() => { pref.graduado = !pref.graduado; parar(); i = 0; }}><span>Voltar cada cartão mais duas vezes<em>Com o intervalo crescendo dentro da fila</em></span><i class="v-chave"></i></button>
  </div>
{/snippet}

{#snippet comoTocar()}
  <div class="v-secoes">
    <details>
      <summary><span>Como tocar<em>{pref.velocidade.toFixed(2).replace(".", ",")}×, pausa de {pref.pausaBase.toFixed(1).replace(".", ",")} s, {pref.ordem === "frente" ? "frente e verso" : "português primeiro"}</em></span></summary>
      {@render ajustes()}
    </details>
  </div>
{/snippet}

<svelte:window onkeydown={tecla} />

<div class="v-ex escuta">
  <header class="cab">
    <button class="v-voltar" onclick={sair}><Icone nome="voltar" tamanho={20} />Hoje</button>
    <h1 tabindex="-1">Ouvir <Dica rotulo="Como funciona a escuta" texto="O app lê a frase, faz uma pausa para você lembrar e repetir em voz baixa, e lê a resposta. Ouvir não conta como revisão e não muda quando os cartões voltam. No fone: avançar pula, voltar repete, voltar duas vezes seguidas marca para rever." /></h1>
    <span class="n">{itens.length && !terminou ? `${posicao} de ${itens.length}` : ""}</span>
  </header>

  <div class="corpo">
    <div class="v-seg" role="radiogroup" aria-label="O que ouvir">
      <button role="radio" aria-checked={modo === "vencidos"} onclick={() => { parar(); modo = "vencidos"; carregar(); }}>De hoje</button>
      <button role="radio" aria-checked={modo === "hoje"} onclick={() => { parar(); modo = "hoje"; carregar(); }}>Já revi hoje</button>
      <button role="radio" aria-checked={modo === "revisados"} onclick={() => { parar(); modo = "revisados"; carregar(); }}>Estudados</button>
    </div>

    {#if carregando}
      <p class="v-apoio" aria-busy="true">Preparando a fila…</p>
    {:else if !itens.length}
      <div class="v-vazio"><i></i>
        <h2 class="v-pergunta">{modo === "vencidos" ? "Nada vence hoje" : modo === "hoje" ? "Nenhuma resposta hoje" : "Nenhum cartão estudado"}</h2>
        <p class="v-explica">{modo === "vencidos" ? "Experimente ouvir os cartões que você já estudou." : modo === "hoje" ? "Depois de estudar, os cartões do dia aparecem aqui para ouvir." : "Os cartões entram aqui depois da primeira resposta."}</p>
        {#if modo !== "revisados"}<button class="v-contorno" onclick={() => { modo = "revisados"; carregar(); }}>Ouvir os estudados</button>{/if}
      </div>
    {:else}
      {#if novosFora && modo === "vencidos" && !tocando && !i}<p class="v-apoio">{novosFora === 1 ? "O cartão novo entra" : `Os ${novosFora} novos entram`} depois da primeira resposta.</p>{/if}
      {#if semVoz.length}<p class="v-apoio" role="alert">Este aparelho não tem voz para {semVoz.join(", ")}. {ondeInstalarVoz()}</p>{/if}
      <!-- a frase é a frente; na resposta o verso desliza por cima, no tempo da voz -->
      <Mesa outro={fase === "resposta" && !terminou} tempo={fase === "pausa" ? 0 : 1}>
        {#snippet frente()}
          {#if terminou}
            <p class="v-frase">Fim da fila</p>
            <p class="v-traducao">{esquecidos.length ? `${esquecidos.length} ${esquecidos.length === 1 ? "cartão ganhou" : "cartões ganharam"} a bandeira vermelha, para você rever em Matérias.` : "Nenhum cartão marcado para rever."}</p>
          {:else}
            <p class="v-rot">{fase === "pausa" ? (pref.ordem === "pt-en" ? `Diga ${nomeDaVez ? `em ${nomeDaVez}` : "a resposta"}` : "Lembre e repita") : fase === "frase" ? "Ouça" : "Frase"}</p>
            <p class="v-frase" aria-live="polite" lang={marcaDe(ladosAtuais[0])}>{textoFalado(ladosAtuais[0])}</p>
          {/if}
        {/snippet}
        {#snippet verso()}
          <p class="v-traducao">{textoFalado(ladosAtuais[0])}</p>
          <p class="v-frase" lang={marcaDe(ladosAtuais[1])}>{textoFalado(ladosAtuais[1])}</p>
        {/snippet}
        {#snippet pe()}
          <div class="controles">
            <button class="lado" data-rapido onclick={() => pular(-1)} aria-label="Cartão anterior" disabled={i === 0}><Icone nome="voltar" tamanho={28} /></button>
            {#if tocando}<button class="v-grava" onclick={parar} aria-label="Pausar"><Icone nome="pausar" tamanho={36} /></button>
            {:else}<button class="v-grava" onclick={comecar} aria-label={terminou ? "Ouvir de novo" : i ? "Continuar" : "Começar"}><Icone nome={terminou ? "desfazer" : "tocar"} tamanho={36} /></button>{/if}
            <button class="lado" data-rapido onclick={() => pular(1)} aria-label="Próximo cartão" disabled={i >= seq.length - 1}><Icone nome="seta" tamanho={28} /></button>
          </div>
          <button class="v-quieto" onclick={esqueci} disabled={!atual || terminou || esquecidos.includes(atual.id)}>{atual && esquecidos.includes(atual.id) ? "Marcado para rever" : "Marcar para rever depois"} <kbd>M</kbd></button>
        {/snippet}
        {#snippet depois()}
          {#if !LARGA.current}{@render comoTocar()}{/if}
          <p class="v-credito">Ouvir não conta como revisão.{#if !LARGA.current}{" "}No iPhone, a voz do sistema para quando a tela bloqueia; o áudio gravado continua.{/if}</p>
        {/snippet}
      </Mesa>
    {/if}
  </div>
  {#if LARGA.current && !carregando && itens.length}
    <aside class="ao-lado">
      <section class="na-fila" aria-labelledby="esc-fila"><h2 id="esc-fila">Na fila</h2>
        <ol bind:this={lista}>{#each seq as k, n (n)}<li><button aria-current={n === i && !terminou ? "true" : undefined} class:foi={n < i || terminou} onclick={() => pular(n - i)}>{textoFalado(ordemDosLados(itens[k])[0])}</button></li>{/each}</ol>
      </section>
      {@render comoTocar()}
    </aside>
  {/if}
</div>

<style>
  .escuta { max-width: 560px; min-height: 100dvh; margin: 0 auto; padding: env(safe-area-inset-top) 0 calc(20px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; }
  .cab { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 8px 22px 0 16px; }
  .cab .v-voltar { margin: 0; justify-self: start; }
  .cab h1 { margin: 0; display: flex; align-items: center; gap: 2px; font-size: 0.9375rem; font-weight: 640; font-stretch: 100%; }
  .n { justify-self: end; font-size: 0.875rem; color: var(--grafite); }
  .corpo { flex: 1; padding: 12px 22px 0; display: flex; flex-direction: column; gap: 14px; }
  .corpo :global(> .mesa) { flex: 1; min-height: 0; }
  .corpo :global(> .mesa > .cartao) { min-height: max(300px, calc(100dvh - 440px)); }
  .controles { display: flex; align-items: center; justify-content: center; gap: 34px; }
  .lado { width: 56px; height: 56px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: var(--tinta); cursor: pointer; }
  .lado:disabled { color: var(--linha-forte); cursor: default; }
  .v-secoes { border-top: 1px solid var(--linha); }
  .ajustes { padding-bottom: 16px; }
  .ajustes .v-seg { margin: 0 0 18px; }
  .ajustes .v-rotulo { margin-top: 14px; }
  .corpo .v-quieto kbd { display: none; }
  /* 70/30: o cartão, e ao lado como tocar e o que vem na fila */
  @media (min-width: 68.75em) {
    .escuta { max-width: min(90rem, 100% - 96px); height: 100dvh; display: grid; grid-template: auto minmax(0, 1fr) / minmax(0, 1fr) clamp(320px, 28vw, 420px); column-gap: clamp(40px, 5vw, 88px); padding-top: 16px; }
    .cab { grid-column: 1 / -1; padding: 8px 0 0; }
    .corpo { width: 100%; max-width: clamp(720px, 37.5vw, 1040px); justify-self: center; padding: 20px 0 0; min-height: 0; overflow-y: auto; }
    .corpo :global(> .mesa > .cartao) { min-height: min(360px, 46dvh); }
    .ao-lado { min-height: 0; margin-left: -10px; padding: 20px 0 0 10px; display: grid; grid-template: minmax(12rem, 1fr) auto / minmax(0, 1fr); gap: 16px; overflow-y: auto; }
    .ao-lado h2 { margin: 0 0 12px; font-size: 1.0625rem; font-weight: 700; }
    .na-fila { min-height: 0; display: flex; flex-direction: column; }
    .na-fila ol { flex: 1; min-height: 0; margin: 0 0 0 -10px; padding: 0 6px 0 0; overflow: hidden auto; list-style: none; position: relative; }
    .na-fila button { width: 100%; min-height: 44px; padding: 8px 10px; border: 0; border-radius: 10px; background: none; color: var(--tinta); font: inherit; text-align: left; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .na-fila button:hover { background: var(--ritmo-suave); }
    .na-fila button.foi { color: var(--grafite); }
    .na-fila button[aria-current] { background: var(--superficie-2); font-weight: 680; }
    .corpo .v-quieto kbd { display: inline-block; }
  }
</style>
