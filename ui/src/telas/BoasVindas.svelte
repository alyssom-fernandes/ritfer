<!-- Primeira abertura: ainda não há coleção neste aparelho. Dois caminhos lado a lado: quem já
     usa o Anki traz a coleção (backup .colpkg ou AnkiWeb); quem é novo começa do zero. -->
<script lang="ts">
  import { criarColecao, emPwa, importarColecao, podeImportar } from "../lib/nucleo";

  let { onimportou }: {
    /** `recibo`: veio um backup do Anki, e a tela seguinte diz o que chegou */
    onimportou: (destino?: "dados", recibo?: boolean) => void;
  } = $props();
  // só no celular o arquivo com a mídia pesa
  const noCelular = emPwa && matchMedia("(pointer: coarse)").matches;
  let ocupado = $state<"" | "importar" | "criar" | "sincronizar">("");
  let erro = $state("");

  let seletor: HTMLInputElement;

  function escolher() {
    if (emPwa) seletor.click();
    else importar();
  }

  async function importar(arquivo?: File) {
    erro = "";
    ocupado = "importar";
    try {
      const r = await importarColecao(arquivo);
      if (!r.cancelado) onimportou(undefined, true);
    } catch (e) {
      erro = e instanceof Error ? e.message : String(e);
    } finally {
      ocupado = "";
    }
  }
  /** do zero, ou para receber a coleção do AnkiWeb (a sincronização pede uma coleção aberta) */
  async function criar(depois?: "dados") {
    erro = "";
    ocupado = depois ? "sincronizar" : "criar";
    try {
      await criarColecao();
      onimportou(depois);
    } catch (e) {
      erro = e instanceof Error ? e.message : String(e);
    } finally {
      ocupado = "";
    }
  }
</script>

<!-- um cartão grande com a promessa do app, e os dois caminhos no polegar -->
<div class="boas-vindas">
  <section class="cartao">
    <h1 tabindex="-1">Lembre do que estuda</h1>
    <p>Cada cartão volta no dia em que você está para esquecer.</p>
  </section>

  <section class="caminhos" aria-label="Como começar">
    <button class="v-grande" onclick={() => criar()} disabled={!!ocupado || !podeImportar}>{ocupado === "criar" ? "Preparando…" : "Começar do zero"}</button>
    <div class="v-secoes">
      <details>
        <summary><span>Já uso o Anki<em>Cartões, histórico e mídia entram como estão</em></span></summary>
        <div class="anki">
          <button class="v-contorno" onclick={() => criar("dados")} disabled={!!ocupado || !podeImportar}>{ocupado === "sincronizar" ? "Preparando…" : "Entrar com o AnkiWeb"}</button>
          <button class="v-contorno" onclick={escolher} disabled={!!ocupado || !podeImportar}>{ocupado === "importar" ? "Importando…" : "Escolher um arquivo .colpkg"}</button>
          <p class="v-apoio">O arquivo sai do Anki do computador, em Arquivo, Exportar, Pacote de coleção.{#if noCelular}{" "}Sem a mídia ele fica bem mais leve para o celular.{/if}</p>
        </div>
      </details>
    </div>
    <input bind:this={seletor} type="file" accept=".colpkg" hidden
      onchange={(e) => { const f = e.currentTarget.files?.[0]; if (f) importar(f); e.currentTarget.value = ""; }} />
    {#if !podeImportar}<p class="v-apoio">Funciona no app instalado ou no navegador (PWA).</p>{/if}
    {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
  </section>
</div>

<style>
  .boas-vindas { max-width: var(--coluna); min-height: calc(100dvh - 90px); margin: 0 auto; padding: 16px 22px calc(18px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 18px; }
  .cartao { flex: 1; position: relative; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; min-height: 340px; padding: 30px 56px 34px 28px; border-radius: 26px; background: var(--frente); color: var(--frente-texto); box-shadow: var(--sombra-cartao); }
  .cartao::after { content: ""; position: absolute; inset: 0; background: var(--dobra); clip-path: polygon(calc(100% - 34px) 0, 100% 0, 100% 100%, calc(100% - 17px) 100%); }
  h1 { margin: 40px 0 0; font-size: clamp(46px, 14.5vw, 68px); line-height: 0.96; font-weight: 780; font-stretch: 113%; letter-spacing: -0.035em; text-wrap: balance; }
  .cartao p { margin: 18px 0 0; font-size: 19px; line-height: 1.4; font-weight: 560; color: color-mix(in srgb, var(--frente-texto) 86%, var(--frente)); text-wrap: balance; }
  /* por cima da sombra do cartão */
  .caminhos { position: relative; z-index: 1; display: grid; gap: 4px; }
  .anki { display: grid; gap: 8px; padding: 2px 0 18px; }
  .v-erro { margin: 10px 0 0; }
  @media (min-width: 56.25em) {
    .boas-vindas { max-width: 1080px; display: grid; grid-template-columns: 1.15fr 1fr; align-items: center; gap: 60px; padding: 24px 40px; }
    .cartao { min-height: min(600px, calc(100dvh - 180px)); padding: 44px 90px 48px 46px; }
  }
</style>
