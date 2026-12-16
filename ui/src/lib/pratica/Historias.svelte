<!--
  Histórias com perguntas e Rádio. Histórias: ler e ouvir um texto frase a frase e responder a
  perguntas geradas do próprio texto. Rádio: os textos do nível tocam um atrás do outro, sem o
  texto na tela, com duas perguntas no fim de cada um.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import TocadorFrases from "./TocadorFrases.svelte";
  import PerguntasTexto from "./PerguntasTexto.svelte";
  import { embaralhar, textosAudio } from "./conteudo";
  import { frasesDoTexto, perguntasDoTexto, dividir, type FraseTexto, type Pergunta } from "./leitura";
  import { eventos, registrar } from "./armazem";
  import { parar } from "./audio";
  import { textos, type Texto } from "../idioma/pacote";

  let { filtro, radio = false, onvoltar, onrecontar }: { filtro?: string; radio?: boolean; onvoltar: () => void; onrecontar?: (textoId: string) => void } = $props();

  let todos = $state<Texto[]>([]);
  let comAudio = $state(new Set<string>());
  let lidos = $state(new Map<string, boolean>());
  const [temaF, nivelF] = untrack(() => filtro ?? "").split("|");
  let nivel = $state(nivelF || "A1");
  let tema = $state(temaF || "todos");
  let t = $state<Texto | null>(null);
  let frases = $state<FraseTexto[]>([]);
  let atual = $state(-1);
  let mostrarPt = $state(false);
  let perguntas = $state<Pergunta[] | null>(null);
  let resultado = $state<{ acertos: number; total: number } | null>(null);
  let tocandoRadio = $state(false);
  let mostrarTextoRadio = $state(false);
  let placarRadio = $state({ acertos: 0, total: 0, textos: 0 });

  onMount(async () => {
    const [ts, m, evs] = await Promise.all([textos(), textosAudio(), eventos({ tipo: radio ? "radio" : "historia" })]);
    todos = ts.filter((x) => x.fonte === "Ritfer");
    comAudio = new Set(Object.keys(m));
    lidos = new Map(evs.map((e) => [e.item, e.ok]));
  });

  const TEMAS = $derived([...new Set(todos.map((x) => x.tema).filter(Boolean))] as string[]);
  const lista = $derived(todos.filter((x) => x.nivel === nivel && (tema === "todos" || x.tema === tema))
    .sort((a, b) => Number(lidos.has(a.id)) - Number(lidos.has(b.id)) || Number(comAudio.has(b.id)) - Number(comAudio.has(a.id)) || a.num_palavras - b.num_palavras));

  async function abrir(x: Texto) {
    parar();
    t = x; atual = -1; mostrarPt = false; perguntas = null; resultado = null;
    frases = await frasesDoTexto(x);
    scrollTo(0, 0);
  }
  function montarPerguntas(quantas: number) {
    if (!t) return;
    const outros = embaralhar(todos.filter((x) => x.id !== t!.id && x.nivel === t!.nivel)).slice(0, 4).map((x) => dividir(x.texto_en).map((f) => f.t));
    perguntas = perguntasDoTexto(frases.map((f) => f.t), outros, quantas);
  }
  async function fimDasPerguntas(acertos: number, total: number) {
    resultado = { acertos, total };
    perguntas = null;
    const ok = total > 0 && acertos / total >= 0.7;
    await registrar({ tipo: radio ? "radio" : "historia", item: t!.id, ok, novo: !lidos.has(t!.id), detalhe: { tema: t!.tema, nivel: t!.nivel, acertos, total } });
    lidos = new Map(lidos).set(t!.id, ok);
    if (radio) {
      placarRadio = { acertos: placarRadio.acertos + acertos, total: placarRadio.total + total, textos: placarRadio.textos + 1 };
      if (tocandoRadio) void proximoRadio();
    }
  }

  // ------------------------------------------------ rádio
  async function proximoRadio() {
    const fila = lista.filter((x) => comAudio.has(x.id));
    const prox = fila.find((x) => !lidos.has(x.id)) ?? embaralhar(fila)[0];
    if (!prox) { tocandoRadio = false; return; }
    await abrir(prox);
    tocandoRadio = true;
  }
  function pararRadio() { tocandoRadio = false; parar(); t = null; }
</script>

