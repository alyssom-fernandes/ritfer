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
  <label for="quis-{fonte}">Faltou alguma palavra? Anote em português o que você quis dizer</label>
  <div class="linha">
    <input id="quis-{fonte}" bind:value={texto} lang="pt-BR" autocomplete="off" placeholder="ex.: prazo de entrega, eu estava com vergonha" />
    <button class="botao" type="submit" disabled={!texto.trim()}>Guardar</button>
  </div>
  {#if guardadas.length}<p class="ok" role="status">Na caixa de palavras guardadas: {guardadas.join(", ")}. Lá você descobre como se diz e cria o cartão.</p>{/if}
</form>

<style>
  .quis { display: grid; gap: var(--e1); margin-top: var(--e3); }
  label { color: var(--grafite); font-size: var(--t-1); }
  .linha { display: flex; gap: var(--e2); flex-wrap: wrap; }
  input { flex: 1 1 220px; font: inherit; padding: 10px 12px; border-radius: var(--r-controle); border: 1px solid var(--linha-forte); background: var(--papel); color: var(--tinta); }
  .ok { margin: 0; color: var(--certo-texto); font-size: var(--t-1); }
</style>
