<!--
  Ritfer: Ler. A biblioteca de textos, o leitor (palavras pintadas pelo que a pessoa já
  sabe, toque para ver o significado, marcar "já sei" ou separar para a fábrica), o texto
  colado com a cobertura e o teste rápido que semeia as palavras conhecidas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Fabrica from "../lib/idioma/Fabrica.svelte";
  import Semente from "../lib/idioma/Semente.svelte";
  import Producao from "../lib/idioma/Producao.svelte";
  import Ordenar from "../lib/idioma/Ordenar.svelte";
  import { CONHECIDOS, cobertura, conhecimento, lema, marcar, type Conhecimento, type EstadoPalavra } from "../lib/idioma/conhecidas";
  import { dicionario, textos, tokens, type Texto, type Verbete } from "../lib/idioma/pacote";

  type Vista = { nome: "biblioteca" } | { nome: "leitor"; texto: Texto } | { nome: "colar" } | { nome: "fabrica"; alvos: string[] } | { nome: "semente" } | { nome: "producao" } | { nome: "ordenar" };
  let vista = $state<Vista>({ nome: "biblioteca" });
  let k = $state<Conhecimento | null>(null);
  let lista = $state<Texto[]>([]);
  let erro = $state("");
  onMount(async () => {
    try {
      [k, lista] = await Promise.all([conhecimento(), textos()]);
    } catch (e) {
      erro = `Não consegui carregar o pacote de inglês: ${(e as Error).message}`;
    }
  });

  // ---------------------------------------------------------------- biblioteca
  let nivel = $state("todos");
  let fonte = $state("todas");
  let busca = $state("");
  let pagina = $state(1);
  const FONTES: Record<string, (t: Texto) => boolean> = {
    todas: () => true,
    ritfer: (t) => t.fonte === "Ritfer",
    historias: (t) => t.fonte.startsWith("StoryWeaver") || t.fonte === "African Storybook",
    voa: (t) => t.fonte.startsWith("VOA"),
  };
  let ordem = $state<"facil" | "nivel">("facil");
  // a cobertura de cada texto, calculada uma vez por conhecimento (para ordenar e mostrar)
  const coberturas = $derived(k ? new Map(lista.map((t) => [t.id, cobertura(t.texto_en, k!).pct])) : new Map<string, number>());
  const NIVEIS = ["A1", "A2", "B1", "B2+"];
  const filtrados = $derived(lista.filter((t) =>
    (nivel === "todos" || t.nivel === nivel) && FONTES[fonte](t) &&
    (!busca.trim() || `${t.titulo} ${t.tema ?? ""} ${t.situacao ?? ""}`.toLowerCase().includes(busca.trim().toLowerCase())))
    .sort((a, b) => ordem === "facil" ? (coberturas.get(b.id) ?? 0) - (coberturas.get(a.id) ?? 0)
      : NIVEIS.indexOf(a.nivel) - NIVEIS.indexOf(b.nivel) || a.titulo.localeCompare(b.titulo)));
  const visiveis = $derived(filtrados.slice(0, pagina * 24));
  $effect(() => { void nivel; void fonte; void busca; pagina = 1; });
  const coberturaDe = (t: Texto) => coberturas.get(t.id) ?? null;
  const contagem = $derived(k?.contagem());

  // ---------------------------------------------------------------- leitor
  let escolhida = $state<{ w: string; lema: string; verbete: Verbete | null } | null>(null);
  let separadas = $state<string[]>([]);
  let mostrarTraducao = $state(false);
  async function tocarPalavra(w: string) {
    const l = lema(w);
    const d = await dicionario();
    escolhida = { w, lema: l, verbete: d[l] ?? d[w.toLowerCase()] ?? null };
  }
  function ouvir(texto: string) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "en-US";
    speechSynthesis.speak(u);
  }
  async function jaSei(l: string, sim: boolean) {
    k = await marcar([{ t: sim ? "ja_sei" : "nao_sei", lema: l }]);
    separadas = separadas.filter((x) => x !== l);
    escolhida = null;
  }
  function separar(l: string) {
    separadas = separadas.includes(l) ? separadas.filter((x) => x !== l) : [...separadas, l];
  }
  const ROTULO: Record<EstadoPalavra, string> = {
    aprendida: "Você já aprendeu esta palavra num cartão", estudando: "Está num cartão que você estuda",
    sei: "Você marcou que já sabe", vista: "Aparece nos seus cartões", suposta: "Está entre as mais comuns que o teste indicou",
    nova: "Palavra nova para você",
  };
  function paragrafos(t: string) { return t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean); }

  // ---------------------------------------------------------------- colar
  let colado = $state("");
  function lerColado() {
    if (!colado.trim()) return;
    vista = { nome: "leitor", texto: {
      id: "colado", fonte: "Texto colado", licenca: "", creditos: [], url: null, titulo: "Texto colado", nivel: "?",
      nivel_estimado: "?", tema: null, situacao: null, texto_en: colado.trim(), texto_pt: null, palavras_chave: [], audio_mp3: null,
      num_palavras: colado.trim().split(/\s+/).length,
    } };
  }
  function abrir(t: Texto) { vista = { nome: "leitor", texto: t }; escolhida = null; mostrarTraducao = false; scrollTo(0, 0); }
