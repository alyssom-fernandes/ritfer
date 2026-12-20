<!--
  Ritfer: a Trilha, uma sequência de capacidades ("consigo me apresentar", "consigo pedir no
  café"...). Cada capacidade tem passos (um diálogo, um contraste, uma fala, uma história) e só
  conta como dominada com evidência: 80% de acerto nas últimas tentativas de cada passo. A
  trilha é aberta: dá para pular para qualquer capacidade.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Dica from "../Dica.svelte";
  import { trilha, contrastes, dialogos, roleplays, perguntas, pares, type Capacidade, type PassoTrilha } from "./conteudo";
  import { registrarMarco } from "../marcos";
  import { estadosDosPassos, eventosEmOrdem, feito, PONTOS, type EstadoPasso } from "./dominio";

  let { onabrir }: { onabrir: (ex: string, arg?: string) => void } = $props();
  let caps = $state<Capacidade[]>([]);
  let estados = $state<Map<string, EstadoPasso[]>>(new Map());
  let nomes = $state<Map<string, string>>(new Map());
  let aberta = $state<string | null>(null);
  let erro = $state("");

  onMount(async () => {
    try {
      const [cs, ct, dl, rp, pg, pr] = await Promise.all([trilha(), contrastes(), dialogos(), roleplays(), perguntas(), pares()]);
      caps = cs;
      nomes = new Map([
        ...ct.map((x) => [`contraste:${x.id}`, x.titulo] as [string, string]),
        ...dl.map((x) => [`dialogo:${x.id}`, x.titulo] as [string, string]),
        ...rp.map((x) => [`roleplay:${x.id}`, x.titulo] as [string, string]),
        ...pg.map((x) => [`fala:${x.id}`, x.en] as [string, string]),
        ...pr.contrastes.map((x) => [`pares:${x.id}`, x.titulo] as [string, string]),
      ]);
      // os eventos lidos uma vez para as 15 capacidades (antes, cada uma lia o depósito inteiro)
      const todos = await eventosEmOrdem();
      const ests = await Promise.all(cs.map((c) => estadosDosPassos(c.passos, todos)));
      estados = new Map(cs.map((c, n) => [c.id, ests[n]]));
      // marco real: a primeira vez que cada capacidade aparece com todos os passos feitos
      cs.forEach((c, n) => { if (ests[n].length && ests[n].every(feito)) registrarMarco(`capacidade:${c.id}`, `Capacidade concluída: ${c.titulo}`); });
      aberta = cs.find((c) => !(ests[cs.indexOf(c)].every(feito)))?.id ?? null;
    } catch (e) { erro = (e as Error).message; }
  });

  const TIPO: Record<PassoTrilha["tipo"], string> = { dialogo: "Diálogo", roleplay: "Situação", contraste: "Gramática", fala: "Falar", historia: "História", pares: "Sons", conectada: "Fala conectada" };
  function rotulo(p: PassoTrilha): string {
    if (p.tipo === "historia") return `Uma história de ${p.tema} (${p.nivel})`;
    if (p.tipo === "conectada") return "Frases da fala rápida";
    return nomes.get(`${p.tipo}:${p.id}`) ?? p.id;
  }
  function abrirPasso(p: PassoTrilha) {
    switch (p.tipo) {
      case "dialogo": return onabrir("dialogos", p.id);
      case "roleplay": return onabrir("roleplay", p.id);
      case "contraste": return onabrir("contrastes", p.id);
      case "fala": return onabrir("fala", p.id);
      case "pares": return onabrir("pares", p.id);
      case "conectada": return onabrir("conectada");
      case "historia": return onabrir("historias", `${p.tema}|${p.nivel}`);
    }
  }
  const ROT_ESTADO: Record<EstadoPasso, string> = { "nao-iniciado": "Não começado", tentou: "Tentou", familiar: "Familiar", proficiente: "Proficiente", dominado: "Dominado" };
  const dominadas = $derived(caps.filter((c) => estados.get(c.id)?.every(feito)).length);
  /** a capacidade em pontos (50 familiar, 80 proficiente, 100 dominado), de 0 a 100 */
  const pontos = (es: EstadoPasso[]) => (es.length ? Math.round(es.reduce((s, e) => s + PONTOS[e], 0) / es.length) : 0);
</script>

<div class="pagina trilha">
  <header class="pagina-cabeca">
    <div>
      <h2 class="so-leitor">Trilha</h2>
      <p class="sub com-dica">{caps.length ? `${dominadas} de ${caps.length} capacidades dominadas` : ""} <Dica rotulo="Como funciona a trilha" texto="Cada capacidade junta alguns exercícios. Cada passo tem um nível, calculado das últimas tentativas: Tentou, Familiar (60 a 79% de acerto), Proficiente (80% ou mais: o passo conta como feito) e Dominado (proficiente de novo pelo menos 2 dias depois). O nível também desce se você errar. A porcentagem da capacidade soma 50, 80 e 100 pontos por passo; clicar em concluir não conta. Dá para começar por qualquer capacidade." /></p>
    </div>
  </header>
  {#if erro}<p role="alert">{erro}</p>{/if}
  <ol class="caps">
    {#each caps as c, n (c.id)}
      {@const es = estados.get(c.id) ?? []}
      {@const feitos = es.filter(feito).length}
      <li class="cap" class:dominada={feitos === c.passos.length && c.passos.length > 0}>
        <button class="cabeca" onclick={() => (aberta = aberta === c.id ? null : c.id)} aria-expanded={aberta === c.id}>
          <span class="num" aria-hidden="true">{feitos === c.passos.length && c.passos.length ? "✓" : n + 1}</span>
          <span class="titulo">{c.titulo}</span>
          <span class="meta">{c.nivel} · {feitos} de {c.passos.length} passos · {pontos(es)}%</span>
          <span class="barra" aria-hidden="true"><span style="width:{pontos(es)}%"></span></span>
        </button>
        {#if aberta === c.id}
          <ul class="passos">
            {#each c.passos as p, k (k)}
              <li>
                <button class="passo" onclick={() => abrirPasso(p)}>
                  <span class="tipo">{TIPO[p.tipo]}</span>
                  <span class="nome" lang={p.tipo === "fala" ? "en" : undefined}>{rotulo(p)}</span>
                  <span class="estado {es[k]}">{ROT_ESTADO[es[k] ?? "nao-iniciado"]}</span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </li>
    {/each}
  </ol>
</div>

<style>
  .caps { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--e2); max-width: 900px; }
  .cap { background: var(--superficie); border-radius: var(--r-palco); box-shadow: var(--sombra-palco); overflow: hidden; }
  .cabeca { width: 100%; font: inherit; color: var(--tinta); background: none; border: 0; cursor: pointer; text-align: left; display: grid; grid-template-columns: 36px 1fr; gap: 2px var(--e3); padding: var(--e3) var(--e4); align-items: center; }
  .cabeca:hover { background: var(--superficie-2); }
  /* título, a linha de progresso embaixo dele (ao lado, ela espremia o título em 3 linhas) e a barra */
  .num { grid-row: span 3; width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; font-weight: 700; background: var(--papel); box-shadow: inset 0 0 0 1px var(--linha-forte); }
  .dominada .num { background: var(--nota-3); color: #fff; box-shadow: none; }
  .titulo { font-weight: 680; font-size: var(--t1); }
  .meta { color: var(--grafite); font-size: var(--t-1); }
  .barra { grid-column: 2; margin-top: 4px; height: 6px; border-radius: 3px; background: var(--ritmo-suave); overflow: hidden; }
  .barra span { display: block; height: 100%; background: var(--nota-3); }
  .passos { list-style: none; margin: 0; padding: 0 var(--e4) var(--e3) calc(36px + var(--e3) + var(--e4)); display: grid; gap: 4px; }
  .passo { width: 100%; font: inherit; color: var(--tinta); background: var(--papel); border: 0; border-radius: var(--r-controle); padding: var(--e2) var(--e3); display: grid; grid-template-columns: 110px 1fr auto; gap: var(--e3); align-items: center; cursor: pointer; text-align: left; }
  .passo:hover { background: var(--ritmo-suave); }
  .tipo { color: var(--grafite); font-size: var(--t-1); font-weight: 600; }
  .estado { font-size: var(--t-1); font-weight: 600; color: var(--grafite); }
  .estado.dominado { color: var(--nota-3-texto); }
  .estado.proficiente { color: var(--nota-4-texto); }
  .estado.familiar, .estado.tentou { color: var(--nota-2-texto); }
  @media (max-width: 44.9375em) {
    .passos { padding-left: var(--e3); }
    .passo { grid-template-columns: 1fr auto; }
    .tipo { grid-column: 1 / 3; }
  }
</style>
