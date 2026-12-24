<!--
  Ritfer: as matérias prontas, cada uma com um cartão dela à mostra. No celular, uma fita que corre de lado; numa janela
  larga, uma grade. O que se digita no nome da matéria nova deixa só as que falam disso.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { comVoo } from "../voo";
  import { achar, type Pronto } from "./prontos";

  let { lista, tem, jaTem = "Já está nas suas matérias", procura = "", sozinha = false, titulo, vazadas = false, onver }: {
    /** nulo enquanto a lista não chega: o lugar dela já fica guardado, para nada embaixo pular */
    lista: Pronto[] | null;
    /** as que já estão na coleção */
    tem: Record<string, unknown>;
    /** o que se lê nelas, no lugar da conta */
    jaTem?: string;
    procura?: string;
    /** a folha é só delas, com o título por cima: fica em grade também no celular */
    sozinha?: boolean;
    /** no lugar de "Ou uma pronta" */
    titulo?: string;
    /** só o contorno: ao lado das matérias da pessoa, que são cheias */
    vazadas?: boolean;
    onver: (p: Pronto) => void;
  } = $props();
  /** o cartão tocado cresce até o lugar dele na prévia */
  function ver(p: Pronto, e: MouseEvent) {
    const c = (e.currentTarget as HTMLElement).querySelector(".cartao"); c?.classList.add("escolhido");
    void comVoo(() => { c?.classList.remove("escolhido"); onver(p); }, () => !!document.querySelector(".pronta .escolhido .frente"), "escolhendo").catch(() => {});
  }
  const achadas = $derived(lista ? achar(lista, procura) : []);
  const mostradas = $derived(achadas.length ? achadas : (lista ?? []));
  /** a letra enche o cartão: "Na" se lê de longe, uma pergunta comprida cabe inteira e a palavra maior não se parte.
   *  A conta é a de um cartão de 164 por 124 px; nos outros tamanhos, tudo dentro dele cresce ou encolhe junto (--p) */
  const letra = (t: string) => {
    const maior = Math.max(...t.split(/\s+/).map((p) => p.length));
    return Math.min(t.length <= 3 ? 48 : t.length <= 14 ? 25 : t.length <= 30 ? 19 : t.length <= 48 ? 16.5 : 14.5, 192 / maior);
  };
</script>

{#if !sozinha}<h2 class="v-h2" id="t-prontas">{titulo ?? (achadas.length && procura ? "Prontas sobre isso" : "Ou uma pronta")}</h2>{/if}
{#if !lista}<p class="so-leitor" role="status">Vendo as matérias prontas…</p>{/if}
<ul class="prontas" class:sozinha class:vazadas aria-labelledby={sozinha ? undefined : "t-prontas"} aria-label={sozinha ? "Matérias prontas" : undefined}>
  {#if !lista}{#each { length: 12 } as _, i (i)}<li class="espera" aria-hidden="true"><span class="cartao"></span><i></i><i></i></li>{/each}{/if}
  {#each mostradas as p (p.id)}
    <li><button data-pronto={p.id} onclick={(e) => ver(p, e)}>
      <span class="cartao" class:figura={!!p.capa} aria-hidden="true"><span class="dentro" style:--l={p.capa ? null : letra(p.amostra.frente)}>{#if p.capa}<img src={p.capa} alt="" />{:else}{p.amostra.frente}{/if}</span></span>
      <span class="nome">{p.nome}</span>
      <small>{p.id in tem ? jaTem : `${p.cartoes.toLocaleString("pt-BR")} cartões`}</small>
    </button></li>
  {/each}
</ul>

<style>
  .prontas { list-style: none; display: flex; gap: 14px; margin: 0 calc(-1 * var(--beira)); padding: 10px var(--beira) 14px; overflow-x: auto; scroll-snap-type: x proximity; scroll-padding: 0 22px; overscroll-behavior-x: contain; scrollbar-width: none; }
  .prontas::-webkit-scrollbar { display: none; }
  li { flex: 0 0 164px; scroll-snap-align: start; }
  button { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .cartao { position: relative; height: 124px; margin-bottom: 8px; overflow: hidden; border-radius: 14px; background: var(--frente); container-type: size; transition: transform var(--d-toque, 90ms) var(--mola); }
  .dentro { --p: min(100cqi / 164, 100cqb / 124); position: absolute; inset: 0; padding: calc(13 * var(--p)) calc(28 * var(--p)) calc(12 * var(--p)) calc(14 * var(--p)); color: var(--frente-texto); font-size: calc(var(--l, 16) * var(--p)); font-weight: 640; line-height: 1.2; font-stretch: 104%; letter-spacing: -0.012em; text-wrap: pretty; overflow-wrap: break-word; }
  .cartao::after { content: ""; position: absolute; inset: 0 0 0 auto; width: 10.4%; background: var(--dobra); clip-path: polygon(48% 0, 100% 0, 100% 100%, 76% 100%); transform-origin: 100% 50%; transition: transform var(--d-rapida) var(--mola); }
  .figura .dentro { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; padding: calc(10 * var(--p)) calc(26 * var(--p)) calc(10 * var(--p)) calc(12 * var(--p)); }
  .figura img { max-width: 100%; max-height: 100%; border-radius: 4px; }
  .nome { font-size: 0.96875rem; font-weight: 680; line-height: 1.25; text-wrap: balance; }
  small { font-size: 0.875rem; line-height: 1.35; color: var(--grafite); }
  .vazadas .cartao { background: none; box-shadow: inset 0 0 0 2px var(--campo); }
  .vazadas .dentro { color: var(--tinta); }
  .vazadas .cartao::after { background: var(--superficie-2); }
  .espera .cartao { display: block; background: var(--superficie-2); }
  .espera .cartao::after { display: none; }
  .espera i { display: block; width: 72%; height: 13px; margin: 3px 0 8px; border-radius: 4px; background: var(--superficie-2); }
  .espera i + i { width: 44%; height: 11px; margin: 0 0 3px; }
  button:active .cartao { transform: scale(0.98); }
  @media (hover: hover) { button:hover .cartao::after { transform: scaleX(1.5); } }
  .sozinha { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 22px 14px; margin: 0; padding: 4px 0 0; overflow: visible; }
  @media (min-width: 45em) {
    .prontas { display: grid; grid-template-columns: repeat(auto-fill, minmax(clamp(9.375rem, 9vw, 13.75rem), 1fr)); gap: 22px 18px; margin: 0; padding: 12px 0 0; overflow: visible; }
    .cartao { height: 132px; }
    /* sozinhas na folha, enchem a altura dela: quatro por fila, e os cartões dividem o que houver */
    .sozinha { grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-rows: minmax(min-content, 1fr); min-height: 100%; gap: 20px 18px; padding: 4px 0 0; }
    .sozinha li { display: grid; }
    .sozinha button { grid-template-rows: minmax(0, 1fr) auto auto; }
    .sozinha .cartao { height: auto; min-height: 132px; }
  }
</style>
