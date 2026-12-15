<!--
  Ritfer: casca da interface. Telas: Hoje (o ritmo, o plano e o que estudar hoje),
  Baralhos (a árvore e a busca), Estudo e Dados (sincronização, backups, coleção).
  Sem coleção aberta, a primeira abertura oferece importar um backup do Anki.
  Ctrl+K (ou "/" fora de um campo de texto) leva à busca de cartões.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Marca from "./lib/Marca.svelte";
  import Inicio from "./telas/Inicio.svelte";
  import Estudo from "./telas/Estudo.svelte";
  import Dados from "./telas/Dados.svelte";
  import Baralhos from "./telas/Baralhos.svelte";
  import BoasVindas from "./telas/BoasVindas.svelte";
  import { nucleo, type Estado } from "./lib/nucleo";

  type Tela =
    | { nome: "carregando" }
    | { nome: "boas-vindas" }
    | { nome: "inicio" }
    | { nome: "estudo"; meta: number; baralho: string; origem: "plano" | "baralho" }
    | { nome: "dados" }
    | { nome: "baralhos"; buscar?: boolean };
  let tela = $state<Tela>({ nome: "carregando" });
  let versao = $state(0); // força recarregar o Hoje ao voltar
  let estado = $state<Estado | null>(null);
  let online = $state(navigator.onLine);
  $effect(() => {
    const ligar = () => (online = true);
    const desligar = () => (online = false);
    addEventListener("online", ligar);
    addEventListener("offline", desligar);
    return () => { removeEventListener("online", ligar); removeEventListener("offline", desligar); };
  });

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
  function irPara(nome: "inicio" | "dados" | "baralhos", buscar = false) {
    tela = nome === "baralhos" ? { nome, buscar } : { nome };
    versao++;
    atualizarEstado();
  }
  /** Ctrl+K ou "/" (fora de um campo de texto) abrem a busca, de qualquer tela com a barra. */
  function tecla(e: KeyboardEvent) {
    if (tela.nome === "baralhos" || tela.nome === "estudo" || tela.nome === "boas-vindas" || tela.nome === "carregando") return;
    if (e.altKey || e.metaKey || document.querySelector("dialog[open]")) return;
    const digitando = (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
    if ((e.key === "/" && !digitando && !e.ctrlKey) || (e.ctrlKey && e.key.toLowerCase() === "k")) {
      e.preventDefault();
      irPara("baralhos", true);
    }
  }

  async function colecaoMudou() {
    await atualizarEstado();
    irPara("inicio");
  }
</script>

<svelte:window onkeydown={tecla} />

<div class="app" class:foco={tela.nome === "estudo"}>
  <!-- no estudo a barra some (modo de foco); a tela de estudo tem o próprio topo -->
  {#if tela.nome !== "estudo"}
  <header class="barra">
    <button class="marca" onclick={() => irPara("inicio")} aria-label="Ritfer, ir para Hoje">
      <Marca tamanho={24} />
      <span>Ritfer</span>
    </button>
    {#if tela.nome !== "boas-vindas" && tela.nome !== "carregando"}
      <nav aria-label="Telas">
        <button class:ativo={tela.nome === "inicio"} aria-current={tela.nome === "inicio" ? "page" : undefined} onclick={() => irPara("inicio")}>Hoje</button>
        <button class:ativo={tela.nome === "baralhos"} aria-current={tela.nome === "baralhos" ? "page" : undefined} onclick={() => irPara("baralhos")}>Baralhos</button>
        <button class:ativo={tela.nome === "dados"} aria-current={tela.nome === "dados" ? "page" : undefined} onclick={() => irPara("dados")}>Dados</button>
      </nav>
    {/if}
    <button class="local" onclick={() => irPara("dados")}
      title={!online && estado?.servidor ? "Sem internet: estudar funciona, e a sincronização espera a conexão voltar."
        : estado?.servidor ? `Sincroniza com ${estado.servidor.endpoint ?? "o servidor"}`
        : "A coleção fica neste aparelho. A sincronização ainda não está configurada."}>
      <span class="ponto" class:ligado={!!estado?.servidor && online} class:fora={!!estado?.servidor && !online}></span>
      {estado?.servidor ? (online ? "Sincroniza" : "Sem internet") : "Só neste aparelho"}
    </button>
  </header>
  {/if}

  <main>
    {#if tela.nome === "boas-vindas"}
      <BoasVindas onimportou={colecaoMudou} />
    {:else if tela.nome === "inicio"}
      {#key versao}
        <Inicio onestudar={estudar} onbaralhos={() => irPara("baralhos")} ondados={() => irPara("dados")} />
      {/key}
    {:else if tela.nome === "estudo"}
      <Estudo meta={tela.meta} baralho={tela.baralho} origem={tela.origem} onsair={() => irPara("inicio")}
        onbaralhos={() => irPara("baralhos")} />
    {:else if tela.nome === "baralhos"}
      {#key versao}
        <Baralhos onestudar={estudar} focarBusca={tela.buscar} />
      {/key}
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
    background: var(--papel);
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
  /* abas como num índice impresso: a ativa ganha o traço de tinta embaixo */
  nav { display: flex; gap: var(--e5); align-self: stretch; }
  nav button {
    border: 0;
    background: none;
    padding: 0 1px;
    border-radius: 0;
    color: var(--grafite);
    font-weight: 540;
    cursor: pointer;
    box-shadow: inset 0 0 0 0 var(--tinta);
    transition: color var(--d-rapida), box-shadow var(--d-media) var(--mola);
  }
  nav button:hover:not(:disabled) { color: var(--tinta); }
  nav button.ativo { color: var(--tinta); box-shadow: inset 0 -2px 0 0 var(--tinta); }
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
  .local { white-space: nowrap; }
  .local:hover { background: var(--superficie-2); color: var(--tinta); }
  .ponto { width: 7px; height: 7px; border-radius: 50%; background: var(--nevoa); }
  .ponto.ligado { background: var(--nota-3); }
  .barra { padding-top: 0; padding-bottom: 0; min-height: 56px; }
  .ponto.fora { background: var(--nota-2); }
  main { min-width: 0; }
  @media (max-width: 560px) {
    .barra { padding: var(--e2) var(--e4); gap: var(--e3); }
    .local { display: none; }
  }
</style>
