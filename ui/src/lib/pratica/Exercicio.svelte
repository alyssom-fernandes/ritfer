<!--
  A casca de cada exercício da prática: o "voltar", o título com o "?", o progresso da rodada
  (texto e barra) e o botão dos sons de retorno, que fica à vista no próprio exercício.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { getContext, onMount, tick, untrack, type Snippet } from "svelte";
  import Dica from "../Dica.svelte";
  import Icone from "../Icone.svelte";
  import { parar } from "./audio";
  import { gravarNivelSom, nivelSom, type NivelSom } from "../sons";
  import { imersao } from "../imersao.svelte";
  import { camada } from "../voltar";
  import { ondeInstalarVoz } from "../voz";
  import { lingua } from "../lingua/atual.svelte";
  import { semSom } from "./semSom.svelte";
  import { teclado } from "../lingua/exercicios/tela";

  // com o teclado do celular aberto, a altura útil é a da parte à vista, e não a da tela
  let alto = $state(0);
  /** a altura do aviso de som, que a mesa e a conversa descontam da delas */
  let altoAviso = $state(0);
  onMount(() => {
    const v = window.visualViewport;
    if (!v) return;
    const medir = () => (alto = v.scale > 1.01 ? alto : Math.round(v.height));
    medir();
    v.addEventListener("resize", medir);
    return () => v.removeEventListener("resize", medir);
  });

  onMount(() => { if (naLicao) return; semSom.limpar(); return () => semSom.limpar(); });
  let tentando = $state(false);
  // o aviso inteiro sai uma vez por exercício; nos passos seguintes, com o mesmo motivo, basta uma linha
  let dito = $state<string | null>(null), mostrado: string | null = null;
  $effect(() => { const m = semSom.motivo; if (m) mostrado = m; else if (mostrado) { dito = mostrado; mostrado = null; } });
  const curto = $derived(!!semSom.motivo && semSom.motivo === dito);
  async function tentarSom() { tentando = true; await semSom.tentar().catch(() => {}); tentando = false; }

  let { titulo, dica = "", voltar = "Praticar", onvoltar, progresso = "", pular, raiz = false, teclas = false, children, lado }: {
    /** exercícios de falar: Espaço grava e para, Enter é o botão principal */
    teclas?: boolean;
    /** a própria lição pronta, e não um exercício dentro dela */
    raiz?: boolean;
    /** a pergunta de agora só existe com o som: sem ele, dá para passar adiante sem contar */
    pular?: () => void;
    titulo: string; dica?: string; voltar?: string; onvoltar: () => void; progresso?: string;
    children: Snippet; lado?: Snippet;
  } = $props();
  // dentro da lição pronta, a moldura é a dela: daqui fica só o miolo
  const naLicao = getContext<boolean | undefined>("ritfer:licao") && !untrack(() => raiz);
  onMount(() => (naLicao ? undefined : imersao.entrar()));
  function sair() { parar(); onvoltar(); }
  // o voltar do sistema faz o mesmo que o botão do topo; se ele só saiu de uma vista de dentro (dos
  // níveis para a rodada, por exemplo), o exercício continua aberto e volta a ser uma camada
  onMount(() => {
    if (naLicao) return;
    let vivo = true, fechar: () => void;
    const abrir = () => { fechar = camada(() => { sair(); void tick().then(() => { if (vivo) abrir(); }); }); };
    abrir();
    return () => { vivo = false; fechar(); };
  });
  // aberto pela Trilha: o "voltar" para o hub diz Trilha (e o Praticar devolve à Trilha)
  const origem = getContext<{ rotulo: string } | undefined>("ritfer:origem-exercicio");
  const rotuloVoltar = $derived(voltar === "Praticar" && origem ? origem.rotulo : voltar);

  // "3 de 10" vira também o trilho de peças (ou a barra, numa rodada comprida): a parte feita é a
  // anterior à atual. Fora das revisões a peça fica reta
  const passo = $derived.by(() => {
    const m = /^(\d+) de (\d+)/.exec(progresso);
    return m && +m[2] > 0 ? { feitos: Math.min(+m[2], +m[1] - 1), total: +m[2] } : null;
  });

  let som = $state<NivelSom>(nivelSom());
  const PROXIMO: Record<NivelSom, NivelSom> = { desligado: "discreto", discreto: "claro", claro: "desligado" };
  const ROTULO: Record<NivelSom, string> = { desligado: "Sons desligados", discreto: "Sons discretos", claro: "Sons claros" };
  function trocarSom() { som = PROXIMO[som]; gravarNivelSom(som); }

  let caixa = $state<HTMLElement>();
  function tecla(e: KeyboardEvent) {
    if (!teclas || !caixa || document.querySelector("dialog[open]")) return;
    const achar = (q: string) => [...caixa!.querySelectorAll<HTMLElement>(q)].find((x) => x.checkVisibility() && !(x as HTMLButtonElement).disabled);
    const grava = achar(".v-grava"), segue = achar("[data-enter]") ?? achar(".v-grande");
    teclado(e, { espaco: grava && (() => grava.click()), enter: segue && (() => segue.click()) });
  }
