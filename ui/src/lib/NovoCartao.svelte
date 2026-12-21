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
  import Folha from "./Folha.svelte";
  import Dialogo from "./Dialogo.svelte";

  let { onfechar }: { onfechar: (criou: boolean) => void } = $props();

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

  onMount(() => { void carregar(); });

  /** o cartão ainda não criado não se perde num toque fora: pergunta antes */
  let descartar = $state(false);
  const escrito = $derived(campos.some((c) => c.trim()));
  function podeFechar(): boolean {
    if (!escrito || ocupado) return !ocupado;
    descartar = true;
    return false;
  }
  /** a caixa cresce com o texto, até o limite do CSS; depois rola */
  function crescer(el: HTMLTextAreaElement, _valor: string) {
    const ajustar = () => { el.style.height = "auto"; el.style.height = `${el.scrollHeight + 2}px`; };
    requestAnimationFrame(ajustar);
    return { update: ajustar };
  }
  /** nos tipos de pergunta e resposta, os dois primeiros campos são o próprio cartão */
  const nasFaces = $derived(!tipo ? 0 : tipo.cloze ? 1 : Math.min(2, tipo.campos.length));
  const nomeTipo = (t: { nome: string; estoque: number | null }) =>
    (t.estoque === null ? null : ["Frente e verso", "Frente e verso, mais o invertido", "Frente e verso, invertido opcional", "Digitar a resposta", "Lacunas no texto"][t.estoque]) ?? t.nome;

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

  function tecla(e: KeyboardEvent) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { criar(e); return; }
    if (tipo?.cloze && (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "c") {
      const i = caixas.indexOf(e.target as HTMLTextAreaElement);
      if (i >= 0) { e.preventDefault(); lacuna(i, e.altKey); }
    }
  }
</script>

<svelte:window onkeydown={tecla} />

<Folha titulo="Novo cartão" alta {podeFechar} onfechar={() => onfechar(criados > 0)}>
  {#snippet topo(fechar)}
    <button type="button" class="texto" onclick={fechar}>{criados && !escrito ? "Fechar" : "Cancelar"}</button>
    <h2>Novo cartão</h2>
    <button type="submit" form="form-novo" class="acima" disabled={ocupado || !tipo || !campos[0]?.trim()}>{ocupado ? "Criando…" : "Criar"}</button>
  {/snippet}

  <form id="form-novo" onsubmit={criar}>
    {#if erroAbrir}
      <p class="v-erro" role="alert">{erroAbrir}</p>
      <button type="button" class="v-contorno" onclick={carregar}>Tentar de novo</button>
    {:else if !opcoes || !tipo}
      <p class="v-apoio" aria-busy="true">Abrindo…</p>
    {:else}
      <div class="v-escreve">
        {#each tipo.campos.slice(0, nasFaces) as nome, i (`${tipo.valor}-${i}`)}
          <div class="face">
            <span class="rotulo"><label for="campo-{i}">{nomeCampo(nome)}</label>
              {#if tipo.cloze}
                <span class="lacunas">
                  <button type="button" onpointerdown={(e) => e.preventDefault()} onclick={() => lacuna(i)} title="Nova lacuna (Ctrl+Shift+C)">Lacuna</button>
                  {#if /\{\{c\d+::/.test(campos[i] ?? "")}<button type="button" onpointerdown={(e) => e.preventDefault()} onclick={() => lacuna(i, true)} title="Lacuna com o mesmo número (Ctrl+Shift+Alt+C)">Junto da última</button>{/if}
                </span>
              {/if}
            </span>
            <textarea id="campo-{i}" bind:this={caixas[i]} bind:value={campos[i]} use:crescer={campos[i]} rows="2"
              placeholder={i === 0 ? (tipo.cloze ? "Escreva a frase, marque a palavra e toque em Lacuna" : "O que você quer lembrar") : "A resposta"}></textarea>
          </div>
        {/each}
      </div>
      {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
      {#if criados}<p class="criado" role="status"><b>{criados === 1 ? "Cartão criado" : `${criados} cartões criados`}.</b> Por último: {ultimo}</p>{/if}
      {#if avisos.length}<ul class="avisos" aria-live="polite">{#each avisos as a (a)}<li>{a}</li>{/each}</ul>{/if}

      {#each tipo.campos.slice(nasFaces) as nome, k (`${tipo.valor}-${k + nasFaces}`)}
        {@const i = k + nasFaces}
        {#if ehInverterOpcional(i)}
          <button type="button" class="v-op" role="checkbox" aria-checked={!!campos[i]?.trim()} onclick={() => (campos[i] = campos[i]?.trim() ? "" : "y")}>
            <span>Criar também o invertido<em>Outro cartão, do verso para a frente</em></span><i class="v-chave"></i></button>
        {:else}
          <label class="v-campo"><span>{nomeCampo(nome)}</span>
            <textarea bind:this={caixas[i]} bind:value={campos[i]} use:crescer={campos[i]} rows="1"></textarea></label>
        {/if}
      {/each}

      <label class="v-campo"><span>Baralho</span>
        <input bind:value={baralho} list="lista-baralhos" autocomplete="off" />
        <datalist id="lista-baralhos">{#each nomesBaralhos as n (n)}<option value={n}></option>{/each}</datalist>
        {#if baralho.trim() && !nomesBaralhos.includes(baralho.trim())}<small class="v-apoio">Baralho novo: nasce com este cartão.</small>{/if}
      </label>
      <label class="v-campo"><span>Tipo</span>
        <select value={escolha} onchange={(e) => trocarTipo(e.currentTarget.value)}>
          {#each lista as t (t.valor)}<option value={t.valor}>{nomeTipo(t)}</option>{/each}
        </select>
      </label>
      <label class="v-campo"><span>Etiquetas</span>
        <input bind:value={etiquetas} placeholder="Separadas por espaço" autocomplete="off" spellcheck="false" autocapitalize="off" />
      </label>
    {/if}
  </form>
</Folha>

{#if descartar}
  <Dialogo titulo="Descartar o que você escreveu?" onfechar={() => (descartar = false)}>
    <p>O cartão ainda não foi criado.</p>
    <button class="v-grande" onclick={() => (descartar = false)}>Continuar escrevendo</button>
    <button class="v-quieto v-perigo" onclick={() => { descartar = false; onfechar(criados > 0); }}>Descartar</button>
  </Dialogo>
{/if}

<style>
  .lacunas { display: flex; gap: 6px; margin: -10px 0; }
  .lacunas button { min-height: 44px; padding: 0 12px; border: 1.5px solid color-mix(in srgb, currentColor 50%, transparent); border-radius: 10px; background: none; color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
  .criado { margin: 0 0 18px; font-size: 15px; color: var(--grafite); overflow-wrap: anywhere; }
  .criado b { color: var(--certo-texto); font-weight: 690; }
  .avisos { margin: 0 0 18px; padding-left: 1.1em; display: grid; gap: 4px; font-size: 14.5px; line-height: 1.4; color: var(--quase-texto); }
  .v-op { margin-bottom: 18px; }
</style>
