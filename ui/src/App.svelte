<!-- Ritfer: casca da interface. Duas telas: Hoje (o ritmo, o plano e os baralhos) e Estudo. -->
<script lang="ts">
  import Marca from "./lib/Marca.svelte";
  import Inicio from "./telas/Inicio.svelte";
  import Estudo from "./telas/Estudo.svelte";

  type Tela = { nome: "inicio" } | { nome: "estudo"; meta: number; baralho: string };
  let tela = $state<Tela>({ nome: "inicio" });
  let versao = $state(0); // força recarregar o Hoje ao voltar do estudo

  function estudar(meta: number, baralho: string) {
    tela = { nome: "estudo", meta, baralho };
  }
  function voltar() {
    tela = { nome: "inicio" };
    versao++;
  }
</script>

<div class="app">
  <header class="barra">
    <button class="marca" onclick={voltar} aria-label="Ritfer, ir para Hoje">
      <Marca />
      <span>Ritfer</span>
    </button>
    <nav aria-label="Telas">
      <button class:ativo={tela.nome === "inicio"} onclick={voltar}>Hoje</button>
      <button class:ativo={tela.nome === "estudo"} disabled={tela.nome !== "estudo"}>Estudo</button>
    </nav>
    <span class="local" title="A coleção fica neste aparelho. A sincronização ainda não está configurada.">
      <span class="ponto"></span>Neste aparelho
    </span>
  </header>

  <main>
    {#if tela.nome === "inicio"}
      {#key versao}
        <Inicio onestudar={estudar} />
      {/key}
    {:else}
      <Estudo meta={tela.meta} baralho={tela.baralho} onsair={voltar} />
    {/if}
  </main>
</div>

<style>
  .app {
    min-height: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr;
  }
  .barra {
    display: flex;
    align-items: center;
    gap: var(--e5);
    padding: var(--e3) var(--e5);
    border-bottom: 1px solid var(--linha);
    position: sticky;
    top: 0;
    z-index: 5;
    background: color-mix(in srgb, var(--papel) 82%, transparent);
    backdrop-filter: saturate(1.4) blur(14px);
  }
  .marca {
    display: inline-flex;
    align-items: center;
    gap: var(--e2);
    border: 0;
    background: none;
    padding: var(--e1) var(--e2) var(--e1) 0;
    font-weight: 680;
    font-stretch: 112%;
    letter-spacing: -0.01em;
    font-size: var(--t1);
    cursor: pointer;
  }
  nav {
    display: flex;
    gap: var(--e1);
  }
  nav button {
    border: 0;
    background: none;
    padding: 6px 12px;
    border-radius: 999px;
    color: var(--grafite);
    font-weight: 520;
    cursor: pointer;
    transition: background var(--d-rapida), color var(--d-rapida);
  }
  nav button:hover:not(:disabled) { color: var(--tinta); background: var(--superficie-2); }
  nav button.ativo { color: var(--tinta); background: var(--superficie); box-shadow: inset 0 0 0 1px var(--linha); }
  nav button:disabled:not(.ativo) { opacity: 0.45; cursor: default; }
  .local {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: var(--e2);
    color: var(--grafite);
    font-size: var(--t-1);
  }
  .ponto {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--nevoa);
  }
  main {
    min-width: 0;
  }
  @media (max-width: 560px) {
    .barra { padding: var(--e2) var(--e4); gap: var(--e3); }
    .local { display: none; }
  }
</style>
