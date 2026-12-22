<!--
  O foguinho da sequência (pedido do dono em 22/12/2026, como o do Duolingo): apagado, só o
  contorno em cinza, enquanto hoje ainda não teve estudo; aceso, cheio no acento, depois. É a regra
  das peças do app: vazada é o que falta, cheia é o que foi feito.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  let { acesa, tamanho = 18 }: { acesa: boolean; tamanho?: number } = $props();
</script>

<svg class="chama" class:acesa width={tamanho} height={tamanho} viewBox="0 0 24 24" aria-hidden="true">
  <!-- a chama com uma língua do lado, para não ler como gota no tamanho pequeno -->
  <path class="fogo" d="M12 21.5C8.4 21.5 5.5 18.9 5.5 15.3c0-2.8 1.7-4.9 3.4-6.7 1.7-1.8 3-3.5 3.7-6 1.9 2.3 2.6 4.7 2.1 7 1.1-.6 1.9-1.5 2.3-2.6 1 1.8 1.5 4.5 1.5 8.1 0 3.7-2.9 6.4-6.5 6.4Z" />
  {#if acesa}<path class="miolo" d="M12 21.5c-2.1 0-3.4-1.5-3.4-3.4 0-1.8 1.3-3.1 2.7-4.7.2 1.3 1 2.2 2.1 2.5.3-.9.8-1.6 1.5-2.1.4 1 .5 2.1.5 4.2 0 2-1.4 3.5-3.4 3.5Z" />{/if}
</svg>

<style>
  .chama { flex: none; display: block; overflow: visible; }
  .fogo { fill: none; stroke: var(--campo); stroke-width: 2; stroke-linejoin: round; }
  .acesa .fogo { fill: var(--ritmo); stroke: var(--ritmo); }
  .miolo { fill: var(--frente-texto); opacity: 0.5; }
</style>
