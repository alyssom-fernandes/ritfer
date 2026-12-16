<!--
  Sons parecidos (pares mínimos com várias vozes): ouvir uma palavra e dizer qual das duas foi.
  Cada tentativa sorteia uma de seis vozes (americanas e britânicas, homens e mulheres), o que
  ajuda o ouvido a generalizar para vozes que nunca ouviu. O último par de cada contraste não
  é treinado: ele aparece só no teste do fim da rodada, para medir se o treino passou para
  palavras novas (a transferência).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Retorno from "./Retorno.svelte";
  import ShadowingFrase from "./ShadowingFrase.svelte";
  import { audio, embaralhar, pares, type ContrastePar } from "./conteudo";
  import { registrar } from "./armazem";
  import Certeza from "./Certeza.svelte";
  import { tocar, esperar } from "./audio";

  let { contraste: idInicial, onvoltar }: { contraste?: string; onvoltar: () => void } = $props();

  let vozes: string[] = [];
  let lista = $state<ContrastePar[]>([]);
  let c = $state<ContrastePar | null>(null);
  interface Tentativa { par: string[]; certa: string; voz: string; teste: boolean }
  let fila = $state<Tentativa[]>([]);
  let i = $state(0);
  let resposta = $state<string | null>(null);
  let acertos = $state({ treino: 0, treinoN: 0, teste: 0, testeN: 0 });
  let certeza = $state(false);
  let certezas = $state({ n: 0, ok: 0 });
  let semAudio = $state(false);

  onMount(async () => {
    const d = await pares();
    vozes = d.vozes;
    lista = [...d.contrastes].sort((a, b) => a.prioridade - b.prioridade);
    if (idInicial) { const x = lista.find((y) => y.id === idInicial); if (x) comecar(x); }
  });

  function comecar(x: ContrastePar) {
    c = x;
    const treino = x.pares.filter((p) => p[2] !== "controle");
    const teste = x.pares.filter((p) => p[2] === "controle");
    const tentativa = (p: string[], t: boolean): Tentativa => ({ par: [p[0], p[1]], certa: p[Math.random() < 0.5 ? 0 : 1], voz: vozes[Math.floor(Math.random() * vozes.length)], teste: t });
    // 16 de treino (cada par em vozes sorteadas) e 4 de teste com o par nunca treinado
    const t1: Tentativa[] = [];
    while (t1.length < 16) t1.push(...embaralhar(treino).map((p) => tentativa(p, false)));
    const t2 = Array.from({ length: teste.length ? 4 : 0 }, () => tentativa(teste[Math.floor(Math.random() * teste.length)], true));
    fila = [...t1.slice(0, 16), ...t2];
    i = 0; resposta = null; acertos = { treino: 0, treinoN: 0, teste: 0, testeN: 0 }; certeza = false; certezas = { n: 0, ok: 0 };
    void tocarAtual();
  }
  const atual = $derived(fila[i]);
  async function tocarAtual() {
    if (!atual) return;
    semAudio = !(await tocar(audio.par(atual.voz, atual.certa)));
  }
  async function escolher(w: string) {
    if (!atual || resposta || !c) return;
    resposta = w;
    const ok = w === atual.certa;
    if (atual.teste) { acertos.testeN++; if (ok) acertos.teste++; } else { acertos.treinoN++; if (ok) acertos.treino++; }
    await registrar({ tipo: "pares", item: `${c.id}:${atual.certa}`, ok, novo: atual.teste, detalhe: { voz: atual.voz, teste: atual.teste, ...(certeza ? { certeza: true } : {}) } });
    if (certeza) certezas = { n: certezas.n + 1, ok: certezas.ok + (ok ? 1 : 0) };
  }
  async function ouvirOsDois() {
    if (!atual) return;
    for (const w of atual.par) { await tocar(audio.par(atual.voz, w)); await esperar(350); }
  }
  function proximo() { resposta = null; certeza = false; i++; void tocarAtual(); }
  function tecla(e: KeyboardEvent) {
    if (!atual) return;
    if (!resposta && (e.key === "1" || e.key === "2")) { e.preventDefault(); escolher(atual.par[Number(e.key) - 1]); }
    else if (resposta && e.key === "Enter") { e.preventDefault(); proximo(); }
    else if (e.key === " " && !resposta) { e.preventDefault(); void tocarAtual(); }
  }
  const nomeVoz = (v: string) => `${v[0] === "a" ? "americana" : "britânica"}, ${v[1] === "f" ? "mulher" : "homem"}`;
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo={c ? c.titulo : "Sons parecidos"} onvoltar={c && !idInicial ? () => (c = null) : onvoltar} voltar={c && !idInicial ? "Sons parecidos" : "Praticar"}
  progresso={c && atual ? `${i + 1} de ${fila.length}${atual.teste ? " (teste)" : ""}` : ""}
  dica="Ouça e escolha a palavra que foi dita. As vozes mudam a cada vez. As 4 últimas são um teste com um par que não foi treinado: mostram se o ouvido aprendeu o som, e não as palavras.">
  {#if !c}
    <ul class="lista">
      {#each lista as x (x.id)}
        <li><button class="item" onclick={() => comecar(x)}><strong>{x.titulo}</strong><span lang="en">{x.pares.slice(0, 3).map((p) => `${p[0]} × ${p[1]}`).join(", ")}</span></button></li>
      {/each}
    </ul>
  {:else if atual}
    <section class="bloco cartao-ex">
      <p class="dica-c">{c.dica}</p>
      <button class="botao" onclick={tocarAtual}>Ouvir de novo <kbd>Espaço</kbd></button>
      {#if semAudio}<p class="aviso" role="alert">O áudio desta palavra não foi encontrado.</p>{/if}
      <Certeza bind:certeza travado={!!resposta} />
      <div class="duas" role="group" aria-label="Qual palavra você ouviu?">
        {#each atual.par as w, n (w)}
          <button class="botao palavra" lang="en" class:certa={resposta && w === atual.certa} class:errada={resposta === w && w !== atual.certa}
            disabled={!!resposta} onclick={() => escolher(w)}><kbd>{n + 1}</kbd> {w}</button>
        {/each}
      </div>
      {#if resposta}
        <Retorno estado={resposta === atual.certa ? "certo" : "erro"} titulo={resposta === atual.certa ? "Certo" : certeza ? `Foi "${atual.certa}", e você tinha certeza: este som vale treinar` : `Foi "${atual.certa}"`} acao={proximo} rotuloAcao="Próxima"
          anuncio={resposta === atual.certa ? "" : `A palavra dita foi ${atual.certa}`}>
          <p class="voz">Voz {nomeVoz(atual.voz)}.</p>
          {#snippet extra()}<button class="botao" onclick={ouvirOsDois}>Ouvir as duas</button>{/snippet}
        </Retorno>
      {/if}
    </section>
  {:else}
    <section class="bloco">
      <h2>Treino: {acertos.treino} de {acertos.treinoN}</h2>
      {#if acertos.testeN}<p class="teste">Teste com palavras não treinadas: {acertos.teste} de {acertos.testeN}.</p>{/if}
      {#if certezas.n}<p>Com certeza: {certezas.ok} de {certezas.n} certas.{certezas.ok < certezas.n ? " O ouvido ainda confunde mesmo quando parece fácil: este contraste merece mais rodadas." : ""}</p>{/if}
      <p>Poucas sessões curtas em dias diferentes funcionam melhor que uma longa.</p>
      {#if fila.length}
        {@const par = fila.find((f) => !f.teste) ?? fila[0]}
        <!-- perceber e depois produzir: ouvir bem não garante dizer bem; gravar as duas lado a lado -->
        <div class="dizer">
          <h3>Agora diga as duas</h3>
          <p class="voz">Grave cada palavra e compare com o modelo. Exagere a diferença no começo.</p>
          {#each par.par as w (w)}
            <ShadowingFrase texto={w} url={audio.par(par.voz, w)} chave={`pares:${c!.id}:${w}`} />
          {/each}
        </div>
      {/if}
      <div class="acoes"><button class="botao principal" onclick={() => comecar(c!)}>Outra rodada</button><button class="botao" onclick={() => (c = null)}>Outro som</button></div>
    </section>
  {/if}
</Exercicio>

<style>
  .lista { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: var(--e2); }
  .item { width: 100%; text-align: left; font: inherit; color: var(--tinta); background: var(--superficie); border: 0; border-radius: var(--r-controle); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); cursor: pointer; display: grid; gap: 2px; }
  .item span { color: var(--grafite); font-size: var(--t-1); }
  .item:hover { background: var(--superficie-2); }
  .cartao-ex { gap: var(--e3); justify-items: start; }
  .dica-c { color: var(--grafite) !important; font-size: var(--t0) !important; }
  .duas { display: flex; gap: var(--e3); flex-wrap: wrap; }
  .palavra { font-size: var(--t3); padding: var(--e3) var(--e6); min-width: 160px; }
  .palavra kbd { font-size: var(--t-1); color: var(--grafite); }
  .palavra:disabled { opacity: 1; }
  .palavra.certa { box-shadow: inset 0 0 0 3px var(--nota-3); }
  .palavra.errada { box-shadow: inset 0 0 0 3px var(--nota-1); }
  .voz { color: var(--grafite); font-weight: 400; }
  .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .aviso { color: var(--nota-1-texto); margin: 0; }
  .teste { color: var(--tinta) !important; font-size: var(--t0) !important; font-weight: 600; }
  .dizer { display: grid; gap: var(--e2); margin: var(--e3) 0; padding-top: var(--e3); border-top: 1px solid var(--linha); }
  .dizer h3 { margin: 0; font-size: var(--t1); }
</style>