</script>

<div class="ler">
  {#if erro}
    <p class="erro" role="alert">{erro}</p>
  {:else if vista.nome === "biblioteca"}
    <header class="topo">
      <div>
        <h1>Ler</h1>
        <p class="sub">Textos simples para ler, tocar nas palavras que você não conhece e transformá-las em cartões.</p>
      </div>
      <div class="acoes-topo">
        <button onclick={() => (vista = { nome: "colar" })}>Colar um texto</button>
        <button onclick={() => (vista = { nome: "producao" })}>Produção de verbos</button>
        <button onclick={() => (vista = { nome: "ordenar" })}>Ordenar os novos</button>
        <button class="discreto" onclick={() => (vista = { nome: "semente" })}>Teste de vocabulário</button>
      </div>
    </header>

    {#if contagem}
      <p class="saber" aria-live="polite">
        <strong>{(contagem.aprendida + contagem.sei).toLocaleString("pt-BR")}</strong> palavras aprendidas ou marcadas,
        <strong>{contagem.estudando.toLocaleString("pt-BR")}</strong> em estudo e
        <strong>{(contagem.vista + contagem.suposta).toLocaleString("pt-BR")}</strong> vistas nos seus cartões ou indicadas pelo teste.
        {#if !k?.semente && contagem.aprendida + contagem.sei < 300}
          <button class="link" onclick={() => (vista = { nome: "semente" })}>Faça o teste rápido</button> para o app saber de onde você parte.
        {/if}
      </p>
    {/if}

    <div class="filtros" role="group" aria-label="Filtros">
      <div class="chips" role="radiogroup" aria-label="Nível">
        {#each ["todos", "A1", "A2", "B1", "B2+"] as n (n)}
          <button role="radio" aria-checked={nivel === n} class:marcado={nivel === n} onclick={() => (nivel = n)}>{n === "todos" ? "Todos" : n}</button>
        {/each}
      </div>
      <select bind:value={fonte} aria-label="Fonte">
        <option value="todas">Todas as fontes</option>
        <option value="ritfer">Dia a dia (Ritfer)</option>
        <option value="historias">Histórias</option>
        <option value="voa">Notícias simples (VOA)</option>
      </select>
      <select bind:value={ordem} aria-label="Ordem">
        <option value="facil">Mais fáceis para você</option>
        <option value="nivel">Por nível</option>
      </select>
      <input type="search" bind:value={busca} placeholder="Tema ou título" aria-label="Buscar por tema ou título" />
    </div>
    <p class="linha-estado">{filtrados.length.toLocaleString("pt-BR")} textos</p>

    <ul class="grade">
      {#each visiveis as t (t.id)}
        {@const pct = coberturaDe(t)}
        <li>
          <button class="texto" onclick={() => abrir(t)}>
            <span class="titulo">{t.titulo}</span>
            <span class="meta">{t.nivel} · {t.num_palavras} palavras · {t.fonte === "Ritfer" ? t.tema : t.fonte}</span>
            {#if pct !== null}
              <span class="cob" title="Quanto deste texto você já conhece">
                <span class="barra" style:--p="{pct}%"></span>{pct.toLocaleString("pt-BR")}%
              </span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
    {#if visiveis.length < filtrados.length}
      <button class="mais" onclick={() => pagina++}>Mostrar mais</button>
    {/if}

  {:else if vista.nome === "colar"}
    <button class="voltar" onclick={() => (vista = { nome: "biblioteca" })}>‹ Biblioteca</button>
    <h1>Colar um texto</h1>
    <p class="sub">Cole um texto em inglês (uma notícia, um e-mail, uma letra de música que você está ouvindo). O Ritfer mostra quanto dele você já conhece e quais palavras são novas. O texto não é guardado.</p>
    <textarea bind:value={colado} rows="12" aria-label="Texto em inglês"></textarea>
    {#if k && colado.trim()}
      {@const c = cobertura(colado, k)}
      <p class="saber">Você conhece cerca de <strong>{c.pct.toLocaleString("pt-BR")}%</strong> das {c.total} palavras deste texto. Palavras novas: {c.novasLista.slice(0, 12).join(", ")}{c.novasLista.length > 12 ? "…" : ""}</p>
      <p class="nota">É a cobertura de palavras, não de compreensão: para ler com conforto, costuma-se citar 95% ou mais.</p>
    {/if}
    <button class="primario" onclick={lerColado} disabled={!colado.trim()}>Ler este texto</button>

  {:else if vista.nome === "leitor"}
    {@const t = vista.texto}
    {@const c = k ? cobertura(t.texto_en, k) : null}
    <button class="voltar" onclick={() => (vista = { nome: "biblioteca" })}>‹ Biblioteca</button>
    <article class="leitor">
      <header>
        <h1>{t.titulo}</h1>
        <p class="meta">
          {#if t.nivel !== "?"}{t.nivel} · {/if}{t.num_palavras} palavras
          {#if c} · você conhece <strong>{c.pct.toLocaleString("pt-BR")}%</strong>{/if}
        </p>
        <p class="legenda" aria-hidden="true"><span class="nova">nova</span> <span class="estudando">em estudo</span> <span>conhecida</span></p>
      </header>
      {#if t.audio_mp3}
        <audio controls preload="none" src={t.audio_mp3}><track kind="captions" /></audio>
      {/if}
      <div class="corpo" lang="en">
        {#each paragrafos(t.texto_en) as p, i (i)}
          <p>
            {#each tokens(p) as tk, j (j)}
              {#if tk.palavra && k}
                {@const e = k.estado(tk.t)}
                {@const l = lema(tk.t)}
                <button class="palavra {e}" class:nova={!CONHECIDOS.includes(e) && e !== "estudando"} class:separada={separadas.includes(l)}
                  class:atual={escolhida?.lema === l} onclick={() => tocarPalavra(tk.t)} aria-label="{tk.t}: {ROTULO[e]}">{tk.t}</button>
              {:else}{tk.t}{/if}
            {/each}
          </p>
        {/each}
      </div>
      {#if t.texto_pt}
        <button class="discreto" onclick={() => (mostrarTraducao = !mostrarTraducao)} aria-expanded={mostrarTraducao}>
          {mostrarTraducao ? "Esconder a tradução" : "Ver a tradução"}
        </button>
        {#if mostrarTraducao}
          <div class="traducao" lang="pt-BR">{#each paragrafos(t.texto_pt) as p, i (i)}<p>{p}</p>{/each}</div>
        {/if}
      {/if}
      {#if t.creditos.length || t.licenca}
        <p class="creditos">
          {t.fonte}{t.creditos.length && t.fonte !== "Ritfer" ? ` — ${t.creditos.join("; ")}` : ""}. {t.licenca}.
          {#if t.url}<a href={t.url} target="_blank" rel="noopener noreferrer">Original</a>{/if}
        </p>
      {/if}
    </article>

    {#if escolhida}
      {@const e = k?.estado(escolhida.w) ?? "nova"}
      <aside class="painel" aria-label="Palavra {escolhida.lema}">
        <div class="cab">
          <strong lang="en">{escolhida.lema}</strong>
          {#if escolhida.verbete?.ipa}<span class="ipa">{escolhida.verbete.ipa}</span>{/if}
          <button class="discreto" onclick={() => ouvir(escolhida!.lema)}>Ouvir</button>
          <button class="fechar" onclick={() => (escolhida = null)} aria-label="Fechar">×</button>
        </div>
        <p class="estado-palavra">{ROTULO[e]}{k?.alvos.get(escolhida.lema) ? ` (${k.alvos.get(escolhida.lema)} cartão${k.alvos.get(escolhida.lema)! > 1 ? "ões" : ""})` : ""}.</p>
        {#if escolhida.verbete}
          <ul class="sentidos">
            {#each escolhida.verbete.sentidos.slice(0, 3) as s, i (i)}
              <li>
                <span class="classe">{s.classe}</span>
                {#if s.pt.length}<strong>{s.pt.slice(0, 4).join(" / ")}</strong>{/if}
                <span class="def" lang="en">{s.defs[0]}</span>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="nota">Esta palavra não está no dicionário do app.</p>
        {/if}
        <div class="acoes-painel">
          <button class="primario" class:marcado={separadas.includes(escolhida.lema)} onclick={() => separar(escolhida!.lema)}>
            {separadas.includes(escolhida.lema) ? "Separada para cartão ✓" : "Criar cartão"}
          </button>
          {#if e === "sei"}
            <button onclick={() => jaSei(escolhida!.lema, false)}>Desfazer o "já sei"</button>
          {:else if !CONHECIDOS.includes(e)}
            <button onclick={() => jaSei(escolhida!.lema, true)}>Já sei</button>
          {/if}
        </div>
      </aside>
    {/if}

    {#if separadas.length}
      <div class="barra-fabrica" role="region" aria-label="Palavras separadas">
        <span><strong>{separadas.length}</strong> palavra{separadas.length > 1 ? "s" : ""}: {separadas.join(", ")}</span>
        <button class="primario" onclick={() => (vista = { nome: "fabrica", alvos: [...separadas] })}>Criar os cartões</button>
      </div>
    {/if}

  {:else if vista.nome === "fabrica" && k}
    <Fabrica alvos={vista.alvos} conhecimento={k}
      onfim={async (k2) => { k = k2; separadas = []; vista = { nome: "biblioteca" }; }}
      onvoltar={() => (vista = { nome: "biblioteca" })} />

  {:else if vista.nome === "ordenar" && k}
    <Ordenar conhecimento={k} onvoltar={() => (vista = { nome: "biblioteca" })} />

  {:else if vista.nome === "producao" && k}
    <Producao conhecimento={k} onvoltar={() => (vista = { nome: "biblioteca" })} />

  {:else if vista.nome === "semente"}
    <Semente onfim={(k2) => { if (k2) k = k2; vista = { nome: "biblioteca" }; }} />
  {/if}
</div>

<style>
  .ler { max-width: 920px; margin: 0 auto; padding: var(--e5) var(--e4) 120px; }
  h1 { font-size: var(--t5); margin: 0 0 var(--e1); line-height: 1.05; }
  .sub { color: var(--grafite); margin: 0; max-width: 60ch; }
  .topo { display: flex; justify-content: space-between; gap: var(--e4); align-items: flex-end; flex-wrap: wrap; margin-bottom: var(--e4); }
  .acoes-topo { display: flex; gap: var(--e2); flex-wrap: wrap; }
  button { font: inherit; }
  .acoes-topo button, .voltar, .discreto, .acoes-painel button, .mais {
    border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta);
    padding: 8px 14px; border-radius: var(--r-controle); cursor: pointer;
  }
  .discreto { background: transparent; }
  .voltar { margin-bottom: var(--e3); }
  .primario { background: var(--marca) !important; color: var(--marca-tinta) !important; border-color: var(--marca) !important; font-weight: 600; padding: 10px 16px; border-radius: var(--r-controle); border: 1px solid; cursor: pointer; }
  .primario:disabled { opacity: 0.5; cursor: default; }
  .link { background: none; border: 0; color: var(--marca); text-decoration: underline; cursor: pointer; padding: 0; }
  .saber { color: var(--grafite); margin: 0 0 var(--e4); }
  .saber strong { color: var(--tinta); }
  .filtros { display: flex; gap: var(--e2); flex-wrap: wrap; align-items: center; }
  .chips { display: flex; gap: 4px; }
  .chips button { border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta); border-radius: 999px; padding: 6px 12px; cursor: pointer; }
  .chips button.marcado { background: var(--marca); color: var(--marca-tinta); border-color: var(--marca); }
  select, input[type="search"], textarea {
    font: inherit; color: var(--tinta); background: var(--superficie); border: 1px solid var(--linha);
    border-radius: var(--r-controle); padding: 8px 10px;
  }
  input[type="search"] { flex: 1; min-width: 160px; }
  textarea { width: 100%; box-sizing: border-box; margin: var(--e3) 0; line-height: 1.5; }
  .linha-estado { color: var(--grafite); font-size: var(--t-1); margin: var(--e2) 0; }
  .grade { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: var(--e2); }
  .texto {
    width: 100%; height: 100%; text-align: left; display: grid; gap: 6px; padding: var(--e3);
    border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta); border-radius: var(--r-controle); cursor: pointer;
  }
  .texto:hover { border-color: var(--marca); }
  .titulo { font-weight: 650; }
  .meta { color: var(--grafite); font-size: var(--t-1); }
  .cob { display: flex; align-items: center; gap: 8px; font-size: var(--t-1); color: var(--grafite); font-variant-numeric: tabular-nums; }
  .cob .barra { flex: 1; height: 4px; border-radius: 2px; background: linear-gradient(90deg, var(--marca) var(--p), var(--superficie-2) var(--p)); }
  .mais { display: block; margin: var(--e4) auto 0; }
  .nota { color: var(--grafite); font-size: var(--t-1); }
  .erro { color: var(--nota-1-texto, var(--tinta)); }

  .leitor header { margin-bottom: var(--e3); }
  .legenda { display: flex; gap: var(--e3); font-size: var(--t-1); color: var(--grafite); margin: var(--e2) 0 0; }
  .legenda .nova { text-decoration: underline 2px dotted var(--marca); text-underline-offset: 4px; }
  .legenda .estudando { background: var(--marca-suave); padding: 0 4px; border-radius: 3px; }
  audio { width: 100%; margin-bottom: var(--e3); }
  .corpo { font-size: 1.18rem; line-height: 1.85; max-width: 68ch; }
  .corpo p { margin: 0 0 1em; }
  .palavra {
    font: inherit; color: inherit; background: none; border: 0; padding: 0 1px; margin: 0; cursor: pointer; border-radius: 3px;
  }
  .palavra.nova { text-decoration: underline 2px dotted var(--marca); text-underline-offset: 5px; }
  .palavra.estudando { background: var(--marca-suave); }
  .palavra.separada { background: var(--marca); color: var(--marca-tinta); text-decoration: none; }
  .palavra.atual { outline: 2px solid var(--foco); outline-offset: 1px; }
  .palavra:hover { background: var(--superficie-2); }
  .traducao { color: var(--grafite); max-width: 68ch; margin-top: var(--e3); border-left: 3px solid var(--linha); padding-left: var(--e3); }
  .creditos { color: var(--grafite); font-size: var(--t-1); margin-top: var(--e5); }
  .creditos a { color: var(--marca); }

  .painel {
    position: fixed; right: var(--e4); bottom: var(--e4); width: min(380px, calc(100vw - 2 * var(--e4)));
    background: var(--superficie); border: 1px solid var(--linha); border-radius: var(--r-cartao, 14px); padding: var(--e4);
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.25); z-index: 20; max-height: 70vh; overflow: auto;
  }
  .painel .cab { display: flex; align-items: baseline; gap: var(--e2); }
  .painel .cab strong { font-size: var(--t2); }
  .painel .ipa { color: var(--grafite); }
  .painel .fechar { margin-left: auto; background: none; border: 0; color: var(--grafite); font-size: 1.4rem; cursor: pointer; }
  .estado-palavra { color: var(--grafite); font-size: var(--t-1); margin: var(--e1) 0 var(--e2); }
  .sentidos { list-style: none; padding: 0; margin: 0 0 var(--e3); display: grid; gap: var(--e2); }
  .sentidos li { display: grid; gap: 2px; }
  .classe { font-size: var(--t-1); color: var(--grafite); }
  .def { color: var(--grafite); font-size: var(--t-1); }
  .acoes-painel { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .acoes-painel .marcado { filter: saturate(0.6); }
  .barra-fabrica {
    position: fixed; left: 50%; transform: translateX(-50%); bottom: var(--e4); z-index: 15;
    display: flex; gap: var(--e3); align-items: center; background: var(--tinta); color: var(--papel);
    padding: 10px 10px 10px 18px; border-radius: 999px; max-width: calc(100vw - 2 * var(--e4));
  }
  .barra-fabrica span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @media (max-width: 700px) {
    .painel { right: 0; left: 0; bottom: 0; width: auto; border-radius: 14px 14px 0 0; }
    .barra-fabrica { bottom: 76px; }
  }
</style>
