<!--
  Primeira abertura: ainda não há coleção neste aparelho. Uma pergunta só, "O que você quer estudar?", e dali direto ao
  que se escolheu: a primeira lição da língua, o estudo da matéria pronta, o primeiro cartão da matéria própria ou os
  cartões que já estavam no Anki. O objetivo e a meta se perguntam depois (lib/PrimeiraAbertura.svelte), sem travar a
  entrada.
  A coleção só nasce quando tudo chegou: quem fecha no meio de um download encontra esta tela de novo, e o que já
  desceu não desce outra vez.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { criarColecao, emPwa, importarColecao, navegador, podeImportar } from "../lib/nucleo";
  import { DE_LINGUA, daMateria, daPronta, DO_ANKI, GERAL } from "../lib/abertura/amostras";
  import EscolherPronta from "../lib/abertura/EscolherPronta.svelte";
  import Monte from "../lib/abertura/Monte.svelte";
  import Icone from "../lib/Icone.svelte";
  import { lingua } from "../lib/lingua/atual.svelte";
  import { dizer } from "../lib/lingua/baralhos";
  import { ehLingua, LINGUAS, type IdLingua } from "../lib/lingua/linguas";
  import { baixar, disponiveis, ErroPacote, type Disponivel } from "../lib/lingua/pacotes";
  import { ensinarNotas } from "../lib/notasNovas";
  import { achar, tamanho, trazer, vitrine, type Pronto } from "../lib/prontos/prontos";

  let { onimportou, onpronta }: {
    /** `recibo`: veio um backup do Anki, e a tela seguinte diz o que chegou */
    onimportou: (destino?: "dados", recibo?: boolean) => void;
    /** a língua já está no aparelho, ou a matéria (a própria e a pronta) já existe na coleção */
    onpronta: (x: { lingua?: IdLingua; materia?: number; pronta?: number }) => void | Promise<void>;
  } = $props();
  // só no celular o arquivo com a mídia pesa
  const noCelular = emPwa && matchMedia("(pointer: coarse)").matches;
  type Escolha = IdLingua | "outra" | `pronta:${string}`;
  const titulo = (l: IdLingua) => LINGUAS[l].nome[0].toUpperCase() + LINGUAS[l].nome.slice(1);
  const mb = (b: number) => `${(b / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: b < 1e7 ? 1 : 0 })} MB`;

  let linguas = $state.raw<Disponivel[] | null>(null);
  const lerLinguas = () => { linguas = null; void disponiveis().then((l) => (linguas = l)); };
  onMount(lerLinguas);

  /** as matérias prontas; sem rede, a linha delas não aparece */
  let prontas = $state.raw<Pronto[]>([]);
  onMount(() => void vitrine().then((l) => (prontas = l), () => {}));
  const prontaDe = (e: Escolha) => (e.startsWith("pronta:") ? prontas.find((p) => p.id === e.slice(7)) : undefined);
  /** as escolhidas, com os cartões novos por dia de cada uma */
  let ritmos = $state<Record<string, number>>({});
  /** a folha aberta; com uma matéria, já nela */
  let folha = $state.raw<{ em?: Pronto } | null>(null);
  function escolherPronta(p: Pronto, novos: number) {
    erro = "";
    ritmos = { ...ritmos, [p.id]: novos };
    escolhas = [...escolhas.filter((x) => x !== `pronta:${p.id}`), `pronta:${p.id}`];
    // quem escreveu "bandeiras" e achou a pronta queria ela, e não uma vazia com o mesmo nome; sem nome, também
    if (folha?.em || !nome.trim()) { escolhas = escolhas.filter((x) => x !== "outra"); nome = ""; }
    folha = null;
  }
  function comecarPronta(p: Pronto, novos: number) { escolherPronta(p, novos); void continuar(); }
  function tirarPronta(p: Pronto) {
    const { [p.id]: _, ...resto } = ritmos;
    ritmos = resto; escolhas = escolhas.filter((x) => x !== `pronta:${p.id}`); folha = null;
  }

  /** da primeira à última: a de cima do monte é a última, e a primeira língua é por onde se começa */
  let escolhas = $state<Escolha[]>([]);
  let nome = $state("");
  let campo = $state<HTMLInputElement>();
  let ocupado = $state<"" | "importar" | "criar" | "sincronizar">("");
  let andar = $state<{ feitos: number; total: number } | null>(null);
  /** a coleção nasceu nesta tentativa: tentar de novo não cria outra */
  let criada = false;
  let erro = $state("");
  let anki = $state(false);
  let parar: AbortController | null = null;
  onMount(() => () => parar?.abort());

  const deCima = $derived(escolhas.at(-1));
  const nomeDe = (e: Escolha) => (e === "outra" ? nome.trim() || "Outra matéria" : ehLingua(e) ? titulo(e) : prontaDe(e)?.nome ?? "");
  /** o que vai ser baixado: aparece uma vez, embaixo do botão, e não em cada linha */
  const pesa = $derived(escolhas.reduce((s, e) => s + (prontaDe(e)?.bytes ?? 0) + (linguas?.filter((d) => d.lingua === e).reduce((b, d) => b + d.bytes.base + d.bytes.frases, 0) ?? 0), 0));
  /** o nome escrito já existe pronto */
  const parecida = $derived(nome.trim().length > 2 ? achar(prontas, nome).find((p) => !(p.id in ritmos)) : undefined);
  const cartaoDe = (e: Escolha) => { const p = prontaDe(e); return p ? daPronta(p) : ehLingua(e) ? DE_LINGUA[e] : daMateria(nome.trim()); };
  /** só ela: nenhuma língua, outra pronta nem matéria com nome escrito (a que veio do nome conta como ela mesma) */
  const soEla = $derived(!ocupado && escolhas.every((e) => e === "outra") && (!!folha?.em || !nome.trim()));
  function alternar(e: Escolha) {
    erro = "";
    const p = prontaDe(e);
    if (p) { tirarPronta(p); return; }
    escolhas = escolhas.includes(e) ? escolhas.filter((x) => x !== e) : [...escolhas, e];
    if (e === "outra" && escolhas.includes(e)) requestAnimationFrame(() => { campo?.focus({ preventScroll: true }); campo?.scrollIntoView({ block: "nearest" }); });
  }

  /** a sugestão chega depois do campo: sem rolar até ela, num aparelho lento ela nascia atrás do Continuar */
  const aVista = (e: HTMLElement) => { requestAnimationFrame(() => e.scrollIntoView({ block: "nearest" })); };

  async function continuar(ev?: Event) {
    ev?.preventDefault();
    if (ocupado || !escolhas.length) return;
    // "Outra matéria" sem nome é começar do zero: a coleção nasce vazia
    if (escolhas.length === 1 && escolhas[0] === "outra" && !nome.trim()) { void criar(); return; }
    erro = "";
    ocupado = "criar";
    const ls = escolhas.filter((x): x is IdLingua => ehLingua(x)), primeira = ls[0];
    const ps = escolhas.flatMap((x) => prontaDe(x) ?? []);
    const meu = (parar = new AbortController());
    try {
      // a parte que a primeira lição usa e os cartões prontos; as frases e as outras línguas vêm depois, sem segurar a tela
      const daLingua = primeira ? linguas?.find((d) => d.lingua === primeira)?.bytes.base ?? 0 : 0;
      const total = daLingua + ps.reduce((s, p) => s + p.bytes, 0);
      let antes = 0;
      const arquivos = [];
      for (const p of ps) { arquivos.push(await trazer(p, (x) => (andar = { feitos: antes + x * p.bytes, total }), meu.signal)); antes += p.bytes; }
      if (primeira) await baixar(primeira, ["base"], (feitos, t) => (andar = { feitos: antes + feitos, total: antes + t }), meu.signal);
      parar = null;
      if (!criada) { await criarColecao(); criada = true; ensinarNotas(); }
      let pronta: number | undefined;
      for (const [i, p] of ps.entries()) {
        const r = await navegador.baralhoPronto(p.id, p.nome, arquivos[i].cartoes, arquivos[i].midia, ritmos[p.id] ?? 10);
        // os nomes de países e de quadros parecem de outra língua; esta matéria é o que ela diz ser
        await dizer(r.deck_id, "outra");
        pronta ??= r.deck_id;
      }
      const materia = escolhas.includes("outra") && nome.trim() ? (await navegador.criarBaralho(nome.trim())).id : undefined;
      if (primeira) lingua.trocar(primeira);
      void (async () => { for (const l of ls) await baixar(l, ["base", "frases"]).catch(() => {}); })();
      await onpronta({ lingua: primeira, materia, pronta });
    } catch (e) {
      if (!meu.signal.aborted && !(e instanceof ErroPacote && e.motivo === "parou")) erro = e instanceof Error ? e.message : String(e);
      // só quando não deu: dando certo, esta tela sai do jeito que está, sem o botão voltar por uns quadros
      ocupado = ""; andar = null;
    } finally { parar = null; }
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
      if (!depois) ensinarNotas();
      onimportou(depois);
    } catch (e) { erro = e instanceof Error ? e.message : String(e); } finally { ocupado = ""; }
  }
  const travado = $derived(!!ocupado || !podeImportar);
