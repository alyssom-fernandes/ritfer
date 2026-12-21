<!--
  Ditado: ouvir uma frase e escrever o que ouviu. A conferência é palavra a palavra; contrações,
  formas reduzidas, caixa e pontuação não contam. Cada troca é classificada como erro de escuta
  (outra palavra, faltou, sobrou) ou de grafia (soa igual, ou erro de digitação). No modo de fala
  conectada, o áudio vem com as reduções da fala rápida (gonna, wanna, would've).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Icone from "../Icone.svelte";
  import ShadowingFrase from "./ShadowingFrase.svelte";
  import Retorno from "./Retorno.svelte";
  import { tremer } from "../movimento.svelte";
  import { audio, conectada, ditado, embaralhar, type FraseConectada, type FraseDitado } from "./conteudo";
  import { compararVarias, type Resultado } from "./comparar";
  import { eventos, registrar } from "./armazem";
  import { ouvir, parar } from "./audio";

  let { modo: modoInicial = null, onvoltar }: { modo?: "ditado" | "conectada" | null; onvoltar: () => void } = $props();

  interface Item { id: string; url: string; fala: string; aceitas: string[]; pt?: string; nota?: string; credito?: string }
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

  onMount(async () => {
    [frasesD, frasesC] = await Promise.all([ditado(), conectada()]);
    vistos = new Set([...(await eventos({ tipo: "ditado" })), ...(await eventos({ tipo: "conectada" }))].map((e) => e.item));
    if (modo) comecar(modo, nivel);
  });

  function comecar(m: "ditado" | "conectada", n = 1) {
    modo = m; nivel = n;
    const itens: Item[] = m === "ditado"
      ? frasesD.filter((f) => f.nivel === n).map((f) => ({ id: f.id, url: audio.ditado(f.id), fala: f.en, aceitas: [f.en], pt: f.pt,
          credito: `Tatoeba #${f.enId} (${f.enAutor}), CC BY 2.0 FR` }))
      : frasesC.map((f, k) => ({ id: `c${k + 1}`, url: audio.conectada(k), fala: f.fala, aceitas: f.r, nota: f.reducao }));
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
    await ouvir(atual.url, atual.fala, vel);
  }
  async function conferir() {
    if (!atual || resultado) return;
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
  const NIVEIS = ["As 300 palavras mais comuns", "Até 800 palavras", "Até 2.000 palavras", "Até 5.000 palavras"];
</script>

<Exercicio titulo={modo === "conectada" ? "Fala conectada" : "Ditado"} onvoltar={modo && !modoInicial ? () => { parar(); modo = null; } : onvoltar}
  voltar={modo && !modoInicial ? "Ditado" : "Praticar"} progresso={modo && atual ? `${i + 1} de ${fila.length}` : ""}
  dica={modo === "conectada" ? "Frases ditas como se fala rápido (gonna, wanna, would've). Escreva por extenso ou como ouviu: as duas formas valem." : "Ouça e escreva o que ouviu. Maiúsculas, pontuação e contrações não contam. Erro de escuta é palavra trocada, faltando ou sobrando; erro de grafia é quando a palavra soa igual ou só a digitação escorregou."}>
  {#if !modo}
    <div>
      <h2 class="pergunta">Quantas palavras você já conhece?</h2>
      <ul class="v-linhas">
        {#each NIVEIS as rotulo, n (n)}
          <li><button onclick={() => comecar("ditado", n + 1)}><span>{rotulo}</span><small>Nível {n + 1}</small></button></li>
        {/each}
        <li><button onclick={() => comecar("conectada")}><span>Fala conectada<em>gonna, wanna, would've</em></span></button></li>
      </ul>
    </div>
  {:else if atual}
    {#if !resultado}
      <div>
        <h2 class="pergunta">Ouça e escreva a frase</h2>
        <p class="explica">{modo === "conectada" ? "Por extenso ou do jeito que soou. " : ""}Maiúsculas e pontuação não contam.</p>
      </div>
      <div class="ouvir">
        <button class="v-grande" onclick={() => tocarAtual()}><Icone nome="som" tamanho={24} />Ouvir de novo</button>
        <button class="v-contorno" onclick={() => tocarAtual(0.75)}>Devagar</button>
      </div>
      <label class="v-campo"><span>O que você ouviu</span>
        <input bind:this={campo} bind:value={escrito} lang="en" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" /></label>
      <button class="v-contorno conferir" onclick={conferir}>Conferir <kbd>Enter</kbd></button>
    {:else}
      <Retorno estado={resultado.certo ? "certo" : "quase"} acao={proximo} rotuloAcao={i + 1 >= fila.length ? "Ver o resultado" : "Próxima frase"}
        anuncio={resultado.certo ? "" : `A frase certa é: ${resultado.resposta}`} titulo={tituloDo(resultado)}>
        <!-- a correção fica embaixo da palavra, como a tradução entre linhas de um livro de idiomas -->
        <p class="correcao" lang="en">
          {#each resultado.ops as op, k (k)}
            {#if op.tipo === "ok"}<span>{op.esperado}</span>
            {:else if op.tipo === "troca"}<span><b class={op.causa}>{op.esperado}</b><small>{op.digitado}</small></span>
            {:else if op.tipo === "falta"}<span><b class="escuta">{op.esperado}</b><small lang="pt-BR">faltou</small></span>
            {:else}<span><b class="sobra">{op.digitado}</b><small lang="pt-BR">sobrou</small></span>{/if}
          {/each}
        </p>
        {#if atual.pt}<p class="pt">{atual.pt}</p>{/if}
        {#if atual.nota}
          {@const [cheia, reduzida] = atual.nota.split("→").map((x: string) => x.trim())}
          <p class="pt">Na fala rápida, <b lang="en">{cheia}</b> vira <b lang="en">{reduzida}</b>.</p>
        {/if}
        {#if !resultado.certo}
          <ul class="motivos">
            {#if resultado.escuta}<li><span><b class="escuta">Onda</b>: outra palavra, ou uma que faltou. Vale ouvir de novo devagar.</span></li>{/if}
            {#if resultado.grafia}<li><span><b class="grafia">Linha reta</b>: você ouviu certo; muda só a escrita.</span></li>{/if}
          </ul>
        {/if}
        {#snippet extra()}
          <button class="botao" onclick={() => tocarAtual()}><Icone nome="som" tamanho={20} />Ouvir</button>
          <button class="botao" onclick={() => tocarAtual(0.7)}>Devagar</button>
          <button class="botao" onclick={() => (mostrarRepetir = !mostrarRepetir)} aria-expanded={mostrarRepetir}><Icone nome="microfone" tamanho={20} />Repetir em voz alta</button>
        {/snippet}
      </Retorno>
      {#if mostrarRepetir}<ShadowingFrase texto={atual.fala} url={atual.url} chave={`ditado:${atual.id}`} />{/if}
      {#if atual.credito}<p class="credito">{atual.credito}</p>{/if}
    {/if}
  {:else}
    <section class="fim">
      <div class="retas" aria-hidden="true">{#each feitas as f, k (k)}<i class:feita={f}></i>{/each}</div>
      <h2>{acertos} de {fila.length} frases inteiras</h2>
      <p>{acertos === fila.length ? "Todas de primeira. O próximo nível já deve ser um bom desafio." : "Repetir com frases novas mostra se a escuta melhorou de verdade, e não só a memória."}</p>
      <div class="acoes-fim">
        <button class="v-grande" onclick={() => comecar(modo!, nivel)}>Mais {fila.length} frases</button>
        {#if modo === "ditado" && nivel < 4}<button class="v-quieto" onclick={() => comecar("ditado", nivel + 1)}>Tentar o nível {nivel + 1}</button>{/if}
        <button class="v-quieto" onclick={onvoltar}>Voltar</button>
      </div>
    </section>
  {/if}
</Exercicio>

<svelte:window onkeydown={tecla} />

<style>
  .pergunta { margin: 0; font-size: 28px; line-height: 1.12; font-weight: 750; font-stretch: 111%; letter-spacing: -0.02em; text-wrap: balance; }
  .pergunta + .v-linhas { margin-top: 14px; }
  .explica { margin: 10px 0 0; font-size: 16px; color: var(--grafite); }
  .ouvir { display: grid; grid-template-columns: 1fr auto; gap: 10px; }
  .ouvir .v-contorno { width: auto; min-height: 62px; }
  .v-campo { margin: 0; }
  .correcao { max-width: none; display: flex; flex-wrap: wrap; gap: 16px 10px; margin: 8px 0; font-size: 25px; line-height: 1.2; font-weight: 640; font-stretch: 107%; letter-spacing: -0.012em; }
  .correcao span { display: grid; justify-items: start; align-content: start; }
  .correcao b { font-weight: 640; }
  .correcao small { margin-top: 12px; font-size: 15px; line-height: 1.25; font-weight: 560; font-stretch: 100%; letter-spacing: 0; color: var(--grafite); }
  .escuta { text-decoration: underline wavy; text-decoration-color: var(--quase); text-decoration-thickness: 2.5px; text-underline-offset: 7px; }
  .grafia { text-decoration: underline; text-decoration-color: var(--certo); text-decoration-thickness: 2.5px; text-underline-offset: 6px; }
  .sobra { color: var(--grafite); text-decoration: line-through; }
  .pt { font-size: 16px; color: var(--grafite); }
  .pt b { color: var(--tinta); font-weight: 680; }
  .motivos { list-style: none; margin: 4px 0 0; padding: 0; }
  .motivos li { padding: 13px 0; border-top: 1px solid var(--linha); font-size: 15.5px; line-height: 1.45; color: var(--grafite); }
  .motivos b { color: var(--tinta); font-weight: 680; text-underline-offset: 4px; }
  .credito { margin: 0; }
  .retas { display: flex; flex-wrap: wrap; gap: 9px; margin: 24px 0 26px; }
  .retas i { width: 27px; height: 38px; border: 2px solid var(--campo); border-radius: 6px; }
  .retas .feita { background: var(--peca); border-color: var(--peca); }
  .fim h2 { margin: 0; }
  .fim p { margin: 14px 0 34px; color: var(--grafite); }
  .acoes-fim { display: grid; gap: 4px; max-width: 480px; }
</style>
