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
  import type { IdLingua } from "./linguas";
  import { baixar, disponiveis, instalado, temVersaoNova } from "./pacotes";
  import { jaEstudava, tinhaAudio } from "./migracao";

  let { children, escolhendo = $bindable(false) }: { children: Snippet; /** a pessoa ainda não tem língua: a tela esconde as abas */ escolhendo?: boolean } = $props();
  let pronta = $state<IdLingua | null>(null);
  let vindo = $state<{ feitos: number; total: number } | null>(null);
  let erro = $state("");
  let escolher = $state(false);
  /** o tamanho do pacote desta língua, em bytes; 0 = não deu para saber */
  let tamanho = $state(0);
  const mb = (b: number) => (b / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

  async function trazer(l: IdLingua) {
    erro = "";
    vindo = { feitos: 0, total: 0 };
    try {
      const audio = await tinhaAudio(l);
      await baixar(l, ["base"], (feitos, total) => (vindo = { feitos, total }));
      pronta = l;
      lingua.trocar(l);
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
    if (l === lingua.id) tamanho = d ? d.bytes.base + d.bytes.frases : 0;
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
  {#key lingua.id}{@render children()}{/key}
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
{:else if escolher && lingua.escolhida}
  <section class="porta">
    <h2>Textos, exercícios e dicionário de {lingua.nome}</h2>
    <p>Ficam no aparelho e abrem sem internet.</p>
    <button class="v-grande" onclick={() => trazer(lingua.id)}>Baixar{tamanho ? `, ${mb(tamanho)} MB` : ""}</button>
  </section>
{:else if escolher}
  <section class="porta">
    <h2>Que língua você quer estudar?</h2>
    <p>Cada uma vem com textos, exercícios e dicionário, que ficam no aparelho e abrem sem internet. Dá para ter mais de uma.</p>
    <Linguas onescolher={(l) => { escolher = false; pronta = l; }} />
  </section>
{/if}

<style>
  .porta { max-width: var(--coluna); margin: 0 auto; padding: 26px 22px 40px; }
  .porta h2 { margin: 0 0 8px; font-size: 1.375rem; font-weight: 720; letter-spacing: -0.01em; line-height: 1.2; }
  .porta p { margin: 0 0 18px; line-height: 1.5; color: var(--grafite); }
  progress { width: 100%; height: 6px; margin: 4px 0 10px; appearance: none; border: 0; border-radius: 3px; overflow: hidden; background: var(--superficie-2); }
  progress::-webkit-progress-bar { background: var(--superficie-2); }
  progress::-webkit-progress-value { background: var(--marca); }
  progress::-moz-progress-bar { background: var(--marca); }
</style>
