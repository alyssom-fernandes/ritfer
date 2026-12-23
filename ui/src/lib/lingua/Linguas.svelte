<!--
  Ritfer: as línguas prontas para estudar, com o tamanho de cada pacote, o que já está no aparelho e como tirar.
  Aparece na folha que troca de língua, no lugar da área quando a língua escolhida ainda não foi baixada e em
  Ajustes, Voz e áudio. Tirar um pacote não toca em cartões, palavras nem gravações.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Icone from "../Icone.svelte";
  import { anunciar } from "../anuncio.svelte";
  import { lingua } from "./atual.svelte";
  import { LINGUAS, type IdLingua } from "./linguas";
  import { baixar, disponiveis, ErroPacote, remover, situacao, type Disponivel, type Parte, type Situacao } from "./pacotes";

  let { onescolher, escolher = true }: {
    /** a língua escolhida já está no aparelho e virou a da tela */
    onescolher?: (l: IdLingua) => void;
    /** falso em Ajustes: ali só se baixa e se tira */
    escolher?: boolean;
  } = $props();

  interface Linha { d: Disponivel; s: Situacao }
  let linhas = $state.raw<Linha[] | null>(null);
  let indo = $state<{ l: IdLingua; feitos: number; total: number } | null>(null);
  let erro = $state<{ l: IdLingua; texto: string } | null>(null);
  let aberta = $state<IdLingua | null>(null);
  let tirando = $state<IdLingua | null>(null);
  let parar: AbortController | null = null;

  const mb = (b: number) => `${(b / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: b < 1e7 ? 1 : 0 })} MB`;
  const titulo = (l: IdLingua) => LINGUAS[l].nome[0].toUpperCase() + LINGUAS[l].nome.slice(1);
  const TEXTO: Parte[] = ["base", "frases"];
  const texto = (d: Disponivel) => d.bytes.base + d.bytes.frases;
  const temAudio = (s: Situacao) => s.partes.audio.total > 0 && s.partes.audio.tem >= s.partes.audio.total;

  async function ler() {
    const ds = await disponiveis();
    linhas = await Promise.all(ds.map(async (d) => ({ d, s: await situacao(d.lingua) })));
  }
  onMount(() => { void ler(); return () => parar?.abort(); });

  async function trazer(l: IdLingua, partes: Parte[]): Promise<boolean> {
    erro = null;
    parar = new AbortController();
    indo = { l, feitos: 0, total: 1 };
    try {
      await baixar(l, partes, (feitos, total) => (indo = { l, feitos, total }), parar.signal);
      anunciar(`${titulo(l)} no aparelho.`);
      return true;
    } catch (e) {
      if (!(e instanceof ErroPacote && e.motivo === "parou")) erro = { l, texto: e instanceof Error ? e.message : String(e) };
      return false;
    } finally { indo = null; parar = null; await ler(); }
  }
  async function tocar(x: Linha) {
    if (indo) return;
    const l = x.d.lingua;
    if (!escolher) { aberta = aberta === l ? null : l; return; }
    if (!x.s.manifesto && !(await trazer(l, TEXTO))) return;
    lingua.trocar(l);
    onescolher?.(l);
  }
  async function tirar(l: IdLingua, partes?: Parte[]) {
    await remover(l, partes);
    tirando = null;
    anunciar(partes ? "Áudio removido." : `${titulo(l)} removido do aparelho.`);
    await ler();
  }
</script>

