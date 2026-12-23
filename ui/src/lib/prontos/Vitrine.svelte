<!--
  Ritfer: as matérias prontas, cada uma com um cartão dela à mostra. No celular, uma fita que corre de lado; numa janela
  larga, uma grade. O que se digita no nome da matéria nova deixa só as que falam disso.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { achar, type Pronto } from "./prontos";

  let { lista, tem, procura = "", onver }: {
    /** nulo enquanto a lista não chega: o lugar dela já fica guardado, para nada embaixo pular */
    lista: Pronto[] | null;
    /** as que já estão na coleção */
    tem: Record<string, unknown>;
    procura?: string;
    onver: (p: Pronto) => void;
  } = $props();
  const achadas = $derived(lista ? achar(lista, procura) : []);
  const mostradas = $derived(achadas.length ? achadas : (lista ?? []));
  /** a letra enche o cartão: "Na" se lê de longe, uma pergunta comprida cabe inteira e a palavra maior não se parte */
  const letra = (t: string) => {
    const maior = Math.max(...t.split(/\s+/).map((p) => p.length));
    return Math.min(t.length <= 3 ? 48 : t.length <= 14 ? 25 : t.length <= 30 ? 19 : t.length <= 48 ? 16.5 : 14.5, 192 / maior);
  };
</script>

<h2 class="v-h2" id="t-prontas">{achadas.length ? "Prontas sobre isso" : "Ou uma pronta"}</h2>
{#if !lista}<p class="so-leitor" role="status">Vendo as matérias prontas…</p>{/if}
<ul class="prontas" aria-labelledby="t-prontas">
  {#if !lista}{#each { length: 12 } as _, i (i)}<li class="espera" aria-hidden="true"><span class="cartao"></span><i></i><i></i></li>{/each}{/if}
  {#each mostradas as p (p.id)}
    <li><button data-pronto={p.id} onclick={() => onver(p)}>
      <span class="cartao" class:figura={!!p.capa} style:font-size={p.capa ? null : `${letra(p.amostra.frente)}px`} aria-hidden="true">{#if p.capa}<img src={p.capa} alt="" />{:else}{p.amostra.frente}{/if}</span>
      <span class="nome">{p.nome}</span>
      <small>{tem[p.id] ? "Já está nas suas matérias" : `${p.cartoes.toLocaleString("pt-BR")} cartões`}</small>
    </button></li>
  {/each}
</ul>

<style>
  .prontas { list-style: none; display: flex; gap: 14px; margin: 0 -22px; padding: 10px 22px 14px; overflow-x: auto; scroll-snap-type: x proximity; scroll-padding: 0 22px; overscroll-behavior-x: contain; scrollbar-width: none; }
  .prontas::-webkit-scrollbar { display: none; }
  li { flex: 0 0 164px; scroll-snap-align: start; }
  button { width: 100%; display: grid; gap: 2px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .cartao { position: relative; height: 124px; margin-bottom: 8px; padding: 13px 28px 12px 14px; overflow: hidden; border-radius: 14px; background: var(--frente); color: var(--frente-texto); font-size: 1rem; font-weight: 640; line-height: 1.2; font-stretch: 104%; letter-spacing: -0.012em; text-wrap: pretty; overflow-wrap: break-word; transition: transform var(--d-toque, 90ms) var(--mola); }
  .cartao::after { content: ""; position: absolute; inset: 0 0 0 auto; width: 17px; background: var(--dobra); clip-path: polygon(48% 0, 100% 0, 100% 100%, 76% 100%); transform-origin: 100% 50%; transition: transform var(--d-rapida) var(--mola); }
  .figura { display: grid; place-items: center; padding: 10px 26px 10px 12px; }
  .figura img { max-width: 100%; max-height: 104px; border-radius: 4px; }
  .nome { font-size: 0.96875rem; font-weight: 680; line-height: 1.25; text-wrap: balance; }
  small { font-size: 0.875rem; line-height: 1.35; color: var(--grafite); }
  .espera .cartao { display: block; background: var(--superficie-2); }
  .espera .cartao::after { display: none; }
  .espera i { display: block; width: 72%; height: 13px; margin: 3px 0 8px; border-radius: 4px; background: var(--superficie-2); }
  .espera i + i { width: 44%; height: 11px; margin: 0 0 3px; }
  button:active .cartao { transform: scale(0.98); }
  @media (hover: hover) { button:hover .cartao::after { transform: scaleX(1.5); } }
  @media (min-width: 45em) {
    .prontas { display: grid; grid-template-columns: repeat(auto-fill, minmax(158px, 1fr)); gap: 22px 18px; margin: 0; padding: 12px 0 0; overflow: visible; }
    .cartao { height: 132px; }
  }
</style>
