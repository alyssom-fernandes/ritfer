<!--
  "O que a máquina entendeu": depois de cada gravação, o texto que o Whisper (Groq) ouviu, ao
  lado da frase esperada, com as palavras que ele não reconheceu marcadas. Sem nota nem
  contagem. Só aparece com a chave da Groq; a primeira vez pergunta antes de o áudio sair do
  aparelho. Lógica e envio em entendeu.ts.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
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
  <div class="entendeu" aria-live="polite">
    {#if estado === "aviso"}
      <p class="titulo">Ver o que a máquina entendeu?</p>
      <p class="nota">A gravação sai deste aparelho e vai para a Groq, que devolve o texto. Vai só o áudio, com a sua chave. Dá para desligar em Ajustes, Privacidade.</p>
      <div class="acoes">
        <button class="botao" onclick={aceitar}>Enviar</button>
        <button class="botao" onclick={() => (estado = "nada")}>Agora não</button>
      </div>
    {:else if estado === "enviando"}
      <p class="nota" aria-busy="true">Ouvindo a gravação…</p>
    {:else if estado === "erro"}
      <p class="nota" role="alert">{erro}</p>
      {#if audio}<button class="botao pequeno" onclick={() => audio && enviar(audio)}>Tentar de novo</button>{/if}
    {:else}
      <dl class="linhas">
        {#if esperado}
          <dt>A frase</dt>
          <dd lang="en">
            {#if pedacos}
              <!-- o que a máquina ouviu a mais aparece na linha de baixo, no texto dela -->
              {#each pedacos as p, k (k)}
                {#if p.perdida}<span class="perdida" title={p.ouviu ? `A máquina ouviu “${p.ouviu}”` : "A máquina não ouviu esta palavra"}>{p.t}</span>{:else}{p.t}{/if}{" "}
              {/each}
            {:else}{esperado}{/if}
          </dd>
        {/if}
        <dt>A máquina entendeu</dt>
        <dd class="ouvido" lang="en">{texto}</dd>
      </dl>
      {#if pedacos?.some((p) => p.perdida)}
        <p class="legenda"><span class="l-perdida">sublinhado</span>: a máquina não reconheceu. Não é nota: ouça a sua gravação nesse ponto.</p>
      {/if}
      {#if onusar}<button class="botao pequeno" onclick={() => onusar(texto)}>Usar este texto em "Escrever o que eu disse"</button>{/if}
    {/if}
  </div>
{/if}

<style>
  .entendeu { display: grid; gap: var(--e2); border-left: 3px solid var(--marca); padding: var(--e2) var(--e3); background: var(--papel); border-radius: 0 var(--r-controle) var(--r-controle) 0; }
  .titulo { margin: 0; font-weight: 650; }
  .nota { color: var(--grafite); font-size: var(--t-1); margin: 0; }
  .acoes { display: flex; flex-wrap: wrap; gap: var(--e2); }
  .linhas { display: grid; grid-template-columns: max-content 1fr; gap: var(--e1) var(--e3); margin: 0; align-items: baseline; }
  .linhas dt { color: var(--grafite); font-size: var(--t-1); }
  .linhas dd { margin: 0; font-size: var(--t1); line-height: 1.6; }
  .ouvido { color: var(--tinta); }
  .perdida { color: var(--nota-1-texto); font-weight: 700; text-decoration: underline wavy; }
  .legenda { color: var(--grafite); font-size: var(--t-1); margin: 0; }
  .l-perdida { text-decoration: underline wavy var(--erro-texto); }
  .botao.pequeno { padding: 6px 10px; font-size: var(--t-1); justify-self: start; }
  @media (max-width: 32.5em) { .linhas { grid-template-columns: 1fr; } .linhas dd { margin-bottom: var(--e1); } }
</style>
