<!--
  Ditado: ouvir uma frase e escrever o que ouviu. A conferência é palavra a palavra; contrações,
  formas reduzidas, caixa e pontuação não contam. Cada troca é classificada como erro de escuta
  (outra palavra, faltou, sobrou) ou de grafia (soa igual, ou erro de digitação). No modo de fala
  conectada, o áudio vem com as reduções da fala rápida (gonna, wanna, would've).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import EmKana from "../lingua/EmKana.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Mesa from "./Mesa.svelte";
  import BotaoOuvir from "./BotaoOuvir.svelte";
  import { onMount, tick, untrack } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { semSom } from "./semSom.svelte";
  import ShadowingFrase from "./ShadowingFrase.svelte";
  import Correcao from "./Correcao.svelte";
  import Fim from "./Fim.svelte";
  import { tremer } from "../movimento.svelte";
  import { ouvirFala } from "../lingua/tocador";
  import { creditoDe } from "./credito";
  import { ditado, embaralhar, nivelDe, proprio, type FraseDitado } from "./conteudo";
  import { compararVarias, longe, type Resultado } from "./comparar";
  import { eventos, registrar } from "./armazem";
  import { parar } from "./audio";
  import { guardarNivel, NIVEIS, nivelGuardado } from "./nivel";

  let { modo: modoInicial = null, onvoltar }: { modo?: "ditado" | "conectada" | null; onvoltar: () => void } = $props();

  interface Item { id: string; a?: string; fala: string; aceitas: string[]; pt?: string; aviso?: string; credito?: string }
  /** a fala rápida: um exercício próprio de motor `ditado`, só nas línguas que o trazem */
  interface FraseConectada { id: string; f: string; r: string[]; pt: string; e: string; a?: string }
  let modo = $state<"ditado" | "conectada" | null>(untrack(() => modoInicial));
  let nivel = $state(1);
  let fila = $state<Item[]>([]);
  let i = $state(0);
  let escrito = $state("");
  let resultado = $state<(Resultado & { resposta: string }) | null>(null);
  let acertos = $state(0);
  /** o resultado de cada frase da rodada, na ordem */
  let feitas = $state<boolean[]>([]);
  let vistos = new Set<string>();
  let campo = $state<HTMLInputElement>();
  let mostrarRepetir = $state(false);
  let frasesD: FraseDitado[] = [];
  let frasesC: FraseConectada[] = [];
  let temConectada = $state(false);

  onMount(async () => {
    const [d, c] = await Promise.all([ditado(), proprio("conectada")]);
    frasesD = d; frasesC = (c?.itens ?? []) as unknown as FraseConectada[]; temConectada = frasesC.length > 0;
    vistos = new Set([...(await eventos({ tipo: "ditado" })), ...(await eventos({ tipo: "conectada" }))].map((e) => e.item));
    if (modo) comecar(modo, nivel);
    else { const n = await nivelGuardado(); if (n) comecar("ditado", n); }
    pronto = true;
  });
  let pronto = $state(false);

  function comecar(m: "ditado" | "conectada", n = 1) {
    modo = m; nivel = n;
    if (m === "ditado") guardarNivel(n);
    const itens: Item[] = m === "ditado"
      ? frasesD.filter((f) => f.nivel === nivelDe(n)).map((f) => ({ id: f.id, a: f.a, fala: f.t, aceitas: [f.t], pt: f.pt, credito: creditoDe(f) }))
      // no histórico elas são c1, c2…, pela ordem
      : frasesC.map((f, k) => ({ id: `c${k + 1}`, a: f.a, fala: f.f, aceitas: f.r, pt: f.pt, aviso: f.e }));
    // as nunca feitas primeiro; uma em cada quatro é uma já vista (revisão), para comparar
    const novos = embaralhar(itens.filter((x) => !vistos.has(x.id)));
    const velhos = embaralhar(itens.filter((x) => vistos.has(x.id)));
    const lista: Item[] = [];
    while (lista.length < 10 && (novos.length || velhos.length)) {
      lista.push((lista.length % 4 === 3 && velhos.length ? velhos : novos.length ? novos : velhos).shift()!);
    }
    fila = lista; i = 0; acertos = 0; feitas = []; resultado = null; escrito = "";
    void tocarAtual();
  }

  const atual = $derived(fila[i]);
  async function tocarAtual(vel = 1) {
    if (!atual) return;
    await tick();
    campo?.focus();
    await ouvirFala(atual.a, atual.fala, vel);
  }
  async function conferir() {
    if (!atual || resultado || semSom.motivo) return;
    resultado = await compararVarias(atual.aceitas, escrito);
    feitas = [...feitas, resultado.certo];
    if (resultado.certo) acertos++;
    else if (resultado.escuta) tremer(campo);
    await registrar({ tipo: modo === "ditado" ? "ditado" : "conectada", item: atual.id, ok: resultado.certo, novo: !vistos.has(atual.id),
      detalhe: { escuta: resultado.escuta, grafia: resultado.grafia, nivel } });
    vistos.add(atual.id);
  }
  function proximo() {
    parar();
    i++; escrito = ""; resultado = null; mostrarRepetir = false;
    void tocarAtual();
  }
  function tecla(e: KeyboardEvent) {
    if (!modo || !atual) return;
    if (e.key === "Enter") { e.preventDefault(); resultado ? proximo() : conferir(); }
    else if (e.ctrlKey && e.key === " ") { e.preventDefault(); void tocarAtual(); }
  }
  const tituloDo = (r: Resultado) => r.certo ? "Frase inteira, sem erro"
    : r.escuta === 0 ? (r.grafia === 1 ? "Você ouviu tudo. Uma palavra se escreve de outro jeito" : "Você ouviu tudo. Faltou só a escrita")
    : r.escuta === 1 ? "Uma palavra passou despercebida" : `${r.escuta} palavras passaram despercebidas`;
</script>

<Exercicio titulo={modo === "conectada" ? "Fala conectada" : "Ditado"} onvoltar={modo && !modoInicial ? () => { parar(); modo = null; } : onvoltar}
  voltar={modo && !modoInicial ? "Níveis" : "Praticar"} pular={modo && atual && !resultado ? proximo : undefined} progresso={modo && atual ? `${i + 1} de ${fila.length}` : ""}
  dica={modo === "conectada" ? "Frases ditas como se fala rápido (gonna, wanna, would've). Escreva por extenso ou como ouviu: as duas formas valem." : "Ouça e escreva o que ouviu. Maiúsculas, pontuação e contrações não contam. Erro de escuta é palavra trocada, faltando ou sobrando; erro de grafia é quando a palavra soa igual ou só a digitação escorregou."}>
  {#if !modo && !pronto}
    <p class="v-traducao" aria-busy="true">Preparando as frases…</p>
  {:else if !modo}
    <div>
      <h2 class="v-pergunta">Quantas palavras você já conhece?</h2>
      <ul class="v-linhas">
        {#each NIVEIS as rotulo, n (n)}
          <li><button onclick={() => comecar("ditado", n + 1)}><span>{rotulo}</span><small>Nível {n + 1}</small></button></li>
        {/each}
        {#if temConectada}<li><button onclick={() => comecar("conectada")}><span>Fala conectada<em>gonna, wanna, would've</em></span></button></li>{/if}
      </ul>
    </div>
  {:else if atual}
    <Mesa retorno={resultado ? { estado: resultado.certo ? "certo" : "quase", titulo: tituloDo(resultado), anuncio: resultado.certo ? "" : `A frase certa é: ${resultado.resposta}`, acao: proximo, rotulo: i + 1 >= fila.length ? "Ver o resultado" : "Próxima frase" } : null}>
      {#snippet frente()}<BotaoOuvir ontocar={() => tocarAtual()} ondevagar={() => tocarAtual(0.75)} />{/snippet}
      {#snippet verso()}
        <Correcao ops={resultado!.ops} certa={resultado!.resposta} {escrito} />
        {#if atual.pt}<p class="v-traducao">{atual.pt}</p>{/if}
        {#if atual.aviso}<p class="porque">{atual.aviso}</p>{/if}
        {#if !resultado!.certo && !longe(resultado!.ops)}<p class="v-credito">Embaixo de cada palavra, o que você escreveu.{#if resultado!.grafia}{" "}<b class="grafia">Linha reta</b>: você ouviu certo; muda só a escrita.{/if}</p>{/if}
      {/snippet}
      {#snippet pe()}
        <label class="v-campo"><span>O que você ouviu</span>
          <input bind:this={campo} bind:value={escrito} lang={lingua.id} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" /></label>
        <EmKana l={lingua.id} t={escrito} />
        <button class="v-grande" onclick={conferir}>Conferir <kbd>Enter</kbd></button>
      {/snippet}
      {#snippet extra()}
        <button class="botao" onclick={() => tocarAtual()}>Ouvir</button>
        <button class="botao" onclick={() => tocarAtual(0.7)}>Devagar</button>
        <button class="botao" onclick={() => (mostrarRepetir = !mostrarRepetir)} aria-expanded={mostrarRepetir}>Repetir</button>
      {/snippet}
      {#snippet depois()}
        {#if resultado}
          {#if mostrarRepetir}<ShadowingFrase texto={atual.fala} a={atual.a} chave={`ditado:${atual.id}`} />{/if}
          {#if atual.credito}<p class="v-credito">{atual.credito}</p>{/if}
        {/if}
      {/snippet}
    </Mesa>
  {:else}
    <Fim numero="{acertos} de {fila.length}" titulo={fila.length === 1 ? "frase inteira" : "frases inteiras"} {feitas} rever={fila.filter((_, k) => !feitas[k]).map((f) => f.fala)}>
      <p>{acertos === fila.length ? "Todas de primeira. O próximo nível já deve ser um bom desafio." : "Repetir com frases novas mostra se a escuta melhorou de verdade, e não só a memória."}</p>
      {#snippet acoes()}
        <button class="v-grande" onclick={() => comecar(modo!, nivel)}>Mais {fila.length} frases</button>
        {#if modo === "ditado" && nivel < 4}<button class="v-quieto" onclick={() => comecar("ditado", nivel + 1)}>Tentar o nível {nivel + 1}</button>{/if}
        <button class="v-quieto" onclick={onvoltar}>Voltar</button>
      {/snippet}
    </Fim>
  {/if}
</Exercicio>

<svelte:window onkeydown={tecla} />

<style>
  .v-credito b { color: var(--tinta); font-weight: 680; text-underline-offset: 4px; }
  .grafia { text-decoration: underline; text-decoration-color: var(--certo); text-decoration-thickness: 2.5px; }
  .v-traducao b { color: var(--tinta); font-weight: 680; }
</style>
