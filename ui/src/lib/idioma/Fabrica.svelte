<!--
  Ritfer: a fábrica de cartões. Para cada palavra separada no leitor: frases do Tatoeba
  da mais compreensível para a mais difícil (5 por vez, "Outras 5"), a escolha, a prévia
  do cartão no nível 1 ou 2 (editável) e a criação no baralho, com áudio do Google se a
  chave estiver configurada.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Dica from "../Dica.svelte";
  import { onMount } from "svelte";
  import { nucleo, type Baralho } from "../nucleo";
  import { lerChave, lerPref, nomeDoArquivo, sintetizar } from "../vozGoogle";
  import { recalcular, lema, type Conhecimento } from "./conhecidas";
  import {
    adivinharSignificado, camposIdioma, CHAVE_NOTA_IDIOMA, usarNotaIdioma, candidatas, comNegrito, definicaoMaisSimples, sentidoPelaTraducao, etiquetasDe, frenteAudioHtml, frenteHtml, tokensPt, verbete, versoAudioHtml, versoHtml,
    type Candidata, type Rascunho,
  } from "./fabrica";
  import { frequencia, type Verbete } from "./pacote";
  import { frasesIa, lerChaveIa } from "./ia";

  let { alvos, conhecimento, onfim, onvoltar, etiquetasExtras = [] }: {
    alvos: string[]; conhecimento: Conhecimento; onfim: (k: Conhecimento) => void; onvoltar: () => void;
    /** etiquetas a mais em cada cartão (por exemplo o tema do texto de onde as palavras vieram) */
    etiquetasExtras?: string[];
  } = $props();

  let i = $state(0);
  let lista = $state<Candidata[]>([]);
  let pagina = $state(0);
  let v = $state<Verbete | null>(null);
  let carregando = $state(true);
  let rascunho = $state<Rascunho | null>(null);
  let baralhos = $state<string[]>([]);
  let baralho = $state(localStorage.getItem("ritfer:fabrica-baralho") ?? "");
  // o cartão de ouvir: nunca, sempre, ou sorteado por palavra (o experimento de Relatórios, Prática de inglês)
  type ModoOuvir = "nao" | "sim" | "sorteio";
  let audioPrimeiro = $state<ModoOuvir>((() => { const v = localStorage.getItem("ritfer:fabrica-audio-primeiro"); return v === "1" || v === "sim" ? "sim" : v === "sorteio" ? "sorteio" : "nao"; })());
  $effect(() => localStorage.setItem("ritfer:fabrica-audio-primeiro", audioPrimeiro));
  // a nota de idioma (4 cartões liberados aos poucos) é o padrão das notas novas; dá para voltar ao Básico
  let notaIdioma = $state(usarNotaIdioma());
  $effect(() => localStorage.setItem(CHAVE_NOTA_IDIOMA, notaIdioma ? "1" : "0"));
  let nivelPadrao = $state<1 | 2>(localStorage.getItem("ritfer:fabrica-nivel") === "2" ? 2 : 1);
  const temChave = !!lerChave();
  let comAudio = $state(temChave);
  let criados = $state(0);
  let ocupado = $state(false);
  let aviso = $state("");
  let freq = new Map<string, number>();
  const temIa = !!lerChaveIa();
  let gerando = $state(false);
  async function gerarIa() {
    gerando = true;
    aviso = "";
    try {
      const novas = await frasesIa(alvo, conhecimento);
      if (!novas.length) aviso = "A IA não trouxe frases que passassem na conferência (palavra presente, tamanho, no máximo 2 palavras novas). Tente de novo.";
      lista = [...novas, ...lista];
      pagina = 0;
    } catch (e) {
      aviso = (e as Error).message;
    } finally {
      gerando = false;
    }
  }

  const alvo = $derived(alvos[i]);
  const mostradas = $derived(lista.slice(pagina * 5, pagina * 5 + 5));

  function nomes(b: Baralho[], pai = ""): string[] {
    return b.flatMap((x) => (x.filtrado ? [] : [x.nome, ...nomes(x.filhos)]));
  }
  onMount(async () => {
    freq = await frequencia();
    const r = await nucleo.baralhos().catch(() => null);
    baralhos = r ? nomes(r.baralhos).filter((n) => n !== "Default" && n !== "Padrão") : [];
    if (!baralho) baralho = baralhos.find((n) => /i\+1/i.test(n)) ?? baralhos[0] ?? "Ritfer::Fábrica";
    await carregar();
  });

  async function carregar() {
    carregando = true;
    rascunho = null;
    pagina = 0;
    [lista, v] = await Promise.all([candidatas(alvo, conhecimento), verbete(alvo)]);
    carregando = false;
  }

  function escolher(c: Candidata) {
    const destaque = adivinharSignificado(c.frase.pt, v);
    // a palavra destacada da tradução aponta o sentido ("trem" -> o trem, não a cauda do vestido)
    const pelaTraducao = destaque >= 0 ? sentidoPelaTraducao(v, tokensPt(c.frase.pt)[destaque].t) : null;
    const n = pelaTraducao?.sentido ?? 0;
    const s = v?.sentidos[n];
    rascunho = {
      alvo: lema(alvo), frase: c.frase, forma: c.forma, destaquePt: destaque >= 0 ? [destaque] : [], nivel: nivelPadrao,
      sentido: n, definicao: pelaTraducao?.definicao ?? definicaoMaisSimples(s?.defs ?? [], freq),
      significados: (s?.pt ?? []).slice(0, 3).join(" / "), ipa: v?.ipa ?? "",
    };
  }
  function trocarSentido(n: number) {
    if (!rascunho || !v) return;
    const s = v.sentidos[n];
    rascunho.sentido = n;
    rascunho.definicao = definicaoMaisSimples(s.defs, freq);
    rascunho.significados = s.pt.slice(0, 3).join(" / ");
  }
  function alternarDestaque(idx: number) {
    if (!rascunho) return;
    rascunho.destaquePt = rascunho.destaquePt.includes(idx) ? rascunho.destaquePt.filter((x) => x !== idx) : [...rascunho.destaquePt, idx].sort((a, b) => a - b);
  }

  async function criar() {
    if (!rascunho || !baralho.trim()) return;
    ocupado = true;
    aviso = "";
    try {
      let som: string | undefined;
      if (comAudio && temChave) {
        try {
          const pref = lerPref();
          const nome = await nomeDoArquivo(rascunho.frase.en, pref.voz);
          const dados = await sintetizar(rascunho.frase.en, pref);
          som = await nucleo.midiaAdicionar(nome, dados);
        } catch (e) {
          aviso = `O cartão foi criado sem áudio: ${(e as Error).message}`;
        }
      }
      const sorteado = audioPrimeiro === "sorteio" ? (Math.random() < 0.5 ? "sim" : "nao") : null;
      const comOuvir = audioPrimeiro === "sim" || sorteado === "sim";
      const etiquetas = [...etiquetasDe(rascunho), ...etiquetasExtras, ...(sorteado ? [`exp::ouvir-${sorteado}`] : [])];
      if (notaIdioma) await nucleo.notaIdiomaCriar(baralho.trim(), camposIdioma(rascunho, som), etiquetasDe(rascunho).concat(etiquetasExtras));
      else await nucleo.notaCriar(baralho.trim(), frenteHtml(rascunho, som), versoHtml(rascunho), etiquetas);
      // o cartão de ouvir: a frente é só o áudio (o arquivo gravado ou a voz do sistema), o verso
      // mostra a frase e o significado; treina reconhecer a palavra pelo som (a nota de idioma já tem o dela)
      if (comOuvir && !notaIdioma) {
        await nucleo.notaCriar(baralho.trim(), frenteAudioHtml(rascunho, som), versoAudioHtml(rascunho), [...etiquetas, "ouvir-primeiro"]);
        criados++;
      }
      localStorage.setItem("ritfer:fabrica-baralho", baralho.trim());
      localStorage.setItem("ritfer:fabrica-nivel", String(rascunho.nivel));
      nivelPadrao = rascunho.nivel;
      criados++;
      await proxima();
    } catch (e) {
      aviso = `Não consegui criar o cartão: ${(e as Error).message}`;
    } finally {
      ocupado = false;
    }
  }
  async function proxima() {
    if (i + 1 < alvos.length) {
      i++;
      await carregar();
    } else {
      onfim(await recalcular());
    }
  }
