<!--
  Tocar as palavras que ouviu, na ordem: treina separar as palavras da fala ligada do inglês.
  É o degrau antes do ditado: as palavras estão ali (mais duas que não estão na frase), e você
  monta a frase na ordem em que ouviu.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Mesa from "./Mesa.svelte";
  import BotaoOuvir from "./BotaoOuvir.svelte";
  import Fim from "./Fim.svelte";
  import Correcao from "./Correcao.svelte";
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { semSom } from "./semSom.svelte";
  import { audio, ditado, embaralhar, type FraseDitado } from "./conteudo";
  import { eventos, registrar } from "./armazem";
  import { ouvir, parar } from "./audio";
  import { comparar, type Resultado } from "./comparar";
  import { fichaDaTecla, TECLAS } from "./fichas";
  import { guardarNivel, NIVEIS, nivelGuardado } from "./nivel";

  let { onvoltar }: { onvoltar: () => void } = $props();

  let todas: FraseDitado[] = [];
  let nivel = $state(0);
  let fila = $state<FraseDitado[]>([]);
  let i = $state(0);
  let blocos = $state<{ w: string; id: number; usado: boolean }[]>([]);
  let montada = $state<{ w: string; id: number }[]>([]);
  let conferido = $state<boolean | null>(null);
  let resultado = $state<Resultado | null>(null);
  let acertos = $state(0);
  /** as frases que escaparam, para reler no fim da rodada */
  let erradas = $state<string[]>([]);
  let vistos = new Set<string>();

  const palavrasDe = (f: string) => f.replace(/[.,!?;:"]/g, "").split(/\s+/).filter(Boolean);

  onMount(async () => {
    todas = await ditado();
    vistos = new Set((await eventos({ tipo: "ordem-ouvida" })).map((e) => e.item));
    const n = await nivelGuardado();
    if (n) comecar(n);
    pronto = true;
  });
  let pronto = $state(false);

  function comecar(n: number) {
    nivel = n; guardarNivel(n);
    const doNivel = todas.filter((f) => f.nivel === n);
    fila = [...embaralhar(doNivel.filter((f) => !vistos.has(f.id))), ...embaralhar(doNivel.filter((f) => vistos.has(f.id)))].slice(0, 10);
    i = 0; acertos = 0; erradas = [];
    preparar();
  }
  const atual = $derived(fila[i]);
  function preparar() {
    conferido = null; resultado = null; montada = [];
    if (!atual) return;
    const ws = palavrasDe(atual.en);
    // duas palavras de outra frase do mesmo nível, que não estão nesta
    const outras = embaralhar(todas.filter((f) => f.nivel === atual.nivel && f.id !== atual.id)).flatMap((f) => palavrasDe(f.en))
      .filter((w) => !ws.map((x) => x.toLowerCase()).includes(w.toLowerCase())).slice(0, 2);
    blocos = embaralhar([...ws, ...outras]).map((w, id) => ({ w, id, usado: false }));
    void ouvir(audio.ditado(atual.id), atual.en);
  }
  function usar(b: { w: string; id: number; usado: boolean }) {
    if (conferido !== null || b.usado) return;
    b.usado = true;
    montada = [...montada, { w: b.w, id: b.id }];
  }
  function tirar(k: number) {
    if (conferido !== null) return;
    const [m] = montada.splice(k, 1);
    montada = [...montada];
    const b = blocos.find((x) => x.id === m.id);
    if (b) b.usado = false;
  }
  async function conferir() {
    if (!atual || conferido !== null || !montada.length || semSom.motivo) return;
    const minha = montada.map((m) => m.w).join(" ");
    const certo = montada.map((m) => m.w.toLowerCase()).join(" ") === palavrasDe(atual.en).map((w) => w.toLowerCase()).join(" ");
    // o que faltou, sobrou ou trocou de lugar, palavra a palavra
    if (!certo) resultado = await comparar(atual.en, minha);
    conferido = certo;
    if (certo) acertos++; else erradas = [...erradas, atual.en];
    await registrar({ tipo: "ordem-ouvida", item: atual.id, ok: certo, novo: !vistos.has(atual.id), detalhe: { nivel } });
    vistos.add(atual.id);
  }
  function proximo() { parar(); i++; preparar(); }
  function tecla(e: KeyboardEvent) {
    if (!nivel || !atual) return;
    if (e.ctrlKey && e.key === " ") { e.preventDefault(); void ouvir(audio.ditado(atual.id), atual.en); return; }
    if (conferido !== null) return;
    const k = fichaDaTecla(e, blocos.length);
    if (k >= 0) { e.preventDefault(); usar(blocos[k]); }
    else if (e.key === "Backspace" && montada.length) { e.preventDefault(); tirar(montada.length - 1); }
    else if (e.key === "Enter") { e.preventDefault(); void conferir(); }
  }
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo="Tocar o que ouviu" onvoltar={nivel ? () => { parar(); nivel = 0; } : onvoltar} voltar={nivel ? "Níveis" : "Praticar"}
  progresso={nivel && atual ? `${i + 1} de ${fila.length}` : ""}
  dica="Ouça a frase e toque nas palavras na ordem em que ouviu. Duas palavras não estão na frase. Treina separar as palavras da fala ligada, antes do ditado. No teclado, cada ficha tem a sua tecla; Backspace tira a última e Ctrl+Espaço toca de novo.">
  {#if !nivel && !pronto}
    <p class="v-traducao" aria-busy="true">Preparando as frases…</p>
  {:else if !nivel}
    <div>
      <h2 class="v-pergunta">Quantas palavras você já conhece?</h2>
      <ul class="v-linhas">
        {#each NIVEIS as rotulo, n (n)}
          <li><button onclick={() => comecar(n + 1)}><span>{rotulo}</span><small>Nível {n + 1}</small></button></li>
        {/each}
      </ul>
    </div>
  {:else if atual}
    <Mesa retorno={conferido === null ? null : { estado: conferido ? "certo" : "quase", titulo: conferido ? "Frase inteira, na ordem" : "A frase era esta", anuncio: conferido ? "" : `A frase é: ${atual.en}`, acao: proximo, rotulo: i + 1 >= fila.length ? "Ver o resultado" : "Próxima frase" }}>
      {#snippet frente()}
        <BotaoOuvir pequeno ontocar={() => ouvir(audio.ditado(atual.id), atual.en)} ondevagar={() => ouvir(audio.ditado(atual.id), atual.en, 0.75)} />
        <div class="v-montada" aria-label="A frase que você montou" aria-live="polite">
          {#each montada as m, k (m.id)}
            <button class="v-palavra" onclick={() => tirar(k)} lang="en" title="Tirar da frase">{m.w}</button>
          {:else}
            <span>Monte aqui a frase que você ouviu</span>
          {/each}
        </div>
      {/snippet}
      {#snippet verso()}
        {#if resultado}<Correcao ops={resultado.ops} />{:else}<p class="v-frase" lang="en">{atual.en}</p>{/if}
        <p class="v-traducao">{atual.pt}</p>
        {#if resultado}<p class="v-credito">Embaixo de cada palavra, a que você pôs no lugar dela.</p>{/if}
      {/snippet}
      {#snippet pe()}
        <div class="v-palavras banco" lang="en">
          {#each blocos as b, n (b.id)}<button class="v-palavra" disabled={b.usado} aria-keyshortcuts={TECLAS[n]} onclick={() => usar(b)}>{b.w}{#if TECLAS[n]}<kbd>{TECLAS[n]}</kbd>{/if}</button>{/each}
        </div>
        <button class="v-grande" onclick={conferir} disabled={!montada.length}>Conferir <kbd>Enter</kbd></button>
      {/snippet}
      {#snippet extra()}
        <button class="botao" onclick={() => ouvir(audio.ditado(atual.id), atual.en)}>Ouvir</button>
        <button class="botao" onclick={() => ouvir(audio.ditado(atual.id), atual.en, 0.75)}>Devagar</button>
      {/snippet}
    </Mesa>
  {:else}
    <Fim numero="{acertos} de {fila.length}" titulo="na ordem certa" certas={acertos} total={fila.length} rever={erradas}>
      {#snippet acoes()}
        <button class="v-grande" onclick={() => comecar(nivel)}>Outra rodada</button>
        {#if nivel < 4}<button class="v-quieto" onclick={() => comecar(nivel + 1)}>Tentar o nível {nivel + 1}</button>{/if}
        <button class="v-quieto" onclick={onvoltar}>Voltar</button>
      {/snippet}
    </Fim>
  {/if}
</Exercicio>

<style>
  .banco { min-height: 104px; align-content: flex-start; justify-content: center; padding: 4px 0; }
</style>