<Exercicio titulo={radio ? "Rádio" : t ? t.titulo : "Histórias com perguntas"} onvoltar={t && !radio ? () => { parar(); t = null; } : radio && tocandoRadio ? pararRadio : onvoltar}
  voltar={t && !radio ? "Histórias" : radio && tocandoRadio ? "Rádio" : "Praticar"}
  dica={radio ? "Os textos do nível tocam um depois do outro, sem o texto na tela. No fim de cada um, duas perguntas; depois o próximo começa sozinho." : "Ouça frase a frase (toque numa frase para repetir só ela) e responda às perguntas geradas do texto."}>
  {#if !t}
    <div class="filtros">
      <div class="chips" role="radiogroup" aria-label="Nível">
        {#each ["A1", "A2", "B1"] as n (n)}<button role="radio" aria-checked={nivel === n} class:marcado={nivel === n} onclick={() => (nivel = n)}>{n}</button>{/each}
      </div>
      <select bind:value={tema} aria-label="Tema">
        <option value="todos">Todos os temas</option>
        {#each TEMAS as x (x)}<option value={x}>{x}</option>{/each}
      </select>
    </div>
    {#if radio}
      <section class="bloco">
        <p>{lista.filter((x) => comAudio.has(x.id)).length} textos com áudio neste nível e tema.</p>
        {#if placarRadio.textos}<p>Nesta sessão: {placarRadio.textos} textos, {placarRadio.acertos} de {placarRadio.total} perguntas certas.</p>{/if}
        <button class="botao principal" onclick={proximoRadio} disabled={!lista.some((x) => comAudio.has(x.id))}>Ligar o rádio</button>
        {#if !lista.some((x) => comAudio.has(x.id))}<p>Ainda não há textos com áudio gravado neste filtro.</p>{/if}
      </section>
    {:else}
      <ul class="lista">
        {#each lista.slice(0, 60) as x (x.id)}
          <li><button class="item" onclick={() => abrir(x)}>
            <strong lang="en">{x.titulo}</strong>
            <span>{x.tema} · {x.num_palavras} palavras{comAudio.has(x.id) ? " · com áudio" : ""}{lidos.has(x.id) ? (lidos.get(x.id) ? " · feito ✓" : " · feito") : ""}</span>
          </button></li>
        {/each}
      </ul>
    {/if}
  {:else}
    <section class="bloco">
      {#if radio}
        <p class="tit-radio" lang="en">{t.titulo} <span>({t.tema})</span></p>
        <label class="troca"><input type="checkbox" bind:checked={mostrarTextoRadio} /> Mostrar o texto</label>
      {/if}
      {#key t.id}
        <TocadorFrases {frases} bind:atual mostrarTexto={!radio || mostrarTextoRadio} comecar={radio} onfim={radio ? () => montarPerguntas(2) : undefined} />
      {/key}
      {#if radio && tocandoRadio && !perguntas && !resultado}
        <div class="acoes"><button class="botao" onclick={() => montarPerguntas(2)}>Ir para as perguntas</button><button class="botao" onclick={pararRadio}>Desligar</button></div>
      {/if}
      {#if !radio && t.texto_pt}
        <label class="troca"><input type="checkbox" bind:checked={mostrarPt} /> Mostrar a tradução</label>
        {#if mostrarPt}<p class="pt">{t.texto_pt}</p>{/if}
      {/if}
      {#if !radio && !perguntas && !resultado}<button class="botao principal" onclick={() => montarPerguntas(4)}>Responder às perguntas</button>{/if}
    </section>
    {#if perguntas}
      {#if perguntas.length}<PerguntasTexto {perguntas} onfim={fimDasPerguntas} />
      {:else}<p>Este texto é curto demais para perguntas.</p>{/if}
    {/if}
    {#if resultado && !radio}
      <section class="bloco">
        <h2>{resultado.acertos} de {resultado.total} certas</h2>
        <div class="acoes">
          {#if lista.find((x) => !lidos.has(x.id))}<button class="botao principal" onclick={() => abrir(lista.find((x) => !lidos.has(x.id))!)}>Próximo texto</button>{/if}
          {#if onrecontar && t && t.palavras_chave.length >= 3}<button class="botao" onclick={() => onrecontar(t!.id)} title="Conte a história de novo com as suas palavras, usando as palavras-chave">Recontar esta história</button>{/if}
          <button class="botao" onclick={() => { t = null; }}>Escolher outro</button>
        </div>
      </section>
    {/if}
    <p class="credito">Texto do Ritfer (CC0); áudio gerado com Kokoro-82M.</p>
  {/if}
</Exercicio>

<style>
  .filtros { display: flex; flex-wrap: wrap; gap: var(--e3); align-items: center; }
  .chips { display: inline-flex; gap: 4px; }
  .chips button { font: inherit; font-weight: 620; border: 0; border-radius: 999px; padding: 6px 14px; background: var(--superficie); color: var(--grafite); cursor: pointer; box-shadow: inset 0 0 0 1px var(--linha-forte); }
  .chips button.marcado { background: var(--marca); color: var(--marca-tinta); box-shadow: none; }
  select { font: inherit; padding: 8px 12px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--superficie); color: var(--tinta); }
  .lista { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: var(--e2); }
  .item { width: 100%; text-align: left; font: inherit; color: var(--tinta); background: var(--superficie); border: 0; border-radius: var(--r-controle); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); cursor: pointer; display: grid; gap: 2px; }
  .item span { color: var(--grafite); font-size: var(--t-1); }
  .item:hover { background: var(--superficie-2); }
  .troca { display: inline-flex; gap: 6px; align-items: center; color: var(--grafite); }
  .pt { white-space: pre-line; color: var(--grafite) !important; font-size: var(--t0) !important; max-width: 70ch; }
  .tit-radio { font-size: var(--t2) !important; color: var(--tinta) !important; font-weight: 650; }
  .tit-radio span { color: var(--grafite); font-weight: 400; font-size: var(--t0); }
  .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .bloco > .botao { justify-self: start; }
  .credito { color: var(--grafite); font-size: var(--t-1); margin-top: var(--e3); }
</style>
