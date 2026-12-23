<!--
  Ritfer: o formulário do objetivo (foco, minutos por dia e nível). Usado na janela da
  primeira abertura, com o botão de começar, e em Ajustes, onde vale na hora como o resto dos
  Ajustes, sem Salvar (rodada 13, 22/12/2026).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { lingua } from "./lingua/atual.svelte";
  import { FOCOS, MINUTOS, NIVEIS_OBJETIVO, gravarObjetivo, lerObjetivo, type Foco, type NivelObjetivo, type Objetivo } from "./objetivo";

  let { onsalvo, ondispensar, rotulo = "Salvar", naHora = false }: {
    onsalvo?: (o: Objetivo) => void;
    /** na primeira abertura: o "Agora não", ao lado do botão principal */
    ondispensar?: () => void;
    rotulo?: string;
    /** em Ajustes: grava a cada mudança e não mostra botão */
    naHora?: boolean;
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
  // na hora: a primeira passada só lê (abrir a página não regrava); depois, cada mudança grava,
  // com uma pausa curta para o nome digitado
  let lido = false;
  let espera: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const o = { foco, minutos, nivel, nome: nome.trim().slice(0, 40) };
    if (!naHora) return;
    if (!lido) { lido = true; return; }
    clearTimeout(espera);
    espera = setTimeout(() => onsalvo?.(gravarObjetivo(o)), 400);
  });
</script>

<div class="objetivo">
  <fieldset id="aj-foco">
    <legend>{lingua.escolhida ? `O que você mais quer em ${lingua.nome}?` : "Numa língua nova, o que você mais quer?"}</legend>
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
    <label id="aj-nome">Como quer ser chamado
      <input bind:value={nome} autocomplete="given-name" placeholder="Opcional" maxlength="40" /></label>
    <label>Minutos por dia
      <select bind:value={minutos}>{#each MINUTOS as m (m)}<option value={m}>{m} min</option>{/each}</select></label>
    <label>Seu nível hoje
      <select bind:value={nivel}>{#each NIVEIS_OBJETIVO as n (n.id)}<option value={n.id}>{n.rotulo}</option>{/each}</select></label>
  </div>
  <p class="nota">Muda a prática e os textos, não os cartões.</p>
  {#if !naHora}
    <div class="acoes">
      <button class="botao principal" onclick={salvar}>{rotulo}</button>
      {#if ondispensar}<button class="botao" onclick={ondispensar}>Agora não</button>{/if}
      {#if salvo}<span class="ok" role="status">Salvo ✓</span>{/if}
    </div>
  {/if}
</div>

<style>
  /* o desenho das opções, dos campos e dos botões vem de ajustes.css */
  .objetivo { display: grid; gap: 22px; }
  fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
  legend { padding: 0; }
  .opcao input { pointer-events: none; }
  .linha label:first-child { grid-column: 1 / -1; }
  /* quatro opções: duas a duas, com os cantos do conjunto */
  @media (min-width: 45em) {
    .opcoes { grid-template-columns: 1fr 1fr !important; }
    .opcao { border-radius: 8px !important; }
    .opcao:nth-child(1) { border-top-left-radius: 18px !important; } .opcao:nth-child(2) { border-top-right-radius: 18px !important; }
    .opcao:nth-child(3) { border-bottom-left-radius: 18px !important; } .opcao:nth-child(4) { border-bottom-right-radius: 18px !important; }
  }
  .ok { color: var(--certo-texto); font-weight: 660; }
</style>
