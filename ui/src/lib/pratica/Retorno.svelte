<!--
  O retorno de uma tentativa, comum a todos os exercícios: estado (certo, erro, quase, info)
  com ícone, rótulo escrito e cor (nunca só a cor), a explicação, e a próxima ação, que
  recebe o foco. Entra subindo 12 px em 200 ms (corte com o movimento reduzido) e fica até a
  pessoa continuar. No celular, a linha de botões fica presa embaixo, no polegar.
  O leitor de tela ouve o título e o anúncio pela região viva única da casca (lib/anuncio).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick, type Snippet } from "svelte";
  import Icone from "../Icone.svelte";
  import Sinal from "./Sinal.svelte";
  import { fly, surgir } from "../movimento.svelte";
  import { somRetorno } from "../sons";
  import { anunciar } from "../anuncio.svelte";

  let { estado, titulo, anuncio = "", children, acao, rotuloAcao = "Continuar", atalho = "Enter", extra, som = true }: {
    estado: "certo" | "erro" | "quase" | "info";
    titulo: string;
    /** o que o leitor de tela ouve depois do título, em frase limpa (ex.: "A resposta certa é: …") */
    anuncio?: string;
    children?: Snippet;
    /** a próxima ação; sem ela, o retorno é só informativo */
    acao?: () => void;
    rotuloAcao?: string;
    atalho?: string;
    /** botões secundários (ouvir as duas, repetir em voz alta, explicar com IA...) */
    extra?: Snippet;
    som?: boolean;
  } = $props();

  let botao = $state<HTMLButtonElement>();
  onMount(async () => {
    if (som) somRetorno(estado === "info" ? "quase" : estado);
    anunciar([titulo, anuncio].filter(Boolean).join(". "));
    await tick();
    botao?.focus({ preventScroll: true });
  });
</script>

<section class="retorno {estado}" aria-label={titulo} in:fly={{ y: 12, duration: 200 }}>
  <div class="cabeca">
    <span class="icone" in:surgir>{#if estado === "info"}<Icone nome="info" tamanho={26} />{:else}<Sinal certo={estado === "certo"} />{/if}</span>
    <p class="titulo">{titulo}</p>
  </div>
  {#if children}<div class="corpo">{@render children()}</div>{/if}
  {#if acao || extra}
    <div class="rodape">
      {#if extra}<div class="extra">{@render extra()}</div>{/if}
      {#if acao}<div class="acoes"><button class="botao principal" bind:this={botao} onclick={acao}>{rotuloAcao}{#if atalho} <kbd>{atalho}</kbd>{/if}</button></div>{/if}
    </div>
  {/if}
</section>

<style>
  /* sem caixa e sem vermelho: errar aqui é parte do treino. O estado vem do ícone e das palavras */
  .retorno { --cor-texto: var(--info-texto); display: grid; gap: 14px; color: var(--tinta); }
  .certo { --cor-texto: var(--certo-texto); }
  .erro, .quase { --cor-texto: var(--quase-texto); }
  .cabeca { display: flex; align-items: center; gap: 10px; }
  .icone { color: var(--cor-texto); display: grid; }
  .titulo { margin: 0; font-size: 1.375rem; line-height: 1.15; font-weight: 740; font-stretch: 108%; letter-spacing: -0.012em; text-wrap: balance; }
  .corpo { display: grid; gap: 10px; }
  .corpo :global(p) { margin: 0; }
  .rodape { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-top: 6px; }
  .extra { display: contents; }
  .acoes { order: -1; }
  /* no celular, a próxima ação fica presa embaixo, no polegar; as secundárias ficam no fluxo */
  @media (max-width: 44.9375em) {
    .rodape { display: contents; }
    .extra { display: flex; flex-wrap: wrap; gap: 8px; }
    .retorno .acoes { order: 0; position: sticky; bottom: 0; z-index: 2; margin: 0 calc(-1 * var(--beira)); padding: 12px var(--beira) calc(12px + env(safe-area-inset-bottom)); background: var(--papel); }
    .acoes .principal { width: 100%; }
    .acoes kbd { display: none; }
  }
</style>
