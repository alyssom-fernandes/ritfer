<!--
  Sons parecidos de qualquer língua: ouvir uma palavra e dizer qual das duas foi, em mais de uma voz. O par de
  controle não se treina: ele só aparece no fim, para medir se o ouvido levou o som a palavras novas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Mesa from "../../pratica/Mesa.svelte";
  import BotaoOuvir from "../../pratica/BotaoOuvir.svelte";
  import Exercicio from "../../pratica/Exercicio.svelte";
  import Fim from "../../pratica/Fim.svelte";
  import { esperar, parar } from "../../pratica/audio";
  import { semSom } from "../../pratica/semSom.svelte";
  import type { ApoioLingua, Proprio, TemposPares } from "../conteudo";
  import { ouvirFala } from "../tocador";
  import TextoLingua from "../TextoLingua.svelte";
  import { itensDe, rodadaDePares, type GrupoPares, type Tentativa } from "./rodada";
  import { entre, teclado, type RespostaTela } from "./tela";

  let { ap, p, so, aoResponder, onvoltar, aoTerminar }: {
    ap: ApoioLingua; p: Proprio; so?: string[];
    aoResponder: (r: RespostaTela & { item: string }) => void | Promise<void>;
    onvoltar: () => void; aoTerminar?: (r: { certas: number; total: number }) => void;
  } = $props();

  const grupos = $derived(itensDe(p).filter((x): x is GrupoPares => x.motor === "pares" && (!so || so.includes(x.id))));
  let g = $state.raw<GrupoPares | null>(null), fila = $state.raw<Tentativa[]>([]), i = $state(0), resposta = $state<string | null>(null), tocando = $state(false);
  let treino = $state({ n: 0, ok: 0 }), teste = $state({ n: 0, ok: 0 }), turno = 0;
  /** no japonês: os tempos contados e o sentido de cada palavra */
  const tempos = $derived(g as (GrupoPares & TemposPares) | null);
  const atual = $derived(fila[i]), direto = $derived(!!so || grupos.length === 1), certo = $derived(!!atual && resposta === atual.certa);

  onMount(() => { if (direto && grupos[0]) comecar(grupos[0]); return parar; });

  function comecar(x: GrupoPares) {
    g = x;
    fila = rodadaDePares(x, p.vozes?.length ?? 1, Math.random, so ? { treino: 6, teste: 2 } : {});
    i = 0; resposta = null; treino = { n: 0, ok: 0 }; teste = { n: 0, ok: 0 };
    void ouvir();
  }
  const dizer = (w: string) => ouvirFala(g?.sons?.[w]?.[atual?.voz ?? 0] ?? g?.sons?.[w]?.find(Boolean) ?? undefined, w, 1, ap.l);
  async function ouvir() {
    if (!atual) return;
    const minha = ++turno;
    tocando = true;
    await dizer(atual.certa).catch(() => false);
    if (minha === turno) tocando = false;
  }
  async function ouvirAsDuas() {
    if (!atual) return;
    const minha = ++turno, par = atual.par;
    for (const w of par) { if (minha !== turno) return; await dizer(w).catch(() => false); await esperar(350); }
  }
  function escolher(n: number) {
    const w = atual?.par[n];
    // sem som não há pergunta: nada conta
    if (!w || resposta || semSom.motivo || !g) return;
    turno++; tocando = false;
    resposta = w;
    const ok = w === atual.certa, soma = (c: typeof treino) => ({ n: c.n + 1, ok: c.ok + (ok ? 1 : 0) });
    if (atual.teste) teste = soma(teste); else treino = soma(treino);
    void aoResponder({ item: `${g.id}:${atual.certa}`, ok, escolhida: w, certa: atual.certa, detalhe: { grupo: g.id, voz: p.vozes?.[atual.voz], teste: atual.teste } });
  }
  function seguir() {
    turno++; parar(); semSom.limpar();
    resposta = null; i++;
    if (i < fila.length) void ouvir();
    else if (aoTerminar) aoTerminar({ certas: treino.ok + teste.ok, total: treino.n + teste.n });
  }
  function sair() { turno++; parar(); g = null; fila = []; }
  function tecla(e: KeyboardEvent) {
    if (!g || !atual) return;
    if (resposta) teclado(e, { espaco: () => void ouvir(), enter: seguir });
    else teclado(e, { numero: escolher, espaco: () => void ouvir() });
  }
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo={g?.titulo ?? p.titulo} onvoltar={g && !direto ? sair : onvoltar} voltar={g && !direto ? "Sons" : "Praticar"} pular={g && atual && !resposta ? seguir : undefined}
  progresso={g && atual ? `${i + 1} de ${fila.length}${atual.teste ? ", teste" : ""}` : ""}
  dica="Ouça e escolha a palavra que foi dita. As vozes mudam. As últimas são um teste com um par que você não treinou: mostram se o ouvido aprendeu o som, e não as palavras.">
  {#if !g}
    <div>
      <h2 class="v-pergunta">Que som você quer treinar?</h2>
      <ul class="v-linhas">
        {#each grupos as x (x.id)}<li><button onclick={() => comecar(x)}><span>{x.titulo}<em>{#each x.pares.slice(0, 3) as y, k (k)}{k ? ", " : ""}<TextoLingua a={ap} t={y[0]} /> × <TextoLingua a={ap} t={y[1]} />{/each}</em></span></button></li>{/each}
      </ul>
    </div>
  {:else if atual}
    <Mesa retorno={resposta ? { estado: certo ? "certo" : "quase", titulo: certo ? "Você ouviu certo" : `Você marcou ${entre(resposta)}`, anuncio: `A palavra dita foi ${atual.certa}`, acao: seguir, rotulo: i + 1 < fila.length ? "Continuar" : aoTerminar ? "Continuar" : "Ver o resultado" } : null}>
      {#snippet topo()}<p class="px-como">{p.como}</p>{/snippet}
      {#snippet frente()}<div class="px-frente px-meio" tabindex="-1"><BotaoOuvir ontocar={() => void ouvir()} {tocando} /></div>{/snippet}
      {#snippet verso()}
        <div class="px">
          <p class="v-frase px-palavra" class:px-ja={ap.l === "ja"}><TextoLingua a={ap} t={atual.certa} /></p>
          {#if tempos?.tempos?.[atual.certa]}{@const conta = tempos.tempos[atual.certa]}<p class="v-traducao"><b class="px-ja" lang="ja">{conta.join("・")}</b>, {[`${conta.length} tempos`, tempos.sentidos?.[atual.certa]].filter(Boolean).join(": ")}</p>{/if}
          <p class="px-porque">{g!.dica}</p>
        </div>
      {/snippet}
      {#snippet pe()}
        <div class="v-ops curtas dupla" role="group" aria-label={p.como}>
          {#each atual.par as w, n (n)}<button onclick={() => escolher(n)}><kbd>{n + 1}</kbd><TextoLingua a={ap} t={w} /></button>{/each}
        </div>
      {/snippet}
      {#snippet extra()}<button class="botao" onclick={() => void ouvirAsDuas()}>Ouvir as duas</button>{/snippet}
    </Mesa>
  {:else if !aoTerminar}
    <Fim numero="{treino.ok} de {treino.n}" titulo="sons reconhecidos" certas={treino.ok} total={treino.n}>
      {#if teste.n}<p>Com palavras que você não treinou: {teste.ok} de {teste.n}.</p>{/if}
      {#snippet acoes()}
        <button class="v-grande" onclick={() => comecar(g!)}>Outra rodada</button>
        {#if !direto}<button class="v-quieto" onclick={sair}>Escolher outro som</button>{:else}<button class="v-quieto" onclick={onvoltar}>Voltar</button>{/if}
      {/snippet}
    </Fim>
  {/if}
</Exercicio>

<style>
  .dupla.dupla.dupla { grid-template-columns: 1fr 1fr; max-width: none; }
  .dupla > button { padding-inline: 8px; }
  .dupla kbd { position: absolute; top: 12px; left: 12px; }
  .px-meio { justify-items: center; }
</style>
