<!--
  "O que a máquina entendeu": depois de cada gravação, o texto que o Whisper (Groq) ouviu, ao
  lado da frase esperada, com as palavras que ele não reconheceu marcadas. Sem nota nem
  contagem. Só aparece com a chave da Groq; a primeira vez pergunta antes de o áudio sair do
  aparelho. Lógica e envio em entendeu.ts.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import { untrack } from "svelte";
  import { comparar, normalizar, type Op } from "./comparar";
  import { aceitarAviso, avisoAceito, temTranscricao, transcrever } from "./entendeu";

  let { audio, esperado = "", onusar }: {
    /** a gravação mais recente; cada gravação nova dispara um envio (depois do aviso aceito) */
    audio: Blob | null;
    /** a frase que a pessoa tentou dizer; sem ela (fala livre), mostra só o texto */
    esperado?: string;
    /** levar o texto para outro lugar (por exemplo, "Escrever o que eu disse") */
    onusar?: (texto: string) => void;
  } = $props();

  const ligado = temTranscricao();
  let estado = $state<"nada" | "aviso" | "enviando" | "pronto" | "erro">("nada");
  let texto = $state("");
  /** a frase como foi escrita, palavra a palavra, com o que a máquina não reconheceu */
  let pedacos = $state<{ t: string; perdida: boolean; ouviu: string }[] | null>(null);
  let erro = $state("");
  // gravações seguidas: só a resposta da última vale
  let vez = 0;

  $effect(() => {
    const a = audio;
    untrack(() => {
      vez++;
      texto = ""; pedacos = null; erro = "";
      if (!ligado || !a) { estado = "nada"; return; }
      if (avisoAceito()) void enviar(a); else estado = "aviso";
    });
  });

  async function enviar(a: Blob) {
    const minha = ++vez;
    estado = "enviando";
    try {
      const t = await transcrever(a);
      const r = esperado ? await comparar(esperado, t) : null;
      if (minha !== vez) return;
      texto = t; pedacos = r ? naFrase(esperado, r.ops) : null; estado = "pronto";
    } catch (e) {
      if (minha !== vez) return;
      erro = (e as Error).message; estado = "erro";
    }
  }
  function aceitar() { aceitarAviso(); if (audio) void enviar(audio); }
  // para a fala ("grafia" no ditado), soar igual é ter sido entendido
  const entendida = (op: Op) => op.tipo === "ok" || (op.tipo === "troca" && op.causa === "grafia");
  /** As operações vêm da frase normalizada (minúsculas, "you're" = "you are"); aqui elas voltam
   *  para as palavras como foram escritas. Se a conta não fechar, mostra a forma normalizada. */
  function naFrase(frase: string, lista: Op[]) {
    const esperadas = lista.filter((op) => op.tipo !== "sobra");
    const out: { t: string; perdida: boolean; ouviu: string }[] = [];
    let k = 0;
    for (const p of frase.split(/\s+/).filter(Boolean)) {
      const minhas = esperadas.slice(k, k + normalizar(p).length);
      k += normalizar(p).length;
      const perdidas = minhas.filter((op) => !entendida(op));
      out.push({ t: p, perdida: perdidas.length > 0, ouviu: perdidas.map((op) => (op.tipo === "troca" ? op.digitado : "")).filter(Boolean).join(" ") });
    }
    if (k === esperadas.length) return out;
    return esperadas.map((op) => ({ t: op.esperado, perdida: !entendida(op), ouviu: op.tipo === "troca" ? op.digitado : "" }));
  }
</script>

{#if estado !== "nada"}
  <div class="v-ia" aria-live="polite">
    {#if estado === "aviso"}
      <p class="titulo">Ver o que a máquina entendeu?</p>
      <p class="v-credito">A gravação sai deste aparelho e vai para a Groq, que devolve o texto. Vai só o áudio, com a sua chave. Dá para desligar em Ajustes, Privacidade.</p>
      <div class="v-par">
        <button class="botao" onclick={aceitar}>Enviar</button>
        <button class="botao" onclick={() => (estado = "nada")}>Agora não</button>
      </div>
    {:else if estado === "enviando"}
      <p class="v-credito" aria-busy="true">Ouvindo a gravação…</p>
    {:else if estado === "erro"}
      <p class="v-credito" role="alert">{erro}</p>
      {#if audio}<button class="botao pequeno" onclick={() => audio && enviar(audio)}>Tentar de novo</button>{/if}
    {:else}
      {#if esperado}
        <p class="v-rot">A frase</p>
        <p class="dita" lang={lingua.id}>
          {#if pedacos}
            <!-- o que a máquina ouviu a mais aparece na linha de baixo, no texto dela -->
            {#each pedacos as p, k (k)}
              {#if p.perdida}<span class="perdida" title={p.ouviu ? `A máquina ouviu “${p.ouviu}”` : "A máquina não ouviu esta palavra"}>{p.t}</span>{:else}{p.t}{/if}{" "}
            {/each}
          {:else}{esperado}{/if}
        </p>
      {/if}
      <p class="v-rot">A máquina entendeu</p>
      <p class="dita" lang={lingua.id}><NaLingua t={texto} /></p>
      {#if pedacos?.some((p) => p.perdida)}
        <p class="v-credito"><span class="perdida">Onda</span>: a máquina não reconheceu. Não é nota: ouça a sua gravação nesse ponto.</p>
      {/if}
      {#if onusar}<button class="botao pequeno" onclick={() => onusar(texto)}>Usar em “Escrever o que eu disse”</button>{/if}
    {/if}
  </div>
{/if}

<style>
  .titulo { font-weight: 680; }
  .v-ia .v-credito { font-size: 0.90625rem; }
  .v-ia .dita { font-size: 1.1875rem; line-height: 1.5; font-weight: 600; }
  .perdida { text-decoration: underline wavy; text-decoration-color: var(--quase); text-decoration-thickness: 2px; text-underline-offset: 5px; }
  .v-ia > .botao { justify-self: start; }
</style>
