<!--
  Ritfer: a área da língua que a pessoa estuda, com quatro abas: Trilha (capacidades em ordem, com domínio medido), Ler (a biblioteca e o leitor), Praticar (os exercícios
  de ouvir, gramática, escrita e fala) e Cartões (os baralhos dela). Os cartões não dependem do pacote da língua:
  sem ele no aparelho, a página abre neles, e as outras abas oferecem baixar.
  A aba escolhida fica guardada neste aparelho, uma por língua.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import Ler from "./Ler.svelte";
  import Baralhos from "./Baralhos.svelte";
  import Abas from "../lib/Abas.svelte";
  import Preparar from "../lib/lingua/Preparar.svelte";
  import { lingua } from "../lib/lingua/atual.svelte";
  import { lerMaterias, materias } from "../lib/materias.svelte";
  import { disponiveis, instalado } from "../lib/lingua/pacotes";
  import { jaEstudava } from "../lib/lingua/migracao";
  import { parar } from "../lib/pratica/audio";
  import { aplicarVersaoNova, recarregarParaAtualizar } from "../lib/wasm";
  import type { TextoDeFora } from "../lib/idioma/textoDeFora";
  // a prática e a trilha vêm sob demanda: o pacote da abertura do app fica menor. Se o pedaço não
  // vier (o app ficou aberto durante uma publicação e o nome antigo saiu do ar), o app recarrega
  // na versão nova; se já recarregou há pouco, a aba mostra o erro com "Tentar de novo".
  let atualizando = $state(false);
  const sobDemanda = <T,>(carregar: () => Promise<T>) => () => carregar().catch((e) => {
    atualizando = recarregarParaAtualizar();
    throw e;
  });
  const carregarPraticar = sobDemanda(() => import("../lib/pratica/Praticar.svelte"));
  const carregarTrilha = sobDemanda(() => import("../lib/pratica/Trilha.svelte"));
  // com a página já aberta, as outras abas vêm antes do toque; se não vierem, o toque tenta de novo
  const adianta = setTimeout(() => { void import("../lib/pratica/Praticar.svelte").catch(() => {}); void import("../lib/pratica/Trilha.svelte").catch(() => {}); }, 1200);
  onDestroy(() => clearTimeout(adianta));

  type Aba = "ler" | "praticar" | "trilha" | "cartoes";
  const ABAS: { id: Aba; rotulo: string }[] = [
    { id: "trilha", rotulo: "Trilha" }, { id: "ler", rotulo: "Ler" }, { id: "praticar", rotulo: "Praticar" }, { id: "cartoes", rotulo: "Cartões" },
  ];
  // a primeira chave é de quando só havia inglês, e ainda diz que a pessoa já estudava (lib/lingua/migracao.ts)
  const chave = () => `ritfer:aba:${lingua.id}`;
  const lerAba = () => { try { return (localStorage.getItem(chave()) ?? (lingua.id === "en" ? localStorage.getItem("ritfer-ingles-aba") : null)) as Aba | null; } catch { return null; } };
  let { abaInicial = null, prova = null, onprova, exercicio = null, deFora = null, onrecebido, onhoje, onestudar, onnovo, onoclusao, mudou = 0 }: {
    abaInicial?: Aba | null; exercicio?: string | null;
    /** abre a prova deste baralho, na aba Cartões */ prova?: number | null; onprova?: import("svelte").ComponentProps<typeof Baralhos>["onprova"];
    /** um texto que chegou de fora (#ler=): abre direto no leitor */
    deFora?: TextoDeFora | null; onrecebido?: () => void;
    /** volta ao Hoje, quando foi ele que abriu o exercício */ onhoje?: () => void;
    onestudar: import("svelte").ComponentProps<typeof Baralhos>["onestudar"]; onnovo?: (varios?: boolean) => void; onoclusao?: () => void; mudou?: number;
  } = $props();
  let escolhendo = $state(false);
  // a língua recém-escolhida entra na lista das matérias
  $effect(() => { if (!escolhendo) void lerMaterias().catch(() => {}); });
  const guardada = lerAba();
  let aba = $state<Aba>(untrack(() => (deFora ? "ler" : exercicio ? "praticar" : abaInicial)) ?? (ABAS.some((a) => a.id === guardada) ? guardada! : "trilha"));
  /** o pacote da língua: no aparelho (ou já vindo), por baixar, ou ainda não existe para esta língua */
  let pacote = $state<"vendo" | "aqui" | "falta" | "nenhum">("vendo");
  $effect(() => {
    const l = lingua.id;
    void (async () => {
      const aqui = !!(await instalado(l).catch(() => null)) || (await jaEstudava(l));
      const ha = aqui || (await disponiveis()).some((d) => d.lingua === l);
      if (l !== lingua.id) return;
      const tem = aqui ? "aqui" : ha ? "falta" : "nenhum";
      pacote = tem;
      if (tem !== "aqui" && !exercicio && !deFora && !abaInicial && !guardada && (tem === "nenhum" || materias.achar(l)?.total)) aba = "cartoes";
    })();
  });
  /** o nível de palavras da pessoa, quando ela já fez o teste ou escolheu um */
  let nivel = $state("");
  $effect(() => {
    const l = lingua.id;
    if (pacote !== "aqui") { nivel = ""; return; }
    void Promise.all([import("../lib/pratica/nivel"), import("../lib/pratica/conteudo")]).then(async ([n, c]) => { const x = await n.nivelGuardado(); if (l === lingua.id) nivel = x ? c.nivelDe(x) : ""; }).catch(() => {});
  });
  /** pedido de abrir um exercício (da trilha ou de outra tela) */
  // um exercício pedido de fora (a sessão do dia, no Hoje) abre direto na aba Praticar
  const pedidoFora = untrack(() => exercicio);
  let pedido = $state<{ ex: string; arg?: string; n: number; de?: "trilha" | "hoje" | "ler" } | null>(pedidoFora ? { ex: pedidoFora, n: 1, de: "hoje" } : null);

  /** o texto aberto no leitor quando um exercício saiu dele (para voltar ao mesmo texto) */
  let textoDoLer = $state<string | null>(null);
  function escolher(a: Aba) {
    parar();
    aba = a;
    try { localStorage.setItem(chave(), a); } catch { /* vale só agora */ }
  }
  /** indo direto a um exercício, o título e as abas não piscam antes dele. Se ele não abrir logo, voltam: a pessoa precisa de uma saída */
  let abrindo = $state(!!pedidoFora), prazo: ReturnType<typeof setTimeout> | undefined;
  function vaiAbrir() { abrindo = true; clearTimeout(prazo); prazo = setTimeout(() => (abrindo = false), 900); }
  if (pedidoFora) vaiAbrir();
  onDestroy(() => clearTimeout(prazo));
  function abrirExercicio(ex: string, arg?: string) {
    vaiAbrir();
    pedido = { ex, arg, n: (pedido?.n ?? 0) + 1, de: "trilha" };
    escolher("praticar");
  }
