<!--
  Ritfer: a porta da área de línguas. Mostra o conteúdo quando o pacote da língua está no aparelho. Quem já
  estudava inglês antes dos pacotes não escolhe nada: o conteúdo que o app já trazia vem sozinho, com o andamento
  à vista. Quem já abriu a língua (ela é uma matéria) vê o que vem e o tamanho, e baixa com um toque. Quem chega
  sem língua nenhuma escolhe uma.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import Linguas from "./Linguas.svelte";
  import { lingua } from "./atual.svelte";
  import { LINGUAS, type IdLingua } from "./linguas";
  import { baixar, disponiveis, instalado, temVersaoNova } from "./pacotes";
  import { jaEstudava, tinhaAudio } from "./migracao";

  let { children, escolhendo = $bindable(false) }: { children: Snippet; /** a pessoa ainda não tem língua: a tela esconde as abas */ escolhendo?: boolean } = $props();
  let pronta = $state<IdLingua | null>(null);
  let vindo = $state<{ feitos: number; total: number } | null>(null);
  let erro = $state("");
  let escolher = $state(false);
  /** o que o pacote desta língua traz; nulo = ainda não se sabe (sem internet, por exemplo) */
  let pacote = $state<Awaited<ReturnType<typeof disponiveis>>[number] | null>(null);
  const tamanho = $derived(pacote?.lingua === lingua.id ? pacote.bytes.base + pacote.bytes.frases : 0);
  const conta = (n = 0) => n.toLocaleString("pt-BR");
  /** o primeiro cumprimento, que é também a primeira lição */
  const PRAZER: Record<IdLingua, string> = { en: "Nice to meet you!", es: "¡Mucho gusto!", fr: "Enchanté !", de: "Freut mich!", ja: "はじめまして" };
  const mb = (b: number) => (b / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

  /** A porta fica até a tela de trás ter o que mostrar: sem isto, no celular, eram uns dez quadros de tela vazia. */
  let saindo = $state(false);
  let porta = $state<HTMLElement>();
  async function esperarATela() {
    const ate = performance.now() + 3000;
    const montada = () => { const e = porta?.nextElementSibling; return !!e && !!e.textContent?.trim() && !e.matches("[aria-busy=true]") && !e.querySelector("[aria-busy=true]"); };
    do await new Promise((ok) => setTimeout(ok, 16)); while (!montada() && performance.now() < ate);
    saindo = false;
  }

  async function trazer(l: IdLingua) {
    erro = "";
    vindo = { feitos: 0, total: 0 };
    try {
      const audio = await tinhaAudio(l);
      await baixar(l, ["base"], (feitos, total) => (vindo = { feitos, total }));
      saindo = escolher;
      pronta = l;
      lingua.trocar(l);
      if (saindo) void esperarATela();
      // as frases e, para quem tinha baixado, o áudio vêm depois, sem segurar a tela
      void baixar(l, audio ? ["base", "frases", "audio"] : ["base", "frases"]).catch(() => {});
    } catch (e) { erro = e instanceof Error ? e.message : String(e); }
    vindo = null;
  }
  async function ver(l: IdLingua) {
    const tem = await instalado(l).catch(() => null);
    if (l !== lingua.id) return;
    if (tem) { pronta = l; escolher = false; return; }
    const antiga = await jaEstudava(l);
    if (l !== lingua.id) return;
    if (antiga) { void trazer(l); return; }
    escolher = true;
    const d = (await disponiveis()).find((x) => x.lingua === l);
    if (l === lingua.id) pacote = d ?? null;
  }
  $effect(() => { void ver(lingua.id); });
  $effect(() => { escolhendo = escolher && !lingua.escolhida; });
  // o pacote com correções chega sozinho, sem segurar nada: só vem o arquivo que mudou
  onMount(() => {
    const t = setTimeout(() => void (async () => { const l = lingua.id; if (pronta === l && (await temVersaoNova(l))) await baixar(l, []); })().catch(() => {}), 8000);
    return () => clearTimeout(t);
  });
</script>

{#if pronta === lingua.id}
  {#if saindo}{@render oQueVem()}{/if}
  {#key lingua.id}{@render children()}{/key}
{:else if escolher && lingua.escolhida}
  {@render oQueVem()}
{:else if vindo || erro}
  <section class="porta" aria-busy={!!vindo}>
    <h2>{erro ? `O ${lingua.nome} não chegou` : `Baixando o ${lingua.nome}`}</h2>
    {#if erro}
      <p role="alert">{erro}</p>
      <button class="v-grande" onclick={() => trazer(lingua.id)}>Tentar de novo</button>
    {:else}
      <p>Textos, exercícios e dicionário ficam no aparelho e abrem sem internet. O seu progresso continua como estava.</p>
      <progress max={vindo?.total || 1} value={vindo?.feitos ?? 0} aria-label="Baixando"></progress>
      <p class="v-apoio" role="status">{vindo?.total ? `${mb(vindo.feitos)} de ${mb(vindo.total)} MB` : "Começando…"}</p>
    {/if}
  </section>
{:else if escolher}
  <section class="porta">
    <h2>Que língua você quer estudar?</h2>
    <p>Cada uma vem com textos, exercícios e dicionário, que ficam no aparelho e abrem sem internet. Dá para ter mais de uma.</p>
    <Linguas onescolher={(l) => { escolher = false; pronta = l; }} />
  </section>
{/if}

<!-- a língua já é uma matéria, mas o pacote não está aqui: o que vem, e um toque. O botão vira o andamento no mesmo lugar -->
{#snippet oQueVem()}
  <section class="porta vem" class:saindo aria-busy={!!vindo || saindo} bind:this={porta}>
    <div class="v-destaque" aria-hidden="true"><strong lang={LINGUAS[lingua.id].tag}>{PRAZER[lingua.id]}</strong><span>Muito prazer!</span></div>
    <div class="traz">
      <h2>Do primeiro cumprimento ao B2</h2>
      {#if pacote}
        <ul class="v-linhas">
          <li><strong>{conta(pacote.contagens.capacidades)} etapas</strong><span>com lições de uns 5 minutos</span></li>
          <li><strong>{conta(pacote.contagens.textos)} textos</strong><span>com o sentido ao tocar na palavra</span></li>
          <li><strong>{conta(pacote.contagens.palavras)} palavras</strong><span>no dicionário</span></li>
        </ul>
      {/if}
      {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
      {#if vindo || saindo}
        <div class="andamento"><progress max={vindo?.total || 1} value={saindo ? vindo?.total || 1 : (vindo?.feitos ?? 0)} aria-label="Baixando o {lingua.nome}"></progress></div>
        <p class="v-apoio" role="status">{saindo ? "Pronto" : vindo?.total ? `${mb(vindo.feitos)} de ${mb(vindo.total)} MB` : "Começando…"}</p>
      {:else}
        <button class="v-grande" onclick={() => trazer(lingua.id)}>{erro ? "Tentar de novo" : `Baixar${tamanho ? `, ${mb(tamanho)} MB` : ""}`}</button>
        <p class="v-apoio">Fica no aparelho e abre sem internet.</p>
      {/if}
    </div>
  </section>
{/snippet}

<style>
  .porta { max-width: var(--coluna); margin: 0 auto; padding: 26px 22px 40px; }
  .porta h2 { margin: 0 0 8px; font-size: 1.375rem; font-weight: 720; letter-spacing: -0.01em; line-height: 1.2; }
  .porta p { margin: 0 0 18px; line-height: 1.5; color: var(--grafite); }
  /* a Trilha já está sendo montada atrás; ela aparece quando tem o que mostrar */
  .vem.saindo ~ :global(*) { display: none; }
  .vem { display: grid; gap: 28px; }
  .vem .v-destaque { justify-content: center; gap: 8px; min-height: 200px; }
  .vem .v-destaque strong { font-size: min(2.5rem, 11.5vw); font-weight: 740; font-stretch: 112%; letter-spacing: -0.025em; line-height: 1.08; }
  .vem .v-destaque strong:lang(ja) { font-size: min(2.25rem, 9vw); letter-spacing: 0; }
  .vem .v-destaque span { font-size: 1.125rem; opacity: 0.86; }
  .vem h2 { font-size: min(1.625rem, 8.1vw); text-wrap: balance; }
  .vem li { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 8px; padding: 13px 0; }
  .vem li strong { font-weight: 680; }
  .vem li span { color: var(--grafite); }
  .vem .v-linhas { margin: 0 0 24px; }
  .vem .v-grande { width: 100%; }
  .vem .v-apoio { margin: 12px 0 0; }
  /* a mesma altura do botão: ao tocar, nada em volta sai do lugar */
  .andamento { min-height: 56px; display: grid; align-items: center; }
  .andamento progress { margin: 0; }
  @media (min-width: 60em) {
    .vem { max-width: none; margin: 0; padding: 40px var(--margem); grid-template-columns: minmax(0, 1.15fr) minmax(300px, 26rem); gap: clamp(40px, 5vw, 88px); align-items: center; justify-content: start; }
    .vem .v-destaque { min-height: clamp(280px, 46dvh, 460px); padding-left: clamp(32px, 4vw, 64px); }
    .vem .v-destaque strong { font-size: clamp(3rem, 4.6vw, 5rem); }
    .vem .v-destaque strong:lang(ja) { font-size: clamp(2.75rem, 4vw, 4.5rem); }
    .vem .v-destaque span { font-size: 1.375rem; }
  }
  progress { width: 100%; height: 6px; margin: 4px 0 10px; appearance: none; border: 0; border-radius: 3px; overflow: hidden; background: var(--superficie-2); }
  progress::-webkit-progress-bar { background: var(--superficie-2); }
  progress::-webkit-progress-value { background: var(--marca); }
  progress::-moz-progress-bar { background: var(--marca); }
</style>
