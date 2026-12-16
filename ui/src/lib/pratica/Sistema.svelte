<!--
  Exercícios de sistema: transformar uma frase (negativa, pergunta, passado, passiva...),
  achar e corrigir o erro, e escolher a mais natural entre duas. A conferência aceita várias
  respostas e mostra a diferença palavra a palavra.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Retorno from "./Retorno.svelte";
  import ExplicarIa from "./ExplicarIa.svelte";
  import { embaralhar, sistema, type Corrigir, type Natural, type Transformar } from "./conteudo";
  import { compararVarias, type Resultado } from "./comparar";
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

  const chave = (it: Item) => it.modo === "natural" ? `n:${it.x.a}` : `${it.modo[0]}:${it.x.f}`;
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
  const iniciais = (frase: string) => frase.split(/\s+/).map((w) => w.replace(/^([A-Za-z'])[A-Za-z']*/, (_, a: string) => a + "…")).join(" ");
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
  async function conferir() {
    if (!atual || atual.modo === "natural" || resultado) return;
    resultado = await compararVarias(atual.x.r, escrito);
    await anotar(resultado.certo, atual.x.padrao, escrito, atual.x.r[0]);
  }
  async function escolher(l: "a" | "b") {
    if (!atual || atual.modo !== "natural" || escolha) return;
    escolha = l;
    const ok = l === atual.x.c;
    if (ok) acertos++;
    await registrar({ tipo: "sistema", item: chave(atual), ok, novo: !vistos.has(chave(atual)), detalhe: { modo: "natural" } });
    vistos.add(chave(atual));
  }
  function proximo() { i++; limpar(); }
  function tecla(e: KeyboardEvent) {
    if (!atual) return;
    if (e.key === "Enter") {
      if (resultado || escolha) { e.preventDefault(); proximo(); }
      else if (atual.modo !== "natural") { e.preventDefault(); void conferir(); }
    } else if (atual.modo === "natural" && !escolha && (e.key === "1" || e.key === "2")) { e.preventDefault(); void escolher(atual.ordem[Number(e.key) - 1]); }
  }
  const MODOS: { id: Modo | "misto"; t: string; d: string }[] = [
    { id: "transformar", t: "Transformar", d: "Passe a frase para a negativa, a pergunta, o passado..." },
    { id: "corrigir", t: "Achar o erro", d: "Cada frase tem um erro típico de brasileiro. Reescreva certa." },
    { id: "natural", t: "Mais natural", d: "Duas frases: qual um falante nativo diria?" },
    { id: "misto", t: "Misturar", d: "Um pouco de cada." },
  ];
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo={padrao ? `Reparar: ${ROTULOS_PADRAO[padrao] ?? padrao}` : "Transformar e corrigir"} onvoltar={modo && !padrao ? () => (modo = null) : onvoltar}
  voltar={modo && !padrao ? "Transformar e corrigir" : "Praticar"} progresso={modo && atual ? `${i + 1} de ${fila.length}` : ""}
  dica="Três tipos de exercício de gramática. Contrações valem (doesn't = does not) e maiúsculas e pontuação não contam.">
  {#if !modo}
    <div class="modos">
      {#each MODOS as m (m.id)}
        <button class="modo" onclick={() => comecar(m.id)}><strong>{m.t}</strong><span>{m.d}</span></button>
      {/each}
    </div>
  {:else if atual}
    <section class="bloco cartao-ex">
      {#if atual.modo === "natural"}
        <p class="pede">Qual soa mais natural?</p>
        <div class="naturais">
          {#each atual.ordem as l, n (l)}
            <button class="botao frase-op" lang="en" disabled={!!escolha} class:certa={escolha && l === atual.x.c} class:errada={escolha === l && l !== atual.x.c}
              onclick={() => escolher(l)}><kbd>{n + 1}</kbd> {atual.x[l]}</button>
          {/each}
        </div>
        {#if escolha}
          <Retorno estado={escolha === atual.x.c ? "certo" : "erro"} titulo={escolha === atual.x.c ? "Certo" : "A outra é mais natural"} acao={proximo} rotuloAcao="Próxima" anuncio={atual.x.e}>
            <p>{atual.x.e}</p>
          </Retorno>
        {/if}
      {:else}
        <p class="pede">{atual.modo === "transformar" ? atual.x.pede : "Corrija a frase"}</p>
        <p class="frase" lang="en">{atual.x.f}</p>
        <label class="so-leitor" for="sistema-campo">Sua resposta</label>
        <input id="sistema-campo" bind:this={campo} bind:value={escrito} class="campo" lang="en" autocomplete="off" spellcheck="false" readonly={!!resultado}
          placeholder={atual.modo === "corrigir" ? "Reescreva a frase certa" : "Escreva a frase transformada"} />
        {#if !resultado}
          <div class="linha-dica">
            <button class="botao" onclick={conferir} disabled={!escrito.trim()}>Conferir <kbd>Enter</kbd></button>
            {#if dica < 2}<button class="botao discreto" onclick={() => dica++}>{dica ? "Mais uma pista" : "Pista"}</button>{/if}
          </div>
          {#if dica >= 1}<p class="pista" role="status">{#if atual.x.padrao && ROTULOS_PADRAO[atual.x.padrao]}Ponto: {ROTULOS_PADRAO[atual.x.padrao]}.{:else}Pense no tempo verbal e na ordem das palavras.{/if}{#if dica >= 2} <span lang="en">{iniciais(atual.x.r[0])}</span>{/if}</p>{/if}
        {:else}
          <p class="diff" lang="en">
            {#each resultado.ops as op, k (k)}
              {#if op.tipo === "ok"}<span class="ok">{op.esperado}</span>
              {:else if op.tipo === "troca"}<span class="erro"><s>{op.digitado}</s> {op.esperado}</span>
              {:else if op.tipo === "falta"}<span class="erro">{op.esperado}</span>
              {:else}<span class="sobra"><s>{op.digitado}</s></span>{/if}{" "}
            {/each}
          </p>
          <Retorno estado={resultado.certo ? "certo" : "erro"} titulo={resultado.certo ? "Certo" : "Ainda não"} acao={proximo} rotuloAcao="Próxima"
            anuncio={resultado.certo ? "" : `Uma resposta certa: ${atual.x.r[0]}`}>
            {#if !resultado.certo}<p class="certa-r"><span class="rot">Uma resposta certa</span> <strong lang="en">{atual.x.r[0]}</strong></p>{/if}
            {#if atual.modo === "corrigir"}<p class="explica">{atual.x.e}</p>{/if}
            {#if !resultado.certo}<ExplicarIa frase={atual.x.f} certa={atual.x.r[0]} tentativa={escrito} />{/if}
          </Retorno>
        {/if}
      {/if}
    </section>
  {:else}
    <section class="bloco">
      <h2>{acertos} de {fila.length} certas</h2>
      <div class="acoes"><button class="botao principal" onclick={() => comecar(modo!)}>Outra rodada</button><button class="botao" onclick={onvoltar}>Voltar</button></div>
    </section>
  {/if}
</Exercicio>

<style>
  .modos { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); gap: var(--e2); }
  .modo { font: inherit; text-align: left; border: 0; border-radius: var(--r-controle); background: var(--superficie); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); color: var(--tinta); cursor: pointer; display: grid; gap: 2px; }
  .modo span { color: var(--grafite); font-size: var(--t-1); }
  .modo:hover { background: var(--superficie-2); }
  .cartao-ex { gap: var(--e3); }
  .pede { color: var(--grafite) !important; font-weight: 650; font-size: var(--t0) !important; }
  .frase { font-size: var(--t2); margin: 0; }
  .campo { font: inherit; font-size: var(--t1); padding: 12px 14px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); }
  .diff { font-size: var(--t1); margin: 0; line-height: 1.7; }
  .ok { color: var(--nota-3-texto); }
  .erro { color: var(--nota-1-texto); font-weight: 700; }
  .erro s, .sobra s { color: var(--grafite); font-weight: 400; }
  .certa-r { margin: 0; display: grid; gap: 2px; }
  .certa-r .rot { color: var(--grafite); font-size: var(--t-1); }
  .certa-r strong { font-size: var(--t1); }
  .explica { margin: 0; }
  .naturais { display: grid; gap: var(--e2); }
  .frase-op { justify-content: flex-start; text-align: left; font-size: var(--t1); }
  .frase-op:disabled { opacity: 1; }
  .frase-op.certa { box-shadow: inset 0 0 0 2px var(--nota-3); }
  .frase-op.errada { box-shadow: inset 0 0 0 2px var(--nota-1); }
  .acoes { display: flex; gap: var(--e2); }
  .linha-dica { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .discreto { color: var(--grafite); }
  .pista { margin: 0; color: var(--info-texto); font-weight: 600; }
</style>
