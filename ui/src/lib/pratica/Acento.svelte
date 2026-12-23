<!--
  Acento dos cognatos: palavras parecidas com o português que levam o acento em outra sílaba
  (comfortable: COM-, não "-TÁ-vel"). A pessoa ouve a palavra (voz do sistema), escolhe a sílaba
  forte e depois repete em voz alta. Lista própria, com a sílaba tônica dos dicionários.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Mesa from "./Mesa.svelte";
  import BotaoOuvir from "./BotaoOuvir.svelte";
  import Fim from "./Fim.svelte";
  import Exercicio from "./Exercicio.svelte";
  import { semSom } from "./semSom.svelte";
  import { embaralhar } from "./conteudo";
  import { registrar } from "./armazem";
  import { ouvir as ouvirFala, parar, temVozNaLingua } from "./audio";
  import { ondeInstalarVoz } from "../voz";
  import { onDestroy } from "svelte";

  let { onvoltar }: { onvoltar: () => void } = $props();

  /** sílabas em inglês, a forte (índice) e o cognato em português com a sílaba forte dele */
  const PALAVRAS: { en: string[]; forte: number; pt?: string }[] = [
    { en: ["com", "fort", "a", "ble"], forte: 0, pt: "confortável (-TÁ-)" },
    { en: ["veg", "e", "ta", "ble"], forte: 0, pt: "vegetal (-TAL)" },
    { en: ["choc", "o", "late"], forte: 0, pt: "chocolate (-LA-)" },
    { en: ["in", "ter", "est", "ing"], forte: 0, pt: "interessante (-SAN-)" },
    { en: ["res", "tau", "rant"], forte: 0, pt: "restaurante (-RAN-)" },
    { en: ["de", "vel", "op"], forte: 1, pt: "desenvolver (-VER)" },
    { en: ["ho", "tel"], forte: 1, pt: "hotel (-TEL)" },
    { en: ["com", "pu", "ter"], forte: 1, pt: "computador (-DOR)" },
    { en: ["tel", "e", "vi", "sion"], forte: 0, pt: "televisão (-SÃO)" },
    { en: ["hos", "pi", "tal"], forte: 0, pt: "hospital (-TAL)" },
    { en: ["an", "i", "mal"], forte: 0, pt: "animal (-MAL)" },
    { en: ["cap", "i", "tal"], forte: 0, pt: "capital (-TAL)" },
    { en: ["im", "por", "tant"], forte: 1, pt: "importante (-TAN-)" },
    { en: ["pho", "tog", "ra", "phy"], forte: 1, pt: "fotografia (-FI-)" },
    { en: ["pho", "to", "graph"], forte: 0 },
    { en: ["e", "con", "o", "my"], forte: 1, pt: "economia (-MI-)" },
    { en: ["dif", "fer", "ent"], forte: 0, pt: "diferente (-REN-)" },
    { en: ["fam", "i", "ly"], forte: 0, pt: "família (-MÍ-)" },
    { en: ["ba", "na", "na"], forte: 1, pt: "banana (-NA-)" },
    { en: ["mu", "se", "um"], forte: 1, pt: "museu (-SEU)" },
    { en: ["prob", "lem"], forte: 0, pt: "problema (-BLE-)" },
    { en: ["cel", "e", "brate"], forte: 0, pt: "celebrar (-BRAR)" },
    { en: ["ma", "te", "ri", "al"], forte: 1, pt: "material (-AL)" },
    { en: ["nat", "u", "ral"], forte: 0, pt: "natural (-RAL)" },
    { en: ["o", "rig", "i", "nal"], forte: 1, pt: "original (-NAL)" },
    { en: ["e", "vent"], forte: 1, pt: "evento (-VEN-)" },
  ];
  const RODADA = 10;
  let fila = $state(embaralhar(PALAVRAS).slice(0, RODADA));
  let i = $state(0);
  let escolha = $state<number | null>(null);
  let acertos = $state(0);
  const atual = $derived(fila[i]);
  const palavra = (p: { en: string[] }) => p.en.join("");

  // sem voz em inglês, a pergunta seria sobre uma palavra que não se ouviu
  let voz = $state<boolean | null>(null);
  void temVozNaLingua().then((v) => (voz = v));
  onDestroy(parar);
  function ouvir() { if (atual) void ouvirFala(null, palavra(atual), 0.85); }
  $effect(() => { if (voz && atual && escolha === null) ouvir(); });
  // as que têm resposta: a pulada, sem som, fica fora da conta
  let respondidas = $state(0);
  async function escolher(n: number) {
    if (escolha !== null || !atual || semSom.motivo) return;
    escolha = n;
    const ok = n === atual.forte;
    respondidas++;
    if (ok) acertos++;
    await registrar({ tipo: "acento", item: palavra(atual), ok });
  }
  function proximo() { escolha = null; i++; }
  function outra() { fila = embaralhar(PALAVRAS).slice(0, RODADA); i = 0; acertos = 0; respondidas = 0; escolha = null; }
