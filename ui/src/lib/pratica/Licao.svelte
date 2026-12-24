<!--
  Lição do seu material: um texto colado ou um arquivo (.txt, .srt, .vtt, EPUB) vira uma lição:
  quanto do texto você já conhece, as palavras novas em ordem de frequência (para guardar ou
  virar cartão, com a frase de onde vieram), o texto para ouvir frase a frase e perguntas
  geradas dele. Tudo acontece no aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import Fim from "./Fim.svelte";
  import { onDestroy, onMount } from "svelte";
  import AvisoRascunho from "../AvisoRascunho.svelte";
  import { rascunho } from "../rascunho";
  import Exercicio from "./Exercicio.svelte";
  import TocadorFrases from "./TocadorFrases.svelte";
  import PerguntasTexto from "./PerguntasTexto.svelte";
  import { lerArquivo, type Parte } from "./material";
  import { dividir, frasesDoTexto, perguntasDoTexto, type FraseTexto, type Pergunta } from "./leitura";
  import { guardarCandidato, registrar } from "./armazem";
  import { embaralhar } from "./conteudo";
  import { nivelGuardado } from "./nivel";
  import { levarAVista } from "./vista";
  import { nucleo } from "../nucleo";
  import { ehNome } from "../idioma/palavrasDoDia";
  import { comNegrito, definicaoMaisSimples, glosas, verbete } from "../idioma/fabrica";
  import { appConhece, cobertura, conhecimento, lema, recalcular, type Conhecimento, type Cobertura } from "../idioma/conhecidas";
  import { frequencia, textos } from "../idioma/pacote";

  let { onvoltar }: { onvoltar: () => void } = $props();
  // o texto colado volta se a pessoa sair sem montar a lição, ou se o app fechar no meio
  const guardado = rascunho<string>("licao");
  let colado = $state(guardado.ler() ?? "");
  let voltou = $state(!!guardado.ler());
  onDestroy(() => guardado.soltar());
  let partes = $state<Parte[]>([]);
  let parte = $state<Parte | null>(null);
  let erro = $state("");
  let k = $state.raw<Conhecimento | null>(null);
  let cob = $state<Cobertura | null>(null);
  let novas = $state<{ lema: string; forma: string; frase: string; posto: number }[]>([]);
  let escolhidas = $state(new Set<string>());
  let guardadas = $state(new Set<string>());
  let frases = $state.raw<FraseTexto[]>([]);
  let perguntas = $state<Pergunta[] | null>(null);
  let resultado = $state<{ acertos: number; total: number } | null>(null);
  /** os cartões prontos, para conferir antes de criar */
  interface Novo { lema: string; frente: string; frase: string; pt: string; verso: string }
  let previa = $state<Novo[] | null>(null);
  let semSentido = $state<string[]>([]);
  let ocupado = $state(false);
  let criados = $state<{ n: number; desfazer: number; baralho: string; lemas: string[] } | null>(null);
  let recado = $state("");
  let caixaPrevia = $state<HTMLElement>();
  $effect(() => { if (previa) void levarAVista(() => caixaPrevia); });
  /** até que posto (das mais comuns) as palavras já contam como conhecidas */
  let teto = 300;
  const POSTOS = [300, 800, 2000, 5000];
  let carregando = $state(false);

  onMount(async () => { k = await conhecimento(); });

  async function abrirArquivo(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    erro = ""; carregando = true;
    try {
      partes = await lerArquivo(f);
      if (!partes.length) erro = "Não achei texto neste arquivo.";
      else if (partes.length === 1) await abrir(partes[0]);
    } catch (x) { erro = `Não consegui abrir ${f.name}: ${(x as Error).message}`; }
    carregando = false;
  }
  let montando = $state(false);
  async function abrir(p: Parte) {
    montando = true; erro = "";
    try { await montar(p); } catch (x) { erro = `A lição não montou: ${(x as Error).message}`; } finally { montando = false; }
  }
  async function montar(p: Parte) {
    if (!k) k = await conhecimento();
    // lições longas demais ficam lentas e cansativas: usa os primeiros ~1.500 palavras
    const ws = p.texto.split(/(\s+)/);
    const texto = ws.length > 3000 ? ws.slice(0, 3000).join("") : p.texto;
    parte = { ...p, texto };
    cob = cobertura(texto, k);
    const freq = await frequencia();
    // "the", "and" e "for" não são palavras novas para ninguém: as do nível da pessoa para baixo ficam de fora
    teto = POSTOS[(await nivelGuardado() ?? 1) - 1];
    const fs = dividir(texto);
    // só com maiúscula, e no meio da frase: é nome (Mary, Boston)
    const soltas = texto.match(/[A-Za-z][A-Za-z'-]+/g) ?? [];
    const comMinuscula = new Set(soltas.filter((w) => /^[a-z]/.test(w)).map((w) => w.toLowerCase()));
    const noMeio = new Set([...texto.matchAll(/[a-z,;]\s+([A-Z][A-Za-z'-]+)/g)].map((m) => m[1].toLowerCase()));
    const nome = (w: string) => ehNome(w) || (/^[A-Z]/.test(w) && !comMinuscula.has(w.toLowerCase()) && noMeio.has(w.toLowerCase()));
    frases = fs.map((f) => ({ ...f, url: null }));
    const vistos = new Set<string>();
    const lista: typeof novas = [];
    for (const f of fs) for (const w of f.t.match(/[A-Za-z][A-Za-z'-]+/g) ?? []) {
      const l = lema(w);
      if (vistos.has(l) || k.estado(w) !== "nova" || l.length < 3 || nome(w) || Math.min(freq.get(l) ?? 99999, freq.get(w.toLowerCase()) ?? 99999) <= teto) continue;
      vistos.add(l);
      lista.push({ lema: l, forma: w, frase: f.t, posto: freq.get(l) ?? 99999 });
    }
    novas = lista.sort((a, b) => a.posto - b.posto);
    escolhidas = new Set(novas.slice(0, 10).filter((n) => n.posto < 20000).map((n) => n.lema));
    perguntas = null; resultado = null; previa = null; criados = null; recado = "";
  }
  const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  async function montarPrevia() {
    const freq = await frequencia();
    const l: Novo[] = [], sem: string[] = [];
    for (const n of novas.filter((x) => escolhidas.has(x.lema))) {
      const v = await verbete(n.lema), pt = glosas(v, 3).join(" / ");
      if (!pt) { sem.push(n.lema); continue; }
      const def = definicaoMaisSimples(v?.sentidos.find((s) => s.pt.length)?.defs ?? [], freq);
      l.push({ lema: n.lema, frase: n.frase, pt, frente: comNegrito(n.frase, n.forma), verso: `<b>${escapar(n.lema)}</b>${v?.ipa ? ` ${escapar(v.ipa)}` : ""}<br>${def ? `(${escapar(def)}) ` : ""}${escapar(pt)}` });
    }
    semSentido = sem; previa = l; recado = "";
  }
  async function criar() {
    if (!previa?.length || ocupado) return;
    ocupado = true; recado = "";
    const lista = previa, baralho = "Ritfer::Lições", etiquetas = ["ritfer-licao"];
    let feitos = 0;
    try {
      let desfazer = 1;
      try {
        await nucleo.notasCriar(baralho, { estoque: 0 }, lista.map((n) => ({ campos: [n.frente, n.verso], etiquetas })));
        feitos = lista.length;
      } catch (e) {
        // o núcleo instalado é anterior a criar várias de uma vez: uma por uma, e o desfazer volta todas
        if (!/anterior/.test((e as Error).message)) throw e;
        for (const n of lista) { await nucleo.notaCriar(baralho, n.frente, n.verso, etiquetas); feitos++; }
        desfazer = feitos;
      }
      criados = { n: feitos, desfazer, baralho, lemas: lista.map((n) => n.lema) };
      previa = null;
    } catch (e) {
      recado = `${feitos ? `${feitos} de ${lista.length} foram criados. ` : ""}Não deu: ${(e as Error).message}`;
      if (feitos) { criados = { n: feitos, desfazer: feitos, baralho, lemas: lista.slice(0, feitos).map((n) => n.lema) }; previa = null; }
    }
    if (criados) {
      // a palavra que virou cartão deixa de ser nova
      const l = new Set(criados.lemas);
      novas = novas.filter((n) => !l.has(n.lema));
      escolhidas = new Set([...escolhidas].filter((x) => !l.has(x)));
      k = await recalcular();
      if (parte) cob = cobertura(parte.texto, k);
    }
    ocupado = false;
  }
  async function desfazerCriados() {
    if (!criados || ocupado) return;
    ocupado = true;
    try {
      for (let n = 0; n < criados.desfazer; n++) if (!(await nucleo.desfazer()).ok) throw new Error("não há mais o que desfazer");
      k = await recalcular();
      const p = parte;
      if (p) await abrir(p);
      recado = "Os cartões saíram.";
    } catch (e) { recado = `O desfazer não deu: ${(e as Error).message}`; }
    ocupado = false;
  }
  async function guardarEscolhidas() {
    for (const n of novas.filter((x) => escolhidas.has(x.lema))) await guardarCandidato({ lema: n.lema, forma: n.forma, frase: n.frase, fonte: `Lição: ${parte!.titulo}` });
    guardadas = new Set([...guardadas, ...escolhidas]);
  }
  async function fazerPerguntas() {
    const outros = embaralhar((await textos()).filter((t) => !t.fonte)).slice(0, 4).map((t) => frasesDoTexto(t).map((f) => f.t));
    resultado = null;
    perguntas = perguntasDoTexto(frases.map((f) => f.t), outros, 5);
  }
  async function fim(acertos: number, total: number) {
    resultado = { acertos, total }; perguntas = null;
    await registrar({ tipo: "tema", item: parte!.titulo, ok: total > 0 && acertos / total >= 0.7, detalhe: { acertos, total, pct: cob?.pct } });
  }
  function alternar(l: string) { const s = new Set(escolhidas); if (s.has(l)) s.delete(l); else s.add(l); escolhidas = s; }
</script>

<Exercicio titulo={parte ? parte.titulo : "Lição do seu material"} onvoltar={parte ? () => (parte = null) : onvoltar} voltar={parte ? "Lição" : "Praticar"}
  dica="Cole um texto ou abra um arquivo .txt, .srt, .vtt ou EPUB (livro sem DRM). O arquivo é lido no aparelho e não vai para lugar nenhum. Textos muito longos usam só o começo (cerca de 1.500 palavras).">
  {#if !parte}
    {@const curto = colado.trim().split(/\s+/).length < 20}
    <div>
      <h2 class="v-pergunta">Faça uma lição do que você lê</h2>
      <p class="v-explica">As palavras novas viram cartões, e o texto ganha perguntas. Nada sai do aparelho.</p>
    </div>
    {#if voltou}<AvisoRascunho texto="O texto que você colou está aqui." ondescartar={() => { guardado.apagar(); colado = ""; voltou = false; }} />{/if}
    <label class="v-campo"><span>Texto em {lingua.nome}</span>
      <textarea bind:value={colado} oninput={() => guardado.guardar(colado.trim() ? colado : null)} rows="8" lang={lingua.id} placeholder="Cole aqui, com pelo menos 20 palavras"></textarea></label>
    <div class="fazer">
      <button class="v-grande" disabled={curto || montando} aria-busy={montando} onclick={() => abrir({ titulo: "Texto colado", texto: colado.trim(), palavras: colado.trim().split(/\s+/).length })}>{montando ? "Montando…" : "Montar a lição"}</button>
      <label class="v-quieto v-arquivo">Abrir um arquivo (.txt, .srt, EPUB)<input type="file" accept=".txt,.srt,.vtt,.epub,text/plain,application/epub+zip" onchange={abrirArquivo} /></label>
    </div>
    {#if carregando}<p class="v-traducao" role="status">Abrindo…</p>{/if}
    {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
    {#if partes.length > 1}
      <section class="v-secao">
        <h2>Escolha uma parte</h2>
        <ul class="v-linhas">{#each partes as p, n (n)}<li><button onclick={() => abrir(p)}><span>{p.titulo}</span><small>{p.palavras.toLocaleString("pt-BR")} palavras</small></button></li>{/each}</ul>
      </section>
    {/if}
  {:else}
    {#if cob && k && !appConhece(k)}
      <!-- sem o teste nem cartões, a porcentagem mediria o app, e não a pessoa -->
      <div>
        <h2 class="v-pergunta">{cob.total.toLocaleString("pt-BR")} palavras para ler</h2>
        <p class="v-explica">{novas.length ? `${novas.length} delas são menos comuns. Faça o teste de palavras para saber quanto do texto você já conhece.` : "Só palavras muito comuns."}</p>
      </div>
    {:else if cob}
      <div>
        <h2 class="v-pergunta">Você conhece {Math.round(cob.pct)}% das palavras</h2>
        <p class="v-explica">{cob.pct >= 98 ? "Leitura fácil: dá para ler sem parar." : cob.pct >= 95 ? "Bom para aprender lendo: poucas palavras novas." : cob.pct >= 90 ? "Exigente: vale ler com o dicionário." : "Difícil para agora: muitas palavras novas por linha."}</p>
      </div>
    {/if}
    <TocadorFrases {frases} />
    <section class="v-secao">
      <h2>{novas.length ? `${novas.length} ${novas.length === 1 ? "palavra nova" : "palavras novas"}` : "Nenhuma palavra nova"}</h2>
      {#if novas.length}
        <p class="v-traducao">Das mais comuns para as mais raras. Escolha as que viram cartão.</p>
        <div class="v-fichas" role="group" aria-label="Palavras novas" lang={lingua.id}>
          {#each novas.slice(0, 40) as n (n.lema)}<button aria-pressed={escolhidas.has(n.lema)} title={guardadas.has(n.lema) ? "Já guardada" : undefined} onclick={() => alternar(n.lema)}>{n.lema}</button>{/each}
        </div>
        <div class="fazer">
          <button class="v-contorno" disabled={!escolhidas.size} onclick={montarPrevia}>{!escolhidas.size ? "Escolha as palavras" : escolhidas.size === 1 ? "Criar 1 cartão" : `Criar ${escolhidas.size} cartões`}</button>
          {#if escolhidas.size}<button class="v-quieto" disabled={[...escolhidas].every((l) => guardadas.has(l))} onclick={guardarEscolhidas}>{[...escolhidas].every((l) => guardadas.has(l)) ? "Guardadas" : "Guardar para depois"}</button>{/if}
        </div>
      {/if}
      {#if previa}
        <div class="previa" bind:this={caixaPrevia}>
          <h3>{previa.length === 1 ? "O cartão" : `Os ${previa.length} cartões`}, com a frase do seu texto</h3>
          <ul>{#each previa as n (n.lema)}<li><span lang={lingua.id}>{@html n.frente}</span><em>{n.pt}</em></li>{/each}</ul>
          {#if semSentido.length}<p class="v-traducao">Sem tradução no dicionário, ficam de fora: <span lang={lingua.id}>{semSentido.join(", ")}</span>.</p>{/if}
          <button class="v-grande" onclick={criar} disabled={ocupado || !previa.length}>{ocupado ? "Criando…" : previa.length === 1 ? "Criar" : `Criar os ${previa.length}`}</button>
          <button class="v-quieto" onclick={() => (previa = null)} disabled={ocupado}>Cancelar</button>
        </div>
      {/if}
      {#if criados}<p class="v-traducao" role="status">{criados.n === 1 ? "1 cartão criado" : `${criados.n} cartões criados`} em {criados.baralho}. <button class="v-elo" onclick={desfazerCriados} disabled={ocupado}>Desfazer</button></p>{/if}
      {#if recado}<p class="v-traducao" role="status">{recado}</p>{/if}
    </section>
    {#if perguntas}
      {#if perguntas.length}<PerguntasTexto {perguntas} onfim={fim} />{:else}<p class="v-traducao">Texto curto demais para perguntas.</p>{/if}
    {:else if resultado}
      <Fim numero="{resultado.acertos} de {resultado.total}" titulo="perguntas certas" certas={resultado.acertos} total={resultado.total}>
        {#snippet acoes()}
          <button class="v-grande" onclick={fazerPerguntas}>Outras perguntas</button>
          <button class="v-quieto" onclick={() => { guardado.apagar(); colado = ""; voltou = false; parte = null; }}>Outro texto</button>
        {/snippet}
      </Fim>
    {:else}
      <button class="v-grande" onclick={fazerPerguntas}>Responder às perguntas</button>
    {/if}
  {/if}
</Exercicio>

<style>
  .fazer { display: grid; gap: 4px; }
  .previa { margin-top: 18px; display: grid; gap: 4px; }
  .previa h3 { margin: 0 0 6px; font-size: 1.0625rem; }
  .previa ul { list-style: none; margin: 0 0 12px; padding: 0; }
  .previa li { padding: 10px 0; border-bottom: 1px solid var(--linha); line-height: 1.4; }
  .previa em { display: block; font-style: normal; font-size: 0.9375rem; color: var(--grafite); }
</style>
