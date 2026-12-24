<!--
  Exercícios de sistema: transformar uma frase (negativa, pergunta, passado, passiva...),
  achar e corrigir o erro, e escolher a mais natural entre duas. A conferência aceita várias
  respostas e mostra a diferença palavra a palavra.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import EmKana from "../lingua/EmKana.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Mesa from "./Mesa.svelte";
  import Correcao from "./Correcao.svelte";
  import Fim from "./Fim.svelte";
  import { onDestroy, onMount, tick } from "svelte";
  import { ouvirFala } from "../lingua/tocador";
  import Som from "../lingua/exercicios/Som.svelte";
  import { teclado } from "../lingua/exercicios/tela";
  import { parar } from "./audio";
  import { semSom } from "./semSom.svelte";
  import Exercicio from "./Exercicio.svelte";
  import ExplicarIa from "./ExplicarIa.svelte";
  import { chaveSistema, embaralhar, sistema, type Corrigir, type Natural, type Transformar } from "./conteudo";
  import { compararVarias, longe, type Resultado } from "./comparar";
  import { acertoNoPadrao, eventos, registrar, registrarErro } from "./armazem";
  import { ROTULOS_PADRAO } from "./regras";

  let { padrao, onvoltar }: { padrao?: string; onvoltar: () => void } = $props();

  type Modo = "transformar" | "corrigir" | "natural";
  type Item = { modo: "transformar"; x: Transformar } | { modo: "corrigir"; x: Corrigir } | { modo: "natural"; x: Natural; ordem: ("a" | "b")[] };
  let dados: { transformar: Transformar[]; corrigir: Corrigir[]; natural: Natural[] } | null = null;
  let modo = $state<Modo | "misto" | null>(null);
  let fila = $state<Item[]>([]);
  let i = $state(0);
  let escrito = $state("");
  let resultado = $state<(Resultado & { resposta: string }) | null>(null);
  let escolha = $state<"a" | "b" | null>(null);
  let acertos = $state(0);
  let vistos = new Set<string>();
  let campo = $state<HTMLInputElement>();

  onMount(async () => {
    dados = await sistema();
    vistos = new Set((await eventos({ tipo: "sistema" })).map((e) => e.item));
    if (padrao) comecar("misto");
  });

  const chave = (it: Item) => chaveSistema(it.modo, it.x);
  function comecar(m: Modo | "misto") {
    if (!dados) return;
    modo = m;
    let itens: Item[] = [
      ...(m === "transformar" || m === "misto" ? dados.transformar.map((x) => ({ modo: "transformar" as const, x })) : []),
      ...(m === "corrigir" || m === "misto" ? dados.corrigir.map((x) => ({ modo: "corrigir" as const, x })) : []),
      ...(m === "natural" || m === "misto" ? dados.natural.map((x) => ({ modo: "natural" as const, x, ordem: embaralhar(["a", "b"] as ("a" | "b")[]) })) : []),
    ];
    if (padrao) itens = itens.filter((it) => it.modo !== "natural" && it.x.padrao === padrao);
    fila = [...embaralhar(itens.filter((it) => !vistos.has(chave(it)))), ...embaralhar(itens.filter((it) => vistos.has(chave(it))))].slice(0, 8);
    i = 0; acertos = 0; limpar();
  }
  function limpar() { escrito = ""; resultado = null; escolha = null; dica = 0; void tick().then(() => campo?.focus()); }
  // pista em degraus, só se a pessoa pedir: primeiro o ponto, depois as iniciais da resposta
  let dica = $state(0);
  const iniciais = (frase: string) => frase.split(/\s+/).map((w) => w.replace(/^([¿¡«„“]*\p{L})[\p{L}\p{M}'’-]*/u, (_, a: string) => a + "…")).join(" ");
  const atual = $derived(fila[i]);

  async function anotar(ok: boolean, pad: string | undefined, errado: string, certo: string) {
    if (!atual) return;
    if (ok) acertos++;
    await registrar({ tipo: "sistema", item: chave(atual), ok, novo: !vistos.has(chave(atual)), detalhe: { modo: atual.modo, padrao: pad } });
    vistos.add(chave(atual));
    if (pad) {
      if (ok) await acertoNoPadrao(pad);
      else await registrarErro(pad, ROTULOS_PADRAO[pad] ?? pad, { errado, certo });
    }
  }
  /** a frase certa em voz alta: sozinha ao responder, e de novo no botão ou no Espaço */
  const tocar = async (sozinho = false) => { if (!atual) return; const t = atual.modo === "natural" ? atual.x[atual.x.c] : atual.x.r[0], chaveSom = atual.modo === "natural" ? atual.x.som : atual.x.a; if (!(await ouvirFala(chaveSom, t).catch(() => false)) && sozinho) semSom.limpar(); };
  onDestroy(parar);
  async function conferir() {
    if (!atual || atual.modo === "natural" || resultado) return;
    resultado = await compararVarias(atual.x.r, escrito);
    void tocar(true);
    await anotar(resultado.certo, atual.x.padrao, escrito, atual.x.r[0]);
  }
  async function escolher(l: "a" | "b") {
    if (!atual || atual.modo !== "natural" || escolha) return;
    escolha = l;
    void tocar(true);
    const ok = l === atual.x.c;
    if (ok) acertos++;
    await registrar({ tipo: "sistema", item: chave(atual), ok, novo: !vistos.has(chave(atual)), detalhe: { modo: "natural" } });
    vistos.add(chave(atual));
  }
  function proximo() { parar(); semSom.limpar(); i++; limpar(); }
  function tecla(e: KeyboardEvent) {
    if (!atual) return;
    if (resultado || escolha) return teclado(e, { espaco: () => void tocar(), enter: proximo });
    if (e.key === "Enter") {
      if (atual.modo !== "natural") { e.preventDefault(); void conferir(); }
    } else if (atual.modo === "natural" && (e.key === "1" || e.key === "2")) { e.preventDefault(); void escolher(atual.ordem[Number(e.key) - 1]); }
  }
  const MODOS: { id: Modo | "misto"; t: string; d: string }[] = [
    { id: "transformar", t: "Transformar", d: "Passe a frase para a negativa, a pergunta, o passado..." },
    { id: "corrigir", t: "Achar o erro", d: "Cada frase tem um erro típico de brasileiro. Reescreva certa." },
    { id: "natural", t: "Mais natural", d: "Duas frases: qual um falante nativo diria?" },
    { id: "misto", t: "Misturar", d: "Um pouco de cada." },
  ];
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo={padrao ? (ROTULOS_PADRAO[padrao] ?? padrao) : "Transformar e corrigir"} onvoltar={modo && !padrao ? () => (modo = null) : onvoltar}
  voltar={modo && !padrao ? "Tipos" : "Praticar"} progresso={modo && atual ? `${i + 1} de ${fila.length}` : ""}
  dica="Três tipos de exercício de gramática. Contrações valem (doesn't = does not) e maiúsculas e pontuação não contam.">
  {#if !modo}
    <div>
      <h2 class="v-pergunta">O que você quer fazer com a frase?</h2>
      <ul class="v-linhas">
        {#each MODOS as m (m.id)}
          <li><button onclick={() => comecar(m.id)}><span>{m.t}<em>{m.d}</em></span></button></li>
        {/each}
      </ul>
    </div>
  {:else if atual}
    {#if atual.modo === "natural"}
      <Mesa retorno={escolha ? { estado: escolha === atual.x.c ? "certo" : "quase", titulo: escolha === atual.x.c ? "É a mais natural" : "Esta é a mais natural", anuncio: atual.x.e, acao: proximo, rotulo: i + 1 >= fila.length ? "Ver o resultado" : "Próxima" } : null}>
        {#snippet frente()}<h2 class="v-pergunta grande">Qual soa mais natural?</h2>{/snippet}
        {#snippet verso()}
          {#if atual.modo === "natural"}
            <p class="v-frase" lang={lingua.id}><NaLingua t={atual.x[atual.x.c]} /></p>
            <p class="porque">{atual.x.e}</p>
          {/if}
        {/snippet}
        {#snippet pe()}
          {#if atual.modo === "natural"}
            <div class="v-ops">{#each atual.ordem as l, n (l)}<button lang={lingua.id} onclick={() => escolher(l)}><kbd>{n + 1}</kbd>{atual.x[l]}</button>{/each}</div>
          {/if}
        {/snippet}
        {#snippet extra()}<Som ontocar={() => tocar()} rotulo="Ouvir a frase" />{/snippet}
      </Mesa>
    {:else}
      <Mesa retorno={resultado ? { estado: resultado.certo ? "certo" : "quase", titulo: resultado.certo ? "Certo" : longe(resultado.ops) ? "A frase era esta" : "Quase: veja a diferença", anuncio: resultado.certo ? "" : `Uma resposta certa: ${atual.x.r[0]}`, acao: proximo, rotulo: i + 1 >= fila.length ? "Ver o resultado" : "Próxima" } : null}>
        {#snippet frente()}
            <p class="pede">{atual.modo === "transformar" ? atual.x.pede : "Corrija a frase"}</p>
            <p class="v-frase" lang={lingua.id}><NaLingua t={atual.x.f} /></p>
            {#if dica >= 1}<p class="v-traducao" role="status">{#if atual.x.padrao && ROTULOS_PADRAO[atual.x.padrao]}Ponto: {ROTULOS_PADRAO[atual.x.padrao]}.{:else}Pense no tempo verbal e na ordem das palavras.{/if}{#if dica >= 2}{" "}<b lang={lingua.id}><NaLingua t={iniciais(atual.x.r[0])} /></b>{/if}</p>{/if}
        {/snippet}
        {#snippet verso()}
          {#if resultado}
            <Correcao ops={resultado.ops} certa={atual.x.r[0]} {escrito} />
            {#if !resultado.certo && !longe(resultado.ops)}<p class="v-traducao">Uma resposta certa: <b lang={lingua.id}><NaLingua t={atual.x.r[0]} /></b></p>{/if}
            {#if atual.modo === "corrigir"}<p class="porque">{atual.x.e}</p>{/if}
          {/if}
        {/snippet}
        {#snippet pe()}
          <label class="v-campo"><span>Sua frase</span>
            <input bind:this={campo} bind:value={escrito} lang={lingua.id} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" /></label>
          <EmKana l={lingua.id} t={escrito} />
          <button class="v-grande" onclick={conferir} disabled={!escrito.trim()}>Conferir <kbd>Enter</kbd></button>
          {#if dica < 2}<button class="v-quieto" onclick={() => dica++}>{dica ? "Mais uma pista" : "Pedir uma pista"}</button>{/if}
        {/snippet}
        {#snippet extra()}<Som ontocar={() => tocar()} rotulo="Ouvir a frase certa" />{/snippet}
        {#snippet depois()}{#if resultado && !resultado.certo}<ExplicarIa frase={atual.x.f} certa={atual.x.r[0]} tentativa={escrito} />{/if}{/snippet}
      </Mesa>
    {/if}
  {:else}
    <Fim numero="{acertos} de {fila.length}" titulo="certas" certas={acertos} total={fila.length}>
      {#snippet acoes()}
        <button class="v-grande" onclick={() => comecar(modo!)}>Outra rodada</button>
        <button class="v-quieto" onclick={onvoltar}>Voltar</button>
      {/snippet}
    </Fim>
  {/if}
</Exercicio>

<style>
  .grande { font-size: clamp(min(2.125rem, 10.63vw), 11vw, 2.75rem); line-height: 1.04; }
  .pede { margin: 0; font-size: 1.0625rem; font-weight: 700; color: var(--dobra); }
  .porque { margin: 0; font-size: 1.0625rem; line-height: 1.45; font-weight: 560; }
  .v-traducao b { color: var(--tinta); }
</style>
