<!--
  Ritfer: a fábrica de cartões. Para cada palavra separada no leitor: frases do Tatoeba
  da mais compreensível para a mais difícil (5 por vez, "Outras 5"), a escolha, a prévia
  do cartão no nível 1 ou 2 (editável) e a criação no baralho, com áudio do Google se a
  chave estiver configurada.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Icone from "../Icone.svelte";
  import { imersao } from "../imersao.svelte";
  import Dica from "../Dica.svelte";
  import { onMount } from "svelte";
  import { nucleo, type Baralho } from "../nucleo";
  import { lerChave, lerPref, nomeDoArquivo, sintetizar } from "../vozGoogle";
  import { recalcular, lema, type Conhecimento } from "./conhecidas";
  import {
    adivinharSignificado, camposIdioma, glosas, CHAVE_NOTA_IDIOMA, usarNotaIdioma, candidatas, comNegrito, definicaoMaisSimples, sentidoPelaTraducao, etiquetasDe, frenteAudioHtml, frenteHtml, tokensPt, verbete, versoAudioHtml, versoHtml,
    type Candidata, type Rascunho,
  } from "./fabrica";
  import { frequencia, type Verbete } from "./pacote";
  import { nomeDaClasse } from "../lingua/classes";
  import { frasesIa, lerChaveIa } from "./ia";

  let { alvos, conhecimento, onfim, onvoltar, etiquetasExtras = [] }: {
    alvos: string[]; conhecimento: Conhecimento; onfim: (k: Conhecimento) => void; onvoltar: () => void;
    /** etiquetas a mais em cada cartão (por exemplo o tema do texto de onde as palavras vieram) */
    etiquetasExtras?: string[];
  } = $props();

  let i = $state(0);
  let lista = $state.raw<Candidata[]>([]);
  let pagina = $state(0);
  let v = $state.raw<Verbete | null>(null);
  let carregando = $state(true);
  let rascunho = $state<Rascunho | null>(null);
  let baralhos = $state<string[]>([]);
  let baralho = $state(localStorage.getItem("ritfer:fabrica-baralho") ?? "");
  // o cartão de ouvir: nunca, sempre, ou sorteado por palavra (o experimento de Progresso, Prática de inglês)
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
    // o nome vem só com a última parte: sem o do pai, o cartão iria para um baralho novo
    return b.flatMap((x) => { const n = pai ? `${pai}::${x.nome}` : x.nome; return x.filtrado ? [] : [n, ...nomes(x.filhos, n)]; });
  }
  onMount(() => imersao.entrar());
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
    rascunho.definicao = definicaoMaisSimples(s.defs ?? [], freq);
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
          const nome = await nomeDoArquivo(rascunho.frase.t, pref.voz);
          const dados = await sintetizar(rascunho.frase.t, pref);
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

