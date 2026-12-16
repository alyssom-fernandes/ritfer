<!--
  Acento dos cognatos: palavras parecidas com o português que levam o acento em outra sílaba
  (comfortable: COM-, não "-TÁ-vel"). A pessoa ouve a palavra (voz do sistema), escolhe a sílaba
  forte e depois repete em voz alta. Lista própria, com a sílaba tônica dos dicionários.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Exercicio from "./Exercicio.svelte";
  import Retorno from "./Retorno.svelte";
  import { embaralhar } from "./conteudo";
  import { registrar } from "./armazem";
  import { falar, temVoz } from "../voz";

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

  function ouvir() { if (atual) void falar([{ texto: palavra(atual), lang: "en-US" }], 0.85); }
  $effect(() => { if (atual && escolha === null) ouvir(); });
  async function escolher(n: number) {
    if (escolha !== null || !atual) return;
    escolha = n;
    const ok = n === atual.forte;
    if (ok) acertos++;
    await registrar({ tipo: "acento", item: palavra(atual), ok });
  }
  function proximo() { escolha = null; i++; }
  function outra() { fila = embaralhar(PALAVRAS).slice(0, RODADA); i = 0; acertos = 0; escolha = null; }
</script>

<Exercicio titulo="Acento dos cognatos" {onvoltar} progresso={atual ? `${i + 1} de ${fila.length}` : ""}
  dica="Palavras parecidas com o português costumam levar o acento em outra sílaba. Ouça, escolha a sílaba forte e repita em voz alta, exagerando a forte e engolindo as fracas.">
  {#if !temVoz()}
    <section class="bloco"><p>Este exercício usa a voz do sistema, que não está disponível neste navegador.</p></section>
  {:else if atual}
    <section class="bloco cartao-ex">
      <p class="tipo">Qual sílaba é a forte?</p>
      <div class="silabas" role="group" aria-label="Sílabas de {palavra(atual)}">
        {#each atual.en as s, n (n)}
          <button class="botao silaba" class:certa={escolha !== null && n === atual.forte} class:errada={escolha === n && n !== atual.forte}
            disabled={escolha !== null} onclick={() => escolher(n)} lang="en">{s}</button>
        {/each}
      </div>
      <button class="botao pequeno" onclick={ouvir}>Ouvir de novo</button>
      {#if escolha !== null}
        <Retorno estado={escolha === atual.forte ? "certo" : "erro"} titulo={escolha === atual.forte ? "Certo" : "A forte é outra"} acao={proximo} rotuloAcao="Próxima"
          anuncio={`A sílaba forte é ${atual.en[atual.forte]}.`}>
          <p class="modelo" lang="en">{#each atual.en as s, n (n)}{#if n}<span class="ponto">·</span>{/if}{#if n === atual.forte}<strong>{s.toUpperCase()}</strong>{:else}{s}{/if}{/each}</p>
          {#if atual.pt}<p>Em português: {atual.pt}.</p>{/if}
          <p>Agora diga em voz alta duas vezes, com a sílaba forte bem marcada.</p>
        </Retorno>
      {/if}
    </section>
  {:else}
    <section class="bloco fim">
      <h2>{acertos} de {fila.length} certas</h2>
      <div class="acoes"><button class="botao principal" onclick={outra}>Outra rodada</button><button class="botao" onclick={onvoltar}>Voltar</button></div>
    </section>
  {/if}
</Exercicio>

<style>
  .cartao-ex { gap: var(--e3); }
  .tipo { color: var(--grafite); font-weight: 600; margin: 0; }
  .silabas { display: flex; flex-wrap: wrap; gap: var(--e2); }
  .silaba { font-size: var(--t2); min-width: 64px; }
  .silaba:disabled { opacity: 1; cursor: default; }
  .modelo { font-size: var(--t2); margin: 0; }
  .ponto { color: var(--grafite); padding: 0 2px; }
  .fim .acoes { display: flex; gap: var(--e2); flex-wrap: wrap; }
</style>
