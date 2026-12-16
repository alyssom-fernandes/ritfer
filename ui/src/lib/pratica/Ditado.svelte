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
    fila = lista; i = 0; acertos = 0; resultado = null; escrito = "";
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
  const NIVEIS = ["As 300 palavras mais comuns", "Até 800 palavras", "Até 2.000 palavras", "Até 5.000 palavras"];
</script>

<Exercicio titulo={modo === "conectada" ? "Fala conectada" : "Ditado"} onvoltar={modo && !modoInicial ? () => { parar(); modo = null; } : onvoltar}
  voltar={modo && !modoInicial ? "Ditado" : "Praticar"} progresso={modo && atual ? `${i + 1} de ${fila.length}` : ""}
  dica={modo === "conectada" ? "Frases ditas como se fala rápido (gonna, wanna, would've). Escreva por extenso ou como ouviu: as duas formas valem." : "Ouça e escreva o que ouviu. Maiúsculas, pontuação e contrações não contam. Erro de escuta é palavra trocada, faltando ou sobrando; erro de grafia é quando a palavra soa igual ou só a digitação escorregou."}>
  {#if !modo}
    <div class="escolha">
      {#each NIVEIS as rotulo, n (n)}
        <button class="opcao-nivel" onclick={() => comecar("ditado", n + 1)}><strong>Nível {n + 1}</strong><span>{rotulo}</span></button>
      {/each}
      <button class="opcao-nivel" onclick={() => comecar("conectada")}><strong>Fala conectada</strong><span>gonna, wanna, would've</span></button>
    </div>
  {:else if atual}
    <section class="bloco cartao-ex">
      <div class="ouvir">
        <button class="botao principal" onclick={() => tocarAtual()}>Ouvir <kbd>Ctrl+Espaço</kbd></button>
        <button class="botao" onclick={() => tocarAtual(0.75)}>Ouvir devagar</button>
      </div>
      <label class="so-leitor" for="ditado-campo">O que você ouviu</label>
      <input id="ditado-campo" bind:this={campo} bind:value={escrito} class="campo" lang="en" autocomplete="off" autocapitalize="off" spellcheck="false"
        placeholder="Escreva o que ouviu e aperte Enter" readonly={!!resultado} />
      {#if !resultado}
        <button class="botao" onclick={conferir}>Conferir <kbd>Enter</kbd></button>
      {:else}
        <Retorno estado={resultado.certo ? "certo" : resultado.escuta ? "erro" : "quase"} acao={proximo} rotuloAcao="Próxima"
          anuncio={resultado.certo ? "" : `A frase certa é: ${resultado.resposta}`}
          titulo={resultado.certo ? "Tudo certo" : [resultado.escuta ? `${resultado.escuta} ${resultado.escuta === 1 ? "erro" : "erros"} de escuta` : "", resultado.grafia ? `${resultado.grafia} de grafia` : ""].filter(Boolean).join(" e ")}>
          {#if resultado.certo}
            <p class="resposta" lang="en">{resultado.resposta}</p>
          {:else}
            <dl class="linhas">
              <dt>Você escreveu</dt><dd class="escrito" lang="en">{escrito.trim() || "(nada)"}</dd>
              <dt>O certo é</dt><dd class="resposta" lang="en">{resultado.resposta}</dd>
            </dl>
            <p class="diff" lang="en" aria-label="Correção palavra a palavra">
              {#each resultado.ops as op, k (k)}
                {#if op.tipo === "ok"}<span class="ok">{op.esperado}</span>
                {:else if op.tipo === "troca"}<span class="troca {op.causa}" title="Você escreveu {op.digitado}"><s>{op.digitado}</s> <span class="certo">{op.esperado}</span></span>
                {:else if op.tipo === "falta"}<span class="falta" title="Faltou">{op.esperado}</span>
                {:else}<span class="sobra" title="Sobrou"><s>{op.digitado}</s></span>{/if}{" "}
              {/each}
            </p>
            <p class="legenda"><span class="l-escuta">sublinhado ondulado</span>: não ouviu ou ouviu outra palavra · <span class="l-grafia">laranja</span>: soa igual, só a grafia · <s>riscado</s>: o que você escreveu</p>
          {/if}
          {#if atual.pt}<p class="pt">{atual.pt}</p>{/if}
          {#if atual.nota}
            <!-- a fala conectada: a forma escrita ao lado da falada, com a redução em destaque -->
            {@const [cheia, reduzida] = atual.nota.split("→").map((x: string) => x.trim())}
            <dl class="formas-fala">
              <dt>Escrita</dt><dd lang="en">{(atual.aceitas?.[0] ?? atual.fala)}</dd>
              <dt>Falada</dt><dd lang="en">{#if reduzida && atual.fala.toLowerCase().includes(reduzida.toLowerCase())}{@const k = atual.fala.toLowerCase().indexOf(reduzida.toLowerCase())}{atual.fala.slice(0, k)}<mark>{atual.fala.slice(k, k + reduzida.length)}</mark>{atual.fala.slice(k + reduzida.length)}{:else}{atual.fala}{/if}</dd>
            </dl>
            <p class="pt">Redução: {cheia} → {reduzida}</p>
          {/if}
          {#snippet extra()}
            <button class="botao" onclick={() => tocarAtual()}>Ouvir de novo</button>
            {#if atual.nota}<button class="botao" onclick={() => tocarAtual(0.7)}>Ouvir devagar</button>{/if}
            <button class="botao" onclick={() => (mostrarRepetir = !mostrarRepetir)} aria-expanded={mostrarRepetir}>Repetir em voz alta</button>
          {/snippet}
        </Retorno>
        {#if mostrarRepetir}<ShadowingFrase texto={atual.fala} url={atual.url} chave={`ditado:${atual.id}`} />{/if}
        {#if atual.credito}<p class="credito">{atual.credito}</p>{/if}
      {/if}
    </section>
  {:else}
    <section class="bloco fim">
      <h2>{acertos} de {fila.length} sem nenhum erro</h2>
      <p>Repetir o nível com frases novas mostra se a escuta melhorou de verdade, e não só a memória das frases.</p>
      <div class="acoes">
        <button class="botao principal" onclick={() => comecar(modo!, nivel)}>Outra rodada</button>
        {#if modo === "ditado" && nivel < 4}<button class="botao" onclick={() => comecar("ditado", nivel + 1)}>Nível {nivel + 1}</button>{/if}
      </div>
    </section>
  {/if}
</Exercicio>

<svelte:window onkeydown={tecla} />

<style>
  .escolha { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: var(--e2); }
  .opcao-nivel { font: inherit; text-align: left; border: 0; border-radius: var(--r-controle); background: var(--superficie); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); color: var(--tinta); cursor: pointer; display: grid; gap: 2px; }
  .opcao-nivel span { color: var(--grafite); font-size: var(--t-1); }
  .opcao-nivel:hover { background: var(--superficie-2); }
  .cartao-ex { gap: var(--e3); }
  .ouvir, .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .campo { font: inherit; font-size: var(--t1); padding: 12px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); }
  .diff { font-size: var(--t1); line-height: 1.7; margin: 0; max-width: none; }
  .ok { color: var(--nota-3-texto); }
  .troca.escuta .certo, .falta { color: var(--nota-1-texto); font-weight: 700; text-decoration: underline wavy; }
  .troca.grafia .certo { color: var(--nota-2-texto); font-weight: 700; }
  .troca s, .sobra s { color: var(--grafite); font-weight: 400; }
  .linhas { display: grid; grid-template-columns: max-content 1fr; gap: var(--e1) var(--e3); margin: 0; align-items: baseline; }
  .linhas dt { color: var(--grafite); font-size: var(--t-1); }
  .linhas dd { margin: 0; }
  .escrito { color: var(--grafite); }
  .linhas .resposta { font-size: var(--t2); font-weight: 650; line-height: 1.3; }
  .legenda { color: var(--grafite); font-size: var(--t-1); margin: 0; }
  .l-escuta { text-decoration: underline wavy var(--erro-texto); }
  .l-grafia { color: var(--nota-2-texto); font-weight: 650; }
  @media (max-width: 32.5em) { .linhas { grid-template-columns: 1fr; } .linhas dd { margin-bottom: var(--e1); } }
  .resposta { font-size: var(--t1); margin: 0; }
  .pt { color: var(--grafite); margin: 0; }
  .credito { color: var(--grafite); font-size: var(--t-1); margin: 0; }
  .botao kbd { font-size: var(--t-1); }
  .formas-fala { display: grid; grid-template-columns: auto 1fr; gap: 2px var(--e3); margin: 0; }
  .formas-fala dt { color: var(--grafite); font-weight: 600; }
  .formas-fala dd { margin: 0; }
  .formas-fala mark { background: var(--quase-fundo); color: var(--tinta); font-weight: 700; border-radius: 3px; padding: 0 2px; }
</style>
