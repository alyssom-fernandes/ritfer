<!--
  Revisão por tema: rever os seus cartões de uma situação (casa e família, trabalho, viagem...)
  além da fila do dia. Entram os cartões com a etiqueta do tema (a fábrica põe quando as
  palavras vêm de um texto daquele tema) e os que têm palavras-chave dos textos do tema. Abre
  no Consultar: não conta como revisão e não muda as datas.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Exercicio from "./Exercicio.svelte";
  import Consultar from "../Consultar.svelte";
  import { etiquetaDoTema } from "./leitura";
  import { textos } from "../idioma/pacote";
  import { nucleo } from "../nucleo";

  let { onvoltar }: { onvoltar: () => void } = $props();
  let temas = $state<{ tema: string; busca: string; n: number | null }[]>([]);
  let aberto = $state<{ tema: string; busca: string } | null>(null);

  onMount(async () => {
    const ts = (await textos()).filter((t) => t.fonte === "Ritfer" && t.tema);
    const porTema = new Map<string, Set<string>>();
    for (const t of ts) {
      const s = porTema.get(t.tema!) ?? new Set<string>();
      for (const k of t.palavras_chave) if (/^[a-z]{4,}$/i.test(k.en)) s.add(k.en.toLowerCase());
      porTema.set(t.tema!, s);
    }
    temas = [...porTema.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([tema, ws]) => ({
      tema,
      busca: `(tag:${etiquetaDoTema(tema)} OR (${[...ws].slice(0, 80).map((w) => `w:${w}`).join(" OR ")})) -is:suspended -is:new`,
      n: null,
    }));
    for (const t of temas) t.n = (await nucleo.buscar(t.busca, 1).catch(() => ({ total: 0 }))).total;
  });
</script>

{#if aberto}
  <Consultar embutido busca={aberto.busca} titulo={aberto.tema} voltar="Revisão por tema" onsair={() => (aberto = null)} />
{:else}
  <Exercicio titulo="Revisão por tema" {onvoltar}
    dica="Os seus cartões já estudados de uma situação: os que têm a etiqueta do tema e os que têm palavras-chave dos textos daquele tema. Rever aqui não conta como revisão nem muda as datas.">
    <ul class="lista">
      {#each temas as t (t.tema)}
        <li>
          <button class="item" disabled={t.n === 0} onclick={() => (aberto = { tema: t.tema, busca: t.busca })}>
            <strong>{t.tema[0].toUpperCase() + t.tema.slice(1)}</strong>
            <span>{t.n === null ? "Contando…" : t.n === 0 ? "Nenhum cartão estudado com este tema" : `${t.n} ${t.n === 1 ? "cartão" : "cartões"}`}</span>
          </button>
        </li>
      {/each}
    </ul>
  </Exercicio>
{/if}

<style>
  .lista { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: var(--e2); }
  .item { width: 100%; text-align: left; font: inherit; color: var(--tinta); background: var(--superficie); border: 0; border-radius: var(--r-controle); box-shadow: var(--sombra-palco); padding: var(--e3) var(--e4); cursor: pointer; display: grid; gap: 2px; }
  .item span { color: var(--grafite); font-size: var(--t-1); }
  .item:hover:not(:disabled) { background: var(--superficie-2); }
  .item:disabled { cursor: default; opacity: 0.7; }
</style>
