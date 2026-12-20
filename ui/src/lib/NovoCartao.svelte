<!--
  Novo cartão, de qualquer tela, como o "Adicionar" do Anki: o tipo de nota (Básico, Básico e
  invertido, invertido opcional, digitar a resposta, Cloze e os tipos da coleção), os campos
  do tipo, o baralho e as etiquetas. O tipo e o baralho iniciais são os que o Anki escolheria
  (`defaults_for_adding`), e cada tipo lembra o último baralho. Um tipo padrão que a coleção
  não tem nasce no primeiro cartão. No Cloze, "[…]" numera a próxima lacuna.
  Depois de criar, a caixa fica aberta e limpa, para o próximo.
  Teclas: Ctrl+Enter cria; Ctrl+Shift+C lacuna nova; Ctrl+Shift+Alt+C lacuna com o mesmo
  número; Esc fecha.
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import { navegador, type OpcoesNovoCartao } from "./nucleo";
  import Dica from "./Dica.svelte";

  let { onfechar }: { onfechar: (criou: boolean) => void } = $props();

  let caixa: HTMLDialogElement;
  let opcoes = $state<OpcoesNovoCartao | null>(null);
  /** "t<id>" para um tipo da coleção, "e<n>" para um tipo padrão que falta */
  let escolha = $state("");
  let campos = $state<string[]>([]);
  let baralho = $state("");
  let etiquetas = $state("");
  let erro = $state("");
  let erroAbrir = $state("");
  let criados = $state(0);
  let ultimo = $state("");
  let ocupado = $state(false);
  let caixas: HTMLTextAreaElement[] = $state([]);

  /** A lista do seletor: os tipos padrão na ordem do Anki, depois os da coleção pelo nome.
   *  A oclusão de imagem fica de fora (tem a tela própria, "Cartão com imagem"). */
  const lista = $derived.by(() => {
    if (!opcoes) return [];
    const daColecao = opcoes.tipos.filter((t) => !t.oclusao).map((t) => ({
      valor: `t${t.id}`, nome: t.nome, campos: t.campos, cloze: t.cloze, estoque: t.estoque, baralho: t.baralho_id, novo: false,
    }));
    const faltando = opcoes.faltam.map((f) => ({
      valor: `e${f.estoque}`, nome: f.nome, campos: f.campos, cloze: f.cloze, estoque: f.estoque as number | null, baralho: null, novo: true,
    }));
    const ordem = (e: number | null) => (e === null ? 9 : [0, 1, 2, 4, 3][e]);
    return [...daColecao, ...faltando].sort((a, b) => ordem(a.estoque) - ordem(b.estoque) || a.nome.localeCompare(b.nome, "pt-BR"));
  });
  const tipo = $derived(lista.find((t) => t.valor === escolha) ?? null);
  const nomesBaralhos = $derived(opcoes?.baralhos.map((b) => b.nome) ?? []);

  /** Os nomes dos campos dos tipos padrão em inglês (coleções antigas), em português. */
  const NOMES: Record<string, string> = {
    Front: "Frente", Back: "Verso", Text: "Texto", "Back Extra": "Verso extra", Extra: "Extra",
  };
  const nomeCampo = (n: string) => NOMES[n] ?? n;
  /** O terceiro campo do "invertido opcional": qualquer texto cria o cartão invertido. */
  const ehInverterOpcional = (i: number) => tipo?.estoque === 2 && i === 2;

  // informação mínima (as 20 regras de formular conhecimento, do SuperMemo): avisos, nunca
  // bloqueio; só nos tipos de pergunta e resposta
  const limpo = (t: string) => t.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").trim();
  const avisos = $derived.by(() => {
    if (!tipo || tipo.cloze || campos.length < 2) return [];
    const f = limpo(campos[0] ?? ""), v = limpo(campos[1] ?? "");
    const l: string[] = [];
    const nv = v ? v.split(/\s+/).length : 0;
    if ((f.match(/\?/g) ?? []).length > 1) l.push("A frente tem mais de uma pergunta: um cartão, uma pergunta.");
    if (nv > 15) l.push(`A resposta tem ${nv} palavras. Respostas curtas lembram-se melhor: divida em dois cartões ou use o Cloze.`);
    else if ((v.match(/[,;]/g) ?? []).length >= 3) l.push("A resposta parece uma lista: um item por cartão, ou uma lacuna por item.");
    if (f && v && f.toLowerCase() === v.toLowerCase()) l.push("Frente e verso estão iguais.");
    return l;
  });
  // o aviso de campo vazio some assim que o campo é escrito
  $effect(() => { if (erro && campos[0]?.trim() && /vazio|Escreva/.test(erro)) erro = ""; });

  const nomeDoBaralho = (id: number | null | undefined) => opcoes?.baralhos.find((b) => b.id === id)?.nome;

  /** Troca o tipo: os campos ficam pela posição. Como no Anki, o baralho só muda (para o último
   *  usado com o tipo) se a preferência "Ao adicionar, usar o baralho atual" estiver desligada. */
  function trocarTipo(valor: string) {
    escolha = valor;
    const t = lista.find((x) => x.valor === valor);
    if (!t) return;
    campos = t.campos.map((_, i) => campos[i] ?? "");
    const b = opcoes?.baralho_segue_tipo ? nomeDoBaralho(t.baralho) : undefined;
    if (b) baralho = b;
  }

  async function carregar() {
    erroAbrir = "";
    try {
      const o = await navegador.opcoesNovoCartao();
      opcoes = o;
      await tick();
      const inicial = lista.find((t) => t.valor === `t${o.padrao.tipo_id}`) ?? lista[0];
      // o "Default" vazio não vem na lista (como no Anki): aí vale o último baralho do tipo
      let ultimoAqui = "";
      try { ultimoAqui = localStorage.getItem("ritfer:ultimo-baralho") ?? ""; } catch { /* sem armazenamento */ }
      baralho = nomeDoBaralho(o.padrao.deck_id) ?? nomeDoBaralho(inicial?.baralho)
        ?? (o.baralhos.some((b) => b.nome === ultimoAqui) ? ultimoAqui : o.baralhos[0]?.nome) ?? "Padrão";
      if (inicial) {
        escolha = inicial.valor;
        campos = inicial.campos.map(() => "");
      }
      await tick();
      caixas[0]?.focus();
    } catch (x) {
      erroAbrir = `O Novo cartão não abriu: ${x instanceof Error ? x.message : x}`;
    }
  }

  onMount(() => {
    caixa.showModal();
    void carregar();
  });

  /** Ctrl+Shift+C do Anki: põe {{cN::…}} em volta da seleção, com N o próximo número
   *  (ou o mesmo do último, com Alt). Sem seleção, o cursor fica dentro da lacuna. */
  async function lacuna(i: number, mesma = false) {
    const el = caixas[i];
    if (!el) return;
    const texto = campos[i] ?? "";
    const numeros = [...texto.matchAll(/\{\{c(\d+)::/g)].map((m) => Number(m[1]));
    const maior = numeros.length ? Math.max(...numeros) : 0;
    const n = mesma ? Math.max(1, maior) : maior + 1;
    const [a, b] = [el.selectionStart ?? texto.length, el.selectionEnd ?? texto.length];
    const trecho = texto.slice(a, b);
    const abre = `{{c${n}::`;
    campos[i] = texto.slice(0, a) + abre + trecho + "}}" + texto.slice(b);
    await tick();
    el.focus();
    const pos = trecho ? a + abre.length + trecho.length + 2 : a + abre.length;
    el.setSelectionRange(pos, pos);
  }

  async function criar(e?: Event) {
    e?.preventDefault();
    if (ocupado || !tipo || !opcoes) return;
    if (!campos[0]?.trim()) {
      erro = tipo.cloze ? "Escreva o texto e marque a lacuna com […]." : `Escreva ${nomeCampo(tipo.campos[0] ?? "o primeiro campo").toLowerCase()}: é o que aparece primeiro.`;
      caixas[0]?.focus();
      return;
    }
    if (tipo.cloze && !/\{\{c\d+::/.test(campos.join(" "))) {
      erro = "Falta a lacuna: selecione um trecho e toque em […].";
      caixas[0]?.focus();
      return;
    }
    if (!baralho.trim()) { erro = "Escolha ou escreva o nome de um baralho."; return; }
    ocupado = true;
    erro = "";
    try {
      // a caixa de texto guarda quebras de linha; a nota do Anki é HTML
      const html = campos.map((c) => c.trim().replace(/\r?\n/g, "<br>"));
      const id = opcoes.baralhos.find((b) => b.nome === baralho.trim())?.id;
      const r = await navegador.notaAdicionar(
        tipo.novo ? { estoque: tipo.estoque ?? 0 } : Number(tipo.valor.slice(1)),
        id ?? baralho.trim(), html, etiquetas.split(/\s+/).filter(Boolean));
      try { localStorage.setItem("ritfer:ultimo-baralho", baralho.trim()); } catch { /* vale só agora */ }
      criados += r.cartoes || 1;
      ultimo = limpo(campos[0]).replace(/\{\{c\d+::([^}]*?)(::[^}]*)?\}\}/g, "[$1]").slice(0, 60);
      if (r.aviso === "duplicada") ultimo += " (já havia uma nota igual)";
      else if (r.aviso === "lacuna_sem_cloze") ultimo += " (lacuna {{c1::…}} só vale no tipo Cloze)";
      else if (r.aviso === "lacuna_fora") ultimo += " (há uma lacuna num campo que o cartão não usa)";
      // o tipo padrão que faltava agora existe: as opções voltam do núcleo com o id dele
      if (tipo.novo || !id) {
        const o = await navegador.opcoesNovoCartao();
        opcoes = o;
        escolha = `t${r.tipo_id}`;
      }
      campos = campos.map(() => "");
      await tick();
      caixas[0]?.focus();
    } catch (x) {
      erro = `O cartão não foi criado: ${x instanceof Error ? x.message : x}`;
    } finally {
      ocupado = false;
    }
  }

  function fechar() {
    caixa.close();
    onfechar(criados > 0);
  }
  function tecla(e: KeyboardEvent) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { criar(e); return; }
    if (tipo?.cloze && (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "c") {
      const i = caixas.indexOf(e.target as HTMLTextAreaElement);
      if (i >= 0) { e.preventDefault(); lacuna(i, e.altKey); }
    }
  }
</script>

<dialog bind:this={caixa} class="novo" aria-labelledby="t-novo" onclose={() => onfechar(criados > 0)} onkeydown={tecla}>
  <form onsubmit={criar}>
    <header>
      <h2 id="t-novo">Novo cartão</h2>
    </header>

    {#if erroAbrir}
      <p class="erro" role="alert">{erroAbrir}</p>
      <div class="acoes-erro"><button type="button" class="botao" onclick={carregar}>Tentar de novo</button></div>
    {:else if !opcoes}
      <p class="carregando" aria-busy="true">Abrindo…</p>
    {:else}
      <div class="linha">
        <label>
          <span class="nome">Tipo</span>
          <select value={escolha} onchange={(e) => trocarTipo(e.currentTarget.value)}>
            {#each lista as t (t.valor)}<option value={t.valor}>{t.nome}</option>{/each}
          </select>
        </label>
        <div class="campo">
          <span class="nome"><label for="campo-baralho">Baralho</label> <Dica rotulo="Sobre o baralho" texto="Escolha um da lista ou escreva um nome novo para criar o baralho. Use :: para um subbaralho, como em Inglês::Verbos." /></span>
          <input id="campo-baralho" bind:value={baralho} list="lista-baralhos" autocomplete="off" />
          <datalist id="lista-baralhos">
            {#each nomesBaralhos as n (n)}<option value={n}></option>{/each}
          </datalist>
        </div>
      </div>

      {#if tipo}
        {#each tipo.campos as nome, i (`${tipo.valor}-${i}`)}
          {#if ehInverterOpcional(i)}
            <label class="marcar">
              <input type="checkbox" checked={!!campos[i]?.trim()} onchange={(e) => (campos[i] = e.currentTarget.checked ? "y" : "")} />
              <span>Criar também o cartão invertido</span>
            </label>
          {:else}
            <div class="campo">
              <div class="rotulo-campo">
                <label class="nome" for="campo-{i}">{nomeCampo(nome)}</label>
                {#if tipo.cloze && i === 0}
                  <span class="lacunas">
                    <button type="button" class="botao lacuna" onpointerdown={(e) => e.preventDefault()} onclick={() => lacuna(i)}
                      title="Nova lacuna (Ctrl+Shift+C)" aria-label="Nova lacuna"><span class="colchete">[…]</span></button>
                    <button type="button" class="botao lacuna" onpointerdown={(e) => e.preventDefault()} onclick={() => lacuna(i, true)}
                      title="Lacuna com o mesmo número (Ctrl+Shift+Alt+C)" aria-label="Lacuna com o mesmo número"><span class="colchete">[…]</span> igual</button>
                  </span>
                {/if}
              </div>
              <textarea id="campo-{i}" bind:this={caixas[i]} bind:value={campos[i]} rows="2"
                placeholder={i === 0 ? (tipo.cloze ? "Ex.: A capital da França é {{c1::Paris}}." : "Ex.: Como se diz “cesta” em inglês?") : i === 1 && !tipo.cloze ? "Ex.: basket" : ""}></textarea>
            </div>
          {/if}
        {/each}
      {/if}
      {#if avisos.length}<ul class="avisos-cartao" aria-live="polite">{#each avisos as a (a)}<li>{a}</li>{/each}</ul>{/if}

      <label>
        <span class="nome">Etiquetas <span class="sub">separadas por espaço</span></span>
        <input bind:value={etiquetas} autocomplete="off" spellcheck="false" autocapitalize="off" />
      </label>
    {/if}

    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    {#if criados}
      <p class="feito" role="status">{criados === 1 ? "1 cartão criado" : `${criados} cartões criados`}: “{ultimo}”.</p>
    {/if}

    <footer>
      <button type="button" class="botao" onclick={fechar}>{criados ? "Fechar" : "Cancelar"}</button>
      <button type="submit" class="botao principal" disabled={ocupado || !tipo}>{ocupado ? "Criando…" : "Criar"} <kbd>Ctrl Enter</kbd></button>
    </footer>
  </form>
</dialog>

<style>
  .novo {
    width: min(620px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    padding: 0;
    border: 0;
    border-radius: var(--r-palco);
    background: var(--superficie);
    color: var(--tinta);
    box-shadow: var(--sombra-palco), 0 0 0 1px var(--linha);
  }
  .novo::backdrop { background: rgb(12 11 30 / 0.5); backdrop-filter: blur(3px); }
  @media (prefers-reduced-motion: no-preference) {
    .novo[open] { animation: abre var(--d-media) var(--mola); }
    @keyframes abre { from { opacity: 0; transform: translateY(10px) scale(0.985); } }
  }
  form { display: grid; gap: var(--e4); padding: var(--e5); }
  h2 { margin: 0; font-size: var(--t2); letter-spacing: -0.015em; }
  label, .campo { display: grid; gap: 6px; }
  .nome label { display: inline; }
  .nome { font-size: var(--t-1); font-weight: 650; color: var(--grafite); display: flex; align-items: center; gap: 4px; }
  .sub { font-weight: 450; }
  textarea, input:not([type="checkbox"]), select {
    font: inherit;
    font-size: max(1rem, var(--t0));
    color: var(--tinta);
    background: var(--papel);
    border: 1px solid var(--linha-forte);
    border-radius: var(--r-controle);
    padding: 10px 12px;
    width: 100%;
    resize: vertical;
    line-height: 1.45;
    min-height: 44px;
  }
  textarea::placeholder, input::placeholder { color: var(--grafite); opacity: 0.85; }
  textarea:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: transparent; }
  .linha { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e4); align-items: end; }
  .rotulo-campo { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--e2); min-height: 24px; }
  .lacunas { display: flex; gap: 6px; }
  .lacuna { padding: 4px 12px; font-weight: 600; }
  .colchete { font-family: ui-monospace, monospace; font-weight: 700; }
  .marcar { display: flex; gap: var(--e2); align-items: center; cursor: pointer; min-height: 44px; }
  .marcar input { width: 20px; height: 20px; margin: 0; accent-color: var(--marca); flex: none; }
  .erro, .feito { margin: 0; padding: 10px 14px; border-radius: var(--r-controle); }
  .erro { box-shadow: inset 3px 0 0 var(--nota-1), inset 0 0 0 1px var(--linha); }
  .feito { box-shadow: inset 3px 0 0 var(--nota-3), inset 0 0 0 1px var(--linha); }
  .carregando { margin: 0; color: var(--grafite); }
  .acoes-erro { display: flex; }
  footer { display: flex; justify-content: flex-end; gap: var(--e2); flex-wrap: wrap; }
  /* os botões são os das páginas (.botao e .botao.principal, em tokens.css): o mesmo par em
     todos os diálogos */
  footer .botao { padding: 11px 18px; min-height: 44px; }
  @media (pointer: coarse) { .lacuna { min-height: 44px; min-width: 44px; } }
  @media (max-width: 35em) {
    .linha { grid-template-columns: 1fr; }
    form { padding: var(--e4); }
    footer .botao { flex: 1; }
    footer kbd { display: none; }
  }
  .avisos-cartao { margin: 0; padding-left: 1.1em; color: var(--quase-texto); font-size: var(--t-1); display: grid; gap: 2px; }
</style>
