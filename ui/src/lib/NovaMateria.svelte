<!--
  Nova matéria: uma língua pronta, que se baixa aqui, ou qualquer outro assunto, que nasce como um baralho.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import Folha from "./Folha.svelte";
  import Linguas from "./lingua/Linguas.svelte";
  import { navegador } from "./nucleo";
  import { lerMaterias } from "./materias.svelte";
  import type { Materia } from "./materias";
  let { onfechar, onpronta }: { onfechar: () => void; onpronta: (m: Materia) => void } = $props();
  let nome = $state("");
  let erro = $state("");
  let criando = $state(false);
  async function criar(e: Event) {
    e.preventDefault();
    const n = nome.trim();
    if (!n || criando) return;
    criando = true;
    try {
      const { id } = await navegador.criarBaralho(n);
      const m = (await lerMaterias()).find((x) => x.partes.some((p) => p.id === id));
      onfechar();
      if (m) onpronta(m);
    } catch (x) { erro = x instanceof Error ? x.message : String(x); criando = false; }
  }
  async function comLingua(l: string) {
    const m = (await lerMaterias()).find((x) => x.lingua === l);
    onfechar();
    if (m) onpronta(m);
  }
</script>

<Folha titulo="O que você quer estudar?" {onfechar}>
  <form onsubmit={criar}>
    <label class="v-campo"><span>Uma matéria</span>
      <input data-foco bind:value={nome} placeholder="Direito Constitucional" autocomplete="off" enterkeyhint="done" oninput={() => (erro = "")} /></label>
    {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
    <button class="v-grande" type="submit" disabled={!nome.trim() || criando}>Criar matéria</button>
  </form>
  <h2 class="v-h2">Ou uma língua</h2>
  <Linguas onescolher={comLingua} />
</Folha>

<style>
  form { margin-bottom: 30px; }
</style>
