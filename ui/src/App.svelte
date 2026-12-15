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
  import Ler from "./telas/Ler.svelte";
  import Escuta from "./telas/Escuta.svelte";
  import Relatorios from "./telas/Relatorios.svelte";
  import Oclusao from "./lib/Oclusao.svelte";
  import BoasVindas from "./telas/BoasVindas.svelte";
  import { nucleo, type Estado } from "./lib/nucleo";

  type Tela =
    | { nome: "carregando" }
    | { nome: "boas-vindas" }
    | { nome: "inicio" }
    | { nome: "estudo"; meta: number; baralho: string; origem: "plano" | "baralho" }
    | { nome: "dados" }
    | { nome: "ler" }
    | { nome: "escuta" }
    | { nome: "relatorios" }
    | { nome: "oclusao" }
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
  function irPara(nome: "inicio" | "dados" | "baralhos" | "ler" | "escuta" | "relatorios" | "oclusao", buscar = false) {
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
      <Marca altura={26} />
    </button>
    {#if tela.nome !== "boas-vindas" && tela.nome !== "carregando"}
      <nav aria-label="Telas">
        <button class:ativo={tela.nome === "inicio"} aria-current={tela.nome === "inicio" ? "page" : undefined} onclick={() => irPara("inicio")}>Hoje</button>
        <button class:ativo={tela.nome === "ler"} aria-current={tela.nome === "ler" ? "page" : undefined} onclick={() => irPara("ler")}>Ler</button>
        <button class:ativo={tela.nome === "baralhos"} aria-current={tela.nome === "baralhos" ? "page" : undefined} onclick={() => irPara("baralhos")}>Baralhos</button>
        <button class:ativo={tela.nome === "relatorios"} aria-current={tela.nome === "relatorios" ? "page" : undefined} onclick={() => irPara("relatorios")}>Relatórios</button>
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
        <Inicio onestudar={estudar} onbaralhos={() => irPara("baralhos")} ondados={() => irPara("dados")} onouvir={() => irPara("escuta")} />
      {/key}
    {:else if tela.nome === "estudo"}
      <Estudo meta={tela.meta} baralho={tela.baralho} origem={tela.origem} onsair={() => irPara("inicio")}
        onbaralhos={() => irPara("baralhos")} />
    {:else if tela.nome === "baralhos"}
      {#key versao}
        <Baralhos onestudar={estudar} focarBusca={tela.buscar} onoclusao={() => irPara("oclusao")} />
      {/key}
    {:else if tela.nome === "oclusao"}
      <Oclusao onvoltar={() => irPara("baralhos")} />
    {:else if tela.nome === "relatorios"}
      {#key versao}
        <Relatorios ondados={() => irPara("dados")} />
      {/key}
    {:else if tela.nome === "escuta"}
      <Escuta onsair={() => irPara("inicio")} />
    {:else if tela.nome === "ler"}
      {#key versao}
        <Ler />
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
    padding: var(--e2) var(--e2) var(--e2) 0;
    margin-right: var(--e3);
    cursor: pointer;
  }
  /* a aba ativa ganha o acento: o fundo corre da esquerda quando a aba muda */
  nav { display: flex; gap: var(--e2); align-items: center; }
  nav button {
    border: 0;
    padding: 6px 12px;
    border-radius: 8px;
    color: var(--grafite);
    font-weight: 600;
    cursor: pointer;
    background: none;
  }
  nav button:hover:not(:disabled):not(.ativo) { color: var(--tinta); background-color: var(--ritmo-suave); }
  nav button.ativo { color: var(--marca-tinta); background-color: var(--marca); }
  /* a faixa corre da esquerda (uma sombra interna que cresce); a cor de fundo sólida entra no
     fim, e é ela que o leitor de contraste e o tema de alto contraste enxergam */
  @media (prefers-reduced-motion: no-preference) {
    nav button.ativo { animation: passar-aba var(--d-media) var(--mola); }
    @keyframes passar-aba {
      0% { background-color: transparent; color: var(--tinta); box-shadow: inset 0 0 0 0 var(--marca); }
      99.9% { background-color: transparent; color: var(--tinta); box-shadow: inset 160px 0 0 0 var(--marca); }
      100% { background-color: var(--marca); color: var(--marca-tinta); box-shadow: none; }
    }
  }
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