</script>

<svelte:window onkeydown={tecla} />

{#if naLicao}{@render children()}{:else}
<div class="v-ex" bind:this={caixa} style:--alto={alto ? `${alto}px` : undefined} style:--aviso={semSom.motivo && altoAviso ? `${altoAviso + 16}px` : undefined}>
  <header class="cab">
    <button class="volta" onclick={sair}><Icone nome="voltar" tamanho={20} /><span>{rotuloVoltar}</span></button>
    <h1 tabindex="-1"><span>{titulo}</span>{#if dica}<Dica rotulo="Sobre {titulo}" texto={dica} />{/if}</h1>
    <button class="som" onclick={trocarSom} title="{ROTULO[som]}. Só os toques de acerto e erro; a voz não muda."
      aria-label="{ROTULO[som]}. Trocar o nível dos sons de acerto e erro"><Icone nome={som === "desligado" ? "sem-som" : "som"} tamanho={22} /></button>
  </header>
  {#if progresso}
    <div class="trilho">
      {#if passo && passo.total <= 20}
        <span class="pecas" class:muitas={passo.total > 14} aria-hidden="true">{#each { length: passo.total } as _, k (k)}<i class="peca" class:feita={k < passo.feitos} class:agora={k === passo.feitos}></i>{/each}</span>
      {:else if passo}
        <span class="fio" aria-hidden="true"><i style:transform="scaleX({passo.feitos / passo.total})"></i></span>
      {/if}
      <span class="n" aria-live="polite">{progresso}</span>
    </div>
  {/if}
  {#if semSom.motivo}
    <div class="sem-som" class:curto role="alert" bind:offsetHeight={altoAviso}>
      <p>{curto ? (semSom.motivo === "rede" ? "Sem internet." : semSom.motivo === "voz" ? `Sem voz em ${lingua.nome.toLowerCase()}.` : "Falta este áudio.")
        : semSom.motivo === "rede" ? "Sem internet: o áudio não chegou."
        : semSom.motivo === "voz" ? `Este aparelho não tem voz em ${lingua.nome}. ${ondeInstalarVoz()}` : "Falta o áudio desta frase."}{#if pular}{" "}Esta pergunta não conta.{/if}</p>
      <div><button class="v-elo" onclick={tentarSom} disabled={tentando}>Tentar de novo</button>
        {#if pular}<button class="v-elo" onclick={() => { semSom.limpar(); pular!(); }}>Pular sem contar</button>{/if}</div>
    </div>
  {/if}
  {#if lado}
    <div class="com-painel corpo-ex">
      <div class="coluna-ex">{@render children()}</div>
      <aside class="painel">{@render lado()}</aside>
    </div>
  {:else}
    <div class="coluna-ex corpo-ex unica">{@render children()}</div>
  {/if}
</div>
{/if}

<style>
  .v-ex { max-width: 560px; min-height: var(--alto, 100dvh); margin: 0 auto; padding: env(safe-area-inset-top) 0 calc(24px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; }
  .cab { display: grid; grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) minmax(max-content, 1fr); gap: 4px; align-items: center; padding: 8px 10px 0; }
  .cab button { min-width: 44px; height: 44px; padding: 0 8px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; border: 0; border-radius: var(--r-controle); background: none; color: var(--grafite); font-size: 1rem; font-weight: 620; cursor: pointer; }
  @media (hover: hover) { .cab button:hover { color: var(--tinta); background: var(--ritmo-suave); } }
  .cab .volta { justify-self: start; white-space: nowrap; }
  .cab .som { justify-self: end; }
  h1 { margin: 0; display: flex; align-items: center; gap: 2px; min-width: 0; font-size: 0.9375rem; font-weight: 640; font-stretch: 100%; letter-spacing: 0; line-height: 1.2; text-align: center; text-wrap: balance; }
  .trilho { display: flex; align-items: center; gap: 7px; min-height: 30px; padding: 8px var(--beira) 0; }
  .pecas { flex: 0 1 auto; min-width: 0; display: flex; gap: 7px; }
  .pecas .peca { flex: 0 1 11px; min-width: 0; }
  .muitas { flex: 1; gap: 4px; }
  .muitas .peca { width: auto; height: 14px; }
  .peca.feita { transform: none; }
  .fio { flex: 1; height: 5px; border-radius: 3px; background: var(--linha); overflow: hidden; }
  .fio i { display: block; height: 100%; background: var(--marca); transform-origin: 0 0; transition: transform var(--d-media) var(--mola); }
  .n { margin-left: auto; padding-left: 8px; font-size: 0.875rem; color: var(--grafite); white-space: nowrap; }
  .sem-som { margin: 12px var(--beira) 0; padding: 10px 16px 2px; border-radius: 13px; background: var(--superficie); font-size: 1rem; line-height: 1.4; }
  .sem-som p { margin: 0; }
  .sem-som div { display: flex; flex-wrap: wrap; gap: 0 22px; }
  .sem-som.curto { padding-block: 0; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 14px; }
  .corpo-ex { flex: 1; padding: 26px var(--beira) 0; }
  .coluna-ex { display: grid; gap: 22px; align-content: start; min-width: 0; }
  /* a mesa e o fim da rodada ocupam a tela inteira */
  .coluna-ex:has(> :global(:is(.mesa, .fim):only-child)) { align-content: stretch; grid-template-rows: 1fr; }
  .corpo-ex:has(> :global(.mesa)) { padding: 14px var(--beira) 0; }
  :global(:root[data-apertada]) .v-ex { --beira: 14px; }
  /* com a letra do aparelho bem maior, o título fica com a linha: voltar vira só o ícone, com o nome para o leitor de tela */
  :global(:root[data-letra-grande]) .cab { grid-template-columns: max-content minmax(0, 1fr) max-content; }
  :global(:root[data-letra-grande]) .volta > span { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  :global(:root[data-letra-grande]) h1 > span { min-width: 0; }
  /* tela baixa (celular pequeno, ou com a barra do navegador): o andamento sobe para a linha do alto, no lugar do título */
  @media (max-height: 38.75em) and (max-width: 44.99em) {
    .v-ex:has(> .trilho) { position: relative; padding-bottom: calc(14px + env(safe-area-inset-bottom)); }
    .v-ex:has(> .trilho) .cab { grid-template-columns: max-content minmax(0, 1fr) max-content; gap: 0; }
    .v-ex:has(> .trilho) h1 { justify-content: flex-end; }
    .v-ex:has(> .trilho) :is(.volta, h1) > span, .n { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .trilho { position: absolute; top: calc(8px + env(safe-area-inset-top)); left: 60px; right: 104px; min-height: 44px; padding: 0; }
    .pecas { gap: 4px; }
    .corpo-ex:has(> :global(.mesa)) { padding-top: 8px; }
    .sem-som { margin-top: 6px; padding: 3px 14px 0; font-size: 0.9375rem; line-height: 1.3; }
    .sem-som.curto { margin-top: 2px; padding-block: 0; }
  }
  /* no computador, a tela inteira é do exercício: o topo vai de ponta a ponta, com o andamento à direita */
  @media (min-width: 68.75em) {
    .v-ex { position: relative; max-width: none; min-height: 100dvh; padding: 0 0 32px; }
    .cab { grid-template-columns: max-content minmax(0, 1fr) max-content; gap: 10px; padding: 14px 32px 0; }
    h1 { justify-content: flex-start; padding-right: 480px; font-size: 1rem; font-weight: 700; text-align: left; }
    .trilho { position: absolute; top: 14px; right: 88px; min-height: 44px; padding: 0; }
    .muitas .peca { flex: none; width: 11px; height: 16px; }
    .fio { flex: none; width: 200px; }
    .corpo-ex { width: 100%; max-width: 764px; margin: 0 auto; padding: 34px 22px 0; }
    .corpo-ex:has(:global(.mesa)) { max-width: clamp(764px, 37.5vw + 44px, 1084px); padding-top: 28px; }
    .com-painel { max-width: 1124px; }
    .sem-som { width: calc(100% - 44px); max-width: clamp(720px, 37.5vw, 1040px); margin: 14px auto 0; padding: 4px 18px; display: flex; align-items: center; gap: 0 26px; }
    .sem-som p { flex: 1; }
    .sem-som div { flex-wrap: nowrap; white-space: nowrap; }
  }
</style>
