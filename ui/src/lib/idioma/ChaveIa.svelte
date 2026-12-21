<!--
  Ritfer: a chave da Groq para a fábrica e as ferramentas de IA da prática (opcional). Fica neste aparelho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { apagarChaveIa, gravarChaveIa, lerChaveIa, MODELO } from "./ia";

  let tem = $state(!!lerChaveIa());
  let nova = $state("");
  function guardar() {
    if (!nova.trim()) return;
    gravarChaveIa(nova);
    nova = "";
    tem = true;
  }
  function apagar() {
    apagarChaveIa();
    tem = false;
  }
</script>

<section class="bloco" aria-labelledby="t-ia">
  <h2 id="t-ia" class="repete">IA (opcional)</h2>
  <p class="linha-estado">
    Com uma chave, a fábrica de cartões pede frases simples quando o acervo não tem a palavra, e a prática de inglês ganha
    as ferramentas de IA: explicar um erro ou uma frase, corrigir um texto seu, conversar e montar diálogos. O Ritfer usa a
    Groq ({MODELO}), que tem uso grátis com limite diário; crie a sua chave em console.groq.com. Vai para a Groq só o que
    você pede em cada ferramenta (a palavra, a frase ou o texto que você escreveu), nunca a sua coleção.
  </p>
  {#if tem}
    <p class="nota">Chave guardada neste aparelho.</p>
    <button class="discreto" onclick={apagar}>Apagar a chave</button>
  {:else}
    <form class="chave-ia" onsubmit={(e) => { e.preventDefault(); guardar(); }}>
      <input type="password" bind:value={nova} placeholder="Chave da Groq" autocomplete="off" aria-label="Chave da Groq" />
      <button type="submit" disabled={!nova.trim()}>Guardar a chave</button>
    </form>
  {/if}
  <p class="nota">A chave fica só neste aparelho e não vai para a coleção nem para o AnkiWeb. Segundo a política da Groq, os pedidos não são usados para treinar modelos; confira os termos atuais antes de usar.</p>
</section>

<style>
  .chave-ia { display: flex; gap: var(--e2); flex-wrap: wrap; }
  .chave-ia input { font: inherit; flex: 1; min-width: 220px; color: var(--tinta); background: var(--superficie); border: 1px solid var(--linha); border-radius: var(--r-controle); padding: 8px 10px; }
  button { font: inherit; border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta); border-radius: var(--r-controle); padding: 8px 14px; cursor: pointer; }
  button:disabled { opacity: 0.5; }
  .nota { color: var(--grafite); font-size: var(--t-1); }
  .linha-estado { color: var(--grafite); max-width: 62ch; }
</style>