</script>

{#snippet semAba()}
  <div class="sem-aba" role="status">
    {#if atualizando}<p>Atualizando o app…</p>
    {:else}<p>Não deu para abrir esta aba.</p><button class="botao" onclick={() => void aplicarVersaoNova()}>Tentar de novo</button>{/if}
  </div>
{/snippet}

<div class="ingles" class:abrindo={abrindo && aba === "praticar" && (pacote === "vendo" || pacote === "aqui")}>
  <header class="faixa">
    <h1 tabindex="-1">{escolhendo ? "Línguas" : lingua.titulo}{#if nivel && !escolhendo}{" "}<span>{nivel}</span>{/if}</h1>
    {#if !escolhendo && pacote !== "nenhum"}<Abas abas={ABAS} {aba} rotulo={lingua.titulo} prefixo="aba-ingles" painel="painel-ingles" onescolher={(a) => { textoDoLer = null; escolher(a); }} />{/if}
  </header>
  <div id="painel-ingles" role={escolhendo ? undefined : "tabpanel"} aria-labelledby={escolhendo ? undefined : `aba-ingles-${aba}`}>
    {#if aba === "cartoes"}
      <Baralhos materia={lingua.id} embutido {prova} {onprova} {onestudar} {mudou} {onnovo} {onoclusao} />
    {:else}
    <Preparar bind:escolhendo>
    {#if aba === "ler"}
      <Ler abrirTexto={textoDoLer} {deFora} {onrecebido} onpraticar={(ex, arg, texto) => { textoDoLer = texto ?? null; pedido = { ex, arg, n: (pedido?.n ?? 0) + 1, de: "ler" }; escolher("praticar"); }} />
    {:else if aba === "praticar"}
      {#key pedido?.n}
        {#await carregarPraticar() then m}<m.default {pedido} {onhoje} ontrilha={() => { pedido = null; escolher("trilha"); }} onler={() => { pedido = null; escolher("ler"); }} />{:catch}{@render semAba()}{/await}
      {/key}
    {:else}
      {#await carregarTrilha() then m}<m.default onabrir={abrirExercicio} />{:catch}{@render semAba()}{/await}
    {/if}
    </Preparar>
    {/if}
  </div>
</div>

<style>
  /* o título da área e as abas; o conteúdo começa logo abaixo */
  .faixa { max-width: var(--coluna); margin: 0 auto; padding: 14px 22px 0; }
  .faixa h1 { margin: 6px 0 8px; font-size: min(1.9375rem, 9.69vw); line-height: 1.1; font-weight: 760; font-stretch: 112%; letter-spacing: -0.022em; }
  .faixa h1 span { font-weight: 420; color: var(--grafite); }
  .ingles :global(#painel-ingles > .v-pagina) { padding-top: 22px; }
  /* com um exercício ou um texto aberto, o título e as abas saem: o "voltar" basta */
  :global(.app.imersivo) .faixa { display: none; }
  .abrindo > * { visibility: hidden; }
  :global(.app.imersivo) .abrindo > * { visibility: visible; }
  .sem-aba { display: grid; justify-items: start; gap: var(--e3); padding: var(--e6) clamp(var(--e5), 3vw, var(--e7)); color: var(--grafite); }
  .sem-aba p { margin: 0; }
  @media (min-width: 68.75em) {
    .faixa { max-width: none; margin: 0; padding: 40px var(--margem) 0; }
    .faixa h1 { margin: 0 0 10px; font-size: 2.375rem; }
  }
</style>
