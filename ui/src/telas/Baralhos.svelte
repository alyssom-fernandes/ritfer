<!--
  Baralhos: a árvore de baralhos com as contagens de hoje e a busca de cartões
  com a sintaxe do Anki. Clicar num baralho estuda; clicar num resultado abre a
  nota para editar. Teclas: "/" ou Ctrl+K vão para a busca; ↓ e ↑ andam nos
  resultados; Esc limpa a busca.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import EditarNota from "../lib/EditarNota.svelte";
  import { nucleo, type Baralho, type Busca } from "../lib/nucleo";

  let { onestudar, focarBusca = false, onoclusao }: {
    onestudar: (meta: number, baralho: string, origem: "plano" | "baralho") => void;
    focarBusca?: boolean;
    onoclusao?: () => void;
  } = $props();

  let baralhos = $state<Baralho[]>([]);
  let atual = $state<number | null>(null);
  let recolhidos = $state(new Set<number>());
  let erroBaralhos = $state("");
  let carregado = $state(false);

  let consulta = $state("");
  let busca = $state<Busca | null>(null);
  let buscando = $state(false);
  let erroBusca = $state("");
  let campo: HTMLInputElement;
  let editar = $state<{ card_id?: number; note_id?: number } | null>(null);

  const numero = new Intl.NumberFormat("pt-BR");
  const data = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric" });

  onMount(async () => {
    try {
      const b = await nucleo.baralhos();
      baralhos = b.baralhos;
      atual = b.atual;
      const r = new Set<number>();
      const marcar = (l: Baralho[]) => l.forEach((x) => { if (x.recolhido) r.add(x.id); marcar(x.filhos); });
      marcar(baralhos);
      recolhidos = r;
    } catch (e) {
      erroBaralhos = e instanceof Error ? e.message : String(e);
    } finally {
      carregado = true;
    }
    if (focarBusca) campo?.focus();
  });

  /** A árvore em linhas, com a profundidade; os filhos de um baralho recolhido não aparecem. */
  const linhas = $derived.by(() => {
    const saida: { b: Baralho; nivel: number }[] = [];
    const andar = (l: Baralho[], nivel: number) => {
      for (const b of l) {
        saida.push({ b, nivel });
        if (b.filhos.length && !recolhidos.has(b.id)) andar(b.filhos, nivel + 1);
      }
    };
    andar(baralhos, 0);
    return saida;
  });

  function alternar(id: number) {
    const r = new Set(recolhidos);
    if (r.has(id)) r.delete(id); else r.add(id);
    recolhidos = r;
  }

  async function estudar(b: Baralho) {
    await nucleo.escolherBaralho(b.id);
    onestudar(b.novos + b.aprendizado + b.revisao, b.nome, "baralho");
  }

  // a busca roda sozinha um instante depois de parar de digitar; Enter roda na hora
  let espera: ReturnType<typeof setTimeout> | undefined;
  let pedido = 0;
  $effect(() => {
    const q = consulta.trim();
    clearTimeout(espera);
    if (!q) { busca = null; erroBusca = ""; return; }
    espera = setTimeout(() => buscar(q), 280);
  });

  async function buscar(q = consulta.trim()) {
    if (!q) return;
    clearTimeout(espera);
    const meu = ++pedido;
    buscando = true;
    try {
      const r = await nucleo.buscar(q, 100);
      if (meu !== pedido) return;
      busca = r;
      erroBusca = "";
    } catch (e) {
      if (meu !== pedido) return;
      busca = null;
      erroBusca = e instanceof Error ? e.message : String(e);
    } finally {
      if (meu === pedido) buscando = false;
    }
  }

  /** O vencimento como o Anki escreve ("2026-07-13", "Novo #396", "(2026-07-13)" se suspenso)
   *  vira "vence 13 de jul. de 2026" ou "novo, posição 396". */
  function vence(t: string): string {
    const limpo = t.replace(/^\((.*)\)$/, "$1");
    const novo = limpo.match(/#\s*(\d+)/);
    if (novo && !/^\d{4}-/.test(limpo)) return `novo, posição ${novo[1]}`;
    const m = limpo.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return limpo;
    return `vence ${data.format(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])))}`;
  }
  const nomeEstado: Record<string, string> = {
    suspenso: "suspenso", adiado: "adiado", marcado: "marcado", bandeira: "com bandeira",
  };

  function teclaBusca(e: KeyboardEvent) {
    if (e.key === "Enter") { e.preventDefault(); buscar(); }
    else if (e.key === "Escape" && consulta) { e.preventDefault(); consulta = ""; }
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      document.querySelector<HTMLButtonElement>(".resultados button")?.focus();
    }
  }
  function teclaResultados(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const todos = [...document.querySelectorAll<HTMLButtonElement>(".resultados button")];
    const i = todos.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowUp" && i <= 0) { campo.focus(); return; }
    todos[Math.min(todos.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))]?.focus();
  }

  function tecla(e: KeyboardEvent) {
    if (editar || e.altKey || e.metaKey) return;
    const digitando = (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
    if ((e.key === "/" && !digitando && !e.ctrlKey) || (e.key.toLowerCase() === "k" && e.ctrlKey)) {
      e.preventDefault();
      campo.focus();
      campo.select();
    }
  }

  async function editou(mudou: boolean) {
    if (mudou) await buscar();
  }
  // colunas extras da busca (preferência deste aparelho)
  let maisColunas = $state((() => { try { return localStorage.getItem("ritfer:busca-colunas") === "sim"; } catch { return false; } })());
  $effect(() => { try { localStorage.setItem("ritfer:busca-colunas", maisColunas ? "sim" : "nao"); } catch { /* sem armazenamento */ } });
</script>

<svelte:window onkeydown={tecla} />

<div class="tela">
  <header>
    <h1>Baralhos</h1>
    <p class="sub">Escolha um baralho para estudar, ou procure um cartão para corrigir.</p>
    {#if onoclusao}<button class="criar-oclusao" onclick={onoclusao}>Criar oclusão de imagem</button>{/if}
  </header>

  <form class="busca" role="search" onsubmit={(e) => { e.preventDefault(); buscar(); }}>
    <label for="campo-busca" class="so-leitor">Buscar cartões, com a sintaxe de busca do Anki</label>
    <svg class="lupa" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="7.5" cy="7.5" r="5.25" fill="none" stroke="currentColor" stroke-width="1.7" />
      <path d="m11.6 11.6 4 4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
    </svg>
    <input
      id="campo-busca"
      bind:this={campo}
      bind:value={consulta}
      type="search"
      placeholder="Buscar cartões"
      autocomplete="off"
      spellcheck="false"
      enterkeyhint="search"
      onkeydown={teclaBusca}
      aria-describedby="dica-busca"
    />
    <kbd aria-hidden="true">/</kbd>
  </form>
  <p id="dica-busca" class="dica">
    A mesma sintaxe do Anki: <code>"frase exata"</code>, <code>deck:Nome</code>, <code>tag:etiqueta</code>,
    <code>is:due</code> (vence hoje), <code>is:suspended</code> (suspensos).
  </p>

  {#if consulta.trim()}
    <section class="resultados" aria-labelledby="t-resultados" aria-busy={buscando}>
      <h2 id="t-resultados" class="so-leitor">Resultados da busca</h2>
      {#if erroBusca}
        <p class="erro" role="alert">
          <strong>A busca não foi entendida.</strong> {erroBusca}
        </p>
      {:else if busca}
        <p class="contagem" role="status">
          {#if busca.total === 0}
            Nenhum {busca.por === "nota" ? "nota" : "cartão"} com essa busca.
          {:else}
            {numero.format(busca.total)} {busca.por === "nota" ? (busca.total === 1 ? "nota" : "notas") : (busca.total === 1 ? "cartão" : "cartões")}{#if busca.total > busca.itens.length}; aqui, os {busca.itens.length} mais novos{/if}.
            <label class="mais-colunas"><input type="checkbox" bind:checked={maisColunas} /> Lapsos, revisões, intervalo e recuperabilidade</label>
          {/if}
        </p>
        {#if busca.itens.length}
          <ul>
            {#each busca.itens as i (i.id)}
              <li>
                <button onkeydown={teclaResultados} onclick={() => (editar = busca?.por === "nota" ? { note_id: i.id } : { card_id: i.id })}>
                  <span class="pergunta">{i.pergunta || "(vazio)"}</span>
                  <span class="resposta">{i.resposta}</span>
                  <span class="meta">
                    <span>{i.baralho}</span>
                    {#if i.vence}<span>{vence(i.vence)}</span>{/if}
                    {#if i.estado}<span class="estado">{nomeEstado[i.estado] ?? i.estado}</span>{/if}
                    {#if maisColunas && busca?.por === "cartao"}
                      {#if i.lapsos}<span>{i.lapsos} lapso{i.lapsos === "1" ? "" : "s"}</span>{/if}
                      {#if i.revisoes}<span>{i.revisoes} revis{i.revisoes === "1" ? "ão" : "ões"}</span>{/if}
                      {#if i.intervalo}<span>intervalo {i.intervalo}</span>{/if}
                      {#if i.recuperabilidade}<span title="Chance estimada pelo FSRS de você lembrar hoje">lembra hoje: {i.recuperabilidade}</span>{/if}
                    {/if}
                  </span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      {:else}
        <p class="contagem">Buscando…</p>
      {/if}
    </section>
  {:else if erroBaralhos}
    <p class="erro" role="alert"><strong>Os baralhos não abriram.</strong> {erroBaralhos}</p>
  {:else if carregado}
    <section aria-labelledby="t-baralhos">
      <h2 id="t-baralhos" class="so-leitor">Todos os baralhos</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Nome</th>
            <th scope="col" class="n">Novos</th>
            <th scope="col" class="n">Aprendendo</th>
            <th scope="col" class="n">Revisar</th>
            <th scope="col" class="n total">Cartões</th>
          </tr>
        </thead>
        <tbody>
          {#each linhas as { b, nivel } (b.id)}
            <tr class:atual={b.id === atual}>
              <th scope="row" style:--nivel={nivel}>
                <span class="nome">
                  {#if b.filhos.length}
                    <button class="abrir" onclick={() => alternar(b.id)}
                      aria-expanded={!recolhidos.has(b.id)}
                      aria-label="{recolhidos.has(b.id) ? 'Mostrar' : 'Esconder'} os baralhos dentro de {b.nome}">
                      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m4 2.5 3.5 3.5L4 9.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                    </button>
                  {:else}<span class="vao"></span>{/if}
                  <button class="estudar" onclick={() => estudar(b)}>{b.nome}</button>
                  {#if b.filtrado}<span class="filtrado">filtrado</span>{/if}
                </span>
              </th>
              <td class="n novo" class:zero={!b.novos}>{numero.format(b.novos)}</td>
              <td class="n aprendizado" class:zero={!b.aprendizado}>{numero.format(b.aprendizado)}</td>
              <td class="n revisao" class:zero={!b.revisao}>{numero.format(b.revisao)}</td>
              <td class="n total">{numero.format(b.total)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  {:else}
    <div class="carregando" aria-busy="true"><span class="so-leitor">Abrindo os baralhos</span></div>
  {/if}
</div>

{#if editar}
  <EditarNota alvo={editar} onfechar={() => (editar = null)} onsalvou={editou} />
{/if}

<style>
  .criar-oclusao { font: inherit; border: 1px solid var(--linha); background: var(--superficie); color: var(--tinta); border-radius: var(--r-controle); padding: 8px 14px; cursor: pointer; margin-top: var(--e2); }

  .mais-colunas { display: inline-flex; gap: 6px; align-items: center; margin-left: var(--e3); color: var(--grafite); font-size: var(--t-1); }
  .mais-colunas input { accent-color: var(--marca); }

  .tela {
    max-width: 860px;
    margin: 0 auto;
    padding: var(--e7) var(--e5) var(--e8);
    display: grid;
    gap: var(--e4);
    align-content: start;
  }
  h1 {
    margin: 0;
    font-size: var(--t5);
    font-weight: var(--peso-titulo);
    font-stretch: var(--largura-titulo);
    letter-spacing: -0.012em;
    line-height: 1.04;
  }
  .sub { margin: var(--e3) 0 var(--e4); color: var(--grafite); font-size: var(--t1); }

  .busca { position: relative; display: flex; align-items: center; }
  .busca input {
    font: inherit;
    font-size: max(1rem, var(--t0));
    color: var(--tinta);
    width: 100%;
    min-height: 52px;
    padding: 12px 48px 12px 44px;
    background: var(--superficie);
    border: 1px solid var(--linha-forte);
    border-radius: var(--r-controle);
    box-shadow: 0 1px 2px rgb(23 26 44 / 0.04);
  }
  .busca input::placeholder { color: var(--grafite); }
  .busca input:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }
  .busca input::-webkit-search-cancel-button { display: none; }
  .lupa { position: absolute; left: 15px; color: var(--grafite); pointer-events: none; }
  .busca kbd { position: absolute; right: 14px; }
  .busca:focus-within kbd { display: none; }
  .dica { margin: 0; font-size: var(--t-1); color: var(--grafite); }
  code { font-size: 0.95em; padding: 1px 4px; border-radius: 4px; background: var(--superficie-2); color: var(--tinta); }

  .contagem { margin: var(--e3) 0 var(--e2); color: var(--grafite); }
  .resultados ul { list-style: none; margin: 0; padding: 0; display: grid; }
  .resultados li + li { border-top: 1px solid var(--linha); }
  .resultados button {
    width: 100%;
    border: 0;
    background: none;
    text-align: left;
    padding: 12px var(--e3);
    margin: 0 calc(var(--e3) * -1);
    width: calc(100% + 2 * var(--e3));
    border-radius: var(--r-controle);
    cursor: pointer;
    display: grid;
    gap: 2px;
    transition: background var(--d-rapida);
  }
  @media (hover: hover) { .resultados button:hover { background: var(--superficie); } }
  .resultados button:focus-visible { outline-offset: -2px; }
  .pergunta, .resposta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pergunta { font-weight: 580; }
  .resposta { color: var(--grafite); }
  .meta { display: flex; flex-wrap: wrap; gap: 2px var(--e3); font-size: var(--t-1); color: var(--grafite); margin-top: 2px; }
  .estado { color: var(--nota-2-texto); font-weight: 600; }
  .erro {
    margin: var(--e3) 0 0;
    padding: 10px 14px;
    border-radius: var(--r-controle);
    background: var(--superficie);
    box-shadow: inset 3px 0 0 var(--nota-1), inset 0 0 0 1px var(--linha);
  }
  .erro strong { display: block; }

  table { width: 100%; border-collapse: collapse; margin-top: var(--e3); }
  thead th {
    text-align: left;
    font-size: var(--t-1);
    font-weight: 540;
    color: var(--grafite);
    padding: 0 var(--e3) var(--e2);
    border-bottom: 1px solid var(--linha);
  }
  tbody th, tbody td { padding: 0 var(--e3); height: 46px; border-bottom: 1px solid var(--linha); }
  tbody th { text-align: left; font-weight: 520; }
  .nome { display: flex; align-items: center; gap: 2px; padding-left: calc(var(--nivel) * 20px); }
  .abrir, .vao { width: 28px; height: 28px; flex: none; }
  .abrir {
    border: 0;
    background: none;
    border-radius: var(--r-mini);
    color: var(--grafite);
    cursor: pointer;
    display: grid;
    place-items: center;
    margin-left: -8px;
  }
  .vao { margin-left: -8px; }
  .abrir svg { transition: transform var(--d-rapida) var(--mola); }
  .abrir[aria-expanded="true"] svg { transform: rotate(90deg); }
  .abrir:hover { background: var(--superficie-2); color: var(--tinta); }
  .estudar {
    border: 0;
    background: none;
    padding: 8px 0;
    font-weight: 560;
    cursor: pointer;
    text-align: left;
    color: var(--tinta);
  }
  .estudar:hover { text-decoration: underline; text-decoration-color: var(--marca); text-decoration-thickness: 3px; text-underline-offset: 3px; }
  tbody tr { transition: background var(--d-rapida); }
  tbody tr:hover { background: color-mix(in srgb, var(--superficie) 70%, transparent); }
  tbody tr.atual .estudar::after {
    content: "";
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 8px;
    border-radius: 50%;
    background: var(--marca);
    box-shadow: 0 0 0 1.5px var(--tinta);
    vertical-align: middle;
  }
  .n { text-align: right; width: 1%; white-space: nowrap; font-weight: 600; font-stretch: var(--largura-titulo); }
  thead .n { font-weight: 540; font-stretch: 100%; }
  .novo { color: var(--c-novo); }
  .aprendizado { color: var(--c-aprendizado); }
  .revisao { color: var(--c-revisao); }
  .zero { color: var(--grafite); font-weight: 450; }
  .total { color: var(--grafite); font-weight: 450; }
  .filtrado { margin-left: var(--e2); font-size: var(--t-1); color: var(--grafite); font-weight: 560; }
  .carregando { height: 40vh; }

  @media (max-width: 640px) {
    .tela { padding: var(--e5) var(--e4) var(--e7); }
    h1 { font-size: clamp(1.75rem, 8vw, var(--t4)); }
    .sub { font-size: var(--t0); }
    .busca kbd { display: none; }
    .total { display: none; }
    thead th.n { font-size: 11px; }
  }
</style>
