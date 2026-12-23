<!--
  Nova matéria: qualquer assunto, que nasce vazio com o nome que a pessoa der; uma matéria pronta (lib/prontos), que se vê
  antes de entrar; ou uma língua, que se baixa aqui.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Folha from "./Folha.svelte";
  import Linguas from "./lingua/Linguas.svelte";
  import PreviaPronta from "./prontos/PreviaPronta.svelte";
  import Vitrine from "./prontos/Vitrine.svelte";
  import { avisar } from "./desfazer.svelte";
  import { dizer } from "./lingua/baralhos";
  import { navegador } from "./nucleo";
  import { lerMaterias, materiaDoBaralho } from "./materias.svelte";
  import { tamanho, trazer, vitrine, type Pronto } from "./prontos/prontos";
  import { camada } from "./voltar";
  import type { Materia } from "./materias";
  let { onfechar, onpronta }: { onfechar: () => void; onpronta: (m: Materia) => void } = $props();
  const mensagem = (x: unknown) => (x instanceof Error ? x.message : String(x));
  let nome = $state("");
  let erro = $state("");
  let criando = $state(false);
  async function criar(e: Event) {
    e.preventDefault();
    const n = nome.trim();
    if (!n || criando) return;
    criando = true;
    try {
      const { id } = await navegador.criarBaralho(n);
      const m = (await lerMaterias()).find((x) => x.partes.some((p) => p.id === id));
      onfechar();
      if (m) onpronta(m);
    } catch (x) { erro = mensagem(x); criando = false; }
  }
  async function comLingua(l: string) {
    const m = (await lerMaterias()).find((x) => x.lingua === l);
    onfechar();
    if (m) onpronta(m);
  }

  // ---- as prontas
  let prontas = $state.raw<Pronto[] | null>(null);
  let semProntas = $state("");
  let tem = $state.raw<Record<string, { notas: number; deck_id: number }>>({});
  let vendo = $state.raw<Pronto | null>(null);
  let novos = $state(10);
  /** de 0 a 1, enquanto uma pronta entra */
  let andou = $state<number | null>(null);
  let parar: AbortController | null = null;
  let aberta = true;
  onMount(() => { void lerProntas(); return () => { aberta = false; parar?.abort(); }; });
  async function lerProntas() {
    semProntas = "";
    const [l, t] = await Promise.all([vitrine().catch((x) => { semProntas = mensagem(x); return null; }), navegador.prontosTem().catch(() => ({ tem: {} }))]);
    tem = t.tem;
    prontas = l;
  }
  $effect(() => (vendo ? camada(voltar) : undefined));
  function voltar() { parar?.abort(); erro = ""; vendo = null; }
  function ver(p: Pronto) { erro = ""; vendo = p; }
  const minha = $derived(vendo ? tem[vendo.id] : undefined);
  const faltam = $derived(vendo && minha ? Math.max(0, vendo.notas - minha.notas) : 0);

  async function abrir(p: Pronto) {
    const m = await materiaDoBaralho(tem[p.id].deck_id);
    onfechar();
    if (m) onpronta(m);
  }
  async function adicionar(p: Pronto) {
    if (andou !== null) return;
    const meu = (parar = new AbortController());
    erro = ""; andou = 0;
    try {
      const a = await trazer(p, (x) => (andou = x * 0.9), meu.signal);
      const r = await navegador.baralhoPronto(p.id, p.nome, a.cartoes, a.midia, novos);
      // os nomes de países e de quadros parecem de outra língua; esta matéria é o que ela diz ser
      await dizer(r.deck_id, "outra");
      const m = await materiaDoBaralho(r.deck_id);
      if (aberta) { onfechar(); if (m) onpronta(m); }
      avisar(`${r.cartoes.toLocaleString("pt-BR")} ${r.cartoes === 1 ? "cartão entrou" : "cartões entraram"} em ${p.nome}.`);
    } catch (x) { if (!meu.signal.aborted) erro = mensagem(x); } finally { andou = null; }
  }
</script>

<Folha titulo={vendo ? vendo.nome : "O que você quer estudar?"} alta larga {onfechar} onvoltar={vendo ? voltar : undefined} rodape={vendo ? acoes : undefined}>
  {#if vendo}
    {#key vendo.id}<PreviaPronta p={vendo} nova={!minha} bind:novos />{/key}
  {:else}
    <div class="escolha">
      <form onsubmit={criar}>
        <label class="v-campo"><span>Uma matéria</span>
          <input data-foco bind:value={nome} placeholder="Direito Constitucional" autocomplete="off" enterkeyhint="done" oninput={() => (erro = "")} /></label>
        {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
        <button class="v-grande" type="submit" disabled={!nome.trim() || criando}>Criar matéria</button>
      </form>
      <section class="prontas">
        {#if prontas}<Vitrine lista={prontas} {tem} procura={nome} onver={ver} />
        {:else}
          <h2 class="v-h2">Ou uma pronta</h2>
          {#if semProntas}<p class="v-apoio" role="alert">{semProntas}</p><button class="v-elo" onclick={lerProntas}>Tentar de novo</button>
          {:else}<p class="v-apoio" role="status">Vendo as matérias prontas…</p>{/if}
        {/if}
      </section>
      <section class="linguas">
        <h2 class="v-h2">Ou uma língua</h2>
        <Linguas onescolher={comLingua} />
      </section>
    </div>
  {/if}
</Folha>

{#snippet acoes()}
  {#if vendo}
    {@const p = vendo}
    {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
    <div class="acoes">
      {#if minha}
        {#if faltam}<button class="v-contorno" onclick={() => adicionar(p)} disabled={andou !== null}>{faltam === 1 ? "Trazer o que falta" : `Trazer os ${faltam} que faltam`}</button>{/if}
        <button class="v-grande" data-foco onclick={() => abrir(p)}>Abrir</button>
      {:else}
        <button class="v-grande" onclick={() => adicionar(p)} aria-busy={andou !== null}>{andou === null ? `Adicionar, ${tamanho(p.bytes)}` : andou < 0.9 ? `Baixando, ${Math.round((andou / 0.9) * 100)}%` : "Criando os cartões…"}</button>
      {/if}
    </div>
  {/if}
{/snippet}

<style>
  .escolha { display: grid; gap: 28px; }
  .prontas { min-width: 0; min-height: 232px; }
  .acoes { display: grid; gap: 8px; }
  @media (min-width: 45em) {
    .acoes { grid-auto-flow: column; justify-content: end; }
    .acoes :is(.v-grande, .v-contorno) { min-width: 240px; min-height: 56px; }
  }
  @media (min-width: 60em) {
    .escolha { grid-template: "nome prontas" auto "lingua prontas" 1fr / minmax(0, 300px) minmax(0, 1fr); gap: 34px 52px; }
    form { grid-area: nome; }
    .prontas { grid-area: prontas; }
    .linguas { grid-area: lingua; }
  }
</style>
