<!-- Primeira abertura: ainda não há coleção neste aparelho. Dois caminhos lado a lado: quem já
     usa o Anki traz a coleção (backup .colpkg ou AnkiWeb); quem é novo começa do zero. -->
<script lang="ts">
  import Marca from "../lib/Marca.svelte";
  import Icone from "../lib/Icone.svelte";
  import Dica from "../lib/Dica.svelte";
  import { criarColecao, emPwa, importarColecao, podeImportar } from "../lib/nucleo";

  let { onimportou }: { onimportou: (destino?: "dados") => void } = $props();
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
      if (!r.cancelado) onimportou();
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

<div class="boas-vindas">
  <section class="apresenta">
    <div class="marca"><Marca altura={72} /></div>
    <h1 tabindex="-1">Lembre do que estuda.</h1>
    <p class="sub">Cartões de pergunta e resposta que voltam no dia em que você está para esquecer.
      Com o mesmo núcleo do Anki.</p>
  </section>

  <section class="caminhos" aria-label="Como começar">
    <div class="caminho">
      <h2>Sou novo aqui</h2>
      <p>Crie os seus cartões, tire cartões de textos em inglês ou comece por seis cartões de exemplo que ensinam o app.</p>
      <button class="botao principal" onclick={() => criar()} disabled={!!ocupado || !podeImportar}>
        <Icone nome="estudar" tamanho={14} /> {ocupado === "criar" ? "Preparando…" : "Começar do zero"}
      </button>
    </div>

    <div class="caminho">
      <h2>Já uso o Anki</h2>
      <p>Seus cartões, o histórico e a mídia entram como estão, e o agendamento continua igual.</p>
      <div class="acoes">
        <button class="botao" onclick={escolher} disabled={!!ocupado || !podeImportar}>
          {ocupado === "importar" ? "Importando…" : "Trazer do Anki do computador"}
        </button>
        <Dica rotulo="Como gerar o backup" texto="No Anki do computador: Arquivo, Exportar. Escolha Pacote de coleção do Anki (.colpkg), marque Incluir mídia e salve. Depois escolha o arquivo aqui." />
      </div>
      <div class="acoes">
        <button class="botao" onclick={() => criar("dados")} disabled={!!ocupado || !podeImportar}>
          {ocupado === "sincronizar" ? "Preparando…" : "Entrar com o AnkiWeb"}
        </button>
        <Dica rotulo="Sobre o AnkiWeb" texto="Use a mesma conta do Anki e do AnkiDroid. Você entra em Ajustes e o app baixa a coleção inteira na primeira sincronização." />
      </div>
    </div>

    <input bind:this={seletor} type="file" accept=".colpkg" hidden
      onchange={(e) => { const f = e.currentTarget.files?.[0]; if (f) importar(f); e.currentTarget.value = ""; }} />
    {#if !podeImportar}
      <p class="nota">Funciona no app instalado ou no navegador (PWA).</p>
    {:else if emPwa}
      <p class="nota">No navegador, a coleção fica guardada neste aparelho. Um backup sem mídia é bem mais leve para o celular.</p>
    {/if}
    {#if erro}
      <p class="erro" role="alert">{erro}</p>
    {/if}
  </section>
</div>

<style>
  .boas-vindas {
    min-height: calc(100dvh - 100px);
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(320px, 1fr);
    gap: var(--e7);
    align-items: center;
    padding: var(--e5) clamp(var(--e5), 6vw, var(--e8)) var(--e7);
    max-width: 1440px;
    margin: 0 auto;
  }
  .marca { color: var(--tinta); margin-bottom: var(--e5); }
  h1 {
    margin: 0;
    font-size: clamp(2.6rem, 6vw, var(--t7));
    letter-spacing: -0.02em;
    line-height: 0.95;
    text-wrap: balance;
  }
  .sub { margin: var(--e4) 0 0; color: var(--grafite); font-size: var(--t1); max-width: 40ch; text-wrap: pretty; }
  .caminhos { display: grid; gap: var(--e4); }
  .caminho {
    background: var(--superficie);
    border-radius: var(--r-palco);
    box-shadow: var(--sombra-palco);
    padding: var(--e5);
    display: grid;
    gap: var(--e3);
    justify-items: start;
  }
  .caminho h2 { margin: 0; font-size: var(--t2); letter-spacing: -0.01em; }
  .caminho p { margin: 0; color: var(--grafite); max-width: 48ch; }
  .acoes { display: flex; align-items: center; gap: 4px; }
  .nota { margin: 0; font-size: var(--t-1); color: var(--grafite); }
  .erro {
    margin: 0;
    padding: 10px 14px;
    border-radius: var(--r-controle);
    background: var(--superficie);
    box-shadow: inset 3px 0 0 var(--nota-1), inset 0 0 0 1px var(--linha);
  }
  @media (max-width: 56.1875em) {
    .boas-vindas { grid-template-columns: 1fr; gap: var(--e5); align-items: start; padding-top: var(--e4); }
    .marca { display: none; }
  }
</style>
