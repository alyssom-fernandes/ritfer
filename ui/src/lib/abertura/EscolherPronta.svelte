<!--
  Primeira abertura: as matérias prontas, numa folha. Cada uma se vê antes de escolher. Com nada mais escolhido, dali
  mesmo se começa; senão, ela entra na lista e só se baixa no Continuar (telas/BoasVindas.svelte).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Folha from "../Folha.svelte";
  import PreviaPronta from "../prontos/PreviaPronta.svelte";
  import Vitrine from "../prontos/Vitrine.svelte";
  import { tamanho, type Pronto } from "../prontos/prontos";
  import { camada } from "../voltar";

  let { lista, escolhidas, inicial, onfechar, onescolher, oncomecar, ontirar }: {
    lista: Pronto[];
    /** as que já estão na lista da abertura, com os novos por dia de cada uma */
    escolhidas: Record<string, number>;
    /** abre direto nela: é a que combina com o nome que a pessoa escreveu */
    inicial?: Pronto;
    onfechar: () => void;
    onescolher: (p: Pronto, novos: number) => void;
    /** nada mais está escolhido: dá para começar por ela, sem voltar à lista */
    oncomecar?: (p: Pronto, novos: number) => void;
    ontirar: (p: Pronto) => void;
  } = $props();
  // svelte-ignore state_referenced_locally
  let vendo = $state.raw<Pronto | null>(inicial ?? null);
  let novos = $state(10);
  const minha = $derived(!!vendo && vendo.id in escolhidas);
  $effect(() => (vendo ? camada(voltar) : undefined));
  function voltar() { vendo = null; }
  function ver(p: Pronto) { novos = escolhidas[p.id] ?? 10; vendo = p; }
</script>

<Folha titulo={vendo ? vendo.nome : "Matérias prontas"} alta larga {onfechar} onvoltar={vendo ? voltar : undefined} rodape={vendo ? acoes : undefined}>
  {#if vendo}
    {#key vendo.id}<PreviaPronta p={vendo} nova bind:novos />{/key}
  {:else}
    <Vitrine {lista} tem={escolhidas} jaTem="Escolhida" sozinha onver={ver} />
  {/if}
</Folha>

{#snippet acoes()}
  {#if vendo}
    {@const p = vendo}
    <div class="acoes">
      {#if minha}<button class="v-contorno" onclick={() => ontirar(p)}>Tirar</button>{/if}
      {#if oncomecar && !minha}
        <button class="v-contorno" onclick={() => onescolher(p, novos)}>Escolher mais</button>
        <button class="v-grande" data-foco onclick={() => oncomecar(p, novos)}>Começar, {tamanho(p.bytes)}</button>
      {:else}
        <button class="v-grande" data-foco onclick={() => onescolher(p, novos)}>{minha ? "Manter" : `Escolher, ${tamanho(p.bytes)}`}</button>
      {/if}
    </div>
  {/if}
{/snippet}

<style>
  /* lado a lado, para os cartões por dia não ficarem embaixo deles; com letra grande, um em cima do outro */
  .acoes { display: flex; flex-wrap: wrap; gap: 8px; }
  .acoes button { flex: 1 1 auto; min-height: 56px; width: auto; }
  .acoes .v-grande { flex-grow: 3; }
  @media (min-width: 45em) {
    .acoes { justify-content: end; }
    .acoes button, .acoes .v-grande { flex: none; min-width: 240px; }
  }
</style>
