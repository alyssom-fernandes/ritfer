<!-- Ritfer: o campo onde se escreve na língua estudada. Avisa o teclado do aparelho qual é a língua, não
     corrige nem põe maiúscula sozinho (a correção automática entregaria a resposta) e oferece as letras
     que o teclado brasileiro não tem. -->
<!-- Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later -->
<script lang="ts">
  import { LINGUAS, type IdLingua } from "./linguas";

  let { l, valor = $bindable(""), rotulo, aoEnviar, dica = "", desligado = false, linhas = 1, envio = "done", campo = $bindable() }: {
    l: IdLingua; valor?: string; rotulo: string; aoEnviar?: () => void; dica?: string; desligado?: boolean; linhas?: number;
    /** o que a tecla de enviar do celular mostra */
    envio?: "done" | "send" | "next" | "go"; campo?: HTMLInputElement | HTMLTextAreaElement;
  } = $props();
  const f = $derived(LINGUAS[l]);

  function tecla(e: KeyboardEvent) {
    // o Enter que confirma os kanji não chega aqui (lib/lingua/ime.ts); este teste vale para quem usa o campo solto
    if (e.key !== "Enter" || e.isComposing || e.keyCode === 229 || (linhas > 1 && !(e.ctrlKey || e.metaKey))) return;
    e.preventDefault();
    aoEnviar?.();
  }
  /** Põe a letra onde está o cursor, sem tirar o teclado do celular da tela. */
  function por(letra: string) {
    if (!campo) return;
    const i = campo.selectionStart ?? valor.length, j = campo.selectionEnd ?? i;
    // no começo de frase, a letra acompanha a maiúscula
    valor = valor.slice(0, i) + letra + valor.slice(j);
    campo.focus();
    const c = i + letra.length;
    queueMicrotask(() => requestAnimationFrame(() => campo?.setSelectionRange(c, c)));
  }
</script>

<div class="campo-lingua">
  {#if linhas > 1}
    <textarea bind:this={campo} bind:value={valor} rows={linhas} lang={f.tag} aria-label={rotulo} placeholder={dica} disabled={desligado} autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="enter" onkeydown={tecla}></textarea>
  {:else}
    <input bind:this={campo} bind:value={valor} type="text" lang={f.tag} aria-label={rotulo} placeholder={dica} disabled={desligado} autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint={envio} onkeydown={tecla} />
  {/if}
  {#if f.teclas.length && !desligado}
    <div class="letras" role="group" aria-label="Letras do {f.nome}">
      {#each f.teclas as t (t)}<button type="button" tabindex="-1" lang={f.tag} aria-label="Pôr {t}" onpointerdown={(e) => e.preventDefault()} onclick={() => por(t)}>{t}</button>{/each}
    </div>
  {/if}
</div>

<style>
  .campo-lingua { display: grid; gap: 10px; }
  input, textarea { width: 100%; box-sizing: border-box; }
  .letras { display: flex; flex-wrap: wrap; gap: 6px; }
  .letras button { min-width: 44px; min-height: 44px; padding: 0 10px; border: 0; border-radius: var(--raio-2, 8px); background: var(--fundo-2, rgb(128 128 128 / 0.16)); color: inherit; font: inherit; font-size: 1.1rem; font-weight: 600; cursor: pointer; touch-action: manipulation; }
</style>
