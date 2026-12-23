<!--
  Ajustes, Fontes e licenças: de que o app é feito, o que veio com cada língua e a origem de cada matéria pronta, com o
  crédito de cada imagem. As línguas e as matérias são lidas dos próprios arquivos: o que está no app está aqui.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { LINGUAS, type IdLingua } from "../lingua/linguas";
  import { disponiveis, fontesDe, type Manifesto } from "../lingua/pacotes";
  import { creditos, vitrine, type Credito, type Pronto } from "../prontos/prontos";
  import { PROGRAMAS } from "./programas";

  type Fonte = Manifesto["fontes"][number];
  let deLinguas = $state.raw<{ f: Fonte; de: IdLingua[] }[] | null>(null);
  let prontas = $state.raw<Pronto[] | null>(null);
  let falhou = $state(false);
  let imagens = $state.raw<Record<string, Credito[] | "erro">>({});
  onMount(ler);
  async function ler() {
    falhou = false;
    const ds = await disponiveis();
    const lidas = await Promise.all(ds.map(async (d) => ({ l: d.lingua, fontes: await fontesDe(d.lingua).catch(() => null) })));
    // a mesma fonte serve a várias línguas: aparece uma vez, com o nome delas
    const por = new Map<string, { f: Fonte; de: IdLingua[] }>();
    for (const { l, fontes } of lidas) for (const f of fontes ?? []) {
      if (f.nome === "Ritfer") continue;
      const g = por.get(f.nome + f.licenca);
      if (g) g.de.push(l); else por.set(f.nome + f.licenca, { f, de: [l] });
    }
    deLinguas = [...por.values()];
    prontas = await vitrine().catch(() => null);
    falhou = !ds.length || lidas.some((x) => !x.fontes) || !prontas;
  }
  async function abrir(p: Pronto, aberto: boolean) {
    if (!aberto || !p.creditos || (imagens[p.id] && imagens[p.id] !== "erro")) return;
    const l = await creditos(p).catch(() => "erro" as const);
    imagens = { ...imagens, [p.id]: l };
  }
  const nomes = (l: IdLingua[]) => { const n = l.map((x) => LINGUAS[x].nome); return n.length < 2 ? n.join("") : `${n.slice(0, -1).join(", ")} e ${n.at(-1)}`; };
</script>

{#snippet fonte(nome: string, url: string | undefined, usa: string, licenca: string)}
  <li>{#if url}<a href={url} target="_blank" rel="noopener noreferrer">{nome}</a>{:else}<strong>{nome}</strong>{/if}{#if usa}<span>{usa}</span>{/if}<small>{licenca}</small></li>
{/snippet}

<section class="bloco" aria-labelledby="t-programas">
  <h2 id="t-programas">O aplicativo</h2>
  <ul class="fontes">{#each PROGRAMAS as p (p.nome)}{@render fonte(p.nome, p.url, p.usa, p.licenca)}{/each}</ul>
</section>
{#if deLinguas?.length}
  <section class="bloco" aria-labelledby="t-de-linguas">
    <h2 id="t-de-linguas">As línguas</h2>
    <p class="nota">Os textos, os diálogos e os exercícios são do Ritfer, em CC0. O resto:</p>
    <ul class="fontes">{#each deLinguas as { f, de } (f.nome + f.licenca)}{@render fonte(f.nome, f.url, `${f.usa}, em ${nomes(de)}`, f.versao ? `${f.licenca}, ${f.versao}` : f.licenca)}{/each}</ul>
  </section>
{/if}
{#if prontas?.length}
  <section class="bloco" aria-labelledby="t-de-prontas">
    <h2 id="t-de-prontas">As matérias prontas</h2>
    {#each prontas as p (p.id)}
      <details ontoggle={(e) => abrir(p, e.currentTarget.open)}>
        <summary>{p.nome}</summary>
        <ul class="fontes">{#each p.fontes as f (f.nome + f.licenca)}{@render fonte(f.nome, f.url, "", f.licenca)}{/each}</ul>
        {#if p.creditos}
          {@const l = imagens[p.id]}
          <h3>Cada imagem</h3>
          {#if l === "erro"}<p class="nota">Os créditos não vieram. Feche e abra de novo.</p>
          {:else if !l}<p class="nota" role="status">Vendo os créditos…</p>
          {:else}<ul class="fontes miudas">{#each l as c (c.origem + c.titulo)}{@render fonte(c.titulo, c.origem, c.mudou ? `${c.autor}; ${c.mudou}` : c.autor, c.licenca)}{/each}</ul>{/if}
        {/if}
      </details>
    {/each}
  </section>
{/if}
{#if falhou}<p class="nota" role="status">Sem internet, falta parte da lista. <button class="v-elo" onclick={ler}>Tentar de novo</button></p>{/if}

<style>
  .fontes { list-style: none; margin: 0; padding: 0; }
  li { display: grid; gap: 1px; padding: 11px 0; border-bottom: 1px solid var(--linha); font-size: 1rem; line-height: 1.4; }
  li:last-child { border-bottom: 0; }
  li a, li strong { justify-self: start; color: inherit; font-weight: 640; text-decoration-color: var(--campo); text-underline-offset: 3px; overflow-wrap: anywhere; }
  li span { font-size: 0.9375rem; text-wrap: pretty; overflow-wrap: anywhere; }
  li small { font-size: 0.875rem; color: var(--grafite); }
  .miudas li { padding: 8px 0; font-size: 0.9375rem; }
  details { border-bottom: 1px solid var(--linha); }
  details:last-child { border-bottom: 0; }
  summary { min-height: 54px; display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 1rem; font-weight: 640; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: ""; flex: none; width: 8px; height: 8px; margin: -5px 4px 0 0; border: solid var(--grafite); border-width: 0 2px 2px 0; transform: rotate(45deg); }
  details[open] summary::after { margin-top: 5px; transform: rotate(-135deg); }
  details > :last-child { margin-bottom: 16px; }
  h3 { margin: 14px 0 2px; font-size: 0.9375rem; font-weight: 680; }
</style>
