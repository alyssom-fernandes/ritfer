<!--
  Ajustes, Privacidade: o que sai deste aparelho e para onde, uma linha por caso.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import EnvioFala from "../pratica/EnvioFala.svelte";
</script>

<section class="bloco" aria-labelledby="t-privacidade">
  <h2 id="t-privacidade">O que sai deste aparelho</h2>
  <p class="nota">Sem anúncio e sem rastreador. Só sai algo quando você usa:</p>
  <ul class="privacidade">
    <li><strong>Sincronizar</strong>: a coleção vai para o AnkiWeb ou o seu servidor.</li>
    <li><strong>IA</strong>: o que você manda (uma pergunta, um texto colado) vai para a Groq, com a sua chave.</li>
    <EnvioFala />
    <li><strong>Voz do Google</strong>: o texto do cartão vai para o Google.</li>
    <li><strong>Lembrete à noite</strong>: o servidor do Ritfer guarda o endereço de aviso, a hora, o fuso e o último dia com estudo. Desligar apaga.</li>
    <li><strong>Links</strong> (YouGlish, Forvo): o site recebe a palavra pesquisada.</li>
  </ul>
  <p class="nota">A prática das línguas fica aqui: só os dias praticados sincronizam. Backups e exportações também ficam neste aparelho.</p>
</section>