{#if !linhas}
  <p class="v-apoio" role="status">Vendo as línguas…</p>
{:else if !linhas.length}
  <p class="v-apoio" role="alert">Sem internet, não dá para ver as línguas. Conecte-se e tente de novo.</p>
  <button class="v-contorno" onclick={ler}>Tentar de novo</button>
{:else}
  <ul class="linguas">
    {#each linhas as x (x.d.lingua)}
      {@const l = x.d.lingua}
      {@const aqui = !!x.s.manifesto}
      {@const nova = aqui && x.s.manifesto!.versao !== x.d.versao}
      {@const vindo = indo?.l === l ? indo : null}
      <li>
        <div class="linha">
          <button class="qual" data-lingua={l} onclick={() => tocar(x)} aria-current={escolher && aqui && lingua.id === l ? "true" : undefined} aria-expanded={escolher ? undefined : aberta === l} disabled={!!indo}>
            <span class="nome">{titulo(l)}<em><span lang={LINGUAS[l].tag}>{x.d.propria}</span>, {x.d.regiao.split(",")[0]}</em></span>
            {#if aqui}{#if escolher && lingua.id === l}<Icone nome="certo" />{:else}<small>{mb(x.s.ocupa)} aqui</small>{/if}
            {:else if !vindo}<small>{mb(texto(x.d))}</small>{/if}
          </button>
          {#if aqui && escolher}<button class="mais" aria-label="Opções do {LINGUAS[l].nome}" aria-expanded={aberta === l} onclick={() => (aberta = aberta === l ? null : l)}><Icone nome="pontos" /></button>{/if}
        </div>
        {#if vindo}
          <div class="vindo">
            <progress max={vindo.total} value={vindo.feitos} aria-label="Baixando o {LINGUAS[l].nome}"></progress>
            <span>{mb(vindo.feitos)} de {mb(vindo.total)}</span>
            <button class="acao" onclick={() => parar?.abort()}>Parar</button>
          </div>
        {/if}
        {#if erro?.l === l}<p class="v-erro" role="alert">{erro.texto} <button class="acao" onclick={() => tocar(x)}>Tentar de novo</button></p>{/if}
        {#if aberta === l && !vindo}
          <div class="acoes">
            {#if !aqui}<button class="acao" onclick={() => trazer(l, TEXTO)} disabled={!!indo}>Baixar textos e exercícios, {mb(texto(x.d))}</button>{/if}
            {#if nova}<button class="acao" onclick={() => trazer(l, [])} disabled={!!indo}>Atualizar para a versão nova</button>{/if}
            {#if !temAudio(x.s)}<button class="acao" onclick={() => trazer(l, ["base", "audio"])} disabled={!!indo}>Baixar o áudio para usar sem internet, {mb(x.d.bytes.audio)}</button>
            {:else}<button class="acao" onclick={() => tirar(l, ["audio"])} disabled={!!indo}>Tirar só o áudio, {mb(x.s.partes.audio.tem)}</button>{/if}
            {#if aqui}
              {#if tirando === l}
                <p class="v-apoio">Os cartões, as palavras e as gravações continuam. Tirar o {LINGUAS[l].nome} deste aparelho?</p>
                <button class="acao perigo" onclick={() => tirar(l)}>Tirar</button><button class="acao" onclick={() => (tirando = null)}>Manter</button>
              {:else}<button class="acao" onclick={() => (tirando = l)} disabled={!!indo}>Tirar deste aparelho</button>{/if}
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  .linguas { list-style: none; margin: 0; padding: 0; }
  .linguas > li { border-bottom: 1px solid var(--linha); }
  .linguas > li:last-child { border-bottom: 0; }
  .linha { display: flex; align-items: center; gap: 4px; }
  .qual { flex: 1; min-width: 0; min-height: 66px; padding: 10px 0; display: flex; align-items: center; gap: 14px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .qual:disabled { cursor: default; }
  .nome { flex: 1; min-width: 0; font-size: 1.0625rem; font-weight: 660; }
  .nome em { display: block; margin-top: 2px; font-style: normal; font-size: 0.875rem; font-weight: 500; line-height: 1.4; color: var(--grafite); }
  .qual small { font-size: 0.875rem; color: var(--grafite); white-space: nowrap; }
  .qual[aria-current] { color: var(--ritmo-tinta, inherit); }
  .mais { width: 48px; height: 48px; display: grid; place-items: center; border: 0; border-radius: 12px; background: none; color: var(--grafite); cursor: pointer; }
  .vindo { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 4px 14px; padding: 0 0 14px; font-size: 0.875rem; color: var(--grafite); font-variant-numeric: tabular-nums; }
  .vindo progress { grid-column: 1 / -1; width: 100%; height: 6px; appearance: none; border: 0; border-radius: 3px; overflow: hidden; background: var(--superficie-2); }
  .vindo progress::-webkit-progress-bar { background: var(--superficie-2); }
  .vindo progress::-webkit-progress-value { background: var(--marca); }
  .vindo progress::-moz-progress-bar { background: var(--marca); }
  .acoes { display: flex; flex-wrap: wrap; align-items: center; gap: 0 22px; padding: 0 0 12px; }
  .acoes .v-apoio { flex-basis: 100%; padding-top: 6px; }
  .acao { min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-size: 0.9375rem; font-weight: 640; text-align: left; text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--linha); cursor: pointer; }
  .acao:disabled { color: var(--nevoa); cursor: default; }
  .acao.perigo { color: var(--erro); }
  @media (hover: hover) { .qual:hover:not(:disabled) .nome { text-decoration: underline; text-underline-offset: 4px; text-decoration-color: var(--linha); } .mais:hover { background: var(--ritmo-suave); } }
</style>
