<!--
  Histórias com perguntas e Rádio. Histórias: ler e ouvir um texto frase a frase e responder a
  perguntas geradas do próprio texto. Rádio: os textos do nível tocam um atrás do outro, sem o
  texto na tela, com duas perguntas no fim de cada um.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Fim from "./Fim.svelte";
  import Icone from "../Icone.svelte";
  import { onMount, untrack } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Mesa from "./Mesa.svelte";
  import TocadorFrases from "./TocadorFrases.svelte";
  import PerguntasTexto from "./PerguntasTexto.svelte";
  import { embaralhar, NIVEIS } from "./conteudo";
  import { corridoDe, frasesDoTexto, perguntasDoTexto, perguntasEscritas, type FraseTexto, type Pergunta } from "./leitura";
  import { eventos, registrar } from "./armazem";
  import { parar } from "./audio";
  import { textos, type Texto } from "../idioma/pacote";

  let { filtro, radio = false, onvoltar, onrecontar }: { filtro?: string; radio?: boolean; onvoltar: () => void; onrecontar?: (textoId: string) => void } = $props();

  let todos = $state.raw<Texto[]>([]);
  let lidos = $state(new Map<string, boolean>());
  // da trilha vem o id de um texto; de outros lugares, "tema|nível"
  const pedido = untrack(() => filtro ?? ""), [temaF, nivelF] = pedido.includes("|") ? pedido.split("|") : ["", ""];
  let nivel = $state(nivelF || "A1");
  let tema = $state(temaF || "todos");
  let t = $state.raw<Texto | null>(null);
  let frases = $state.raw<FraseTexto[]>([]);
  let atual = $state(-1);
  let mostrarPt = $state(false);
  let revendo = $state(false);
  let perguntas = $state<Pergunta[] | null>(null);
  let resultado = $state<{ acertos: number; total: number } | null>(null);
  let tocandoRadio = $state(false);
  let mostrarTextoRadio = $state(false);
  let placarRadio = $state({ acertos: 0, total: 0, textos: 0 });

  onMount(async () => {
    const [ts, evs] = await Promise.all([textos(), eventos({ tipo: radio ? "radio" : "historia" })]);
    todos = ts.filter((x) => !x.fonte);
    lidos = new Map(evs.map((e) => [e.item, e.ok]));
    const x = pedido && !nivelF ? todos.find((y) => y.id === pedido) : undefined;
    if (x) { nivel = x.nivel; void abrir(x); }
  });

  const TEMAS = $derived([...new Set(todos.map((x) => x.tema).filter(Boolean))] as string[]);
  const lista = $derived(todos.filter((x) => x.nivel === nivel && (tema === "todos" || x.tema === tema))
    .sort((a, b) => Number(lidos.has(a.id)) - Number(lidos.has(b.id)) || a.n - b.n));

  async function abrir(x: Texto) {
    parar();
    // as frases antes do texto: o rádio começa a tocar assim que o tocador aparece, e sem frases
    // ele terminava na hora, sem perguntas
    const fs = frasesDoTexto(x);
    frases = fs; t = x; atual = -1; mostrarPt = false; perguntas = null; resultado = null;
    scrollTo(0, 0);
  }
  function montarPerguntas(quantas: number) {
    if (!t) return;
    const outros = embaralhar(todos.filter((x) => x.id !== t!.id && x.nivel === t!.nivel)).slice(0, 4).map((x) => frasesDoTexto(x).map((f) => f.t));
    const escritas = perguntasEscritas(t);
    // as três escritas para o texto; no rádio, uma delas
    perguntas = escritas.length ? (quantas < 3 ? embaralhar(escritas).slice(0, quantas) : escritas) : perguntasDoTexto(frases.map((f) => f.t), outros, quantas);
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
    const fila = lista;
    const prox = fila.find((x) => !lidos.has(x.id)) ?? embaralhar(fila)[0];
    if (!prox) { tocandoRadio = false; return; }
    await abrir(prox);
    tocandoRadio = true;
  }
  function pararRadio() { tocandoRadio = false; parar(); t = null; }
</script>

