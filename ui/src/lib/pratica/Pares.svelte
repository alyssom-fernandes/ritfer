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
  import Mesa from "./Mesa.svelte";
  import BotaoOuvir from "./BotaoOuvir.svelte";
  import Fim from "./Fim.svelte";
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { semSom } from "./semSom.svelte";
  import ShadowingFrase from "./ShadowingFrase.svelte";
  import { audio, embaralhar, pares, type ContrastePar } from "./conteudo";
  import { registrar } from "./armazem";
  import Certeza from "./Certeza.svelte";
  import { tocar, esperar } from "./audio";

  let { contraste: idInicial, onvoltar }: { contraste?: string; onvoltar: () => void } = $props();

  let vozes: string[] = [], todasVozes: string[] = [];
  let lista = $state<ContrastePar[]>([]);
  let c = $state<ContrastePar | null>(null);
  interface Tentativa { par: string[]; certa: string; voz: string; teste: boolean }
  let fila = $state<Tentativa[]>([]);
  let i = $state(0);
  let resposta = $state<string | null>(null);
  let acertos = $state({ treino: 0, treinoN: 0, teste: 0, testeN: 0 });
  let certeza = $state(false);
  let certezas = $state({ n: 0, ok: 0 });

  onMount(async () => {
    const d = await pares();
    todasVozes = d.vozes;
    lista = [...d.contrastes].sort((a, b) => a.prioridade - b.prioridade);
    if (idInicial) { const x = lista.find((y) => y.id === idInicial); if (x) comecar(x); }
  });

  function comecar(x: ContrastePar) {
    c = x;
    if (x.vozes) vozes = todasVozes.filter((v) => v.startsWith(x.vozes!)); else vozes = todasVozes;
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
    await tocar(audio.par(atual.voz, atual.certa));
  }
  async function escolher(w: string) {
    if (!atual || resposta || !c || semSom.motivo) return;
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

<Exercicio titulo={c ? c.titulo : "Sons parecidos"} onvoltar={c && !idInicial ? () => (c = null) : onvoltar} voltar={c && !idInicial ? "Sons" : "Praticar"}
  pular={c && atual && !resposta ? proximo : undefined} progresso={c && atual ? `${i + 1} de ${fila.length}${atual.teste ? ", teste" : ""}` : ""}
  dica="Ouça e escolha a palavra que foi dita. As vozes mudam a cada vez. As 4 últimas são um teste com um par que não foi treinado: mostram se o ouvido aprendeu o som, e não as palavras.">
  {#if !c}
    <div>
      <h2 class="v-pergunta">Que som você quer treinar?</h2>
      <ul class="v-linhas">
        {#each lista as x (x.id)}
          <li><button onclick={() => comecar(x)}><span>{x.titulo}<em lang="en">{x.pares.slice(0, 3).map((p) => `${p[0]} × ${p[1]}`).join(", ")}</em></span></button></li>
        {/each}
      </ul>
    </div>
  {:else if atual}
    <Mesa retorno={resposta ? { estado: resposta === atual.certa ? "certo" : "quase", titulo: resposta === atual.certa ? "Você ouviu certo" : certeza ? `Você tinha certeza de “${resposta}”: vale treinar este som` : `Você marcou “${resposta}”`, anuncio: `A palavra dita foi ${atual.certa}`, acao: proximo, rotulo: i + 1 >= fila.length ? "Ver o resultado" : "Próxima" } : null}>
      {#snippet frente()}
        <BotaoOuvir ontocar={tocarAtual} />
      {/snippet}
      {#snippet verso()}
        <p class="palavra" lang="en">{atual.certa}</p>
        <p class="v-traducao">Voz {nomeVoz(atual.voz)}. {c!.dica}</p>
      {/snippet}
      {#snippet pe()}
        <div class="v-ops curtas" role="group" aria-label="Qual palavra você ouviu?">
          {#each atual.par as w, n (w)}<button lang="en" onclick={() => escolher(w)}><kbd>{n + 1}</kbd>{w}</button>{/each}
        </div>
        <Certeza bind:certeza />
      {/snippet}
      {#snippet extra()}<button class="botao" onclick={ouvirOsDois}>Ouvir as duas</button>{/snippet}
    </Mesa>
  {:else}
    <Fim numero="{acertos.treino} de {acertos.treinoN}" titulo="sons reconhecidos" certas={acertos.treino} total={acertos.treinoN}>
      {#if acertos.testeN}<p>Com palavras que você não treinou: {acertos.teste} de {acertos.testeN}.</p>{/if}
      {#if certezas.n}<p>Quando você tinha certeza: {certezas.ok} de {certezas.n} certas.{certezas.ok < certezas.n ? " O ouvido ainda confunde mesmo quando parece fácil: este som merece mais rodadas." : ""}</p>{/if}
      {#snippet acoes()}
        <button class="v-grande" onclick={() => comecar(c!)}>Outra rodada</button>
        <button class="v-quieto" onclick={() => (c = null)}>Escolher outro som</button>
      {/snippet}
    </Fim>
    {#if fila.length}
      {@const par = fila.find((f) => !f.teste) ?? fila[0]}
      <!-- perceber e depois produzir: ouvir bem não garante dizer bem; gravar as duas lado a lado -->
      <section class="v-secao">
        <h2>Agora diga as duas</h2>
        <p class="v-traducao">Grave cada palavra e compare com o modelo. Exagere a diferença no começo.</p>
        {#each par.par as w (w)}
          <p class="v-frase" lang="en">{w}</p>
          <ShadowingFrase texto={w} url={audio.par(par.voz, w)} chave={`pares:${c!.id}:${w}`} />
        {/each}
      </section>
    {/if}
  {/if}
</Exercicio>

<style>
  .palavra { margin: 0; font-size: clamp(48px, 16vw, 68px); line-height: 1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.035em; overflow-wrap: anywhere; }
</style>
