<!--
  Lição do seu material: um texto colado ou um arquivo (.txt, .srt, .vtt, EPUB) vira uma lição:
  quanto do texto você já conhece, as palavras novas em ordem de frequência (para guardar ou
  virar cartão, com a frase de onde vieram), o texto para ouvir frase a frase e perguntas
  geradas dele. Tudo acontece no aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Fim from "./Fim.svelte";
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import TocadorFrases from "./TocadorFrases.svelte";
  import PerguntasTexto from "./PerguntasTexto.svelte";
  import Fabrica from "../idioma/Fabrica.svelte";
  import { lerArquivo, type Parte } from "./material";
  import { dividir, perguntasDoTexto, type FraseTexto, type Pergunta } from "./leitura";
  import { guardarCandidato, registrar } from "./armazem";
  import { embaralhar } from "./conteudo";
  import { cobertura, conhecimento, lema, type Conhecimento, type Cobertura } from "../idioma/conhecidas";
  import { frequencia, textos } from "../idioma/pacote";

  let { onvoltar }: { onvoltar: () => void } = $props();
  let colado = $state("");
  let partes = $state<Parte[]>([]);
  let parte = $state<Parte | null>(null);
  let erro = $state("");
  let k = $state<Conhecimento | null>(null);
  let cob = $state<Cobertura | null>(null);
  let novas = $state<{ lema: string; forma: string; frase: string; posto: number }[]>([]);
  let escolhidas = $state(new Set<string>());
  let guardadas = $state(new Set<string>());
  let frases = $state<FraseTexto[]>([]);
  let perguntas = $state<Pergunta[] | null>(null);
  let resultado = $state<{ acertos: number; total: number } | null>(null);
  let fabrica = $state<string[] | null>(null);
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
  async function abrir(p: Parte) {
    if (!k) k = await conhecimento();
    // lições longas demais ficam lentas e cansativas: usa os primeiros ~1.500 palavras
    const ws = p.texto.split(/(\s+)/);
    const texto = ws.length > 3000 ? ws.slice(0, 3000).join("") : p.texto;
    parte = { ...p, texto };
    cob = cobertura(texto, k);
    const freq = await frequencia();
    const fs = dividir(texto);
    frases = fs.map((f) => ({ ...f, url: null }));
    const vistos = new Set<string>();
    const lista: typeof novas = [];
    for (const f of fs) for (const w of f.t.match(/[A-Za-z][A-Za-z'-]+/g) ?? []) {
      const l = lema(w);
      if (vistos.has(l) || k.estado(w) !== "nova" || l.length < 3) continue;
      vistos.add(l);
      lista.push({ lema: l, forma: w, frase: f.t, posto: freq.get(l) ?? 99999 });
    }
    novas = lista.sort((a, b) => a.posto - b.posto);
    escolhidas = new Set(novas.slice(0, 10).filter((n) => n.posto < 20000).map((n) => n.lema));
    perguntas = null; resultado = null;
  }
  async function guardarEscolhidas() {
    for (const n of novas.filter((x) => escolhidas.has(x.lema))) await guardarCandidato({ lema: n.lema, forma: n.forma, frase: n.frase, fonte: `Lição: ${parte!.titulo}` });
    guardadas = new Set([...guardadas, ...escolhidas]);
  }
  async function fazerPerguntas() {
    const outros = embaralhar((await textos()).filter((t) => t.fonte === "Ritfer")).slice(0, 4).map((t) => dividir(t.texto_en).map((f) => f.t));
    perguntas = perguntasDoTexto(frases.map((f) => f.t), outros, 5);
  }
  async function fim(acertos: number, total: number) {
    resultado = { acertos, total }; perguntas = null;
    await registrar({ tipo: "tema", item: parte!.titulo, ok: total > 0 && acertos / total >= 0.7, detalhe: { acertos, total, pct: cob?.pct } });
  }
  function alternar(l: string) { const s = new Set(escolhidas); if (s.has(l)) s.delete(l); else s.add(l); escolhidas = s; }
</script>

{#if fabrica && k}
  <Fabrica alvos={fabrica} conhecimento={k} onfim={(k2) => { k = k2; fabrica = null; if (parte) void abrir(parte); }} onvoltar={() => (fabrica = null)} />
{:else}
<Exercicio titulo={parte ? parte.titulo : "Lição do seu material"} onvoltar={parte ? () => (parte = null) : onvoltar} voltar={parte ? "Lição" : "Praticar"}
  dica="Cole um texto ou abra um arquivo .txt, .srt, .vtt ou EPUB (livro sem DRM). O arquivo é lido no aparelho e não vai para lugar nenhum. Textos muito longos usam só o começo (cerca de 1.500 palavras).">
  {#if !parte}
    {@const curto = colado.trim().split(/\s+/).length < 20}
    <div>
      <h2 class="v-pergunta">Faça uma lição do que você lê</h2>
      <p class="v-explica">As palavras novas viram cartões, e o texto ganha perguntas. Nada sai do aparelho.</p>
    </div>
    <label class="v-campo"><span>Texto em inglês</span>
      <textarea bind:value={colado} rows="8" lang="en" placeholder="Cole aqui, com pelo menos 20 palavras"></textarea></label>
    <div class="fazer">
      <button class="v-grande" disabled={curto} onclick={() => abrir({ titulo: "Texto colado", texto: colado.trim(), palavras: colado.trim().split(/\s+/).length })}>Montar a lição</button>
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
    {#if cob}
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
        <div class="v-fichas" role="group" aria-label="Palavras novas" lang="en">
          {#each novas.slice(0, 40) as n (n.lema)}<button aria-pressed={escolhidas.has(n.lema)} title={guardadas.has(n.lema) ? "Já guardada" : undefined} onclick={() => alternar(n.lema)}>{n.lema}</button>{/each}
        </div>
        <div class="fazer">
          <button class="v-contorno" disabled={!escolhidas.size} onclick={() => (fabrica = [...escolhidas])}>Criar {escolhidas.size === 1 ? "1 cartão" : `${escolhidas.size} cartões`}</button>
          <button class="v-quieto" disabled={!escolhidas.size || [...escolhidas].every((l) => guardadas.has(l))} onclick={guardarEscolhidas}>{escolhidas.size && [...escolhidas].every((l) => guardadas.has(l)) ? "Guardadas" : "Guardar para depois"}</button>
        </div>
      {/if}
    </section>
    {#if perguntas}
      {#if perguntas.length}<PerguntasTexto {perguntas} onfim={fim} />{:else}<p class="v-traducao">Texto curto demais para perguntas.</p>{/if}
    {:else if resultado}
      <Fim numero="{resultado.acertos} de {resultado.total}" titulo="perguntas certas" certas={resultado.acertos} total={resultado.total}>
        {#snippet acoes()}
          <button class="v-grande" onclick={fazerPerguntas}>Outras perguntas</button>
          <button class="v-quieto" onclick={() => (parte = null)}>Outro texto</button>
        {/snippet}
      </Fim>
    {:else}
      <button class="v-grande" onclick={fazerPerguntas}>Responder às perguntas</button>
    {/if}
  {/if}
</Exercicio>
{/if}

<style>
  .fazer { display: grid; gap: 4px; }
</style>
