<!--
  Ritfer: casca da interface. Três telas: Hoje (o ritmo, o plano e os baralhos),
  Estudo e Dados (sincronização, backups, coleção). Sem coleção aberta, a primeira
  abertura oferece importar um backup do Anki.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Marca from "./lib/Marca.svelte";
  import Inicio from "./telas/Inicio.svelte";
  import Estudo from "./telas/Estudo.svelte";
  import Dados from "./telas/Dados.svelte";
  import BoasVindas from "./telas/BoasVindas.svelte";
  import { nucleo, type Estado } from "./lib/nucleo";

  type Tela =
    | { nome: "carregando" }
    | { nome: "boas-vindas" }
    | { nome: "inicio" }
    | { nome: "estudo"; meta: number; baralho: string; origem: "plano" | "baralho" }
    | { nome: "dados" };
  let tela = $state<Tela>({ nome: "carregando" });
  let versao = $state(0); // força recarregar o Hoje ao voltar
  let estado = $state<Estado | null>(null);

  async function atualizarEstado() {
    estado = await nucleo.estado().catch(() => null);
    return estado;
  }

  onMount(async () => {
    const e = await atualizarEstado();
    // só no desenvolvimento: ver a primeira abertura com uma coleção aberta (capturas de tela)
    const forcar = import.meta.env.DEV && location.hash === "#boas-vindas";
    tela = forcar || (e && !e.aberta) ? { nome: "boas-vindas" } : { nome: "inicio" };
  });

  function estudar(meta: number, baralho: string, origem: "plano" | "baralho") {
    tela = { nome: "estudo", meta, baralho, origem };
  }
  function irPara(nome: "inicio" | "dados") {
    tela = { nome };
    versao++;
    atualizarEstado();
  }
  async function colecaoMudou() {
    await atualizarEstado();
    irPara("inicio");
  }
</script>

<div class="app" class:foco={tela.nome === "estudo"}>
  <!-- no estudo a barra some (modo de foco); a tela de estudo tem o próprio topo -->
  {#if tela.nome !== "estudo"}
  <header class="barra">
    <button class="marca" onclick={() => irPara("inicio")} aria-label="Ritfer, ir para Hoje">
      <Marca />
      <span>Ritfer</span>
    </button>
    {#if tela.nome !== "boas-vindas" && tela.nome !== "carregando"}
      <nav aria-label="Telas">
        <button class:ativo={tela.nome === "inicio"} onclick={() => irPara("inicio")}>Hoje</button>
        <button class:ativo={tela.nome === "dados"} onclick={() => irPara("dados")}>Dados</button>
      </nav>
    {/if}
    <button class="local" onclick={() => irPara("dados")}
      title={estado?.servidor ? `Sincroniza com ${estado.servidor.endpoint ?? "o servidor"}` : "A coleção fica neste aparelho. A sincronização ainda não está configurada."}>
      <span class="ponto" class:ligado={!!estado?.servidor}></span>
      {estado?.servidor ? "Sincroniza" : "Só neste aparelho"}
    </button>
  </header>
  {/if}

  <main>
    {#if tela.nome === "boas-vindas"}
      <BoasVindas onimportou={colecaoMudou} />
    {:else if tela.nome === "inicio"}
      {#key versao}
        <Inicio onestudar={estudar} />
      {/key}
    {:else if tela.nome === "estudo"}
      <Estudo meta={tela.meta} baralho={tela.baralho} origem={tela.origem} onsair={() => irPara("inicio")} />
    {:else if tela.nome === "dados"}
      {#key versao}
        <Dados {estado} onmudou={colecaoMudou} onestado={atualizarEstado} />
      {/key}
    {/if}
  </main>
</div>

<style>
  .app {
    min-height: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr;
  }
  .app.foco { grid-template-rows: 1fr; }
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
  nav { display: flex; gap: var(--e1); }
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
    border: 0;
    background: none;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 999px;
  }
  .local:hover { background: var(--superficie-2); color: var(--tinta); }
  .ponto { width: 7px; height: 7px; border-radius: 50%; background: var(--nevoa); }
  .ponto.ligado { background: var(--nota-3); }
  main { min-width: 0; }
  @media (max-width: 560px) {
    .barra { padding: var(--e2) var(--e4); gap: var(--e3); }
    .local { display: none; }
  }
</style>