</script>

<div class="fabrica">
  <button class="voltar-pagina" onclick={onvoltar}>‹ Voltar</button>
  <p class="passo">Palavra {i + 1} de {alvos.length}{criados ? `; ${criados} ${criados > 1 ? "cartões criados" : "cartão criado"}` : ""}</p>
  <h1 lang="en">{lema(alvo)} {#if v?.ipa}<span class="ipa">{v.ipa}</span>{/if}</h1>
  {#if v}
    <p class="sentido-curto">{[...new Set(v.sentidos.slice(0, 2).flatMap((s) => s.pt.length ? s.pt.slice(0, 3) : [s.defs[0]]))].join(", ")}</p>
  {/if}
  {#if aviso}<p class="aviso" role="status">{aviso}</p>{/if}

  {#if carregando}
    <p class="nota">Procurando frases…</p>
  {:else if !rascunho}
    {#if !lista.length}
      <p class="nota">Nenhuma frase do acervo tem esta palavra.{temIa ? "" : " Com uma chave grátis da Groq (Dados > Frases por IA), o app pode gerar frases simples com ela."}</p>
    {:else}
      <p class="instrucao">Escolha a frase em que você entende tudo, menos a palavra.</p>
      <ol class="frases">
        {#each mostradas as c (c.frase.enId)}
          <li>
            <button onclick={() => escolher(c)}>
              <span class="en" lang="en">{@html comNegrito(c.frase.en, c.forma)}{#if c.frase.enId.startsWith("ia-")} <span class="selo">gerada por IA</span>{/if}</span>
              <span class="pt">{c.frase.pt}</span>
              <span class="novas" class:zero={!c.novas.length}>
                {c.novas.length ? `+${c.novas.length} palavra${c.novas.length > 1 ? "s" : ""} nova${c.novas.length > 1 ? "s" : ""}: ${c.novas.join(", ")}` : "só esta palavra é nova"}
              </span>
            </button>
          </li>
        {/each}
      </ol>
      <div class="linha">
        <button onclick={() => (pagina = (pagina + 1) * 5 < lista.length ? pagina + 1 : 0)} disabled={lista.length <= 5}>
          {(pagina + 1) * 5 < lista.length ? "Outras 5" : "Voltar às primeiras"}
        </button>
        <span class="nota">{lista.length} frases com esta palavra</span>
      </div>
    {/if}
    {#if temIa}
      <button class="discreto" onclick={gerarIa} disabled={gerando}>{gerando ? "Gerando…" : "Gerar frases com IA"}</button>
    {/if}
    <button class="discreto" onclick={proxima}>Pular esta palavra</button>
  {:else}
    {@const r = rascunho}
    <div class="nivel" role="radiogroup" aria-label="Formato do cartão">
      <button role="radio" aria-checked={r.nivel === 1} class:marcado={r.nivel === 1} onclick={() => (r.nivel = 1)}>Nível 1: tradução</button>
      <button role="radio" aria-checked={r.nivel === 2} class:marcado={r.nivel === 2} onclick={() => (r.nivel = 2)}>Nível 2: definição e fonética</button>
    </div>
    <div class="previa">
      <div class="lado">
        <span class="rotulo">Frente</span>
        <p class="en" lang="en">{@html comNegrito(r.frase.en, r.forma)}</p>
      </div>
      <div class="lado">
        <span class="rotulo">Verso {#if r.nivel === 1}<Dica rotulo="Negrito no verso" texto="Toque nas palavras da tradução para pôr ou tirar o negrito do significado." />{/if}</span>
        {#if r.nivel === 1}
          <p class="pt">
            {#each tokensPt(r.frase.pt) as t, idx (idx)}
              {#if t.palavra}<button class="tok" class:negrito={r.destaquePt.includes(idx)} onclick={() => alternarDestaque(idx)}>{t.t}</button>{:else}{t.t}{/if}
            {/each}
          </p>

        {:else}
          <p class="v2"><b lang="en">{r.alvo}</b> {r.ipa}<br>{r.definicao ? `(${r.definicao}) ` : ""}{r.significados}</p>
          {#if v && v.sentidos.length > 1}
            <label>Sentido
              <select value={r.sentido} onchange={(e) => trocarSentido(Number(e.currentTarget.value))}>
                {#each v.sentidos as s, n (n)}<option value={n}>{s.classe}: {s.pt.slice(0, 2).join(" / ") || s.defs[0].slice(0, 50)}</option>{/each}
              </select>
            </label>
          {/if}
          <label>Fonética <input bind:value={r.ipa} /></label>
          {#if v && v.sentidos[r.sentido]?.defs.length > 1}
            <label>Outras definições deste sentido
              <select onchange={(e) => (r.definicao = e.currentTarget.value)}>
                {#each v.sentidos[r.sentido].defs as d (d)}<option value={d} selected={d === r.definicao}>{d}</option>{/each}
              </select>
            </label>
          {/if}
          <label>Definição em inglês <input bind:value={r.definicao} lang="en" /></label>
          <label>Significados <input bind:value={r.significados} /></label>
        {/if}
      </div>
    </div>
    <div class="opcoes">
      <label>Baralho
        <input list="baralhos-fabrica" bind:value={baralho} />
        <datalist id="baralhos-fabrica">{#each baralhos as b (b)}<option value={b}></option>{/each}</datalist>
      </label>
      <label class="check" title={temChave ? "" : "Configure a chave em Dados > Voz do Google"}>
        <input type="checkbox" bind:checked={comAudio} disabled={!temChave} />
        Gravar o áudio da frase com a voz do Google{temChave ? "" : " (sem chave configurada)"}
      </label>
      <label class="check" title="Uma nota com quatro cartões: reconhecer, completar a lacuna, ouvir e produzir. Só o primeiro começa; cada um dos outros entra quando o anterior chega a 7 dias de intervalo.">
        <input type="checkbox" bind:checked={notaIdioma} />
        Nota de idioma: 4 cartões liberados aos poucos (reconhecer → lacuna → ouvir → produzir)
      </label>
      {#if !notaIdioma}
      <label title="Um segundo cartão, que começa só com o áudio da frase: você ouve e tenta entender antes de ver o texto">Cartão de ouvir (a frente é só o áudio)
        <select bind:value={audioPrimeiro}>
          <option value="nao">Não criar</option>
          <option value="sim">Criar também</option>
          <option value="sorteio">Sortear por palavra (experimento)</option>
        </select>
      </label>
      {#if audioPrimeiro === "sorteio"}<p class="nota">Metade das palavras, ao acaso, ganha o cartão de ouvir. Em Relatórios, Prática de inglês, você compara os dois grupos.</p>{/if}
      {/if}
    </div>
    {#if r.frase.enId.startsWith("ia-")}
      <p class="creditos">Frase gerada por {r.frase.enAutor}. Confira se está natural antes de criar; a nota leva a etiqueta fonte::ia.</p>
    {:else}
      <p class="creditos">Frase do Tatoeba (#{r.frase.enId}, de {r.frase.enAutor}; tradução de {r.frase.ptAutor}), CC BY 2.0 FR. A nota leva a etiqueta da fonte.</p>
    {/if}
    <div class="linha">
      <button class="primario" onclick={criar} disabled={ocupado || !baralho.trim()}>{ocupado ? "Criando…" : "Criar o cartão"}</button>
      <button onclick={() => (rascunho = null)}>Escolher outra frase</button>
    </div>
  {/if}
</div>

<style>
  .fabrica { max-width: 1200px; }
  @media (min-width: 68.75em) {
    .frases { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .previa { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  .linha button, .discreto, .nivel button {
    font: inherit; border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta);
    padding: 8px 14px; border-radius: var(--r-controle); cursor: pointer;
  }
  .discreto { background: transparent; margin-top: var(--e3); }
  .primario { background: var(--marca) !important; color: var(--marca-tinta) !important; border-color: var(--marca) !important; font-weight: 600; }
  button:disabled { opacity: 0.5; cursor: default; }
  .passo { color: var(--grafite); font-size: var(--t-1); margin: var(--e3) 0 0; }
  h1 { font-size: var(--t5); margin: 0; }
  .ipa { font-size: var(--t1); color: var(--grafite); font-weight: 400; font-stretch: normal; }
  .sentido-curto { color: var(--grafite); margin: var(--e1) 0 var(--e4); }
  .instrucao { font-weight: 600; }
  .frases { list-style: none; padding: 0; display: grid; gap: var(--e2); }
  .frases button {
    width: 100%; text-align: left; display: grid; gap: 4px; font: inherit; color: var(--tinta);
    background: var(--superficie); border: 1px solid var(--linha); border-radius: var(--r-controle); padding: var(--e3); cursor: pointer;
  }
  .frases button:hover { border-color: var(--marca); }
  .en { font-size: 1.12rem; }
  .pt { color: var(--grafite); }
  .novas { font-size: var(--t-1); color: var(--grafite); }
  .novas.zero { color: var(--marca); font-weight: 600; }
  .linha { display: flex; gap: var(--e2); align-items: center; flex-wrap: wrap; margin-top: var(--e3); }
  .nota { color: var(--grafite); font-size: var(--t-1); }
  .aviso { border-left: 3px solid var(--nota-1); padding-left: var(--e2); }
  .nivel { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: var(--e3); }
  .nivel button.marcado { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); }
  .previa { display: grid; gap: var(--e2); }
  .lado { border: 1px solid var(--linha); border-radius: var(--r-controle); background: var(--superficie); padding: var(--e3); display: grid; gap: var(--e2); }
  .rotulo { font-size: var(--t-1); color: var(--grafite); }
  .lado p { margin: 0; }
  .tok { font: inherit; background: none; border: 0; padding: 0 1px; color: inherit; cursor: pointer; border-radius: 3px; }
  .tok:hover { background: var(--superficie-2); }
  .tok.negrito { font-weight: 800; background: var(--marca-suave); }
  label { display: grid; gap: 4px; font-size: var(--t-1); color: var(--grafite); }
  input, select { font: inherit; color: var(--tinta); background: var(--papel); border: 1px solid var(--linha); border-radius: var(--r-controle); padding: 6px 8px; }
  .check { display: flex; gap: var(--e2); align-items: center; }
  .opcoes { display: grid; gap: var(--e2); margin-top: var(--e3); }
  .creditos { color: var(--grafite); font-size: var(--t-1); }
  .selo { font-size: var(--t-1); color: var(--grafite); border: 1px solid var(--linha); border-radius: 999px; padding: 1px 8px; margin-left: 6px; }
</style>