<Exercicio titulo={radio ? "Rádio" : t ? t.titulo : "Histórias"} onvoltar={t && !radio ? () => { parar(); t = null; } : radio && tocandoRadio ? pararRadio : onvoltar}
  voltar={t && !radio ? "Histórias" : radio && tocandoRadio ? "Desligar" : "Praticar"}
  dica={radio ? "Os textos do nível tocam um depois do outro, sem o texto na tela. No fim de cada um, duas perguntas; depois o próximo começa sozinho." : "Ouça frase a frase (toque numa frase para repetir só ela) e responda às perguntas geradas do texto."}>
  {#if !t}
    <div>
      {#if radio}<h2 class="v-pergunta">Só ouvir, sem ler</h2>{:else}<h2 class="so-leitor">Que história você quer ler?</h2>{/if}
      {#if radio}<p class="v-explica">Uma história depois da outra, com duas perguntas no fim de cada uma.</p>{/if}
    </div>
    <div class="filtros">
      <div class="v-niveis" role="radiogroup" aria-label="Nível">
        {#each NIVEIS as n (n)}<button role="radio" aria-checked={nivel === n} onclick={() => (nivel = n)}>{n}</button>{/each}
      </div>
      <label class="v-campo"><span class="so-leitor">Tema</span><select bind:value={tema}>
        <option value="todos">Todos os temas</option>
        {#each TEMAS as x (x)}<option value={x}>{x[0].toUpperCase() + x.slice(1)}</option>{/each}
      </select></label>
    </div>
    {#if radio}
      {@const n = lista.length}
      <button class="v-grande" onclick={proximoRadio} disabled={!n}><Icone nome="tocar" tamanho={24} />Ligar o rádio</button>
      <p class="v-traducao">{n ? `${n} ${n === 1 ? "história gravada" : "histórias gravadas"} neste nível e tema.` : "Ainda não há histórias gravadas com este filtro."}{#if placarRadio.textos}{" "}Agora há pouco você ouviu {placarRadio.textos} e acertou {placarRadio.acertos} de {placarRadio.total} perguntas.{/if}</p>
    {:else}
      {@const x0 = lista.find((x) => !lidos.has(x.id))}
      {#if x0}<button class="v-destaque" onclick={() => abrir(x0)}><strong lang={lingua.id}><NaLingua t={x0.titulo} /></strong><span>{x0.titulo_pt}</span><b class="ir">Ler</b></button>{/if}
      <ul class="v-linhas">
        {#each lista.slice(0, 60).filter((x) => x !== x0) as x (x.id)}
          <li><button onclick={() => abrir(x)}><span><span lang={lingua.id}><NaLingua t={x.titulo} /></span><em>{x.titulo_pt || x.tema}</em></span>{#if lidos.has(x.id)}<small>Lida</small>{/if}</button></li>
        {/each}
      </ul>
    {/if}
  {:else}
    {#if radio && !perguntas && !resultado}
      <!-- o rádio é um cartão só: o nome da história ou, se a pessoa pedir, a frase que está tocando -->
      {#key t.id}
        <Mesa>
          {#snippet frente()}
            <p class="v-traducao">{t!.tema}</p>
            <p class="v-frase" lang={lingua.id}>{mostrarTextoRadio && atual >= 0 ? frases[atual]?.t : t!.titulo}</p>
          {/snippet}
          {#snippet pe()}
            <TocadorFrases {frases} bind:atual mostrarTexto={false} comecar onfim={() => montarPerguntas(2)} />
            <button class="v-op" role="switch" aria-checked={mostrarTextoRadio} onclick={() => (mostrarTextoRadio = !mostrarTextoRadio)}><span>Mostrar a frase que toca</span><i class="v-chave"></i></button>
            {#if tocandoRadio}<button class="v-contorno" onclick={() => montarPerguntas(2)}>Ir para as perguntas</button>{/if}
          {/snippet}
          {#snippet depois()}<p class="v-credito">Texto do Ritfer (CC0); áudio gerado com Kokoro-82M.</p>{/snippet}
        </Mesa>
      {/key}
    {/if}
    {#if !radio}
    <!-- nas perguntas e no resultado, o texto sai da frente (dá para rever): a tela é de uma coisa só -->
    <div class="texto" hidden={(!!perguntas?.length || !!resultado) && !revendo}>
    {#key t.id}
      <TocadorFrases {frases} bind:atual />
    {/key}
      {#if frases[0]?.pt}
        <button class="v-op" role="switch" aria-checked={mostrarPt} onclick={() => (mostrarPt = !mostrarPt)}><span>Mostrar a tradução</span><i class="v-chave"></i></button>
        {#if mostrarPt}<div class="pt">{#each corridoDe(t, 1).split("\n\n") as x, k (k)}<p>{x}</p>{/each}</div>{/if}
      {/if}
      {#if !perguntas && !resultado}<button class="v-grande" onclick={() => { revendo = false; montarPerguntas(4); }}>Responder às perguntas</button>{/if}
    </div>
    {/if}
    {#if perguntas}
      {#if perguntas.length}<PerguntasTexto {perguntas} onfim={fimDasPerguntas} />
        {#if !radio}<button class="v-quieto" onclick={() => { revendo = !revendo; if (revendo) scrollTo(0, 0); }}>{revendo ? "Esconder o texto" : "Rever o texto"}</button>{/if}
      {:else}<p class="v-traducao">Este texto é curto demais para perguntas.</p>
        {#if radio}<button class="v-grande" onclick={proximoRadio}>Próxima história</button>{/if}{/if}
    {/if}
    {#if resultado && !radio}
      <Fim numero="{resultado.acertos} de {resultado.total}" titulo="perguntas certas" certas={resultado.acertos} total={resultado.total}>
        {#snippet acoes()}
          {#if lista.find((x) => !lidos.has(x.id))}<button class="v-grande" onclick={() => abrir(lista.find((x) => !lidos.has(x.id))!)}>Próxima história</button>{/if}
          {#if onrecontar && t && t.palavras.length >= 3}<button class="v-contorno" onclick={() => onrecontar(t!.id)} title="Conte a história de novo com as suas palavras, usando as palavras-chave">Recontar em voz alta</button>{/if}
          <button class="v-quieto" onclick={() => { t = null; }}>Escolher outra</button>
        {/snippet}
      </Fim>
    {/if}
    {#if !radio && !perguntas && !resultado}<p class="v-credito">Texto do Ritfer (CC0); áudio gerado com Kokoro-82M.</p>{/if}
  {/if}
</Exercicio>

<style>
  .texto { display: grid; gap: 22px; }
  .texto[hidden] { display: none; }
  .filtros { display: grid; gap: 6px; }
  .pt { margin: 0; white-space: pre-line; font-size: 1.03125rem; line-height: 1.6; color: var(--grafite); }
  @media (min-width: 45em) { .filtros { grid-template-columns: auto 280px; align-items: center; justify-content: space-between; } }
</style>
