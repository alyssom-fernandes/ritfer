<!--
  Baralhos: a árvore de baralhos com as contagens de hoje e a busca de cartões
  com a sintaxe do Anki. Clicar num baralho estuda; clicar num resultado abre a
  nota para editar. Teclas: "/" ou Ctrl+K vão para a busca; ↓ e ↑ andam nos
  resultados; Esc limpa a busca.
-->
<script lang="ts">
  import Consultar from "../lib/Consultar.svelte";
  import TelaAnki from "../lib/TelaAnki.svelte";
  import { onMount } from "svelte";
  import EditarNota from "../lib/EditarNota.svelte";
  import Icone from "../lib/Icone.svelte";
  import Dica from "../lib/Dica.svelte";
  import { nucleo, type Baralho, type Busca } from "../lib/nucleo";

  let { onestudar, focarBusca = false, consultaInicial = "", opcoesDe, onoclusao, onnovo }: {
    onestudar: (meta: number, baralho: string, origem: "plano" | "baralho") => void;
    focarBusca?: boolean;
    /** uma busca pronta (um clique nos gráficos de Relatórios) */
    consultaInicial?: string;
    /** abre direto as opções deste baralho (o "Aliviar" dos Relatórios) */
    opcoesDe?: number;
    onoclusao?: () => void;
    onnovo?: () => void;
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
  let campo = $state<HTMLInputElement>();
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
      if (opcoesDe) {
        const achar = (l: Baralho[]): Baralho | undefined => { for (const x of l) { if (x.id === opcoesDe) return x; const y = achar(x.filhos); if (y) return y; } };
        opcoes = achar(baralhos) ?? null;
      }
    } catch (e) {
      erroBaralhos = e instanceof Error ? e.message : String(e);
    } finally {
      carregado = true;
    }
    if (consultaInicial) consulta = consultaInicial;
    if (focarBusca || consultaInicial) campo?.focus();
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

  // um toque abre o estudo; enquanto o núcleo responde (pode estar numa sincronização), outro
  // toque não enfileira uma segunda sessão
  let abrindo = $state<number | null>(null);
  let erroEstudo = $state("");
  async function estudar(b: Baralho) {
    if (abrindo !== null) return;
    abrindo = b.id;
    erroEstudo = "";
    try {
      await nucleo.escolherBaralho(b.id);
      onestudar(b.novos + b.aprendizado + b.revisao, b.nome, "baralho");
    } catch (e) {
      erroEstudo = `${b.nome} não abriu: ${e instanceof Error ? e.message : e}`;
    } finally {
      abrindo = null;
    }
  }
  /** o baralho e todos os que estão dentro dele (o Consultar busca por did:) */
  const idsDe = (b: Baralho): number[] => [b.id, ...b.filhos.flatMap(idsDe)];
  /** no celular, as ações de um baralho (Consultar e Opções) ficam atrás do "…" */
  let menuDe = $state<number | null>(null);

  /** As mensagens de erro da busca vêm do Anki em Markdown: os trechos entre crases viram código. */
  const partesErro = (t: string) => t.split("`").map((texto, i) => ({ texto, codigo: i % 2 === 1 }));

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
      document.querySelector<HTMLButtonElement>(".resultados .item")?.focus();
    }
  }
  function teclaResultados(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const todos = [...document.querySelectorAll<HTMLButtonElement>(".resultados .item")];
    const i = todos.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowUp" && i <= 0) { campo?.focus(); return; }
    todos[Math.min(todos.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))]?.focus();
  }

  function tecla(e: KeyboardEvent) {
    if (editar || consultando || opcoes || e.altKey || e.metaKey) return;
    const digitando = (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
    if ((e.key === "/" && !digitando && !e.ctrlKey) || (e.key.toLowerCase() === "k" && e.ctrlKey)) {
      e.preventDefault();
      campo?.focus();
      campo?.select();
    }
  }

  // Reativar (03-2): tira a suspensão e o adiamento, como o "Toggle Suspend"/"Unbury" do navegador do Anki
  let reativando = $state(false);
  const reativavel = (estado: string) => estado === "suspenso" || estado === "adiado";
  /** o atalho Suspensos (ou a busca dos adiados): aí vale "Reativar todos" */
  const buscaDeTirados = $derived(/^is:(suspended|buried)$/i.test(consulta.trim()));
  async function reativar(ids?: number[]) {
    if (reativando) return;
    reativando = true;
    try {
      // todos: os ids de todos os resultados, não só os 100 que a lista mostra
      const alvo = ids ?? (await nucleo.buscar(consulta.trim(), busca?.total ?? 100)).itens.map((i) => i.id);
      await nucleo.reativar(alvo);
      await buscar();
      nucleo.buscar("is:suspended", 1).then((r) => (atencao = { ...atencao, "is:suspended": r.total })).catch(() => {});
    } catch (e) {
      erroBusca = `Não deu para reativar: ${e instanceof Error ? e.message : e}`;
    } finally {
      reativando = false;
    }
  }

  async function editou(mudou: boolean) {
    if (mudou) await buscar();
  }
  // colunas extras da busca (preferência deste aparelho)
  let maisColunas = $state((() => { try { return localStorage.getItem("ritfer:busca-colunas") === "sim"; } catch { return false; } })());
  /** "Atalhos da coleção": atalhos de busca com a contagem de cada um, para a tela servir de trabalho */
  const ATENCAO: { q: string; nome: string }[] = [
    { q: "is:due", nome: "Vencem hoje" },
    { q: "prop:lapses>=4 -is:suspended", nome: "Errados 4 vezes ou mais" },
    { q: "flag:1", nome: "Marcados para revisar" },
    { q: "is:suspended", nome: "Suspensos" },
  ];
  let atencao = $state<Record<string, number>>({});
  onMount(() => {
    for (const a of ATENCAO) nucleo.buscar(a.q, 1).then((r) => (atencao = { ...atencao, [a.q]: r.total })).catch(() => {});
  });
  function abrirBusca(q: string) {
    consulta = q;
    campo?.focus();
    scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  $effect(() => { try { localStorage.setItem("ritfer:busca-colunas", maisColunas ? "sim" : "nao"); } catch { /* sem armazenamento */ } });
  /** o baralho aberto em Consultar (rever sem contar) */
  let consultando = $state<{ nome: string; dids: number[] } | null>(null);
  /** as opções do baralho, na tela do próprio Anki (retenção, FSRS, limites, dias leves) */
  let opcoes = $state<Baralho | null>(null);
  let opcoesSalvas = $state("");
</script>

<svelte:window onkeydown={tecla} />

{#if consultando}
  <Consultar baralho={consultando.nome} dids={consultando.dids} onsair={() => (consultando = null)} />
{:else if opcoes}
  <div class="pagina tela">
    <button class="voltar-pagina" onclick={() => (opcoes = null)}><Icone nome="voltar" tamanho={18} /> Baralhos</button>
    <header class="pagina-cabeca">
      <h1 tabindex="-1" class="com-dica">Opções de {opcoes.nome}<Dica rotulo="Sobre as opções" texto="É a tela de opções do próprio Anki, com o mesmo núcleo: o que você muda aqui vale no Anki do computador e no celular depois de sincronizar. As opções ficam numa predefinição, que pode servir a vários baralhos. Em FSRS: a retenção desejada (quanto você quer lembrar quando o cartão volta; mais alta, mais revisões), Otimizar (ajusta o ritmo ao seu histórico; uma vez por mês basta) e o simulador (quantas revisões por dia nas próximas semanas). Salve no botão do alto da tela." /></h1>
    </header>
    {#if opcoesSalvas}<p class="salvo" role="status">{opcoesSalvas}</p>{/if}
    <TelaAnki rota="deck-options/{opcoes.id}" titulo="Opções do baralho" carregando="Abrindo as opções do baralho…"
      onsalvo={() => { opcoesSalvas = "Opções salvas. Valem a partir do próximo cartão."; setTimeout(() => (opcoesSalvas = ""), 6000); }} />
  </div>
{:else}
<div class="pagina tela">
  <header class="pagina-cabeca">
    <div>
      <h1 tabindex="-1">Baralhos</h1>
    </div>
    <div class="pagina-acoes">
      {#if onoclusao}
        <span class="com-dica">
          <button class="botao" onclick={onoclusao}><Icone nome="imagem" tamanho={18} /> Cartão com imagem</button>
          <Dica rotulo="O que é um cartão com imagem" texto="Esconda partes de um mapa, de um esquema ou de uma foto. Cada parte escondida vira um cartão: você vê a imagem e tenta lembrar o que está embaixo." />
        </span>
      {/if}
    </div>
  </header>

  <div class="coluna">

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
      placeholder="Buscar nos seus cartões"
      autocomplete="off"
      spellcheck="false"
      enterkeyhint="search"
      onkeydown={teclaBusca}
      
    />
    <kbd aria-hidden="true">/</kbd>
    <span class="ajuda-busca"><Dica rotulo="Como buscar" texto="Escreva uma palavra para achar os cartões que a têm. Também vale a busca do Anki: &quot;frase exata&quot;, deck:Frases (um baralho), tag:verbo (uma etiqueta), is:due (vence hoje), is:suspended (suspensos)." /></span>
  </form>

  {#if consulta.trim()}
    <section class="resultados" aria-labelledby="t-resultados" aria-busy={buscando}>
      <h2 id="t-resultados" class="so-leitor">Resultados da busca</h2>
      {#if erroBusca}
        <p class="erro" role="alert">
          <strong>A busca não foi entendida.</strong> {#each partesErro(erroBusca) as p, i (i)}{#if p.codigo}<code>{p.texto}</code>{:else}{p.texto}{/if}{/each}
        </p>
      {:else if busca}
        <p class="contagem" role="status">
          {#if busca.total === 0}
            Nenhum {busca.por === "nota" ? "nota" : "cartão"} com essa busca.
          {:else}
            {numero.format(busca.total)} {busca.por === "nota" ? (busca.total === 1 ? "nota" : "notas") : (busca.total === 1 ? "cartão" : "cartões")}{#if busca.total > busca.itens.length}; aqui, os {busca.itens.length} mais novos{/if}.
            <label class="mais-colunas"><input type="checkbox" bind:checked={maisColunas} /> Lapsos, revisões, intervalo e recuperabilidade</label>
            {#if buscaDeTirados && busca.por === "cartao"}
              <button class="botao reativar-todos" onclick={() => reativar()} disabled={reativando}>Reativar todos</button>
            {/if}
          {/if}
        </p>
        {#if busca.itens.length}
          <ul>
            {#each busca.itens as i (i.id)}
              <li>
                <button class="item" onkeydown={teclaResultados} onclick={() => (editar = busca?.por === "nota" ? { note_id: i.id } : { card_id: i.id })}>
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
                {#if busca?.por === "cartao" && reativavel(i.estado)}
                  <button class="botao reativar" onclick={() => reativar([i.id])} disabled={reativando}
                    aria-label="Reativar: {i.pergunta || "cartão"}">Reativar</button>
                {/if}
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
    {#if erroEstudo}<p class="erro" role="alert"><strong>O estudo não abriu.</strong> {erroEstudo}</p>{/if}
    <section aria-labelledby="t-baralhos">
      <h2 id="t-baralhos" class="titulo-tabela">Seus baralhos <Dica rotulo="O que os números dizem" texto="Novos: cartões que você ainda não viu; entram alguns por dia. Aprendendo: vistos há pouco, voltam em minutos. Revisar: já aprendidos, com a revisão marcada para hoje. Clique no nome de um baralho para estudar só ele." /></h2>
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
                  <button class="estudar" onclick={() => estudar(b)} disabled={abrindo !== null} aria-busy={abrindo === b.id}>{b.nome}</button>
                  {#if b.total && !b.filtrado}<button class="consultar" onclick={() => (consultando = { nome: b.nome, dids: idsDe(b) })} aria-label="Consultar {b.nome} sem contar como revisão" title="Rever sem contar">Consultar</button>{/if}
                  {#if !b.filtrado}<button class="consultar" onclick={() => { opcoes = b; opcoesSalvas = ""; scrollTo(0, 0); }} aria-label="Opções de {b.nome}: retenção, FSRS, limites" title="Retenção, FSRS e limites (a tela de opções do Anki)">Opções</button>{/if}
                  {#if b.filtrado}<span class="filtrado" title="Um baralho montado para uma sessão (o plano do Hoje monta o Recuperação). Ao estudar, cada cartão volta ao baralho de origem.">{b.total ? "sessão de hoje" : "vazio agora"}</span>{/if}
                </span>
              </th>
              <td class="n novo" data-rotulo={b.novos === 1 ? "novo" : "novos"} class:zero={!b.novos}>{numero.format(b.novos)}</td>
              <td class="n aprendizado" data-rotulo="aprendendo" class:zero={!b.aprendizado}>{numero.format(b.aprendizado)}</td>
              <td class="n revisao" data-rotulo="revisar" class:zero={!b.revisao}>{numero.format(b.revisao)}</td>
              <td class="n total">{numero.format(b.total)}</td>
              <td class="mais">
                {#if !b.filtrado}
                  <button onclick={() => (menuDe = menuDe === b.id ? null : b.id)} aria-expanded={menuDe === b.id} aria-label="Mais ações de {b.nome}">
                    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="4" cy="9" r="1.5" fill="currentColor" /><circle cx="9" cy="9" r="1.5" fill="currentColor" /><circle cx="14" cy="9" r="1.5" fill="currentColor" /></svg>
                  </button>
                {/if}
              </td>
            </tr>
            {#if menuDe === b.id}
              <tr class="menu-linha">
                <td colspan="6">
                  {#if b.total}<button class="botao" onclick={() => { menuDe = null; consultando = { nome: b.nome, dids: idsDe(b) }; }} title="Rever sem contar como revisão">Consultar</button>{/if}
                  <button class="botao" onclick={() => { menuDe = null; opcoes = b; opcoesSalvas = ""; scrollTo(0, 0); }}>Opções</button>
                </td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
    </section>
    <section class="atencao" aria-labelledby="t-atencao">
      <h2 id="t-atencao" class="titulo-tabela">Atalhos da coleção <Dica rotulo="O que cada grupo quer dizer" texto="Vencem hoje: a revisão está marcada para hoje. Errados 4 vezes ou mais: costuma ser o cartão, não você; vale reescrever. Marcados para revisar: os que você marcou na escuta. Suspensos: fora das revisões até você reativar. Cada um abre a busca com esses cartões." /></h2>
      <ul>
        {#each ATENCAO.filter((a) => atencao[a.q] !== 0) as a (a.q)}
          <li><button onclick={() => abrirBusca(a.q)} disabled={atencao[a.q] === 0}>
            <span class="n-atencao">{atencao[a.q] === undefined ? "…" : numero.format(atencao[a.q])}</span>
            <span>{a.nome}</span>
          </button></li>
        {/each}
      </ul>
      {#if ATENCAO.every((x) => atencao[x.q] === 0)}<p class="dica-vazia">Nada vence hoje e nenhum cartão está marcado, suspenso ou com muitos erros.</p>{/if}
    </section>
  {:else}
    <div class="carregando" aria-busy="true"><span class="so-leitor">Abrindo os baralhos</span></div>
  {/if}
  </div>
</div>
{/if}

{#if editar}
  <EditarNota alvo={editar} onfechar={() => (editar = null)} onsalvou={editou} />
{/if}

<style>

  .mais-colunas { display: inline-flex; gap: 6px; align-items: center; margin-left: var(--e3); color: var(--grafite); font-size: var(--t-1); }
  .mais-colunas input { accent-color: var(--marca); }

  .tela { display: block; }
  .coluna { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e3); align-content: start; min-width: 0; }
  .atencao ul { list-style: none; margin: var(--e2) 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: var(--e2); }
  .atencao button {
    width: 100%; display: grid; gap: 2px; text-align: left; padding: var(--e3) var(--e4); border: 0; border-radius: var(--r-controle);
    background: var(--superficie); box-shadow: inset 0 0 0 1px var(--linha); color: var(--grafite); font: inherit; cursor: pointer;
  }
  .atencao button:hover:not(:disabled) { box-shadow: inset 0 0 0 1px var(--marca); color: var(--tinta); }
  .atencao button:disabled { cursor: default; }
  .dica-vazia { margin: var(--e2) 0 0; color: var(--grafite); }
  .n-atencao { font-size: var(--t2); font-weight: 720; font-stretch: var(--largura-titulo); color: var(--tinta); line-height: 1.1; }
  .titulo-tabela { margin: var(--e3) 0 0; font-size: var(--t1); font-weight: 680; display: flex; align-items: center; gap: 4px; }
  .com-dica { display: inline-flex; align-items: center; gap: 2px; }
  .ajuda-busca { position: absolute; right: 44px; }
  .busca:focus-within .ajuda-busca { right: 12px; }

  .busca { position: relative; display: flex; align-items: center; min-width: 0; }
  .busca input {
    font: inherit;
    font-size: max(1rem, var(--t0));
    color: var(--tinta);
    width: 100%;
    min-width: 0;
    min-height: 52px;
    padding: 12px 80px 12px 44px;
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

  .contagem { margin: var(--e3) 0 var(--e2); color: var(--grafite); }
  .resultados ul { list-style: none; margin: 0; padding: 0; display: grid; }
  .resultados li + li { border-top: 1px solid var(--linha); }
  .resultados li { display: flex; align-items: center; gap: var(--e2); }
  .resultados li .item { flex: 1; min-width: 0; }
  .resultados .reativar { flex: none; }
  .reativar-todos { margin-left: var(--e3); }
  .resultados .item {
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
  @media (hover: hover) { .resultados .item:hover { background: var(--superficie); } }
  .resultados .item:focus-visible { outline-offset: -2px; }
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

  table { width: 100%; border-collapse: collapse; margin-top: var(--e2); }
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
  .nome { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding-left: calc(var(--nivel) * 20px); }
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
  .consultar { margin-left: var(--e2); border: 0; background: none; color: var(--grafite); font: inherit; font-size: var(--t-1); cursor: pointer; padding: 4px 8px; border-radius: var(--r-controle); opacity: 0; }
  tr:hover .consultar, .consultar:focus-visible { opacity: 1; }
  .consultar:hover { color: var(--tinta); background: var(--ritmo-suave); }
  .consultar + .consultar { margin-left: 0; }
  .salvo { margin: 0 0 var(--e3); padding: var(--e2) var(--e3); border-radius: var(--r-controle); background: var(--certo-fundo); color: var(--certo-texto); font-weight: 600; }
  @media (hover: none) { .consultar { opacity: 1; } }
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
  .erro code { font-size: 0.92em; padding: 0 4px; border-radius: var(--r-mini); background: var(--superficie-2); }
  .estudar:disabled { cursor: progress; color: var(--tinta); }
  td.mais, tr.menu-linha { display: none; }
  /* toque: 44 px nos controles da lista */
  @media (pointer: coarse) {
    .estudar { min-height: 44px; }
    .abrir, .vao { width: 44px; height: 44px; margin-left: -12px; }
    .consultar { min-height: 44px; }
    .mais-colunas { min-height: 44px; }
  }

  @media (max-width: 40em) {
    .busca kbd { display: none; }
    .total { display: none; }
    thead th.n { font-size: var(--t-1); }
    .filtrado { display: none; }
    /* no celular, uma linha por baralho, como nos apps do iPhone: o nome à esquerda, só os
       números diferentes de zero à direita e um "…" com Consultar e Opções */
    thead { display: none; }
    table, tbody { display: block; }
    tbody tr { display: flex; align-items: center; border-bottom: 1px solid var(--linha); }
    tbody th, tbody td { border-bottom: 0; height: auto; }
    tbody th { flex: 1; min-width: 0; }
    .nome { flex-wrap: nowrap; }
    .estudar { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .consultar { display: none; }
    tbody td.n { padding: 0 4px; width: auto; flex: none; }
    tbody td.zero { display: none; }
    tbody td.n::after { content: " " attr(data-rotulo); font-size: var(--t-1); font-weight: 400; color: var(--grafite); }
    td.mais { display: block; padding: 0; width: 44px; flex: none; }
    td.mais button { width: 44px; height: 44px; display: grid; place-items: center; border: 0; background: none; color: var(--grafite); border-radius: var(--r-controle); cursor: pointer; }
    td.mais button[aria-expanded="true"] { background: var(--superficie-2); color: var(--tinta); }
    tr.menu-linha { display: block; background: none; }
    tr.menu-linha td { display: flex; gap: var(--e2); padding: 0 6px var(--e3); height: auto; border: 0; }
    tr.menu-linha .botao { flex: 1; min-height: 44px; }
    tbody th, tbody td, thead th { padding-inline: 6px; }
    .ajuda-busca, .busca:focus-within .ajuda-busca { right: 10px; }
    .busca input { padding-right: 44px; }
    .pagina-acoes .botao { padding: 9px 12px; min-height: 44px; }
    .atencao ul { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .atencao button { padding: 10px 12px; }
    .pagina-acoes :global(.dica) { display: none; }
  }
</style>
