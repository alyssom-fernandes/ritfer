<!--
  Ajustes, Estudo: os botões de resposta, o digitar e onde se muda quantos cartões por dia.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { gravarBotoes, lerBotoes, prefLocal, type PrefBotoes } from "../botoes";
  import Dica from "../Dica.svelte";
  let { onmaterias }: { onmaterias?: () => void } = $props();

  // botões da nota: vai para a configuração da coleção e sincroniza
  let botoes = $state<PrefBotoes>(prefLocal());
  let botoesErro = $state("");
  onMount(() => { void lerBotoes().then((p) => (botoes = p)); });
  async function mudarBotoes(mudanca: Partial<PrefBotoes>) {
    botoes = { ...botoes, ...mudanca };
    botoesErro = "";
    try {
      botoes = await gravarBotoes(botoes);
    } catch (e) {
      botoesErro = "Vale só neste aparelho: a coleção não gravou agora.";
      console.error(e);
    }
  }
  // preferência deste aparelho (localStorage; não vai para a coleção)
  let producaoRevelar = $state((() => { try { return localStorage.getItem("ritfer:producao-modo") === "revelar"; } catch { return false; } })());
</script>

<section class="bloco" aria-label="Estudo">
  <h3 class="titulo-lista com-dica primeiro" id="aj-botoes">Botões de resposta <Dica rotulo="Onde vale" texto="Esta escolha vai com a coleção e sincroniza com os outros aparelhos." /></h3>
  <div class="botoes-nota" role="radiogroup" aria-labelledby="aj-botoes">
    <label class="opcao" class:marcada={botoes.modo === "quatro"}>
      <input type="radio" name="modo-botoes" checked={botoes.modo === "quatro"} onchange={() => mudarBotoes({ modo: "quatro" })} />
      <span><strong>Quatro botões</strong><span>De novo, Difícil, Bom e Fácil.</span></span>
    </label>
    <label class="opcao" class:marcada={botoes.modo === "dois"}>
      <input type="radio" name="modo-botoes" checked={botoes.modo === "dois"} onchange={() => mudarBotoes({ modo: "dois" })} />
      <span><strong>Dois botões</strong><span>Não lembrei e Lembrei.</span></span>
    </label>
  </div>
  {#if botoes.modo === "dois"}
    <div class="pares">
      <label>
        <span>Não lembrei</span>
        <select value={String(botoes.negativo)} onchange={(e) => mudarBotoes({ negativo: Number(e.currentTarget.value) as 1 | 2 })}>
          <option value="1">De novo</option>
          <option value="2">Difícil</option>
        </select>
      </label>
      <label>
        <span>Lembrei</span>
        <select value={String(botoes.positivo)} onchange={(e) => mudarBotoes({ positivo: Number(e.currentTarget.value) as 3 | 4 })}>
          <option value="3">Bom</option>
          <option value="4">Fácil</option>
        </select>
      </label>
    </div>
    {#if botoes.negativo === 2}<p class="nota aviso-nota">Difícil conta como acerto: o cartão esquecido demora a voltar.</p>{/if}
    <p class="nota com-dica">As teclas 1 a 4 continuam valendo. <Dica rotulo="Por que dois botões" texto="O manual do Anki diz que o FSRS funciona bem só com De novo e Bom e, em alguns casos, fica até mais preciso. Espaço responde {botoes.positivo === 4 ? 'Fácil' : 'Bom'}." /></p>
  {/if}
  {#if botoesErro}<p class="nota aviso-nota" role="status">{botoesErro}</p>{/if}

  <div class="linhas">
    <div class="preferencia" id="aj-revelar">
      <label class="chave">
        <input type="checkbox" role="switch" checked={producaoRevelar}
          onchange={(e) => { producaoRevelar = e.currentTarget.checked; try { localStorage.setItem("ritfer:producao-modo", producaoRevelar ? "revelar" : "digitar"); } catch { /* vale só agora */ } }} />
        <span class="trilho" aria-hidden="true"><span></span></span>
        <span class="texto"><strong>Só revelar, sem digitar</strong><span>Vale neste aparelho.</span></span>
      </label>
    </div>
    <div class="preferencia" id="aj-por-dia">
      <span class="texto"><strong>Cartões por dia</strong><span>Nas opções de cada matéria.</span></span>
      {#if onmaterias}<button class="discreto" onclick={onmaterias}>Abrir Matérias</button>{/if}
    </div>
  </div>
</section>

<style>
  .primeiro { margin-top: 0 !important; }
  .pares { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .linhas { margin-top: 10px; }
</style>
