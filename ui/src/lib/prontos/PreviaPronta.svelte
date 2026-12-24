<!--
  Ritfer: a matéria pronta antes de entrar: uns cartões dela, que viram de verdade, o que há dentro, o ritmo e de onde
  tudo veio. O botão que adiciona é da folha (NovaMateria.svelte).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import PalcoCartao from "../PalcoCartao.svelte";
  import type { Cartao } from "../nucleo";
  import { diasDe, lados, previa, type Previa, type Pronto } from "./prontos";

  let { p, nova, novos = $bindable(10) }: {
    p: Pronto;
    /** ainda não está na coleção: aí se escolhe o ritmo */
    nova: boolean;
    novos?: number;
  } = $props();

  let dados = $state.raw<Previa | null>(null);
  let i = $state(0);
  let revelado = $state(false);
  // sem a prévia, fica o cartão da vitrine: é o mesmo que ela traz primeiro
  $effect(() => { let vale = true; previa(p).then((d) => { if (vale) dados = d; }, () => {}); return () => { vale = false; }; });
  const cartoes = $derived(dados?.cartoes ?? [{ k: "", tipo: "basico" as const, frente: p.capa ? `<img src="${p.capa}" alt="">` : p.amostra.frente, verso: p.amostra.verso }]);
  const c = $derived(cartoes[i % cartoes.length]);
  const cartao = $derived.by((): Cartao => { const l = lados(c, dados?.midia ?? {}); return { id: -1 - i, ord: 0, fila: "novo", rotulos: [], digitar: null, frente: l.frente, verso: l.verso, css: l.css }; });
  const outro = () => { i = (i + 1) % cartoes.length; revelado = false; };
  const n = (v: number) => v.toLocaleString("pt-BR");
  const dias = $derived(diasDe(p.cartoes, novos));
  // na janela larga há lugar para a lista dos assuntos sem empurrar o resto
  const cabe = matchMedia("(min-width: 60em)").matches;
  const RITMOS = [5, 10, 20, 30];
</script>

<div class="pronta">
  <div class="lado">
    <!-- a prévia que chega depois traz o mesmo primeiro cartão: ele não se monta de novo -->
    <div class="mesa escolhido">{#key `${i}${cartao.frente}`}<PalcoCartao {cartao} {revelado} cheio teto={46} pe={c.a ?? ""} ontocar={() => (revelado = true)} />{/key}</div>
    <div class="mexe">
      <button class="v-elo" onclick={() => (revelado = !revelado)}>{revelado ? "Ver a pergunta" : "Ver a resposta"}</button>
      {#if cartoes.length > 1}<button class="v-elo" onclick={outro}>Outro cartão</button>{/if}
    </div>
  </div>
  <div class="dentro">
    <p class="resumo">{p.resumo}</p>
    {#if p.assuntos.length > 1}
      <details class="assuntos" open={cabe}>
        <summary>{n(p.cartoes)} cartões em {p.assuntos.length} assuntos</summary>
        <ul>{#each p.assuntos as a (a.nome)}<li>{a.nome}<span>{n(a.cartoes)}</span></li>{/each}</ul>
      </details>
    {:else}<p class="v-apoio">{n(p.cartoes)} cartões</p>{/if}
    {#if nova}
      <div class="ritmo">
        <h3 id="t-ritmo">Cartões novos por dia</h3>
        <div class="v-seg" role="radiogroup" aria-labelledby="t-ritmo">{#each RITMOS as r (r)}<button role="radio" aria-checked={novos === r} onclick={() => (novos = r)}>{r}</button>{/each}</div>
        <p class="v-apoio" aria-live="polite">{dias === 1 ? "Todos aparecem em um dia." : `Todos aparecem em ${n(dias)} dias.`}</p>
      </div>
    {/if}
    <details>
      <summary>De onde vem</summary>
      <ul class="fontes">
        {#each p.fontes as f (f.nome + f.licenca)}
          <li>{#if f.url}<a href={f.url} target="_blank" rel="noopener noreferrer">{f.nome}</a>{:else}{f.nome}{/if}<span>{f.licenca}</span></li>
        {/each}
      </ul>
    </details>
  </div>
</div>

<style>
  .pronta { display: grid; gap: 14px; }
  .mesa { height: clamp(220px, 38dvh, 330px); }
  .mexe { display: flex; justify-content: space-between; margin-top: 6px; }
  .dentro { display: grid; gap: 10px; align-content: start; }
  .resumo { margin: 0; font-size: 1.125rem; font-weight: 640; line-height: 1.3; text-wrap: pretty; }
  .ritmo { margin-top: 6px; }
  h3 { margin: 0; font-size: 1rem; font-weight: 680; }
  details { margin-top: 4px; font-size: 0.875rem; }
  summary { min-height: 44px; display: flex; align-items: center; gap: 8px; color: var(--grafite); font-size: 0.9375rem; font-weight: 640; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: ""; width: 7px; height: 7px; margin-top: -4px; border: solid currentColor; border-width: 0 2px 2px 0; transform: rotate(45deg); }
  details[open] summary::after { margin-top: 4px; transform: rotate(-135deg); }
  ul { list-style: none; margin: 0 0 6px; padding: 0; display: grid; gap: 7px; }
  li { line-height: 1.4; }
  .assuntos li { display: flex; justify-content: space-between; gap: 16px; }
  li span { color: var(--grafite); }
  .fontes { gap: 10px; }
  .fontes a { color: inherit; text-decoration-color: var(--campo); text-underline-offset: 3px; }
  .fontes span { display: block; }
  @media (min-width: 60em) {
    .pronta { height: 100%; grid-template-columns: minmax(0, 1.25fr) minmax(300px, 1fr); gap: 44px; }
    .lado { display: flex; flex-direction: column; min-height: 0; }
    .mesa { flex: 1; height: auto; min-height: 260px; max-height: 560px; }
  }
</style>
