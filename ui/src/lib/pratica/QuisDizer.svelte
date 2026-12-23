<!--
  "Quis dizer e não consegui": depois de falar ou escrever, anotar em português o que faltou.
  A nota vai para a caixa de palavras guardadas (marcada como português), para a pessoa descobrir a
  forma em inglês depois (IA, dicionário) e guardar a palavra certa. Produzir revela a lacuna; esta
  é a ponte entre a lacuna e o próximo cartão (Swain, output e noticing).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { guardarCandidato } from "./armazem";

  let { fonte }: { fonte: string } = $props();
  let texto = $state("");
  let guardadas = $state<string[]>([]);

  async function guardar(e: Event) {
    e.preventDefault();
    const t = texto.trim();
    if (!t) return;
    await guardarCandidato({ lema: `pt:${t.toLowerCase()}`, forma: t, frase: "", fonte: `quis dizer (${fonte})` });
    guardadas = [...guardadas, t];
    texto = "";
  }
</script>

<form class="quis" onsubmit={guardar}>
  <label class="v-campo"><span>Faltou alguma palavra?</span>
    <input bind:value={texto} lang="pt-BR" autocomplete="off" enterkeyhint="done" placeholder="Em português: a palavra que faltou" /></label>
  {#if texto.trim()}<button class="v-contorno" type="submit">Guardar para descobrir depois</button>{/if}
  {#if guardadas.length}<p class="v-credito" role="status">Em Palavras guardadas: {guardadas.join(", ")}. Lá você descobre como se diz e cria o cartão.</p>{/if}
</form>

<style>
  .quis { display: grid; gap: 10px; }
</style>
