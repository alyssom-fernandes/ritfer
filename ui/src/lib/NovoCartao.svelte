<!--
  Novo cartão, de qualquer tela, como o "Adicionar" do Anki: o tipo (frente e verso, com o
  invertido, digitar a resposta, lacunas e os da coleção), os campos dele escritos como aparecem
  (CampoRico), o baralho e as etiquetas. O tipo inicial é o último escolhido aqui (de começo, frente e
  verso); o baralho, o que o Anki escolheria (`defaults_for_adding`), e cada tipo lembra o último. Um tipo padrão que a coleção não
  tem nasce no primeiro cartão. Uma lista colada ("pergunta; resposta", uma por linha) oferece criar
  os vários (lista.ts). O que se escreve fica guardado (rascunho.ts) e volta ao reabrir.
  Depois de criar, a caixa fica aberta e limpa, para o próximo.
  Teclas: Ctrl+Enter cria; Ctrl+B, Ctrl+I; Ctrl+Shift+C lacuna nova; Ctrl+Shift+Alt+C lacuna com o
  mesmo número; Esc fecha.
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import { navegador, nucleo, type OpcoesNovoCartao } from "./nucleo";
  import AvisoRascunho from "./AvisoRascunho.svelte";
  import CampoBaralho, { lembrarBaralho, porExtenso, ultimoBaralho } from "./CampoBaralho.svelte";
  import CampoRico, { deTexto } from "./CampoRico.svelte";
  import { desfazer } from "./desfazer.svelte";
  import Folha from "./Folha.svelte";
  import Formato from "./Formato.svelte";
  import Dialogo from "./Dialogo.svelte";
  import { lerLista } from "./lista";
  import { rascunho } from "./rascunho";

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
  /** o último ainda está no desfazer: "Desfazer" ao lado do que foi criado */
  let desfaz = $state(0);
  let ocupado = $state(false);
  let caixas = $state<(ReturnType<typeof CampoRico> | undefined)[]>([]);

  // ---- o que está escrito e ainda não virou cartão
  type Escrito = { escolha: string; campos: string[]; baralho: string; etiquetas: string };
  const guardado = rascunho<Escrito>("novo-cartao");
  let voltou = $state(false);
  $effect(() => {
    if (!tipo) return;
    guardado.guardar(escrito ? { escolha, campos: $state.snapshot(campos), baralho, etiquetas } : null);
    if (!escrito) voltou = false;
  });
  function jogarFora() {
    campos = campos.map(() => "");
    voltou = false;
    guardado.apagar();
    caixas[0]?.focarFim();
  }

  // ---- uma lista colada: oferece criar os vários
  let colada = $state<{ pares: [string, string][]; texto: string; campo: number } | null>(null);
  function colou(i: number, texto: string): boolean {
    if (!tipo || tipo.cloze || tipo.campos.length < 2 || i > 1) return false;
    const pares = lerLista(texto);
    if (!pares) return false;
    colada = { pares, texto, campo: i };
    return true;
  }
  function comoTexto() {
    if (!colada) return;
    const { campo, texto } = colada;
    campos[campo] = [campos[campo], deTexto(texto)].filter(Boolean).join("<br>");
    colada = null;
  }
  async function criarVarios() {
    if (!colada || ocupado || !tipo || !opcoes) return;
    if (!baralho.trim()) { erro = "Escolha ou escreva o nome de um baralho."; return; }
    ocupado = true;
    erro = "";
    try {
      const marcas = etiquetas.split(/\s+/).filter(Boolean);
      const vazios = tipo.campos.slice(2).map(() => "");
      const id = opcoes.baralhos.find((b) => b.nome === baralho.trim())?.id;
      const x = await nucleo.notasCriar(id ?? baralho.trim(), tipo.novo ? { estoque: tipo.estoque ?? 0 } : Number(tipo.valor.slice(1)),
        colada.pares.map(([f, v]) => ({ campos: [deTexto(f), deTexto(v), ...vazios], etiquetas: marcas })), { pularRepetidas: true });
      lembrarBaralho(baralho.trim());
      criados += x.cartoes;
      desfaz = x.cartoes;
      const n = x.repetidas.length;
      ultimo = `Em ${porExtenso(baralho.trim())}${n ? `; ${n} ${n === 1 ? "já existia e ficou" : "já existiam e ficaram"} de fora` : ""}`;
      if (tipo.novo || !id) { opcoes = await navegador.opcoesNovoCartao(); escolha = `t${x.tipo_id}`; }
      colada = null;
    } catch (x) {
      erro = `Os cartões não foram criados: ${x instanceof Error ? x.message : x}`;
    } finally {
      ocupado = false;
    }
  }
  async function desfazerUltimo() {
    await desfazer();
    criados = Math.max(0, criados - desfaz);
    desfeito = true;
    desfaz = 0;
    ultimo = "";
  }
  let desfeito = $state(false);

  // ---- já existe um igual? só avisa, como no Anki
  let repetido = $state(false);
  $effect(() => {
    const frente = campos[0]?.trim() ?? "", t = tipo;
    repetido = false;
    if (!frente || !t || t.novo) return;
    let vale = true;
    const relogio = setTimeout(() => nucleo.notaRepetida(Number(t.valor.slice(1)), frente).then((ids) => { if (vale) repetido = ids.length > 0; }, () => {}), 350);
    return () => { vale = false; clearTimeout(relogio); };
  });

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
    if (nv > 15) l.push(`A resposta tem ${nv} palavras. Respostas curtas lembram-se melhor: divida em dois cartões ou use lacunas.`);
    else if ((v.match(/[,;]/g) ?? []).length >= 3) l.push("A resposta parece uma lista: um item por cartão, ou uma lacuna por item.");
    if (f && v && f.toLowerCase() === v.toLowerCase()) l.push("Frente e verso estão iguais.");
    return l;
  });
  // o aviso de campo vazio some assim que o campo é escrito
  $effect(() => { if (erro && campos[0]?.trim() && /vazio|Escreva/.test(erro)) erro = ""; });

  const nomeDoBaralho = (id: number | null | undefined) => opcoes?.baralhos.find((b) => b.id === id)?.nome;

  /** Troca o tipo: os campos ficam pela posição. Como no Anki, o baralho só muda (para o último
   *  usado com o tipo) se a preferência "Ao adicionar, usar o baralho atual" estiver desligada. */
  const CHAVE_TIPO = "ritfer:ultimo-tipo";
  const chaveTipo = (t: { valor: string; estoque: number | null }) => (t.estoque === null ? t.valor : `e${t.estoque}`);
  function ultimoTipo(): string | null { try { return localStorage.getItem(CHAVE_TIPO); } catch { return null; } }
  function trocarTipo(valor: string) {
    escolha = valor;
    const t = lista.find((x) => x.valor === valor);
    if (!t) return;
    try { localStorage.setItem(CHAVE_TIPO, chaveTipo(t)); } catch { /* vale só agora */ }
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
      // o tipo que a pessoa escolheu aqui por último; o que o leitor e a importação criam não conta
      const inicial = lista.find((t) => chaveTipo(t) === ultimoTipo()) ?? lista.find((t) => t.estoque === 0) ?? lista[0];
      // o "Default" vazio não vem na lista (como no Anki): aí vale o último baralho do tipo
      const ultimoAqui = ultimoBaralho();
      baralho = nomeDoBaralho(o.padrao.deck_id) ?? nomeDoBaralho(inicial?.baralho)
        ?? (o.baralhos.some((b) => b.nome === ultimoAqui) ? ultimoAqui : o.baralhos[0]?.nome) ?? "Padrão";
      if (inicial) {
        escolha = inicial.valor;
        campos = inicial.campos.map(() => "");
      }
      const antes = guardado.ler();
      if (antes?.campos.some((c) => c.trim())) {
        const t = lista.find((x) => x.valor === antes.escolha);
        if (t) escolha = t.valor;
        campos = (t ?? inicial)?.campos.map((_, i) => antes.campos[i] ?? "") ?? antes.campos;
        baralho = antes.baralho || baralho;
        etiquetas = antes.etiquetas;
        voltou = true;
      }
      await tick();
      caixas[0]?.focarFim();
    } catch (x) {
      erroAbrir = `O Novo cartão não abriu: ${x instanceof Error ? x.message : x}`;
    }
  }

  onMount(() => { void carregar(); return guardado.soltar; });

  /** o cartão ainda não criado não se perde num toque fora: pergunta antes */
  let descartar = $state(false);
  const escrito = $derived(campos.some((c) => c.trim()));
  function podeFechar(porVoltar: boolean): boolean {
    // no voltar do sistema não se pergunta: o escrito fica guardado e volta ao reabrir
    if (!escrito || ocupado || porVoltar) return !ocupado;
    descartar = true;
    return false;
  }
  /** nos tipos de pergunta e resposta, os dois primeiros campos são o próprio cartão */
  const nasFaces = $derived(!tipo ? 0 : tipo.cloze ? 1 : Math.min(2, tipo.campos.length));
  const nomeTipo = (t: { nome: string; estoque: number | null }) =>
    (t.estoque === null ? null : ["Frente e verso", "Frente e verso, mais o invertido", "Frente e verso, invertido opcional", "Digitar a resposta", "Lacunas no texto"][t.estoque]) ?? t.nome;

  async function criar(e?: Event) {
    e?.preventDefault();
    if (ocupado || !tipo || !opcoes) return;
    if (!campos[0]?.trim()) {
      erro = tipo.cloze ? "Escreva o texto e marque a lacuna." : `Escreva ${nomeCampo(tipo.campos[0] ?? "o primeiro campo").toLowerCase()}: é o que aparece primeiro.`;
      caixas[0]?.focarFim();
      return;
    }
    if (tipo.cloze && !/\{\{c\d+::/.test(campos.join(" "))) {
      erro = "Falta a lacuna: marque uma palavra e toque em Lacuna.";
      caixas[0]?.focarFim();
      return;
    }
    if (!baralho.trim()) { erro = "Escolha ou escreva o nome de um baralho."; return; }
    ocupado = true;
    erro = "";
    try {
      const html = campos.map((c) => c.trim());
      const id = opcoes.baralhos.find((b) => b.nome === baralho.trim())?.id;
      const r = await navegador.notaAdicionar(
        tipo.novo ? { estoque: tipo.estoque ?? 0 } : Number(tipo.valor.slice(1)),
        id ?? baralho.trim(), html, etiquetas.split(/\s+/).filter(Boolean));
      lembrarBaralho(baralho.trim());
      criados += r.cartoes || 1;
      desfaz = r.cartoes || 1;
      desfeito = false;
      ultimo = limpo(campos[0]).replace(/\{\{c\d+::([^}]*?)(::[^}]*)?\}\}/g, "[$1]").slice(0, 60);
      if (r.aviso === "duplicada") ultimo += " (já havia um igual)";
      else if (r.aviso === "lacuna_sem_cloze") ultimo += " (a lacuna só vale no tipo Lacunas no texto)";
      else if (r.aviso === "lacuna_fora") ultimo += " (há uma lacuna num campo que o cartão não usa)";
      // o tipo padrão que faltava agora existe: as opções voltam do núcleo com o id dele
      if (tipo.novo || !id) {
        const o = await navegador.opcoesNovoCartao();
        opcoes = o;
        escolha = `t${r.tipo_id}`;
      }
      campos = campos.map(() => "");
      guardado.apagar();
      voltou = false;
      await tick();
      caixas[0]?.focarFim();
    } catch (x) {
      erro = `O cartão não foi criado: ${x instanceof Error ? x.message : x}`;
    } finally {
      ocupado = false;
    }
  }

  function tecla(e: KeyboardEvent) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (colada) void criarVarios(); else void criar(); }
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
      {#if voltou}<AvisoRascunho ondescartar={jogarFora} />{/if}
      <div class="v-escreve">
        {#each tipo.campos.slice(0, nasFaces) as nome, i (`${tipo.valor}-${i}`)}
          <div class="face">
            <span class="rotulo"><span aria-hidden="true">{nomeCampo(nome)}</span>
              <Formato campo={caixas[i]} valor={campos[i] ?? ""} lacunas={tipo.cloze} />
            </span>
            <CampoRico id="campo-{i}" bind:this={caixas[i]} bind:valor={campos[i]} rotulo={nomeCampo(nome)} lacunas={tipo.cloze}
              oncolar={(t) => colou(i, t)} onaviso={(t) => (erro = t)}
              dica={i === 0 ? (tipo.cloze ? "Escreva a frase, marque a palavra e toque em Lacuna" : "O que você quer lembrar") : "A resposta"} />
          </div>
        {/each}
      </div>
      {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
      {#if colada}
        <section class="lista" aria-label="Lista colada">
          <p><b>{colada.pares.length} linhas com pergunta e resposta.</b></p>
          <ul>{#each colada.pares.slice(0, 3) as [f, v], i (i)}<li><span>{f}</span><span>{v}</span></li>{/each}{#if colada.pares.length > 3}<li><em>e mais {colada.pares.length - 3}</em></li>{/if}</ul>
          <button type="button" class="v-grande" disabled={ocupado} onclick={criarVarios}>{ocupado ? "Criando…" : `Criar os ${colada.pares.length} cartões`}</button>
          <button type="button" class="v-quieto" onclick={comoTexto}>Colar como texto</button>
        </section>
      {/if}
      {#if repetido}<p class="v-apoio" role="status">Já existe um cartão igual a este.</p>{/if}
      {#if ultimo}<p class="criado" role="status"><b>{desfaz === 1 ? "Cartão criado" : `${desfaz} cartões criados`}.</b> {desfaz === 1 ? "Por último: " : ""}{ultimo}{#if desfaz}{" "}<button type="button" class="v-elo" onclick={desfazerUltimo}>Desfazer</button>{/if}</p>{:else if desfeito}<p class="criado" role="status">Desfeito.</p>{/if}
      {#if avisos.length}<ul class="avisos" aria-live="polite">{#each avisos as a (a)}<li>{a}</li>{/each}</ul>{/if}

      {#each tipo.campos.slice(nasFaces) as nome, k (`${tipo.valor}-${k + nasFaces}`)}
        {@const i = k + nasFaces}
        {#if ehInverterOpcional(i)}
          <button type="button" class="v-op" role="checkbox" aria-checked={!!campos[i]?.trim()} onclick={() => (campos[i] = campos[i]?.trim() ? "" : "y")}>
            <span>Criar também o invertido<em>Outro cartão, do verso para a frente</em></span><i class="v-chave"></i></button>
        {:else}
          <div class="v-campo"><span>{nomeCampo(nome)}</span>
            <CampoRico bind:this={caixas[i]} bind:valor={campos[i]} rotulo={nomeCampo(nome)} lacunas={tipo.cloze} onaviso={(t) => (erro = t)} /></div>
        {/if}
      {/each}

      <CampoBaralho bind:valor={baralho} nomes={nomesBaralhos} />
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
    <button class="v-quieto v-perigo" onclick={() => { descartar = false; guardado.apagar(); campos = campos.map(() => ""); onfechar(criados > 0); }}>Descartar</button>
  </Dialogo>
{/if}

<style>
  .lista { margin: 0 0 20px; padding: 16px 18px; border-radius: 16px; background: var(--superficie); }
  .lista p { margin: 0 0 8px; }
  .lista ul { list-style: none; margin: 0 0 14px; padding: 0; font-size: 15px; }
  .lista li { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; padding: 7px 0; border-top: 1px solid var(--linha); overflow-wrap: anywhere; }
  .lista em { font-style: normal; color: var(--grafite); }
  .criado { margin: 0 0 18px; font-size: 15px; color: var(--grafite); overflow-wrap: anywhere; }
  .criado b { color: var(--certo-texto); font-weight: 690; }
  .avisos { margin: 0 0 18px; padding-left: 1.1em; display: grid; gap: 4px; font-size: 14.5px; line-height: 1.4; color: var(--quase-texto); }
  .v-op { margin-bottom: 18px; }
</style>
