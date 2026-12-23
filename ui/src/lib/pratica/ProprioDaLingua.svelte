<!--
  Ritfer: um exercício próprio da língua da tela, aberto por qualquer lista (Praticar, Trilha, erros, perfil de
  pronúncia). Escolhe a tela pelo motor, traz o que a pessoa já viu e grava cada resposta no histórico.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { lingua } from "../lingua/atual.svelte";
  import { apoio, type ApoioLingua, type Proprio as Dados } from "../lingua/conteudo";
  import Proprio from "../lingua/exercicios/Proprio.svelte";
  import type { Visto } from "../lingua/exercicios/rodada";
  import { eventos, registrar } from "./armazem";
  import { NIVEIS, nivelDe, proprio, type Nivel } from "./conteudo";
  import Ditado from "./Ditado.svelte";
  import Exercicio from "./Exercicio.svelte";
  import Fracas from "./Fracas.svelte";
  import { nivelGuardado } from "./nivel";
  import { doProprio, itemDoProprio, itemDoRegistro, tipoDoProprio } from "./proprios";

  /** `arg`: um nível (a Trilha pede o da capacidade) ou o grupo de sons a treinar */
  let { ex, arg, onvoltar }: { ex: string; arg?: string; onvoltar: () => void } = $props();
  const ehNivel = (x: string | undefined): x is Nivel => NIVEIS.includes(x as Nivel);

  let p = $state.raw<Dados | null>(null), ap = $state.raw<ApoioLingua | null>(null);
  let vistos: Record<string, Visto> = {};
  let nivel = $state<Nivel>("A1");
  let falta = $state(false);

  onMount(async () => {
    const [dados, a, n, evs] = await Promise.all([proprio(ex), apoio(lingua.id), nivelGuardado(), eventos()]);
    for (const e of evs) if (doProprio(e) === ex) {
      const id = itemDoRegistro(e), v = (vistos[id] ??= { n: 0, certas: 0, em: 0 });
      v.n++; if (e.ok) v.certas++;
      v.em = Math.max(v.em, e.em);
    }
    nivel = ehNivel(arg) ? arg : nivelDe(n ?? 1);
    ap = a; p = dados; falta = !dados;
  });
  const so = untrack(() => (arg && !ehNivel(arg) ? [arg] : undefined));

  const gravar = (r: { item: string; ok: boolean; escolhida: string; certa: string; detalhe?: Record<string, unknown> }) =>
    void registrar({
      tipo: tipoDoProprio(ex), item: itemDoProprio(ex, r.item), ok: r.ok, novo: !vistos[r.item],
      detalhe: { ...r.detalhe, ...(r.ok ? {} : { escolhida: r.escolhida, certa: r.certa }), ...(ehNivel(arg) ? { nivel: arg } : {}) },
    });
</script>

{#if falta}
  <Exercicio titulo="Exercício" {onvoltar}><p class="v-traducao">Este exercício não existe em {lingua.nome}.</p></Exercicio>
{:else if !p || !ap}
  <Exercicio titulo="" {onvoltar}><p class="v-traducao" aria-busy="true">Preparando o exercício…</p></Exercicio>
{:else if p.motor === "ditado"}<Ditado modo="conectada" {onvoltar} />
{:else if p.motor === "lacunas"}<Fracas {ex} {onvoltar} />
{:else}<Proprio {ap} {p} {nivel} {so} {vistos} aoResponder={gravar} {onvoltar} />
{/if}
