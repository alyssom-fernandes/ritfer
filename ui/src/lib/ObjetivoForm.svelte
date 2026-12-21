<!--
  Ritfer: o formulário do objetivo (foco, minutos por dia e nível). Usado na janela da
  primeira abertura e em Ajustes.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { FOCOS, MINUTOS, NIVEIS_OBJETIVO, gravarObjetivo, lerObjetivo, type Foco, type NivelObjetivo, type Objetivo } from "./objetivo";

  let { onsalvo, ondispensar, rotulo = "Salvar" }: {
    onsalvo?: (o: Objetivo) => void;
    /** na primeira abertura: o "Agora não", ao lado do botão principal */
    ondispensar?: () => void;
    rotulo?: string;
  } = $props();
  const atual = lerObjetivo();
  let foco = $state<Foco>(atual?.foco ?? "tudo");
  let minutos = $state(atual?.minutos ?? 10);
  let nivel = $state<NivelObjetivo>(atual?.nivel ?? "A2");
  let nome = $state(atual?.nome ?? "");
  let salvo = $state(false);
  function salvar() {
    const o = gravarObjetivo({ foco, minutos, nivel, nome: nome.trim().slice(0, 40) });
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
    <label>Como quer ser chamado
      <input bind:value={nome} autocomplete="given-name" placeholder="Opcional" maxlength="40" /></label>
    <label>Minutos por dia
      <select bind:value={minutos}>{#each MINUTOS as m (m)}<option value={m}>{m} min</option>{/each}</select></label>
    <label>Seu nível hoje
      <select bind:value={nivel}>{#each NIVEIS_OBJETIVO as n (n.id)}<option value={n.id}>{n.rotulo}</option>{/each}</select></label>
  </div>
  <p class="nota">Isso muda a prática recomendada (o seu foco vem primeiro) e o nível em que a biblioteca de textos abre. Não muda os cartões.</p>
  <div class="acoes">
    <button class="botao principal" onclick={salvar}>{rotulo}</button>
    {#if ondispensar}<button class="botao" onclick={ondispensar}>Agora não</button>{/if}
    {#if salvo}<span class="ok" role="status">Salvo ✓</span>{/if}
  </div>
</div>

<style>
  /* o desenho das opções, dos campos e dos botões vem de ajustes.css */
  .objetivo { display: grid; gap: 22px; }
  fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
  legend { padding: 0; }
  .opcao input { pointer-events: none; }
  .linha label:first-child { grid-column: 1 / -1; }
  .ok { color: var(--certo-texto); font-weight: 660; }
</style>