<div class="v-pagina fabrica">
  {#if rascunho}<button class="v-voltar" onclick={() => (rascunho = null)}><Icone nome="voltar" tamanho={20} />Frases</button>
  {:else}<button class="v-voltar" onclick={onvoltar}><Icone nome="voltar" tamanho={20} />Voltar</button>{/if}
  {#if alvos.length > 1 || criados}<p class="v-rot">Palavra {i + 1} de {alvos.length}{criados ? `, ${criados} ${criados > 1 ? "cartões criados" : "cartão criado"}` : ""}</p>{/if}
  <h1 tabindex="-1" lang={lingua.id}>{lema(alvo)}{#if v?.ipa}{" "}<small>{v.ipa}</small>{/if}</h1>
  {#if v}
    <p class="v-intro">{glosas(v, 4, 2).join(", ") || v.sentidos[0]?.defs?.[0]}</p>
  {/if}
  {#if aviso}<p class="v-erro" role="status">{aviso}</p>{/if}

  {#if carregando}
    <p class="v-apoio" aria-busy="true">Procurando frases…</p>
  {:else if !rascunho}
    {#if !lista.length}
      <h2>Nenhuma frase com esta palavra</h2>
      <p class="v-apoio">{temIa ? "A IA pode escrever frases simples com ela." : "Com uma chave grátis da Groq (Ajustes, IA), o app escreve frases simples com ela."}</p>
    {:else}
      <h2>Escolha a frase</h2>
      {#if mostradas.some((c) => !c.novas.length)}<p class="v-apoio melhor"><i class="peca feita" aria-hidden="true"></i>As melhores: só esta palavra é nova</p>{/if}
      <ol class="v-linhas frases">
        {#each mostradas as c (c.frase.id)}
          <li><button onclick={() => escolher(c)}><span>
            <span class="en" lang={lingua.id}>{@html comNegrito(c.frase.t, c.forma)}</span>
            <em>{c.frase.pt}</em>
            {#if c.novas.length || c.frase.id.startsWith("ia-")}<em>{c.novas.length ? `Também ${c.novas.length > 1 ? "novas" : "nova"}: ${c.novas.join(", ")}` : ""}{c.frase.id.startsWith("ia-") ? `${c.novas.length ? ". " : ""}Escrita por IA` : ""}</em>{/if}
          </span>{#if !c.novas.length}<i class="peca feita" aria-hidden="true"></i><span class="so-leitor">Só esta palavra é nova</span>{/if}</button></li>
        {/each}
      </ol>
      {#if lista.length > 5}<button class="v-contorno" onclick={() => { pagina = (pagina + 1) * 5 < lista.length ? pagina + 1 : 0; scrollTo(0, 0); }}>{(pagina + 1) * 5 < lista.length ? "Ver outras frases" : "Voltar às primeiras"}</button>{/if}
    {/if}
    {#if temIa}<button class="v-quieto" onclick={gerarIa} disabled={gerando}>{gerando ? "Escrevendo…" : "Escrever frases com IA"}</button>{/if}
    <button class="v-quieto" onclick={proxima}>Pular esta palavra</button>
  {:else}
    {@const r = rascunho}
    <div class="v-escreve">
      <div class="face">
        <span class="rotulo">Frente</span>
        <p class="fixo" lang={lingua.id}>{@html comNegrito(r.frase.t, r.forma)}</p>
      </div>
      <div class="face">
        <span class="rotulo">Verso</span>
        {#if r.nivel === 1}
          <p class="fixo pt">
            {#each tokensPt(r.frase.pt) as t, idx (idx)}
              {#if t.palavra}<button class="tok" class:negrito={r.destaquePt.includes(idx)} aria-pressed={r.destaquePt.includes(idx)} onclick={() => alternarDestaque(idx)}>{t.t}</button>{:else}{t.t}{/if}
            {/each}
          </p>
        {:else}
          <p class="fixo"><b lang={lingua.id}><NaLingua t={r.alvo} /></b> {r.ipa}</p>
          {#if r.definicao}<p class="def" lang={lingua.id}><NaLingua t={r.definicao} /></p>{/if}
          <p class="def">{r.significados}</p>
        {/if}
      </div>
    </div>
    {#if r.nivel === 1}<p class="v-apoio dica-tok">Toque numa palavra do verso para pôr ou tirar o negrito do significado.</p>{/if}

    <p class="v-rotulo">No verso</p>
    <div class="v-seg formato" role="radiogroup" aria-label="O que vai no verso">
      <button role="radio" aria-checked={r.nivel === 1} onclick={() => (r.nivel = 1)}>A tradução</button>
      <button role="radio" aria-checked={r.nivel === 2} onclick={() => (r.nivel = 2)}>A definição</button>
    </div>
    {#if r.nivel === 2}
      <div class="campos">
        {#if v && v.sentidos.length > 1}
          <label class="v-campo"><span>Sentido</span>
            <select value={r.sentido} onchange={(e) => trocarSentido(Number(e.currentTarget.value))}>
              {#each v.sentidos as s, n (n)}<option value={n}>{nomeDaClasse(s)}: {s.pt.slice(0, 2).join(" / ") || (s.defs?.[0] ?? "").slice(0, 50)}</option>{/each}
            </select></label>
        {/if}
        {#if v && lingua.id === "en" && (v.sentidos[r.sentido]?.defs?.length ?? 0) > 1}
          <label class="v-campo"><span>Trocar a definição</span>
            <select onchange={(e) => (r.definicao = e.currentTarget.value)}>
              {#each v.sentidos[r.sentido].defs ?? [] as d (d)}<option value={d} selected={d === r.definicao}>{d}</option>{/each}
            </select></label>
        {/if}
        {#if lingua.id === "en"}<label class="v-campo"><span>Definição em inglês</span><textarea bind:value={r.definicao} lang="en" rows="2"></textarea></label>{/if}
        <label class="v-campo"><span>Significados</span><input bind:value={r.significados} /></label>
        <label class="v-campo"><span>Fonética</span><input bind:value={r.ipa} /></label>
      </div>
    {/if}

    <button class="v-grande" onclick={criar} disabled={ocupado || !baralho.trim()}>{ocupado ? "Criando…" : "Criar o cartão"}</button>

    <div class="v-secoes">
      <details>
        <summary><span>Baralho e tipo<em>{baralho || "Escolha um baralho"}{notaIdioma ? ", 4 cartões aos poucos" : ""}</em></span></summary>
        <label class="v-campo"><span>Baralho</span>
          <input list="baralhos-fabrica" bind:value={baralho} />
          <datalist id="baralhos-fabrica">{#each baralhos as b (b)}<option value={b}></option>{/each}</datalist></label>
        <button class="v-op" role="switch" aria-checked={notaIdioma} onclick={() => (notaIdioma = !notaIdioma)}><span>Quatro cartões, um de cada vez<em>Reconhecer, completar, ouvir e produzir. O próximo entra quando o anterior chega a 7 dias</em></span><i class="v-chave"></i></button>
        <button class="v-op" role="switch" aria-checked={comAudio} disabled={!temChave} onclick={() => (comAudio = !comAudio)}><span>Áudio da frase<em>{temChave ? "Com a voz do Google" : "Precisa da chave, em Ajustes, Voz do Google"}</em></span><i class="v-chave"></i></button>
        {#if !notaIdioma}
          <label class="v-campo ouvir"><span>Cartão só com o áudio na frente</span>
            <select bind:value={audioPrimeiro}>
              <option value="nao">Não criar</option>
              <option value="sim">Criar também</option>
              <option value="sorteio">Sortear por palavra (experimento)</option>
            </select>
            {#if audioPrimeiro === "sorteio"}<small class="v-apoio">Metade das palavras, ao acaso, ganha esse cartão. Em Progresso você compara os dois grupos.</small>{/if}</label>
        {/if}
      </details>
    </div>
    <p class="v-credito">{r.frase.id.startsWith("ia-") ? `Frase escrita por ${r.frase.autor}. Confira se está natural antes de criar.` : `Frase do Tatoeba (#${r.frase.id}, de ${r.frase.autor}; tradução de ${r.frase.ptAutor}), CC BY 2.0 FR.`}</p>
  {/if}
</div>

<style>
  .fabrica > .v-rot { margin-bottom: 4px; }
  h1 small { font-size: 1.125rem; font-weight: 500; font-stretch: 100%; letter-spacing: 0; color: var(--grafite); }
  .en { font-size: 1.125rem; line-height: 1.4; }
  .en :global(b), .fixo :global(b) { font-weight: 800; }
  .melhor { display: flex; align-items: center; gap: 9px; margin: 2px 0 6px; }
  .fixo { max-width: none; margin: 0; }
  .fixo.pt { line-height: 1.5; }
  .tok { min-height: 44px; margin: -8px 0; padding: 0 1px; border: 0; border-radius: 5px; background: none; color: inherit; font: inherit; letter-spacing: inherit; cursor: pointer; }
  .tok.negrito { font-weight: 820; text-decoration: underline; text-decoration-color: var(--grifo); text-decoration-thickness: 2.5px; text-underline-offset: 5px; }
  .def { max-width: none; margin: 4px 0 0; font-size: 1.0625rem; line-height: 1.4; color: var(--verso-sec); }
  .dica-tok { margin: -10px 0 22px; }
  .formato { margin: 0 0 22px; }
  .v-secoes { margin: 18px 0 16px; border-top: 1px solid var(--linha); }
  .v-secoes details[open] { padding-bottom: 18px; }
  .v-secoes details > .v-campo { margin-top: 6px; }
  .v-op:disabled { color: var(--grafite); cursor: default; }
  .v-secoes details > .ouvir { margin-top: 18px; }
</style>
