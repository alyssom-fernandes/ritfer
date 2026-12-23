<!--
  A casca de cada exercício da prática: o "voltar", o título com o "?", o progresso da rodada
  (texto e barra) e o botão dos sons de retorno, que fica à vista no próprio exercício.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { getContext, onMount, tick, type Snippet } from "svelte";
  import Dica from "../Dica.svelte";
  import Icone from "../Icone.svelte";
  import { parar } from "./audio";
  import { gravarNivelSom, nivelSom, type NivelSom } from "../sons";
  import { imersao } from "../imersao.svelte";
  import { camada } from "../voltar";
  import { ondeInstalarVoz } from "../voz";
  import { lingua } from "../lingua/atual.svelte";
  import { semSom } from "./semSom.svelte";

  onMount(() => imersao.entrar());
  // com o teclado do celular aberto, a altura útil é a da parte à vista, e não a da tela
  let alto = $state(0);
  onMount(() => {
    const v = window.visualViewport;
    if (!v) return;
    const medir = () => (alto = v.scale > 1.01 ? alto : Math.round(v.height));
    medir();
    v.addEventListener("resize", medir);
    return () => v.removeEventListener("resize", medir);
  });

  onMount(() => { semSom.limpar(); return () => semSom.limpar(); });
  let tentando = $state(false);
  async function tentarSom() { tentando = true; await semSom.tentar().catch(() => {}); tentando = false; }

  let { titulo, dica = "", voltar = "Praticar", onvoltar, progresso = "", pular, children, lado }: {
    /** a pergunta de agora só existe com o som: sem ele, dá para passar adiante sem contar */
    pular?: () => void;
    titulo: string; dica?: string; voltar?: string; onvoltar: () => void; progresso?: string;
    children: Snippet; lado?: Snippet;
  } = $props();
  function sair() { parar(); onvoltar(); }
  // o voltar do sistema faz o mesmo que o botão do topo; se ele só saiu de uma vista de dentro (dos
  // níveis para a rodada, por exemplo), o exercício continua aberto e volta a ser uma camada
  onMount(() => {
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
</script>

<div class="v-ex" style:--alto={alto ? `${alto}px` : undefined}>
  <header class="cab">
    <button class="volta" onclick={sair}><Icone nome="voltar" tamanho={20} /><span>{rotuloVoltar}</span></button>
    <h1 tabindex="-1">{titulo}{#if dica}<Dica rotulo="Sobre {titulo}" texto={dica} />{/if}</h1>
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
    <div class="sem-som" role="alert">
      <p>{semSom.motivo === "rede" ? `Sem internet: o áudio não chegou.${pular ? " O exercício continua quando ela voltar." : ""}`
        : semSom.motivo === "voz" ? `Este aparelho não tem voz em ${lingua.nome}. ${ondeInstalarVoz()}` : "Falta o áudio desta frase."}{#if pular && semSom.motivo !== "rede"}{" "}Esta pergunta não conta.{/if}</p>
      <div><button class="v-elo" onclick={tentarSom} disabled={tentando}>Tentar de novo</button>
        {#if pular && semSom.motivo !== "rede"}<button class="v-elo" onclick={() => { semSom.limpar(); pular!(); }}>Pular sem contar</button>{/if}</div>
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

<style>
  .v-ex { max-width: 560px; min-height: var(--alto, 100dvh); margin: 0 auto; padding: env(safe-area-inset-top) 0 calc(24px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; }
  .cab { display: grid; grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) minmax(max-content, 1fr); gap: 4px; align-items: center; padding: 8px 10px 0; }
  .cab button { min-width: 44px; height: 44px; padding: 0 8px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; border: 0; border-radius: var(--r-controle); background: none; color: var(--grafite); font-size: 16px; font-weight: 620; cursor: pointer; }
  @media (hover: hover) { .cab button:hover { color: var(--tinta); background: var(--ritmo-suave); } }
  .cab .volta { justify-self: start; white-space: nowrap; }
  .cab .som { justify-self: end; }
  h1 { margin: 0; display: flex; align-items: center; gap: 2px; min-width: 0; font-size: 15px; font-weight: 640; font-stretch: 100%; letter-spacing: 0; line-height: 1.2; text-align: center; text-wrap: balance; }
  .trilho { display: flex; align-items: center; gap: 7px; min-height: 30px; padding: 8px 22px 0; }
  .pecas { display: flex; gap: 7px; }
  .muitas { flex: 1; gap: 4px; }
  .muitas .peca { flex: 0 1 11px; width: auto; height: 14px; }
  .peca.feita { transform: none; }
  .fio { flex: 1; height: 5px; border-radius: 3px; background: var(--linha); overflow: hidden; }
  .fio i { display: block; height: 100%; background: var(--marca); transform-origin: 0 0; transition: transform var(--d-media) var(--mola); }
  .n { margin-left: auto; padding-left: 8px; font-size: 14px; color: var(--grafite); white-space: nowrap; }
  .sem-som { margin: 14px 22px 0; padding: 12px 16px 6px; border-radius: 13px; background: var(--superficie); font-size: 16px; line-height: 1.4; }
  .sem-som p { margin: 0; }
  .sem-som div { display: flex; flex-wrap: wrap; gap: 0 22px; }
  .corpo-ex { flex: 1; padding: 26px 22px 0; }
  .coluna-ex { display: grid; gap: 22px; align-content: start; min-width: 0; }
  /* a mesa e o fim da rodada ocupam a tela inteira */
  .coluna-ex:has(> :global(:is(.mesa, .fim):only-child)) { align-content: stretch; grid-template-rows: 1fr; }
  .corpo-ex:has(> :global(.mesa)) { padding: 14px 22px 0; }
  @media (max-width: 22.5em) { .corpo-ex, .corpo-ex:has(> :global(.mesa)) { padding-inline: 14px; } }
  @media (min-width: 68.75em) {
    .v-ex { max-width: 760px; min-height: 0; padding-bottom: 60px; }
    .v-ex:has(> .com-painel) { max-width: 1080px; }
    .cab { padding: 22px 12px 0; }
    .corpo-ex, .corpo-ex:has(> :global(.mesa)) { padding-top: 34px; }
  }
</style>
