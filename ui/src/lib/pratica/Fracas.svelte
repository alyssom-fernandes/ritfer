<!--
  Palavras fracas: a frase aparece escrita com lacunas só nas palavrinhas que a fala rápida engole
  (artigos, preposições, auxiliares, pronomes: "a", "to", "have", "them"). A pessoa ouve e preenche.
  É o ditado seletivo: o resto da frase está à vista, a atenção vai toda para o que costuma sumir.
  Frases do ditado (Tatoeba, CC BY 2.0 FR, com o crédito de cada uma) e o áudio gerado delas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import { ouvirFala } from "../lingua/tocador";
  import Mesa from "./Mesa.svelte";
  import BotaoOuvir from "./BotaoOuvir.svelte";
  import Fim from "./Fim.svelte";
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { semSom } from "./semSom.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import { embaralhar, numeroDo, proprio, type Nivel } from "./conteudo";
  import { registrar } from "./armazem";
  import { parar } from "./audio";
  import { tremer } from "../movimento.svelte";
  import { nivelGuardado } from "./nivel";

  /** `ex`: o exercício próprio de motor `lacunas`, com as palavras que faltam entre colchetes */
  let { ex = "fracas", onvoltar }: { ex?: string; onvoltar: () => void } = $props();
  interface Frase { id: string; nivel: Nivel; f: string; t: string; pt: string; a?: string }
  let titulo = $state("");

  interface Peca { t: string; lacuna: boolean }
  let fila = $state<Frase[]>([]);
  let i = $state(0);
  let pecas = $state<Peca[]>([]);
  let respostas = $state<string[]>([]);
  let conferido = $state(false);
  let acertos = $state(0);
  /** as frases que escaparam, para reler no fim da rodada */
  let erradas = $state<string[]>([]);
  let bloco = $state<HTMLElement>();

  onMount(async () => {
    const [p, n] = await Promise.all([proprio(ex), nivelGuardado()]);
    titulo = p?.titulo ?? ""; teto = Math.min(3, n ?? 1);
    todas = ((p?.itens ?? []) as unknown as Omit<Frase, "t">[]).map((x) => ({ ...x, t: x.f.replace(/[[\]]/g, "") }));
    sortear();
    preparar();
  });
  let todas: Frase[] = [];
  let teto = 1;
  /** frases com até 5 lacunas (3 no primeiro nível), até o nível da pessoa */
  function sortear() {
    const max = teto === 1 ? 3 : 5;
    fila = embaralhar(todas.filter((f) => numeroDo(f.nivel) <= teto && f.f.split("[").length - 1 <= max)).slice(0, 10);
  }

  const atual = $derived(fila[i]);
  async function preparar() {
    conferido = false;
    if (!atual) return;
    pecas = atual.f.split(/(\[[^\]]+\])/).filter(Boolean).map((t) => (t[0] === "[" ? { t: t.slice(1, -1), lacuna: true } : { t, lacuna: false }));
    respostas = pecas.map(() => "");
    await tick();
    bloco?.querySelector<HTMLInputElement>("input")?.focus();
    void ouvirFala(atual.a, atual.t);
  }
  const certa = (k: number) => respostas[k].trim().toLowerCase().replace(/[’‘`´]/g, "'") === pecas[k].t.toLowerCase().replace(/’/g, "'");
  const lacunas = $derived(pecas.map((p, k) => (p.lacuna ? k : -1)).filter((k) => k >= 0));
  const todasCertas = $derived(conferido && lacunas.every(certa));

  async function conferir() {
    if (!atual || conferido || semSom.motivo) return;
    conferido = true;
    if (todasCertas) acertos++;
    else { erradas = [...erradas, atual.t]; tremer(bloco); }
    await registrar({ tipo: "ditado", item: `${ex}:${atual.id}`, ok: todasCertas, novo: true, detalhe: { modo: ex, certas: lacunas.filter(certa).length, total: lacunas.length } });
  }
  function proximo() { parar(); i++; void preparar(); }
  function tecla(e: KeyboardEvent) {
    if (!atual) return;
    if (e.key === "Enter") { e.preventDefault(); if (!conferido) void conferir(); }
    else if (e.ctrlKey && e.key === " ") { e.preventDefault(); void ouvirFala(atual.a, atual.t); }
  }
</script>

<svelte:window onkeydown={tecla} />

<Exercicio {titulo} {onvoltar} pular={atual && !conferido ? proximo : undefined} progresso={atual ? `${i + 1} de ${fila.length}` : ""}
  dica={`A frase já está escrita; faltam só as palavrinhas que a fala rápida engole${lingua.id === "en" ? " (a, to, have, them)" : ""}. Ouça e preencha. É onde o ouvido do brasileiro mais perde, e o que mais ajuda a entender o ${lingua.nome} falado de verdade.`}>
  {#if atual}
    <Mesa retorno={conferido ? { estado: todasCertas ? "certo" : "quase", titulo: todasCertas ? "Você ouviu todas" : `Você ouviu ${lacunas.filter(certa).length} de ${lacunas.length}`, anuncio: todasCertas ? "" : `A frase é: ${atual.t}`, acao: proximo, rotulo: i + 1 >= fila.length ? "Ver o resultado" : "Próxima frase" } : null}>
      {#snippet frente()}
        <BotaoOuvir pequeno ontocar={() => ouvirFala(atual.a, atual.t)} ondevagar={() => ouvirFala(atual.a, atual.t, 0.75)} />
        <p class="v-frase lacunas" lang={lingua.id} bind:this={bloco}>
          {#each pecas as p, k (k)}
            {#if p.lacuna}
              <span class="junto"><input class="lacuna" bind:value={respostas[k]} size={Math.max(3, p.t.length)} readonly={conferido} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"
                aria-label="Palavra que falta" /></span>
            {:else}<NaLingua t={p.t} />{/if}
          {/each}
        </p>
      {/snippet}
      {#snippet verso()}
        <p class="v-frase solta" lang={lingua.id}>
          {#each pecas as p, k (k)}{#if p.lacuna}<span class="resp" class:faltou={!certa(k)}><b><NaLingua t={p.t} /></b>{#if !certa(k)}<small>{respostas[k]?.trim() || "faltou"}</small>{/if}</span>{:else}<NaLingua t={p.t} />{/if}{/each}
        </p>
        <p class="v-traducao">{atual.pt}</p>
      {/snippet}
      {#snippet pe()}<button class="v-grande" onclick={conferir}>Conferir <kbd>Enter</kbd></button>{/snippet}
      {#snippet extra()}
        <button class="botao" onclick={() => ouvirFala(atual.a, atual.t)}>Ouvir</button>
        <button class="botao" onclick={() => ouvirFala(atual.a, atual.t, 0.75)}>Devagar</button>
      {/snippet}
      {#snippet depois()}{#if conferido}<p class="v-credito">Frases do Tatoeba, CC BY 2.0 FR</p>{/if}{/snippet}
    </Mesa>
  {:else if fila.length}
    <Fim numero="{acertos} de {fila.length}" titulo="frases sem erro" certas={acertos} total={fila.length} rever={erradas}>
      <p>Repetir com frases novas mostra se o ouvido está pegando as palavrinhas.</p>
      {#snippet acoes()}
        <button class="v-grande" onclick={() => { i = 0; acertos = 0; erradas = []; sortear(); void preparar(); }}>Outra rodada</button>
        <button class="v-quieto" onclick={onvoltar}>Voltar</button>
      {/snippet}
    </Fim>
  {:else}
    <p class="v-traducao" aria-busy="true">Preparando as frases…</p>
  {/if}
</Exercicio>

<style>
  .junto { white-space: nowrap; }
  .lacunas { line-height: 1.95 !important; }
  .lacuna { width: auto; min-width: 58px; min-height: 46px; margin: 0 2px; padding: 0 6px; border: 0; border-bottom: 2.5px solid var(--dobra); border-radius: 9px 9px 0 0; background: var(--superficie); color: var(--tinta); font: inherit; font-size: inherit; line-height: 1.2; text-align: center; }
  .lacuna:focus-visible { outline: 0; border-color: var(--ir); background: var(--superficie-2); }
  .solta { margin-bottom: 8px; line-height: 2.25 !important; }
  /* a palavra digitada fica embaixo da certa e ocupa lugar: solta, ela caía na linha de baixo */
  .resp { display: inline-grid; justify-items: start; vertical-align: top; line-height: 1.25; white-space: nowrap; }
  .resp b { font-weight: 780; text-decoration: underline; text-decoration-color: var(--certo); text-decoration-thickness: 2.5px; text-underline-offset: 5px; }
  /* dois "faltou" seguidos, embaixo de palavras curtas, não se encostam */
  .faltou { display: inline-block; min-width: 48px; }
  .faltou b { text-decoration: underline wavy; text-decoration-color: var(--quase); text-decoration-thickness: 2px; }
  .resp small { padding-top: 5px; font-size: 0.875rem; line-height: 1.1; font-weight: 560; font-stretch: 100%; letter-spacing: 0; color: var(--grafite); }
</style>
