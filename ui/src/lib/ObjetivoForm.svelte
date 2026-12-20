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
  .objetivo { display: grid; gap: var(--e4); }
  fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: var(--e2); }
  legend { font-weight: 650; margin-bottom: var(--e2); padding: 0; }
  .opcoes { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr)); gap: var(--e2); }
  .opcao { display: grid; gap: 2px; padding: var(--e3); border-radius: var(--r-controle); border: 1px solid var(--linha-forte); cursor: pointer; background: var(--papel); }
  .opcao.marcada { border-color: var(--marca); box-shadow: inset 0 0 0 1px var(--marca); }
  .opcao input { position: absolute; opacity: 0; pointer-events: none; }
  /* o foco tem outra forma que a seleção (tracejado e afastado): com a mesma borda, a opção
     focada e a escolhida pareciam duas respostas marcadas */
  .opcao:has(input:focus-visible) { outline: 2px dashed var(--foco); outline-offset: 4px; }
  .opcao.marcada { background: color-mix(in srgb, var(--marca) 10%, var(--papel)); }
  .opcao.marcada strong::after { content: " ✓"; color: var(--ritmo); }
  .opcao span { color: var(--grafite); font-size: var(--t-1); }
  .linha { display: flex; flex-wrap: wrap; gap: var(--e4); }
  .linha label { display: grid; gap: 4px; font-weight: 600; }
  .linha select, .linha input { font: inherit; font-weight: 400; min-height: 40px; box-sizing: border-box; }
  /* os selects com a mesma cara do campo de texto (sem o cinza e os cantos retos do sistema) */
  .linha input, .linha select { padding: 0 10px; border: 1px solid var(--linha-forte); border-radius: var(--r-controle); background: var(--superficie); color: var(--tinta); }
  .linha select { padding-right: 32px; appearance: none; -webkit-appearance: none; cursor: pointer;
    background: var(--superficie) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='m3 4.5 3 3 3-3' fill='none' stroke='%23888' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat right 12px center; }
  @media (pointer: coarse) { .linha select, .linha input { min-height: 44px; } }
  .nota { margin: 0; color: var(--grafite); font-size: var(--t-1); }
  .acoes { display: flex; align-items: center; gap: var(--e3); }
  .ok { color: var(--certo-texto); font-weight: 600; }
</style>
