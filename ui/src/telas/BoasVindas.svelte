<!--
  Primeira abertura: ainda não há coleção neste aparelho. Uma pergunta só, "O que você quer estudar?", e dali direto ao
  que se escolheu: a primeira lição da língua, o primeiro cartão da matéria ou os cartões que já estavam no Anki. O
  objetivo e a meta se perguntam depois (lib/PrimeiraAbertura.svelte), sem travar a entrada.
  A coleção só nasce quando tudo chegou: quem fecha no meio de um download encontra esta tela de novo, e o que já
  desceu não desce outra vez.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { criarColecao, emPwa, importarColecao, navegador, podeImportar } from "../lib/nucleo";
  import { DE_LINGUA, daMateria, DO_ANKI, GERAL } from "../lib/abertura/amostras";
  import Monte from "../lib/abertura/Monte.svelte";
  import Icone from "../lib/Icone.svelte";
  import { lingua } from "../lib/lingua/atual.svelte";
  import { LINGUAS, type IdLingua } from "../lib/lingua/linguas";
  import { baixar, disponiveis, ErroPacote, type Disponivel } from "../lib/lingua/pacotes";

  let { onimportou, onpronta }: {
    /** `recibo`: veio um backup do Anki, e a tela seguinte diz o que chegou */
    onimportou: (destino?: "dados", recibo?: boolean) => void;
    /** a língua já está no aparelho, ou a matéria já existe na coleção */
    onpronta: (x: { lingua?: IdLingua; materia?: number }) => void;
  } = $props();
  // só no celular o arquivo com a mídia pesa
  const noCelular = emPwa && matchMedia("(pointer: coarse)").matches;
  type Escolha = IdLingua | "outra";
  const titulo = (l: IdLingua) => LINGUAS[l].nome[0].toUpperCase() + LINGUAS[l].nome.slice(1);
  const mb = (b: number) => `${(b / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: b < 1e7 ? 1 : 0 })} MB`;

  let linguas = $state.raw<Disponivel[] | null>(null);
  const lerLinguas = () => { linguas = null; void disponiveis().then((l) => (linguas = l)); };
  onMount(lerLinguas);

  /** da primeira à última: a de cima do monte é a última, e a primeira língua é por onde se começa */
  let escolhas = $state<Escolha[]>([]);
  let nome = $state("");
  let campo = $state<HTMLInputElement>();
  let ocupado = $state<"" | "importar" | "criar" | "sincronizar">("");
  let andar = $state<{ feitos: number; total: number } | null>(null);
  let erro = $state("");
  let anki = $state(false);
  let parar: AbortController | null = null;
  onMount(() => () => parar?.abort());

  const deCima = $derived(escolhas.at(-1));
  const nomeDe = (e: Escolha) => (e === "outra" ? nome.trim() || "Outra matéria" : titulo(e));
  const falta = $derived(escolhas.includes("outra") && !nome.trim());
  function alternar(e: Escolha) {
    erro = "";
    escolhas = escolhas.includes(e) ? escolhas.filter((x) => x !== e) : [...escolhas, e];
    if (e === "outra" && escolhas.includes(e)) requestAnimationFrame(() => { campo?.focus({ preventScroll: true }); campo?.scrollIntoView({ block: "nearest" }); });
  }

  async function continuar(ev: Event) {
    ev.preventDefault();
    if (ocupado || !escolhas.length) return;
    if (falta) { campo?.focus(); return; }
    erro = "";
    ocupado = "criar";
    const ls = escolhas.filter((x): x is IdLingua => x !== "outra"), primeira = ls[0];
    try {
      // a parte que a primeira lição usa; as frases e as outras línguas vêm depois, sem segurar a tela
      if (primeira) {
        parar = new AbortController();
        await baixar(primeira, ["base"], (feitos, total) => (andar = { feitos, total }), parar.signal);
        parar = null;
      }
      await criarColecao();
      const materia = escolhas.includes("outra") ? (await navegador.criarBaralho(nome.trim())).id : undefined;
      if (primeira) lingua.trocar(primeira);
      void (async () => { for (const l of ls) await baixar(l, ["base", "frases"]).catch(() => {}); })();
      onpronta({ lingua: primeira, materia });
    } catch (e) {
      if (!(e instanceof ErroPacote && e.motivo === "parou")) erro = e instanceof Error ? e.message : String(e);
    } finally { ocupado = ""; andar = null; parar = null; }
  }

  let seletor: HTMLInputElement;
  const escolher = () => (emPwa ? seletor.click() : void importar());
  async function importar(arquivo?: File) {
    erro = "";
    ocupado = "importar";
    try {
      const r = await importarColecao(arquivo);
      if (!r.cancelado) onimportou(undefined, true);
    } catch (e) { erro = e instanceof Error ? e.message : String(e); } finally { ocupado = ""; }
  }
  /** sem escolher nada, ou para receber a coleção do AnkiWeb (a sincronização pede uma coleção aberta) */
  async function criar(depois?: "dados") {
    erro = "";
    ocupado = depois ? "sincronizar" : "criar";
    try {
      await criarColecao();
      onimportou(depois);
    } catch (e) { erro = e instanceof Error ? e.message : String(e); } finally { ocupado = ""; }
  }
  const travado = $derived(!!ocupado || !podeImportar);
