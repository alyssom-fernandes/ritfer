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

  const ICONE = { certo: "certo", erro: "erro", quase: "quase", info: "info" } as const;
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
    <span class="icone" in:surgir><Icone nome={ICONE[estado]} tamanho={26} /></span>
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
  .retorno {
    --cor: var(--info);
    --cor-texto: var(--info-texto);
    --fundo: var(--info-fundo);
    display: grid;
    gap: var(--e2);
    padding: var(--e3) var(--e4) var(--e4);
    border-radius: var(--r-controle);
    background: var(--fundo);
    box-shadow: inset 0 3px 0 var(--cor), 0 0 0 1px color-mix(in srgb, var(--cor) 35%, transparent);
    color: var(--tinta);
  }
  .certo { --cor: var(--certo); --cor-texto: var(--certo-texto); --fundo: var(--certo-fundo); }
  .erro { --cor: var(--erro); --cor-texto: var(--erro-texto); --fundo: var(--erro-fundo); }
  .quase { --cor: var(--quase); --cor-texto: var(--quase-texto); --fundo: var(--quase-fundo); }
  .cabeca { display: flex; align-items: center; gap: var(--e2); }
  .icone { color: var(--cor-texto); display: grid; }
  .titulo { margin: 0; font-weight: 720; font-size: var(--t1); color: var(--cor-texto); }
  .corpo { display: grid; gap: var(--e2); }
  .corpo :global(p) { margin: 0; }
  .rodape { display: flex; flex-wrap: wrap; gap: var(--e2); align-items: center; margin-top: var(--e1); }
  .extra { display: contents; }
  .acoes { order: -1; }
  /* no celular, o botão principal fica preso embaixo, no polegar, enquanto o retorno está na tela
     (preso ao bloco do retorno, não à página); os secundários ficam no fluxo, acima dele */
  @media (max-width: 44.9375em) {
    .rodape { display: contents; }
    .extra { display: flex; flex-wrap: wrap; gap: var(--e2); }
    .acoes { order: 0; position: sticky; bottom: env(safe-area-inset-bottom); z-index: 2; margin: 0 calc(-1 * var(--e4)) calc(-1 * var(--e4));
      padding: var(--e3) var(--e4); background: var(--fundo); border-radius: 0 0 var(--r-controle) var(--r-controle);
      box-shadow: 0 -10px 18px -14px rgb(0 0 0 / 0.35); }
    .acoes .principal { width: 100%; min-height: 48px; justify-content: center; }
  }
</style>
