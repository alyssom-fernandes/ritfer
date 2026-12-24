<!--
  Ajustes, Aparência: o tema, a letra dos cartões e o movimento. O cartão de amostra muda na hora; no computador ele
  fica ao lado, do tamanho de um cartão, enquanto se escolhe.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts">
  import { letra, TAMANHO } from "../letra.svelte";
  import { movimento, type PrefMovimento } from "../movimento.svelte";
  import { tema, type PrefTema } from "../tema.svelte";
</script>

<section class="bloco aparencia" aria-label="Aparência">
  <div class="amostra" class:modelo={!letra.ritfer} style:--escala={letra.tamanho / 100} aria-hidden="true"><p>Qual é a capital da <b>Austrália</b>?</p></div>
  <div class="escolhas">
    <div id="aj-tema">
      <h3 class="titulo-lista">Tema</h3>
      <div class="v-seg" role="radiogroup" aria-label="Tema">{#each [["sistema", "Automático"], ["escuro", "Escuro"], ["claro", "Claro"]] as [v, rot] (v)}<button role="radio" aria-checked={tema.pref === v} onclick={() => (tema.pref = v as PrefTema)}>{rot}</button>{/each}</div>
      <p class="nota">Automático segue o aparelho.</p>
    </div>
    <div id="aj-letra">
      <h3 class="titulo-lista">Letra dos cartões</h3>
      <label class="v-faixa-valor" for="letra-tamanho"><span>Tamanho</span><output>{letra.tamanho}%</output></label>
      <input id="letra-tamanho" type="range" min={TAMANHO.min} max={TAMANHO.max} step={TAMANHO.passo} value={letra.tamanho}
        style:--p="{((letra.tamanho - TAMANHO.min) / (TAMANHO.max - TAMANHO.min)) * 100}%" aria-valuetext="{letra.tamanho}%"
        oninput={(e) => (letra.tamanho = Number(e.currentTarget.value))} />
      <p class="v-pontas" aria-hidden="true"><span>Menor</span><span>Maior</span></p>
    </div>
    <div class="preferencia" id="aj-fonte">
      <label class="chave">
        <input type="checkbox" role="switch" checked={letra.ritfer} onchange={(e) => (letra.ritfer = e.currentTarget.checked)} />
        <span class="trilho" aria-hidden="true"><span></span></span>
        <span class="texto"><strong>Usar a letra do Ritfer</strong><span>Só no visual padrão do Anki.</span></span>
      </label>
    </div>
    <div id="aj-movimento">
      <h3 class="titulo-lista">Movimento</h3>
      <div class="v-seg" role="radiogroup" aria-label="Movimento">{#each [["sistema", "Automático"], ["reduzido", "Reduzido"], ["completo", "Completo"]] as [v, rot] (v)}<button role="radio" aria-checked={movimento.pref === v} onclick={() => (movimento.pref = v as PrefMovimento)}>{rot}</button>{/each}</div>
      <p class="nota">Reduzido troca deslizes por cortes.</p>
    </div>
  </div>
</section>

<style>
  .escolhas { display: grid; gap: 26px; align-content: start; min-width: 0; max-width: 460px; }
  .escolhas .titulo-lista { margin: 0 0 12px !important; }
  .escolhas .v-seg { margin: 0 0 10px; }
  .v-faixa-valor { margin-top: 0; }
  /* a amostra: o cartão do estudo, pequeno, com a letra e o tamanho escolhidos */
  /* a maior palavra cabe na linha com qualquer letra do aparelho: "Austrália?" tem 5 vezes a altura da letra */
  .amostra { container-type: inline-size; position: relative; isolation: isolate; overflow: hidden; max-width: 460px; min-height: 142px; margin-bottom: 8px; padding: 24px 50px 26px 24px; display: flex; align-items: center; border-radius: 16px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); }
  .amostra::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 26px) 0, 100% 0, 100% 100%, calc(100% - 13px) 100%); }
  .amostra p { margin: 0; font: 620 min(calc(1.6875rem * var(--escala, 1)), 19.5cqi)/1.18 var(--fonte); letter-spacing: -0.018em; text-wrap: balance; hyphens: manual; }
  .amostra b { font-weight: 800; text-decoration: underline; text-decoration-color: color-mix(in srgb, currentColor 48%, transparent); text-decoration-thickness: 3px; text-underline-offset: 0.17em; text-decoration-skip-ink: none; }
  /* sem a letra do Ritfer: a do modelo padrão do Anki */
  .amostra.modelo { justify-content: center; }
  .amostra.modelo p { font: 400 min(calc(1.25rem * var(--escala, 1)), 19cqi)/1.5 Arial, Helvetica, sans-serif; letter-spacing: 0; text-align: center; }
  .amostra.modelo b { font-weight: 700; text-decoration: none; }
  @media (min-width: 68.75em) {
    .aparencia { grid-template-columns: minmax(0, 400px) minmax(0, 1fr) !important; gap: clamp(36px, 4vw, 64px) !important; }
    .escolhas { grid-area: 1 / 1; gap: 34px; }
    .amostra { grid-area: 1 / 2; position: sticky; top: 40px; align-self: start; max-width: 620px; min-height: clamp(250px, 26vw, 400px); margin: 4px 8px 0 0; padding: 36px 76px 36px 36px; align-items: flex-start; rotate: -1.4deg; }
    .amostra p { font-size: min(calc(2.25rem * var(--escala, 1)), 19.5cqi); }
    .amostra.modelo { align-items: center; }
    /* letra bem maior num arranjo largo (o Safari não escala as medidas da janela com ela): uma coluna só */
    :global(:root[data-letra-grande]) .aparencia { grid-template-columns: minmax(0, 1fr) !important; }
    :global(:root[data-letra-grande]) .aparencia .amostra { grid-area: auto; position: relative; top: 0; }
    :global(:root[data-letra-grande]) .aparencia .escolhas { grid-area: auto; grid-template-columns: minmax(0, 1fr); }
  }
</style>
