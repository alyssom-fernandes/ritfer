<!--
  Palavras fracas: a frase aparece escrita com lacunas só nas palavrinhas que a fala rápida engole
  (artigos, preposições, auxiliares, pronomes: "a", "to", "have", "them"). A pessoa ouve e preenche.
  É o ditado seletivo: o resto da frase está à vista, a atenção vai toda para o que costuma sumir.
  Frases do ditado (Tatoeba, CC BY 2.0 FR, com o crédito de cada uma) e o áudio gerado delas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Mesa from "./Mesa.svelte";
  import BotaoOuvir from "./BotaoOuvir.svelte";
  import Fim from "./Fim.svelte";
  import { onMount, tick } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import { semSom } from "./semSom.svelte";
  import { audio, ditado, embaralhar, type FraseDitado } from "./conteudo";
  import { registrar } from "./armazem";
  import { ouvir, parar } from "./audio";
  import { tremer } from "../movimento.svelte";
  import { nivelGuardado } from "./nivel";

  let { onvoltar }: { onvoltar: () => void } = $props();

  const FRACAS = new Set(["a", "an", "the", "to", "of", "in", "on", "at", "for", "from", "with", "and", "but", "or", "is", "are", "was", "were", "am", "be", "been", "has", "have", "had", "do", "does", "did", "can", "could", "will", "would", "should", "him", "her", "them", "us", "it", "you", "your", "his", "there", "that", "some", "as", "than"]);
  interface Peca { t: string; lacuna: boolean }
  let fila = $state<FraseDitado[]>([]);
  let i = $state(0);
  let pecas = $state<Peca[]>([]);
  let respostas = $state<string[]>([]);
  let conferido = $state(false);
  let acertos = $state(0);
  /** as frases que escaparam, para reler no fim da rodada */
  let erradas = $state<string[]>([]);
  let bloco = $state<HTMLElement>();

  onMount(async () => {
    [todas, teto] = await Promise.all([ditado(), nivelGuardado().then((n) => Math.min(3, n ?? 1))]);
    sortear();
    preparar();
  });
  let todas: FraseDitado[] = [];
  let teto = 1;
  /** frases com 2 a 5 palavras fracas (até 3 no primeiro nível), até o nível da pessoa */
  function sortear() {
    const max = teto === 1 ? 3 : 5;
    fila = embaralhar(todas.filter((f) => f.nivel <= teto && contar(f.en) >= 2 && contar(f.en) <= max)).slice(0, 10);
  }
  const contar = (en: string) => en.split(/\s+/).filter((w) => FRACAS.has(limpa(w))).length;
  const limpa = (w: string) => w.toLowerCase().replace(/[^a-z']/g, "");

  const atual = $derived(fila[i]);
  async function preparar() {
    conferido = false;
    if (!atual) return;
    pecas = atual.en.split(/(\s+)/).map((t) => ({ t, lacuna: FRACAS.has(limpa(t)) }));
    respostas = pecas.map(() => "");
    await tick();
    bloco?.querySelector<HTMLInputElement>("input")?.focus();
    void ouvir(audio.ditado(atual.id), atual.en);
  }
  // a lacuna mantém a pontuação colada à palavra fora do campo ("him," → [him] + ",")
  const partes = (t: string) => { const m = /^([^A-Za-z']*)([A-Za-z']+)([^A-Za-z']*)$/.exec(t); return m ? { antes: m[1], palavra: m[2], depois: m[3] } : { antes: "", palavra: t, depois: "" }; };
  const certa = (k: number) => respostas[k].trim().toLowerCase() === partes(pecas[k].t).palavra.toLowerCase();
  const lacunas = $derived(pecas.map((p, k) => (p.lacuna ? k : -1)).filter((k) => k >= 0));
  const todasCertas = $derived(conferido && lacunas.every(certa));

  async function conferir() {
    if (!atual || conferido || semSom.motivo) return;
    conferido = true;
    if (todasCertas) acertos++;
    else { erradas = [...erradas, atual.en]; tremer(bloco); }
    await registrar({ tipo: "ditado", item: `fracas:${atual.id}`, ok: todasCertas, novo: true, detalhe: { modo: "fracas", certas: lacunas.filter(certa).length, total: lacunas.length } });
  }
  function proximo() { parar(); i++; void preparar(); }
  function tecla(e: KeyboardEvent) {
    if (!atual) return;
    if (e.key === "Enter") { e.preventDefault(); if (!conferido) void conferir(); }
    else if (e.ctrlKey && e.key === " ") { e.preventDefault(); void ouvir(audio.ditado(atual.id), atual.en); }
  }
</script>

<svelte:window onkeydown={tecla} />

<Exercicio titulo="Palavras fracas" {onvoltar} pular={atual && !conferido ? proximo : undefined} progresso={atual ? `${i + 1} de ${fila.length}` : ""}
  dica="A frase já está escrita; faltam só as palavrinhas que a fala rápida engole (a, to, have, them). Ouça e preencha. É onde o ouvido do brasileiro mais perde, e o que mais ajuda a entender inglês falado de verdade.">
  {#if atual}
    <Mesa retorno={conferido ? { estado: todasCertas ? "certo" : "quase", titulo: todasCertas ? "Você ouviu todas" : `Você ouviu ${lacunas.filter(certa).length} de ${lacunas.length}`, anuncio: todasCertas ? "" : `A frase é: ${atual.en}`, acao: proximo, rotulo: i + 1 >= fila.length ? "Ver o resultado" : "Próxima frase" } : null}>
      {#snippet frente()}
        <BotaoOuvir pequeno ontocar={() => ouvir(audio.ditado(atual.id), atual.en)} ondevagar={() => ouvir(audio.ditado(atual.id), atual.en, 0.75)} />
        <p class="v-frase lacunas" lang="en" bind:this={bloco}>
          {#each pecas as p, k (k)}
            {#if p.lacuna}
              {@const pt = partes(p.t)}
              <span class="junto">{pt.antes}<input class="lacuna" bind:value={respostas[k]} size={Math.max(3, pt.palavra.length)} readonly={conferido} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"
                aria-label="Palavra que falta" />{pt.depois}</span>
            {:else}{p.t}{/if}
          {/each}
        </p>
      {/snippet}
      {#snippet verso()}
        <p class="v-frase solta" lang="en">
          {#each pecas as p, k (k)}{#if p.lacuna}{@const pt = partes(p.t)}{pt.antes}<span class="resp" class:faltou={!certa(k)}><b>{pt.palavra}</b>{#if !certa(k)}<small>{respostas[k]?.trim() || "faltou"}</small>{/if}</span>{pt.depois}{:else}{p.t}{/if}{/each}
        </p>
        <p class="v-traducao">{atual.pt}</p>
      {/snippet}
      {#snippet pe()}<button class="v-grande" onclick={conferir}>Conferir <kbd>Enter</kbd></button>{/snippet}
      {#snippet extra()}
        <button class="botao" onclick={() => ouvir(audio.ditado(atual.id), atual.en)}>Ouvir</button>
        <button class="botao" onclick={() => ouvir(audio.ditado(atual.id), atual.en, 0.75)}>Devagar</button>
      {/snippet}
      {#snippet depois()}{#if conferido}<p class="v-credito">Tatoeba #{atual.enId} ({atual.enAutor}), CC BY 2.0 FR{atual.adaptada ? ", adaptada" : ""}</p>{/if}{/snippet}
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
  .resp small { padding-top: 5px; font-size: 14px; line-height: 1.1; font-weight: 560; font-stretch: 100%; letter-spacing: 0; color: var(--grafite); }
</style>