</script>

<Exercicio titulo="Acento dos cognatos" {onvoltar} pular={voz && atual && escolha === null ? proximo : undefined} progresso={atual && voz ? `${i + 1} de ${fila.length}` : ""}
  dica="Palavras parecidas com o português costumam levar o acento em outra sílaba. Ouça, escolha a sílaba forte e repita em voz alta, exagerando a forte e engolindo as fracas.">
  {#if voz === null}
    <p class="v-traducao" aria-busy="true">Procurando a voz em inglês…</p>
  {:else if !voz}
    <div>
      <h2 class="v-pergunta">Falta uma voz em inglês</h2>
      <p class="v-explica">Este exercício lê as palavras com a voz do aparelho, e ele não tem nenhuma em inglês. {ondeInstalarVoz()}</p>
    </div>
    <button class="v-contorno" onclick={onvoltar}>Voltar</button>
  {:else if atual}
    <Mesa retorno={escolha !== null ? { estado: escolha === atual.forte ? "certo" : "quase", titulo: escolha === atual.forte ? "Certo" : `Você marcou “${atual.en[escolha]}”`, anuncio: `A sílaba forte é ${atual.en[atual.forte]}.`, acao: proximo, rotulo: i + 1 >= fila.length ? "Ver o resultado" : "Próxima" } : null}>
      {#snippet frente()}
        <BotaoOuvir ontocar={ouvir} />
      {/snippet}
      {#snippet verso()}
        <p class="palavra" lang="en">{#each atual.en as s, n (n)}{#if n === atual.forte}<strong>{s}</strong>{:else}<span>{s}</span>{/if}{/each}</p>
        {#if atual.pt}<p class="v-traducao">Em português: {atual.pt}.</p>{/if}
        <p class="v-traducao">Agora diga duas vezes em voz alta, com a sílaba forte bem marcada.</p>
      {/snippet}
      {#snippet pe()}
        <p class="v-grava-rotulo">Qual sílaba é a forte?</p>
        <div class="silabas" role="group" aria-label="Sílabas de {palavra(atual)}" lang="en">
          {#each atual.en as s, n (n)}<button onclick={() => escolher(n)}>{s}</button>{/each}
        </div>
      {/snippet}
      {#snippet extra()}<button class="botao" onclick={ouvir}>Ouvir de novo</button>{/snippet}
    </Mesa>
  {:else}
    <Fim numero="{acertos} de {respondidas}" titulo="sílabas certas" certas={acertos} total={respondidas}>
      {#snippet acoes()}
        <button class="v-grande" onclick={outra}>Outra rodada</button>
        <button class="v-quieto" onclick={onvoltar}>Voltar</button>
      {/snippet}
    </Fim>
  {/if}
</Exercicio>

<style>
  /* a palavra inteira, partida nas sílabas: as peças se encostam como as letras */
  .silabas { display: flex; gap: 3px; }
  .silabas button { flex: 1 1 auto; min-width: 48px; min-height: 92px; padding: 0 6px; border: 0; border-radius: 6px; background: var(--superficie-2); color: var(--tinta); font: inherit; font-size: clamp(21px, 6.6vw, 27px); font-weight: 730; font-stretch: 107%; letter-spacing: -0.01em; cursor: pointer; }
  .silabas button:first-child { border-radius: 20px 6px 6px 20px; }
  .silabas button:last-child { border-radius: 6px 20px 20px 6px; }
  .palavra { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; font-size: clamp(34px, 11vw, 46px); line-height: 1.05; font-weight: 520; letter-spacing: -0.02em; }
  .palavra strong { font-size: 1.28em; font-weight: 800; font-stretch: 112%; }
</style>
