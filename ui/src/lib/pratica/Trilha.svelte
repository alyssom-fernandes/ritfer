<!--
  Ritfer: a Trilha, uma sequência de capacidades ("consigo me apresentar", "consigo pedir no
  café"...). Cada capacidade tem passos (um diálogo, um contraste, uma fala, uma história) e só
  conta como dominada com evidência: 80% de acerto nas últimas tentativas de cada passo. A
  trilha é aberta: dá para pular para qualquer capacidade.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import Dica from "../Dica.svelte";
  import Icone from "../Icone.svelte";
  import { lingua } from "../lingua/atual.svelte";
  import NaLingua from "../lingua/NaLingua.svelte";
  import { capacidades, type Capacidade, type Passo } from "./conteudo";
  import { destinoDoPasso, estadosDaTrilha, nomeDoPasso, nomesDosPassos, passoNaLingua, primeiroAberto, TIPO } from "./passos";
  import { registrarMarco } from "../marcos";
  import { feito, PONTOS, type EstadoPasso } from "./dominio";

  let { onabrir }: { onabrir: (ex: string, arg?: string) => void } = $props();
  let caps = $state<Capacidade[]>([]);
  let estados = $state<Map<string, EstadoPasso[]>>(new Map());
  let nomes = $state<Map<string, string>>(new Map());
  let aberta = $state<string | null>(null);
  let erro = $state("");

  onMount(async () => {
    try {
      const [cs, ns] = await Promise.all([capacidades(), nomesDosPassos()]);
      caps = cs;
      nomes = ns;
      estados = await estadosDaTrilha(cs);
      const ests = cs.map((c) => estados.get(c.id) ?? []);
      // marco real: a primeira vez que cada capacidade aparece com todos os passos feitos
      cs.forEach((c, n) => { if (ests[n].length && ests[n].every(feito)) registrarMarco(`capacidade:${c.id}`, `Capacidade concluída: ${c.titulo}`); });
      // de volta de um passo: a mesma capacidade aberta e a mesma altura da página
      const g = guardada();
      aberta = g && cs.some((c) => c.id === g.aberta) ? g.aberta : cs.find((c) => !(ests[cs.indexOf(c)].every(feito)))?.id ?? null;
      if (g) { sessionStorage.removeItem(CHAVE); await tick(); scrollTo(0, g.altura); }
    } catch (e) { erro = (e as Error).message; }
  });

  const rotulo = (p: Passo) => nomeDoPasso(p, nomes);
  const CHAVE = "ritfer:trilha-onde";
  function guardada(): { aberta: string; altura: number } | null {
    try { return JSON.parse(sessionStorage.getItem(CHAVE) ?? "null"); } catch { return null; }
  }
  function abrirPasso(p: Passo, c: Capacidade) {
    try { sessionStorage.setItem(CHAVE, JSON.stringify({ aberta: c.id, altura: scrollY })); } catch { /* volta ao topo */ }
    onabrir(...destinoDoPasso(p, c));
  }
  // o estado diz também o que falta para o passo contar
  const FALTA: Record<Passo["tipo"], string> = {
    dialogo: "conta quando 8 em cada 10 falas saem", situacao: "conta com 8 em cada 10 respostas no jeito comum", contraste: "conta com 5 respostas ou mais e 80% certas",
    fala: "conta quando você consegue responder", texto: "conta quando você acerta 70% das perguntas", proprio: "conta com 6 respostas ou mais e 80% certas",
  };
  function estadoDe(p: Passo, e: EstadoPasso | undefined): string {
    if (e === "dominado") return "dominado";
    if (e === "proficiente") return "firme";
    if (e === "familiar") return `quase lá: ${FALTA[p.tipo]}`;
    if (e === "tentou") return `começado: ${FALTA[p.tipo]}`;
    return "não começado";
  }
  const dominadas = $derived(caps.filter((c) => estados.get(c.id)?.every(feito)).length);
  /** o próximo passo: o primeiro que ainda não está firme, na ordem da trilha */
  const proximo = $derived(estados.size ? primeiroAberto(caps, estados) : null);
  const cheio = (e: EstadoPasso | undefined) => (e === "tentou" ? 25 : PONTOS[e ?? "nao-iniciado"]);
</script>

<div class="v-pagina trilha">
  <h2 class="so-leitor">Trilha</h2>
  {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
  {#if proximo && estados.size}
    <button class="v-destaque" onclick={() => abrirPasso(proximo.p, proximo.c)}><strong lang={passoNaLingua(proximo.p) ? lingua.id : undefined}>{#if passoNaLingua(proximo.p)}<NaLingua t={rotulo(proximo.p)} />{:else}{rotulo(proximo.p)}{/if}</strong><span>{TIPO[proximo.p.tipo]}. Próximo passo de “{proximo.c.titulo}”.</span><b class="ir">Começar</b></button>
  {/if}
  <h2 class="com-dica">{dominadas ? "O que você já consegue" : "O que você vai conseguir"} <Dica rotulo="Como funciona a trilha" texto="Cada capacidade junta alguns exercícios. A peça de cada passo enche com as suas últimas tentativas: um pouco quando você tentou, metade de 60% a 79% de acerto, quase toda com 80% ou mais (o passo conta como firme) e inteira quando você repete isso pelo menos 2 dias depois. Ela também esvazia se você errar. Dá para começar por qualquer uma." /></h2>
  {#if caps.length}
    <!-- a trilha inteira de uma vez: cada peça é uma capacidade -->
    <div class="resumo"><strong>{dominadas || caps.length}</strong><span>{dominadas ? `de ${caps.length} capacidades firmes` : "capacidades para construir"}</span></div>
    <div class="todas" aria-hidden="true">{#each caps as c (c.id)}{@const es = estados.get(c.id) ?? []}<i class="peca" class:feita={c.passos.length > 0 && es.filter(feito).length === c.passos.length} class:meio={es.some(feito)}></i>{/each}</div>
  {/if}
  <ol class="caps">
    {#each caps as c (c.id)}
      {@const es = estados.get(c.id) ?? []}
      <li class="cap">
        <button class="cabeca" onclick={() => (aberta = aberta === c.id ? null : c.id)} aria-expanded={aberta === c.id}>
          <span class="dentro"><b>{c.titulo}</b><em>{c.nivel}, {es.filter(feito).length} de {c.passos.length} passos firmes</em></span>
          <span class="pecas" aria-hidden="true">{#each c.passos as _, k (k)}<i style:--p="{cheio(es[k])}%" class:toda={es[k] === "dominado"}></i>{/each}</span>
        </button>
        {#if aberta === c.id}
          <ul class="passos">
            {#each c.passos as p, k (k)}
              <li><button class="passo" onclick={() => abrirPasso(p, c)}>
                <span class="pecas" aria-hidden="true"><i style:--p="{cheio(es[k])}%" class:toda={es[k] === "dominado"}></i></span>
                <span class="dentro"><b lang={passoNaLingua(p) ? lingua.id : undefined}>{#if passoNaLingua(p)}<NaLingua t={rotulo(p)} />{:else}{rotulo(p)}{/if}</b><em>{TIPO[p.tipo]}, {estadoDe(p, es[k])}</em></span>
                <Icone nome="seta" tamanho={18} />
              </button></li>
            {/each}
          </ul>
        {/if}
      </li>
    {/each}
  </ol>
</div>

<style>
  .resumo { display: flex; align-items: baseline; gap: 10px; margin: 2px 0 14px; font-size: 17px; font-weight: 640; }
  .resumo strong { font-size: 60px; line-height: 0.95; font-weight: 760; font-stretch: 112%; letter-spacing: -0.045em; }
  .todas { display: grid; grid-template-columns: repeat(15, minmax(0, 17px)); gap: 6px; margin-bottom: 18px; }
  .todas .peca { width: auto; height: auto; aspect-ratio: 17 / 24; border-width: 2px; border-radius: 4.5px; border-color: var(--campo); transform: none; }
  .todas .meio { border-color: var(--peca); }
  .todas .feita { background: var(--peca); border-color: var(--peca); }
  .caps, .passos { list-style: none; margin: 0; padding: 0; }
  .cap { border-bottom: 1px solid var(--linha); }
  .cabeca, .passo { width: 100%; display: flex; align-items: center; gap: 14px; padding: 14px 0; border: 0; background: none; color: var(--tinta); font: inherit; text-align: left; cursor: pointer; }
  .cabeca { min-height: 84px; }
  .dentro { flex: 1; min-width: 0; }
  .dentro b { display: block; font-size: 18px; line-height: 1.25; font-weight: 660; text-wrap: balance; }
  .dentro em { display: block; margin-top: 4px; font-style: normal; font-size: 14px; color: var(--grafite); }
  .passos { padding: 0 0 12px 8px; }
  .passo { min-height: 58px; padding: 8px 0; }
  .passo b { font-size: 16px; font-weight: 600; }
  .passo em { margin-top: 1px; }
  .passo :global(.icone) { color: var(--grafite); }
  .pecas { flex: none; display: flex; gap: 4px; }
  .pecas i { width: 13px; height: 18px; border: 1.5px solid var(--grafite); border-radius: 3.5px; background: linear-gradient(var(--grafite), var(--grafite)) 0 100% / 100% var(--p) no-repeat; }
  .pecas .toda { background: var(--marca); border-color: var(--marca); }
  @media (hover: hover) { .cabeca:hover, .passo:hover { background: var(--ritmo-suave); } }
  @media (max-width: 21.9em) { .cabeca .pecas { gap: 3px; } .cabeca .pecas i { width: 10px; height: 14px; } }
</style>
