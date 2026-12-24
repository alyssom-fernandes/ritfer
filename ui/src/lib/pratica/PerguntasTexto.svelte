<!--
  As perguntas sobre um texto, uma por vez: lacuna, ordem das frases e "qual frase está no
  texto". Ao terminar, devolve quantas acertou.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import Mesa from "./Mesa.svelte";
  import { levarAVista } from "./vista";
  import { embaralhar } from "./conteudo";
  import type { Pergunta } from "./leitura";

  let { perguntas, onfim }: { perguntas: Pergunta[]; onfim: (acertos: number, total: number) => void } = $props();
  let i = $state(0);
  let acertos = $state(0);
  let resposta = $state<string | null>(null);
  let ordem = $state<number[]>([]);
  let pilha = $state<number[]>([]);
  const atual = $derived(perguntas[i]);
  let caixa = $state<HTMLElement>();
  // cada pergunta chega inteira à vista, com o foco: ela nascia embaixo do texto
  $effect(() => { void i; void perguntas; void levarAVista(() => caixa); });
  $effect(() => {
    const p = perguntas[i];
    if (p?.tipo === "ordem") {
      // nunca já na ordem certa: tocar de cima para baixo acertava sem ler. O sorteio é feito fora de `pilha`:
      // lido aqui dentro, tocar numa frase refazia o sorteio e apagava o que a pessoa já tinha posto
      let nova: number[];
      do { nova = embaralhar(p.frases.map((_, k) => k)); } while (nova.every((k, n) => k === n));
      pilha = nova; ordem = [];
    }
  });

  function responder(o: string) {
    if (resposta !== null || !atual || atual.tipo === "ordem") return;
    resposta = o;
    if (o === atual.certa) acertos++;
  }
  function tirar(k: number) {
    if (resposta !== null) return;
    ordem = ordem.filter((x) => x !== k); pilha = [...pilha, k];
  }
  function pegar(k: number) {
    if (resposta !== null || !atual || atual.tipo !== "ordem") return;
    ordem = [...ordem, k]; pilha = pilha.filter((x) => x !== k);
    if (!pilha.length) { const ok = ordem.every((x, n) => x === n); resposta = ok ? "ok" : "erro"; if (ok) acertos++; }
  }
  function proximo() {
    resposta = null;
    if (i + 1 >= perguntas.length) onfim(acertos, perguntas.length);
    else i++;
  }
</script>

{#if atual}
  {@const acertou = resposta === "ok" || (atual.tipo !== "ordem" && resposta === atual.certa)}
  <section class="perguntas" bind:this={caixa} aria-label="Pergunta {i + 1} de {perguntas.length}">
    <Mesa retorno={resposta !== null ? { estado: acertou ? "certo" : "quase", titulo: acertou ? "Certo" : "No texto está assim", acao: proximo, rotulo: i + 1 >= perguntas.length ? "Ver o resultado" : "Próxima pergunta" } : null}>
      {#snippet frente()}
        <p class="v-rot">Pergunta {i + 1} de {perguntas.length}</p>
        {#if atual.tipo === "lida"}
          <p class="v-frase" lang={atual.naLingua ? lingua.id : undefined}>{atual.q}</p>
        {:else if atual.tipo === "lacuna"}
          <p class="v-frase" lang={lingua.id}><NaLingua t={atual.antes} /><span class="lacuna"></span>{atual.depois}</p>
        {:else if atual.tipo === "esta"}
          <p class="v-frase">Qual destas frases está no texto?</p>
        {:else}
          {#if ordem.length}<ol class="montadas" lang={lingua.id}>{#each ordem as k (k)}<li><button onclick={() => tirar(k)} title="Tirar esta frase">{atual.frases[k]}</button></li>{/each}</ol>
          {:else}<p class="v-frase">Ponha as frases na ordem do texto</p>{/if}
        {/if}
      {/snippet}
      {#snippet verso()}
        {#if atual.tipo === "lida"}<p class="v-frase" lang={atual.naLingua ? lingua.id : undefined}>{atual.certa}</p>
          {#if atual.prova}<p class="v-traducao">No texto: <span lang={lingua.id}><NaLingua t={atual.prova} /></span></p>{/if}
        {:else if atual.tipo === "lacuna"}<p class="v-frase" lang={lingua.id}><NaLingua t={atual.antes} /><b>{atual.certa}</b>{atual.depois}</p>
        {:else if atual.tipo === "esta"}<p class="v-frase" lang={lingua.id}><NaLingua t={atual.certa} /></p>
        {:else}<ol class="montadas" lang={lingua.id}>{#each atual.frases as f (f)}<li>{f}</li>{/each}</ol>{/if}
        {#if !acertou && atual.tipo !== "ordem"}<p class="v-traducao">Você marcou: <span lang={atual.tipo === "lida" && !atual.naLingua ? undefined : lingua.id}>{resposta}</span></p>{/if}
      {/snippet}
      {#snippet pe()}
        {#if atual.tipo === "lida"}
          <div class="v-ops">{#each atual.opcoes as o (o)}<button lang={atual.naLingua ? lingua.id : undefined} onclick={() => responder(o)}>{o}</button>{/each}</div>
        {:else if atual.tipo === "lacuna"}
          <div class="v-ops curtas" class:tres={atual.opcoes.length === 3}>{#each atual.opcoes as o (o)}<button lang={lingua.id} onclick={() => responder(o)}>{o}</button>{/each}</div>
        {:else if atual.tipo === "esta"}
          <div class="v-ops">{#each atual.opcoes as o (o)}<button lang={lingua.id} onclick={() => responder(o)}>{o}</button>{/each}</div>
        {:else}
          <div class="v-ops">{#each pilha as k (k)}<button lang={lingua.id} onclick={() => pegar(k)}>{atual.frases[k]}</button>{/each}</div>
        {/if}
      {/snippet}
    </Mesa>
  </section>
{/if}

<style>
  .perguntas { margin: 8px 0 0; }
  .perguntas :global(.cartao) { min-height: max(260px, calc(var(--alto, 100dvh) - 480px - var(--aviso, 0px))); }
  .lacuna { display: inline-block; min-width: 3em; min-height: 1.1em; border-bottom: 3px solid var(--dobra); vertical-align: bottom; }
  .v-frase b { font-weight: 800; text-decoration: underline; text-decoration-color: var(--grifo); text-decoration-thickness: 3px; text-underline-offset: 6px; }
  .montadas { margin: 0; padding: 0 0 0 1.4em; font-size: 1.125rem; line-height: 1.4; font-weight: 580; }
  .montadas li { padding: 7px 0 7px 4px; }
  .montadas button { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .montadas li::marker { color: var(--grafite); }
</style>
