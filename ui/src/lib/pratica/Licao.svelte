<!--
  Lição do seu material: um texto colado ou um arquivo (.txt, .srt, .vtt, EPUB) vira uma lição:
  quanto do texto você já conhece, as palavras novas em ordem de frequência (para guardar ou
  virar cartão, com a frase de onde vieram), o texto para ouvir frase a frase e perguntas
  geradas dele. Tudo acontece no aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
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
  {#snippet lado()}
    {#if parte && cob}
      <section class="bloco">
        <h2>Você conhece {cob.pct}% das palavras</h2>
        <p>{cob.pct >= 98 ? "Leitura fácil: dá para ler sem parar." : cob.pct >= 95 ? "Bom para aprender lendo: poucas palavras novas." : cob.pct >= 90 ? "Exigente: vale ler com o dicionário." : "Difícil para agora: muitas palavras novas por linha."}</p>
        <p>{novas.length} palavras novas.</p>
      </section>
    {/if}
  {/snippet}
  {#if !parte}
    <section class="bloco">
      <label for="licao-texto">Cole um texto em inglês</label>
      <textarea id="licao-texto" bind:value={colado} rows="8" lang="en"></textarea>
      <div class="acoes">
        <button class="botao principal" disabled={colado.trim().split(/\s+/).length < 20} onclick={() => abrir({ titulo: "Texto colado", texto: colado.trim(), palavras: colado.trim().split(/\s+/).length })}>Montar a lição</button>
        <label class="botao arquivo">Abrir um arquivo<input type="file" accept=".txt,.srt,.vtt,.epub,text/plain,application/epub+zip" onchange={abrirArquivo} /></label>
      </div>
      {#if carregando}<p>Abrindo…</p>{/if}
      {#if erro}<p role="alert">{erro}</p>{/if}
    </section>
    {#if partes.length > 1}
      <section class="bloco">
        <h2>Escolha uma parte</h2>
        <ul class="partes">{#each partes as p, n (n)}<li><button class="item" onclick={() => abrir(p)}><strong>{p.titulo}</strong><span>{p.palavras} palavras</span></button></li>{/each}</ul>
      </section>
    {/if}
  {:else}
    <section class="bloco">
      <h2>Palavras novas, das mais comuns para as mais raras</h2>
      {#if !novas.length}<p>Nenhuma palavra nova: você conhece tudo neste texto.</p>{/if}
      <ul class="novas">
        {#each novas.slice(0, 40) as n (n.lema)}
          <li><label class:marcada={escolhidas.has(n.lema)}><input type="checkbox" checked={escolhidas.has(n.lema)} onchange={() => alternar(n.lema)} /> <span lang="en">{n.lema}</span>{#if guardadas.has(n.lema)} ✓{/if}</label></li>
        {/each}
      </ul>
      <div class="acoes">
        <button class="botao principal" disabled={!escolhidas.size} onclick={() => (fabrica = [...escolhidas])}>Criar cartões ({escolhidas.size})</button>
        <button class="botao" disabled={!escolhidas.size} onclick={guardarEscolhidas}>Guardar para depois</button>
      </div>
    </section>
    <section class="bloco">
      <h2>O texto</h2>
      <TocadorFrases {frases} />
    </section>
    {#if perguntas}
      {#if perguntas.length}<PerguntasTexto {perguntas} onfim={fim} />{:else}<p>Texto curto demais para perguntas.</p>{/if}
    {:else if resultado}
      <section class="bloco"><h2>{resultado.acertos} de {resultado.total} certas</h2><button class="botao" onclick={fazerPerguntas}>Outras perguntas</button></section>
    {:else}
      <button class="botao principal" onclick={fazerPerguntas}>Responder às perguntas</button>
    {/if}
  {/if}
</Exercicio>
{/if}

<style>
  label[for="licao-texto"] { font-weight: 600; }
  textarea { font: inherit; font-size: var(--t0); padding: 10px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); width: 100%; box-sizing: border-box; }
  .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .arquivo { position: relative; }
  .arquivo input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .partes { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--e2); max-height: 50vh; overflow-y: auto; }
  .item { width: 100%; text-align: left; font: inherit; color: var(--tinta); background: var(--papel); border: 0; border-radius: var(--r-controle); padding: var(--e2) var(--e3); cursor: pointer; display: flex; justify-content: space-between; gap: var(--e2); }
  .item span { color: var(--grafite); font-size: var(--t-1); }
  .novas { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  .novas label { display: inline-flex; gap: 6px; align-items: center; padding: 4px 10px; border-radius: 999px; box-shadow: inset 0 0 0 1px var(--linha-forte); cursor: pointer; }
  .novas label.marcada { box-shadow: inset 0 0 0 2px var(--marca); }
</style>
