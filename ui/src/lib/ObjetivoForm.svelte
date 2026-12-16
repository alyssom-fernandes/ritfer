<!--
  Ritfer: o formulário do objetivo (foco, minutos por dia e nível). Usado na janela da
  primeira abertura e em Ajustes.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { FOCOS, MINUTOS, NIVEIS_OBJETIVO, gravarObjetivo, lerObjetivo, type Foco, type NivelObjetivo, type Objetivo } from "./objetivo";

  let { onsalvo, rotulo = "Salvar" }: { onsalvo?: (o: Objetivo) => void; rotulo?: string } = $props();
  const atual = lerObjetivo();
  let foco = $state<Foco>(atual?.foco ?? "tudo");
  let minutos = $state(atual?.minutos ?? 10);
  let nivel = $state<NivelObjetivo>(atual?.nivel ?? "A2");
  let salvo = $state(false);
  function salvar() {
    const o = gravarObjetivo({ foco, minutos, nivel });
    salvo = true;
    setTimeout(() => (salvo = false), 3000);
    onsalvo?.(o);
  }
</script>

<div class="objetivo">
  <fieldset>
    <legend>O que você mais quer em inglês?</legend>
    <div class="opcoes">
      {#each FOCOS as f (f.id)}
        <label class="opcao" class:marcada={foco === f.id}>
          <input type="radio" name="foco" value={f.id} bind:group={foco} />
          <strong>{f.rotulo}</strong><span>{f.texto}</span>
        </label>
      {/each}
    </div>
  </fieldset>
  <div class="linha">
    <label>Minutos por dia
      <select bind:value={minutos}>{#each MINUTOS as m (m)}<option value={m}>{m} min</option>{/each}</select></label>
    <label>Seu nível hoje
      <select bind:value={nivel}>{#each NIVEIS_OBJETIVO as n (n.id)}<option value={n.id}>{n.rotulo}</option>{/each}</select></label>
  </div>
  <p class="nota">Isso muda a prática recomendada (o seu foco vem primeiro) e o nível em que a biblioteca de textos abre. Não muda os cartões.</p>
  <div class="acoes">
    <button class="botao principal" onclick={salvar}>{rotulo}</button>
    {#if salvo}<span class="ok" role="status">Salvo ✓</span>{/if}
  </div>
</div>

<style>
  .objetivo { display: grid; gap: var(--e4); }
  fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: var(--e2); }
  legend { font-weight: 650; margin-bottom: var(--e2); padding: 0; }
  .opcoes { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr)); gap: var(--e2); }
  .opcao { display: grid; gap: 2px; padding: var(--e3); border-radius: var(--r-controle); border: 1px solid var(--linha-forte); cursor: pointer; background: var(--papel); }
  .opcao.marcada { border-color: var(--marca); box-shadow: inset 0 0 0 1px var(--marca); }
  .opcao input { position: absolute; opacity: 0; pointer-events: none; }
  .opcao:has(input:focus-visible) { outline: 2px solid var(--marca); outline-offset: 2px; }
  .opcao span { color: var(--grafite); font-size: var(--t-1); }
  .linha { display: flex; flex-wrap: wrap; gap: var(--e4); }
  .linha label { display: grid; gap: 4px; font-weight: 600; }
  .linha select { font: inherit; font-weight: 400; min-height: 40px; }
  .nota { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .acoes { display: flex; align-items: center; gap: var(--e3); }
  .ok { color: var(--certo-texto); font-weight: 600; }
</style>
