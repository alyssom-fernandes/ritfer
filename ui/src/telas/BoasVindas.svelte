<!-- Primeira abertura: ainda não há coleção neste aparelho. -->
<script lang="ts">
  import Marca from "../lib/Marca.svelte";
  import { emPwa, importarColecao, podeImportar } from "../lib/nucleo";

  let { onimportou }: { onimportou: () => void } = $props();
  let ocupado = $state(false);
  let erro = $state("");

  let seletor: HTMLInputElement;

  function escolher() {
    if (emPwa) seletor.click();
    else importar();
  }

  async function importar(arquivo?: File) {
    erro = "";
    ocupado = true;
    try {
      const r = await importarColecao(arquivo);
      if (!r.cancelado) onimportou();
    } catch (e) {
      erro = e instanceof Error ? e.message : String(e);
    } finally {
      ocupado = false;
    }
  }
</script>

<section class="boas-vindas">
  <div class="marca"><Marca altura={64} /></div>
  <h1>Traga a sua coleção do Anki.</h1>
  <p class="sub">
    O Ritfer usa o mesmo núcleo do Anki. Seus cartões, o histórico de revisões e a mídia entram como
    estão, e o agendamento continua igual.
  </p>
  <ol class="passos">
    <li>No Anki do computador, abra <strong>Arquivo → Exportar</strong>.</li>
    <li>Escolha <strong>Pacote de coleção do Anki (.colpkg)</strong> e marque <strong>Incluir mídia</strong>.</li>
    <li>Importe o arquivo aqui.</li>
  </ol>
  <button class="importar" onclick={escolher} disabled={ocupado || !podeImportar}>
    {ocupado ? "Importando…" : "Importar backup do Anki"}
  </button>
  <input bind:this={seletor} type="file" accept=".colpkg" hidden
    onchange={(e) => { const f = e.currentTarget.files?.[0]; if (f) importar(f); e.currentTarget.value = ""; }} />
  {#if !podeImportar}
    <p class="nota">Importar um backup só funciona no app instalado.</p>
  {:else if emPwa}
    <p class="nota">No navegador, a coleção fica guardada neste aparelho. Um backup sem mídia é bem mais leve para o celular.</p>
  {/if}
  {#if erro}
    <p class="erro" role="alert">{erro}</p>
  {/if}
</section>

<style>
  .boas-vindas {
    max-width: 560px;
    margin: 0 auto;
    padding: var(--e8) var(--e5);
    display: grid;
    gap: var(--e4);
    justify-items: start;
  }
  .marca { color: var(--tinta); margin-bottom: var(--e2); }
  h1 {
    margin: 0;
    font-size: var(--t5);
    font-weight: var(--peso-titulo);
    font-stretch: var(--largura-titulo);
    letter-spacing: -0.012em;
    line-height: 1.04;
    text-wrap: balance;
  }
  .sub { margin: 0; color: var(--grafite); font-size: var(--t1); text-wrap: pretty; }
  .passos { margin: var(--e2) 0; padding-left: 1.3em; display: grid; gap: var(--e2); color: var(--grafite); }
  .passos strong { color: var(--tinta); font-weight: 600; }
  .importar {
    border: 0;
    border-radius: var(--r-controle);
    padding: 13px 20px;
    background: var(--marca);
    color: var(--marca-tinta);
    box-shadow: 0 3px 0 var(--marca-sombra);
    font-weight: 700;
    cursor: pointer;
    transition: transform var(--d-rapida) var(--mola);
  }
  .importar:active { transform: translateY(3px); box-shadow: none; }
  .importar:disabled { opacity: 0.5; cursor: default; }
  .nota { margin: 0; font-size: var(--t-1); color: var(--grafite); }
  .erro { margin: 0; color: var(--nota-1-texto); }
</style>
