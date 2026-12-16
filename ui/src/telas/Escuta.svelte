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
  import Dica from "../lib/Dica.svelte";
  import { onMount, untrack } from "svelte";
  import { sons } from "../lib/cartao";
  import { nucleo, urlMidia } from "../lib/nucleo";
  import { calar, falar, parteDaResposta, textoFalado } from "../lib/voz";
  import { frequencia, palavras } from "../lib/idioma/pacote";

  let { onsair, modoInicial }: { onsair: () => void; modoInicial?: "vencidos" | "hoje" } = $props();

  interface Item { id: number; frente: string; verso: string }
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

  async function carregar() {
    carregando = true;
    terminou = false;
    i = 0;
    itens = (await nucleo.filaEscuta(modo, 80).catch(() => ({ cartoes: [] as Item[] }))).cartoes;
    carregando = false;
  }
  // cartões invertidos têm o português na frente: o idioma de cada lado sai das palavras
  let freqEn = new Map<string, number>();
  function idioma(html: string): string {
    const ws = palavras(textoFalado(html)).filter((w) => w.length > 2);
    if (!ws.length || !freqEn.size) return "en-US";
    const ingles = ws.filter((w) => (freqEn.get(w) ?? Infinity) <= 8000).length / ws.length;
    return /[ãõçáéíóúâêô]/i.test(textoFalado(html)) || ingles < 0.5 ? "pt-BR" : "en-US";
  }
  onMount(() => {
    frequencia().then((f) => (freqEn = f)).catch(() => {});
    carregar();
    return () => parar();
  });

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
  async function lado(html: string, lang: string, g: number) {
    const arquivos = sons(html);
    if (arquivos.length) { for (const a of arquivos) await tocarArquivo(a, g); return; }
    const t = textoFalado(html);
    if (t && g === geracao) await falar([{ texto: t, lang }], pref.velocidade);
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
  /** Os dois lados na ordem de tocar: no modo português → inglês, primeiro o lado em português. */
  function ordemDosLados(it: Item): [string, string] {
    const frente = it.frente, verso = parteDaResposta(it.verso);
    if (pref.ordem === "pt-en" && idioma(frente) !== "pt-BR" && idioma(verso) === "pt-BR") return [verso, frente];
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
        await lado(primeiro, idioma(primeiro), g);
        if (r + 1 < pref.repetir) await esperar(700, g);
      }
      if (g !== geracao) break;
      fase = "pausa";
      const palavras = textoFalado(primeiro).split(/\s+/).length;
      await esperar((pref.pausaBase + palavras * 0.25) * 1000 / pref.velocidade, g);
      if (g !== geracao) break;
      if (pref.resposta === "ler") {
        fase = "resposta";
        await lado(segundo, idioma(segundo), g);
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
    navigator.mediaSession.metadata = new MediaMetadata({ title: textoFalado(it.frente).slice(0, 90), artist: "Ritfer · escuta", album: `${i + 1} de ${seq.length}` });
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
  const ladosAtuais = $derived(atual ? ordemDosLados(atual) : ["", ""]);
</script>

<div class="pagina escuta">
  <button class="voltar-pagina" onclick={sair}>‹ Hoje</button>
  <header class="pagina-cabeca">
    <div>
      <h1 tabindex="-1" class="com-dica">Ouvir as revisões <Dica rotulo="Como funciona a escuta" texto="O app lê a frase, faz uma pausa para você lembrar e repetir em voz baixa, e lê a resposta. Ouvir não conta como revisão e não muda quando os cartões voltam." /></h1>
      <p class="sub">Não conta como revisão.</p>
    </div>

  <div class="modo" role="radiogroup" aria-label="O que ouvir">
    <button role="radio" aria-checked={modo === "vencidos"} class:marcado={modo === "vencidos"} onclick={() => { parar(); modo = "vencidos"; carregar(); }}>Revisões de hoje</button>
    <button role="radio" aria-checked={modo === "hoje"} class:marcado={modo === "hoje"} onclick={() => { parar(); modo = "hoje"; carregar(); }}>Revisados hoje</button>
    <button role="radio" aria-checked={modo === "revisados"} class:marcado={modo === "revisados"} onclick={() => { parar(); modo = "revisados"; carregar(); }}>Cartões já estudados</button>
  </div>
  </header>

  {#if carregando}
    <p class="nota">Preparando a fila…</p>
  {:else if !itens.length}
    <p class="nota">{modo === "vencidos" ? "Nenhuma revisão vence hoje. Experimente ouvir cartões já estudados." : modo === "hoje" ? "Você ainda não respondeu nenhum cartão hoje." : "Ainda não há cartões estudados para ouvir."}</p>
  {:else}
    <div class="com-painel">
    <section class="palco" aria-live="polite">
      <p class="contador">{Math.min(i + 1, seq.length)} de {seq.length} na fila{esquecidos.length ? `; ${esquecidos.length} ${esquecidos.length > 1 ? "marcados" : "marcado"} para revisar depois` : ""}</p>
      {#if terminou}
        <p class="frase">Fim da fila.</p>
        {#if esquecidos.length}<p class="nota">Os {esquecidos.length} cartões que você esqueceu ganharam a bandeira vermelha. Eles aparecem no estudo normal.</p>{/if}
      {:else if atual}
        <p class="frase" lang={idioma(ladosAtuais[0]).slice(0, 2)}>{textoFalado(ladosAtuais[0])}</p>
        <p class="fase">{fase === "frase" ? "Ouça" : fase === "pausa" ? (pref.ordem === "pt-en" ? "Diga em inglês" : "Lembre e repita") : fase === "resposta" ? textoFalado(ladosAtuais[1]) : ""}</p>
      {/if}
      <div class="controles">
        <button onclick={() => pular(-1)} aria-label="Cartão anterior" disabled={i === 0}>‹</button>
        {#if tocando}
          <button class="principal" onclick={parar}>Pausar</button>
        {:else}
          <button class="principal" onclick={() => { if (terminou) { i = 0; terminou = false; } tocar(); }}>{terminou ? "Ouvir de novo" : i ? "Continuar" : "Começar"}</button>
        {/if}
        <button onclick={() => pular(1)} aria-label="Próximo cartão" disabled={i >= seq.length - 1}>›</button>
      </div>
      <span class="com-dica">
        <button class="esqueci" onclick={esqueci} disabled={!atual || esquecidos.includes(atual.id)}>
          {atual && esquecidos.includes(atual.id) ? "Marcado para revisar depois" : "Marcar para revisar depois"}
        </button>
        <Dica rotulo="O que a marca faz" texto="Põe a bandeira vermelha no cartão (troca a bandeira que ele tiver), para você achá-lo depois: em Baralhos, Marcados para revisar. Não conta como resposta e não muda a data da próxima revisão." />
      </span>
      <p class="nota com-dica">Dá para usar pelo fone. <Dica rotulo="Botões do fone" texto="No fone: avançar pula, voltar repete, voltar duas vezes seguidas marca para rever." /></p>
    </section>

    <aside class="painel">
    <section class="bloco ajustes" aria-labelledby="t-aj-escuta">
      <h2 id="t-aj-escuta">Como tocar</h2>
      <label>Velocidade <strong>{pref.velocidade.toFixed(2).replace(".", ",")}×</strong>
        <input type="range" min="0.7" max="1.4" step="0.05" bind:value={pref.velocidade} /></label>
      <label>Pausa para lembrar <strong>{pref.pausaBase.toFixed(1).replace(".", ",")} s</strong> + um pouco por palavra
        <input type="range" min="1" max="8" step="0.5" bind:value={pref.pausaBase} /></label>
      <label>Repetir a frase
        <select bind:value={pref.repetir}><option value={1}>1 vez</option><option value={2}>2 vezes</option><option value={3}>3 vezes</option></select></label>
      <label>Ordem
        <select bind:value={pref.ordem} onchange={() => { parar(); i = 0; }}><option value="frente">Frente, pausa, verso</option><option value="pt-en">Português, pausa, inglês</option></select></label>
      <label class="marcar"><input type="checkbox" bind:checked={pref.graduado} onchange={() => { parar(); i = 0; }} /> Repetir cada cartão mais duas vezes, com intervalo crescente</label>
      <label>Resposta
        <select bind:value={pref.resposta}><option value="ler">Ler depois da pausa</option><option value="nao">Não ler (só a frase)</option></select></label>
      <p class="nota com-dica">Sem áudio gravado, usa a voz do sistema. <Dica rotulo="Tela bloqueada" texto="No iPhone, a voz do sistema para quando a tela bloqueia; o áudio gravado (Ajustes, Voz do Google) continua tocando." /></p>
    </section>
    </aside>
    </div>
  {/if}
</div>

<style>
  .nota { color: var(--grafite); margin: 0; }
  .nota { font-size: var(--t-1); }
  button { font: inherit; cursor: pointer; }
  .modo button, .controles button, .esqueci {
    border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta); padding: 8px 14px; border-radius: var(--r-controle);
  }
  button:disabled { opacity: 0.45; cursor: default; }
  .modo { display: flex; gap: 4px; flex-wrap: wrap; }
  .modo button.marcado { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); }
  .palco { border: 1px solid var(--linha); background: var(--superficie); border-radius: var(--r-palco); padding: var(--e7) var(--e5); min-height: 360px; align-content: center; text-align: center; display: grid; gap: var(--e3); justify-items: center; }
  .contador { color: var(--grafite); font-size: var(--t-1); margin: 0; font-variant-numeric: tabular-nums; }
  .frase { font-size: var(--t4); max-width: 30ch; margin: 0; line-height: 1.25; }
  .fase { color: var(--grafite); min-height: 1.5em; margin: 0; }
  .controles { display: flex; gap: var(--e2); align-items: center; }
  .controles button { min-width: 48px; min-height: 48px; font-size: 1.2rem; }
  .controles .principal { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); font-weight: 650; padding: 0 28px; font-size: 1rem; box-shadow: 0 3px 0 var(--marca-sombra); }
  .esqueci { border-color: var(--nota-1); }
  .ajustes { gap: var(--e3); }
  .ajustes label { display: grid; gap: 2px; color: var(--grafite); font-size: var(--t-1); }
  .ajustes .marcar { display: flex; gap: 6px; align-items: flex-start; }
  .ajustes select { font: inherit; color: var(--tinta); background: var(--superficie); border: 1px solid var(--linha); border-radius: var(--r-controle); padding: 6px 8px; justify-self: start; }
</style>