</script>

{#snippet linha(e: Escolha, rotulo: string)}
  <li>
    <label class="linha" class:comprida={e.startsWith("pronta:")}>
      <input type="checkbox" checked={escolhas.includes(e)} disabled={!!ocupado} onchange={() => alternar(e)} />
      <span class="peca" aria-hidden="true"></span>
      <span class="nome">{rotulo}</span>
    </label>
  </li>
  {#if e === "outra" && escolhas.includes("outra")}
    <li class="larga">
      <input class="qual" bind:this={campo} bind:value={nome} disabled={!!ocupado} maxlength="80" placeholder="Direito, Anatomia…" aria-label="Nome da matéria, se quiser" autocomplete="off" enterkeyhint="go" />
      {#if parecida}
        {@const p = parecida}
        <p class="v-apoio ja" use:aVista>Já existe pronta: <button type="button" class="v-elo" disabled={!!ocupado} onclick={() => (folha = { em: p })}>{p.nome}</button></p>
      {/if}
    </li>
  {/if}
  {#if e === "outra" && prontas.length && (escolhas.includes("outra") || Object.keys(ritmos).length)}
    <li class="larga"><button type="button" class="linha abrir" disabled={!!ocupado} onclick={() => (folha = {})}>
      <span class="pecas" aria-hidden="true"></span>
      <span class="nome">Matérias prontas</span>
      <span class="lado">{prontas.length - Object.keys(ritmos).length} para ver</span>
      <Icone nome="seta" tamanho={18} />
    </button></li>
  {/if}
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
  <div class="mesa"><Monte cartao={anki ? DO_ANKI : deCima ? cartaoDe(deCima) : GERAL}
    rotulo={anki ? "Como estão lá" : deCima ? (deCima === "outra" ? "Outra matéria" : nomeDe(deCima)) : "Toque para ver a resposta"} atras={escolhas.slice(0, -1).reverse().map(nomeDe)} /></div>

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
        {#each linguas ?? [] as d (d.lingua)}{@render linha(d.lingua, titulo(d.lingua))}{/each}
        {@render linha("outra", "Outra matéria")}
        {#each escolhas.filter((e) => e.startsWith("pronta:")) as e (e)}{@const p = prontaDe(e)}{#if p}{@render linha(e, p.nome)}{/if}{/each}
      </ul>
      {#if linguas && !linguas.length}<p class="v-apoio">Sem internet, as línguas não aparecem. <button type="button" class="v-elo" onclick={lerLinguas}>Tentar de novo</button></p>{/if}
      {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
      {#if !podeImportar}<p class="v-apoio">Funciona no app instalado ou no navegador (PWA).</p>{/if}
      <div class="pe">
        {#if andar}
          <div class="vindo"><progress max={andar.total || 1} value={andar.feitos} aria-label="Baixando"></progress><span role="status">{andar.total < 1e6 ? tamanho(andar.total) : `${mb(andar.feitos)} de ${mb(andar.total)}`}</span><button type="button" class="v-elo" onclick={() => parar?.abort()}>Parar</button></div>
        {:else}
          <button class="v-grande" type="submit" disabled={travado || !escolhas.length}>{ocupado ? "Preparando…" : erro ? "Tentar de novo" : "Continuar"}{#if !ocupado && escolhas.length}<Icone nome="seta" tamanho={20} />{/if}</button>
          <p class="v-apoio pesa" aria-live="polite">{#if pesa}Baixa {pesa < 1e6 ? tamanho(pesa) : mb(pesa)} e abre sem internet.{/if}</p>
        {/if}
      </div>
    </form>
  {/if}
  <input bind:this={seletor} type="file" accept=".colpkg" hidden
    onchange={(e) => { const f = e.currentTarget.files?.[0]; if (f) void importar(f); e.currentTarget.value = ""; }} />
</div>
{#if folha}
  <EscolherPronta lista={prontas} escolhidas={ritmos} inicial={folha.em} onfechar={() => (folha = null)} onescolher={escolherPronta} oncomecar={soEla ? comecarPronta : undefined} ontirar={tirarPronta} />
{/if}

<style>
  .boas-vindas { position: relative; max-width: var(--coluna); min-height: calc(100dvh - 60px - env(safe-area-inset-top)); margin: 0 auto; padding: 22px 22px 0; display: flex; flex-direction: column; gap: 20px; }
  /* na linha da marca, à direita */
  .do-anki { position: absolute; top: -40px; right: 22px; }
  summary { min-height: 44px; display: flex; align-items: center; list-style: none; font-weight: 660; text-decoration: underline; text-decoration-color: var(--ritmo); text-decoration-thickness: 2px; text-underline-offset: 5px; cursor: pointer; }
  summary::-webkit-details-marker { display: none; }
  h1 { margin: 0; font-size: min(1.9375rem, 9.69vw); line-height: 1.08; font-weight: 760; font-stretch: 112%; letter-spacing: -0.024em; text-wrap: balance; }
  h1:focus { outline: none; }
  header p { margin: 7px 0 0; font-size: 1rem; color: var(--grafite); }
  .mesa { --alto: clamp(150px, 30dvh, 280px); padding: 4px 8px 12px; }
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
  .abrir { width: 100%; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; }
  .abrir:focus-visible { outline: 2px solid var(--foco); outline-offset: 2px; border-radius: 6px; }
  .abrir .lado + :global(svg) { flex: none; margin-left: -7px; color: var(--grafite); }
  /* a mesma peça das outras linhas, em leque: aqui dentro há várias */
  .pecas { position: relative; flex: none; width: 20px; height: 28px; }
  .pecas::before, .pecas::after { content: ""; position: absolute; inset: 0; border: 2px solid var(--campo); border-radius: 5px; background: var(--papel); }
  .pecas::before { rotate: 12deg; translate: 4px 1px; }
  .ja { margin: -4px 0 8px; scroll-margin-bottom: 150px; }
  .lado { font-size: 0.90625rem; color: var(--grafite); }
  /* embaixo do campo cabe a linha "Já existe pronta", que aparece enquanto se escreve, sem ficar atrás do botão */
  .qual { scroll-margin-bottom: 200px; width: 100%; min-height: 54px; margin: 2px 0 12px; padding: 12px 15px; border: 1.5px solid var(--campo); border-radius: 13px; background: var(--superficie); color: var(--tinta); font: inherit; font-size: 1rem; }
  .qual:focus-visible { outline: 2px solid var(--foco); border-color: var(--foco); }
  .qual::placeholder { color: var(--grafite); opacity: 1; }
  .v-erro { margin: 0; }
  /* o botão fica no polegar, com a lista rolando por trás */
  .pe { position: sticky; bottom: 0; z-index: 2; margin: auto calc(-1 * var(--beira)) 0; padding: 10px var(--beira) calc(10px + env(safe-area-inset-bottom)); background: var(--papel); }
  .vindo { min-height: 62px; display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 2px 14px; font-size: 0.9375rem; color: var(--grafite); }
  .vindo progress { grid-column: 1 / -1; width: 100%; height: 8px; appearance: none; border: 0; border-radius: 4px; overflow: hidden; background: var(--superficie-2); }
  .vindo progress::-webkit-progress-bar { background: var(--superficie-2); }
  .vindo progress::-webkit-progress-value { background: var(--marca); transition: width 140ms linear; }
  .vindo progress::-moz-progress-bar { background: var(--marca); }
  /* a linha guarda o lugar: escolher uma língua não empurra o botão */
  .pesa { min-height: 44px; margin: 0; display: grid; place-items: center; text-align: center; }
  .caminhos { display: grid; gap: 10px; }
  .caminhos .v-erro { margin-top: 6px; }
  /* no celular as línguas ficam lado a lado, e a lista inteira aparece de uma vez, até no navegador com as barras à vista:
     em fila, as matérias prontas ficavam escondidas embaixo do botão */
  @media (max-width: 56.24em) {
    .mesa { --alto: clamp(6.25rem, calc(100dvh - 32rem), min(30dvh, 280px)); }
    :global(:root:not([data-letra-grande])) ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 18px; }
    .larga, li:has(.comprida) { grid-column: 1 / -1; }
    .linha { min-height: 54px; }
    .linha:not(.abrir, .comprida) { gap: 13px; }
    .linha .nome { line-height: 1.15; }
  }
  @media (max-width: 56.24em) and (max-height: 46em) { .mesa { --letra: 1.3125rem; padding-bottom: 8px; } .mesa :global(.folha) { padding: 14px 48px 12px 18px; gap: 8px; } .boas-vindas { gap: 14px; padding-top: 14px; } .caminhos { gap: 8px; } }
  /* aparelho baixo: a lista vale mais que o exemplo */
  @media (max-width: 56.24em) and (max-height: 40.5em) { .mesa { display: none; } }
  /* janela baixa no computador: a lista em duas colunas, para o título não encostar na marca */
  @media (min-width: 56.25em) and (max-height: 50em) { ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 28px; } .larga, li:has(.comprida) { grid-column: 1 / -1; } }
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
    .linha:hover .peca, .abrir:hover .pecas::before, .abrir:hover .pecas::after { border-color: var(--tinta); }
    .linha:hover input:checked + .peca { border-color: var(--marca); }
    .pe { position: static; margin: 12px 0 0; padding: 0; display: flex; align-items: center; gap: 10px; }
    .pe > .pesa { white-space: nowrap; }
    .vindo { flex: 1; }
  }
</style>