</script>

{#snippet linha(e: Escolha, rotulo: string, lado: string, tag?: string)}
  <li>
    <label class="linha">
      <input type="checkbox" checked={escolhas.includes(e)} disabled={!!ocupado} onchange={() => alternar(e)} />
      <span class="peca" aria-hidden="true"></span>
      <span class="nome">{rotulo}</span>
      <span class="lado" lang={tag}>{lado}</span>
    </label>
    {#if e === "outra" && escolhas.includes("outra")}
      <input class="qual" bind:this={campo} bind:value={nome} disabled={!!ocupado} maxlength="80" placeholder="Direito, Anatomia…" aria-label="Nome da matéria" autocomplete="off" enterkeyhint="go" />
    {/if}
  </li>
{/snippet}

<div class="boas-vindas">
  <!-- quem já usa o Anki não escolhe matéria: traz as que tem -->
  <details class="do-anki" bind:open={anki}>
    <summary>{anki ? "Voltar às matérias" : "Já uso o Anki"}</summary>
  </details>
  <header>
    <h1 tabindex="-1">{anki ? "Traga os seus cartões" : "O que você quer estudar?"}</h1>
    <p>{anki ? "Histórico e mídia vêm junto." : "Escolha uma ou mais."}</p>
  </header>
  <div class="mesa"><Monte cartao={anki ? DO_ANKI : !deCima ? GERAL : deCima === "outra" ? daMateria(nome.trim()) : DE_LINGUA[deCima]}
    rotulo={anki ? "Como estão lá" : deCima ? (deCima === "outra" ? "Outra matéria" : titulo(deCima)) : "Toque para ver a resposta"} atras={escolhas.slice(0, -1).reverse().map(nomeDe)} /></div>

  {#if anki}
    <div class="caminhos">
      <button class="v-grande" onclick={() => criar("dados")} disabled={travado}>{ocupado === "sincronizar" ? "Preparando…" : "Entrar com o AnkiWeb"}</button>
      <button class="v-contorno" onclick={escolher} disabled={travado}>{ocupado === "importar" ? "Importando…" : "Escolher um arquivo .colpkg"}</button>
      <p class="v-apoio">O arquivo sai do Anki em Arquivo, Exportar, Pacote de coleção.{#if noCelular}{" "}Sem a mídia, fica mais leve.{/if}</p>
      {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
    </div>
  {:else}
    <form onsubmit={continuar}>
      <ul aria-label="Matérias">
        {#each linguas ?? [] as d (d.lingua)}{@render linha(d.lingua, titulo(d.lingua), mb(d.bytes.base + d.bytes.frases))}{/each}
        {@render linha("outra", "Outra matéria", "")}
      </ul>
      {#if linguas && !linguas.length}<p class="v-apoio">Sem internet, as línguas não aparecem. <button type="button" class="v-elo" onclick={lerLinguas}>Tentar de novo</button></p>{/if}
      {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
      {#if !podeImportar}<p class="v-apoio">Funciona no app instalado ou no navegador (PWA).</p>{/if}
      <div class="pe">
        {#if andar}
          <div class="vindo"><progress max={andar.total || 1} value={andar.feitos} aria-label="Baixando"></progress><span role="status">{mb(andar.feitos)} de {mb(andar.total)}</span><button type="button" class="v-elo" onclick={() => parar?.abort()}>Parar</button></div>
        {:else}
          <button class="v-grande" type="submit" disabled={travado || !escolhas.length}>{ocupado ? "Preparando…" : erro ? "Tentar de novo" : "Continuar"}{#if !ocupado && escolhas.length}<Icone nome="seta" tamanho={20} />{/if}</button>
          <button class="v-quieto" type="button" onclick={() => criar()} disabled={travado}>Começar do zero</button>
        {/if}
      </div>
    </form>
  {/if}
  <input bind:this={seletor} type="file" accept=".colpkg" hidden
    onchange={(e) => { const f = e.currentTarget.files?.[0]; if (f) void importar(f); e.currentTarget.value = ""; }} />
</div>

<style>
  .boas-vindas { position: relative; max-width: var(--coluna); min-height: calc(100dvh - 60px - env(safe-area-inset-top)); margin: 0 auto; padding: 22px 22px 0; display: flex; flex-direction: column; gap: 20px; }
  /* na linha da marca, à direita */
  .do-anki { position: absolute; top: -40px; right: 22px; }
  summary { min-height: 44px; display: flex; align-items: center; list-style: none; font-weight: 660; text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 5px; cursor: pointer; }
  summary::-webkit-details-marker { display: none; }
  h1 { margin: 0; font-size: min(1.9375rem, 9.69vw); line-height: 1.08; font-weight: 760; font-stretch: 112%; letter-spacing: -0.024em; text-wrap: balance; }
  h1:focus { outline: none; }
  header p { margin: 7px 0 0; font-size: 1rem; color: var(--grafite); }
  .mesa { --alto: clamp(150px, 23dvh, 230px); padding: 4px 8px 12px; }
  form { flex: 1; display: flex; flex-direction: column; gap: 12px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { border-bottom: 1px solid var(--linha); }
  li:last-child { border: 0; }
  .linha { position: relative; min-height: 56px; display: flex; align-items: center; gap: 15px; cursor: pointer; }
  .linha input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  .peca { flex: none; width: 20px; height: 28px; border: 2px solid var(--campo); border-radius: 5px; transition: background-color 140ms, border-color 140ms, rotate 220ms var(--mola); }
  .linha input:checked + .peca { border-color: var(--marca); background: var(--marca); rotate: 5deg; }
  .linha input:focus-visible + .peca { outline: 2px solid var(--foco); outline-offset: 3px; }
  .nome { flex: 1; font-size: 1.125rem; font-weight: 640; }
  .lado { font-size: 0.90625rem; color: var(--grafite); }
  .qual { scroll-margin-bottom: 150px; width: 100%; min-height: 54px; margin: 2px 0 12px; padding: 12px 15px; border: 1.5px solid var(--campo); border-radius: 13px; background: var(--superficie); color: var(--tinta); font: inherit; font-size: 1rem; }
  .qual:focus-visible { outline: 2px solid var(--foco); border-color: var(--foco); }
  .qual::placeholder { color: var(--grafite); opacity: 1; }
  .v-erro { margin: 0; }
  /* o botão fica no polegar, com a lista rolando por trás */
  .pe { position: sticky; bottom: 0; z-index: 2; margin: auto -22px 0; padding: 10px 22px calc(10px + env(safe-area-inset-bottom)); background: var(--papel); }
  .vindo { min-height: 62px; display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 2px 14px; font-size: 0.9375rem; color: var(--grafite); }
  .vindo progress { grid-column: 1 / -1; width: 100%; height: 8px; appearance: none; border: 0; border-radius: 4px; overflow: hidden; background: var(--superficie-2); }
  .vindo progress::-webkit-progress-bar { background: var(--superficie-2); }
  .vindo progress::-webkit-progress-value { background: var(--marca); transition: width 140ms linear; }
  .vindo progress::-moz-progress-bar { background: var(--marca); }
  .caminhos { display: grid; gap: 10px; }
  .caminhos .v-erro { margin-top: 6px; }
  @media (max-width: 56.24em) and (max-height: 40em) { .mesa { --alto: 128px; --letra: 1.3125rem; } .boas-vindas { gap: 14px; } }
  @media (min-width: 56.25em) {
    .boas-vindas { max-width: 1240px; min-height: calc(100dvh - 90px); padding: 0 var(--margem) 40px; display: grid; grid-template: "titulo mesa" auto "lista mesa" auto / minmax(0, 430px) minmax(0, 1fr); align-content: center; gap: 30px clamp(56px, 7vw, 120px); }
    .do-anki { position: fixed; top: 13px; right: 22px; }
    header { grid-area: titulo; align-self: end; }
    h1 { font-size: clamp(2.375rem, 3.4vw, 3.375rem); }
    header p { font-size: 1.125rem; margin-top: 12px; }
    form, .caminhos { grid-area: lista; align-self: start; }
    .mesa { grid-area: mesa; align-self: center; --alto: clamp(300px, 52dvh, 560px); --letra: clamp(2.375rem, 3.6vw, 3.75rem); padding: 20px 24px 28px 0; }
    .mesa :global(.folha) { padding: 38px 84px 30px 38px; border-radius: 24px; }
    .mesa :global(.pe) { font-size: 1.0625rem; }
    .linha { min-height: 54px; }
    .linha:hover .peca { border-color: var(--tinta); }
    .linha:hover input:checked + .peca { border-color: var(--marca); }
    .pe { position: static; margin: 12px 0 0; padding: 0; display: flex; align-items: center; gap: 10px; }
    .pe > .v-quieto { width: auto; white-space: nowrap; }
    .vindo { flex: 1; }
  }
</style>
