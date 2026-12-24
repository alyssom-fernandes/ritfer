<!--
  Criar cartões, de qualquer tela. Duas abas: "Um cartão" e "Vários" (criar/Varios.svelte: colar ou abrir uma lista, uma
  tabela, um texto, uma foto, um PDF ou um baralho).
  Um cartão: no computador, os campos de um lado e o cartão de verdade do outro (criar/Previa.svelte), que vira quando se
  passa para a resposta; no celular, escreve-se no próprio cartão, e "Ver o cartão" o mostra no lugar dos campos.
  A matéria já vem escolhida: a que está aberta ou, sem ela, a que o Anki escolheria. O tipo é o último que a pessoa escolheu
  aqui; marcar uma lacuna num cartão de pergunta e resposta o transforma num de lacuna, só naquele cartão. Um tipo padrão que
  a coleção não tem nasce no primeiro cartão. O que se escreve fica guardado (rascunho.ts) e volta ao reabrir.
  Teclas: Ctrl+Enter cria e volta ao primeiro campo; Ctrl+B, Ctrl+I; Ctrl+Shift+C lacuna; Ctrl+Shift+Alt+C lacuna junto da
  última; Esc fecha.
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import { navegador, nucleo, type OpcoesNovoCartao, type TipoCompleto } from "./nucleo";
  import AvisoRascunho from "./AvisoRascunho.svelte";
  import CampoBaralho, { lembrarBaralho, porExtenso, ultimoBaralho } from "./CampoBaralho.svelte";
  import CampoRico, { deTexto } from "./CampoRico.svelte";
  import { acaoFeita, desfazer, type AcaoFeita } from "./desfazer.svelte";
  import Formato from "./Formato.svelte";
  import Dialogo from "./Dialogo.svelte";
  import Icone from "./Icone.svelte";
  import Partes from "./Partes.svelte";
  import type { Parte } from "./partes";
  import { materias } from "./materias.svelte";
  import { rascunho } from "./rascunho";
  import { recorte } from "./recorte.svelte";
  import { formulasNaLinha } from "./formulas";
  import Janela from "./criar/Janela.svelte";
  import Previa from "./criar/Previa.svelte";
  import Varios, { temRascunho } from "./criar/Varios.svelte";
  import { cartoesDaImagem, criarDaImagem, emDados, TIPO_IMAGEM } from "./criar/imagem";
  import { diminuir, ehImagem } from "./criar/midia";
  import { cartoesDaNota, tipoPadrao, type TipoPrevia } from "./criar/previa";
  import { propor } from "./criar/propor";

  let { onfechar, materia = null, arquivo = null, varios: emVarios = false }: {
    onfechar: (criou: boolean) => void;
    /** a matéria aberta na tela: o cartão nasce nela (ou no assunto escolhido dentro dela) */
    materia?: string | null;
    /** um arquivo solto na janela do app: abre já em Vários, com ele lido */
    arquivo?: File | null;
    /** abre já na aba de colar um texto */
    varios?: boolean;
  } = $props();
  let entregue = false;
  onMount(() => { if (arquivo || emVarios) irPara("varios"); });
  $effect(() => { if (arquivo && varios && !entregue) { entregue = true; void varios.abrir(arquivo); } });

  let opcoes = $state<OpcoesNovoCartao | null>(null);
  let aba = $state<"um" | "varios">("um");
  /** o que foi colado num campo e é de vários cartões */
  let colado = $state<{ texto: string; campo: number } | null>(null);
  let varios = $state<ReturnType<typeof Varios>>();
  let variosAberto = $state(false);
  /** "t<id>" para um tipo da coleção, "e<n>" para um tipo padrão que falta, "imagem" para a imagem com partes */
  let escolha = $state("");
  /** o tipo de antes, quando foi a lacuna que o trocou: o próximo cartão volta para ele */
  let deVolta = $state<string | null>(null);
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
  let virado = $state(false);
  /** no celular, o cartão no lugar dos campos */
  let vendo = $state(false);
  const telaLarga = matchMedia("(min-width: 68.75em)");
  let largo = $state(telaLarga.matches);
  onMount(() => { const f = () => (largo = telaLarga.matches); telaLarga.addEventListener("change", f); return () => telaLarga.removeEventListener("change", f); });

  // ---- a imagem com partes escondidas
  interface Imagem { nome: string; dados: string; partes: Parte[]; cabecalho: string; extra: string }
  let imagem = $state<Imagem | null>(null);
  const comImagem = $derived(escolha === "imagem");
  export async function abrirImagem(f: File) {
    erro = "";
    try {
      const p = await diminuir(f);
      imagem = { nome: p.name, dados: await emDados(p), partes: [], cabecalho: "", extra: "" };
      if (!comImagem) { deVolta = escolha; escolha = "imagem"; }
      aba = "um";
    } catch (x) { erro = `A imagem não abriu: ${x instanceof Error ? x.message : x}.`; }
  }
  function escolherImagem(e: Event & { currentTarget: HTMLInputElement }) { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (f) void abrirImagem(f); }

  // ---- o que está escrito e ainda não virou cartão
  type Escrito = { escolha: string; campos: string[]; baralho: string; etiquetas: string; deVolta?: string | null; imagem?: Imagem | null };
  const guardado = rascunho<Escrito>("novo-cartao");
  let voltou = $state(false);
  const escrito = $derived(campos.some((c) => c.trim()) || !!imagem?.partes.length);
  $effect(() => {
    if (!tipo && !comImagem) return;
    guardado.guardar(escrito ? { escolha, campos: $state.snapshot(campos), baralho, etiquetas, deVolta, imagem: $state.snapshot(imagem) as Imagem | null } : null);
    if (!escrito) voltou = false;
  });
  function limpar() {
    campos = campos.map(() => "");
    imagem = null;
    voltou = false; virado = false; vendo = false;
    guardado.apagar();
    if (deVolta !== null) { trocarTipo(deVolta, false); deVolta = null; }
  }
  function jogarFora() { limpar(); void tick().then(() => caixas[0]?.focarFim()); }

  // ---- uma lista ou tabela colada num campo: vai para "Vários", já em cartões
  function colou(i: number, texto: string): boolean {
    if (!tipo || tipo.cloze || i > 1 || !texto.trim().includes("\n")) return false;
    const l = propor(texto);
    if (l.forma === "texto" || l.propostas.length < 2) return false;
    colado = { texto, campo: i };
    irPara("varios");
    void tick().then(() => varios?.colar(texto));
    return true;
  }
  function comoTexto() {
    if (!colado) return;
    const { campo, texto } = colado;
    campos[campo] = [campos[campo], deTexto(texto)].filter(Boolean).join("<br>");
    colado = null;
    varios?.esquecer();
    irPara("um");
  }
  function irPara(a: "um" | "varios") {
    aba = a;
    if (a === "varios") variosAberto = true;
    else void tick().then(() => { if (largo) caixas[0]?.focarFim(); });
  }

  let feita: AcaoFeita | undefined;
  async function desfazerUltimo() {
    if (!(await desfazer(feita))) return;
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

  /** Os tipos padrão na ordem do Anki, depois os da coleção pelo nome. */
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
  /** as quatro formas à mão; as outras ficam em "Mais" */
  const FORMAS = [{ estoque: 0, nome: "Pergunta e resposta" }, { estoque: 4, nome: "Com lacuna" }, { estoque: 3, nome: "Digitar" }];
  const doEstoque = (e: number) => lista.find((t) => t.estoque === e);
  const outro = $derived(tipo && !FORMAS.some((f) => f.estoque === tipo.estoque) ? nomeTipo(tipo) : "");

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
    if (!tipo || tipo.cloze || campos.length < 2 || /<pre/.test(campos[1] ?? "")) return [];
    const f = limpo(campos[0] ?? ""), v = limpo(campos[1] ?? "");
    const l: string[] = [];
    const nv = v ? v.split(/\s+/).length : 0;
    if ((f.match(/\?/g) ?? []).length > 1) l.push("Duas perguntas na frente: faça um cartão para cada.");
    if (nv > 15) l.push(`${nv} palavras na resposta. As curtas se lembram melhor.`);
    else if ((v.match(/[,;]/g) ?? []).length >= 3) l.push("A resposta parece uma lista: tente uma lacuna por item.");
    if (f && v && f.toLowerCase() === v.toLowerCase()) l.push("Frente e verso estão iguais.");
    return l;
  });
  // o aviso de campo vazio some assim que o campo é escrito
  $effect(() => { if (erro && campos[0]?.trim() && /vazio|Escreva/.test(erro)) erro = ""; });

  const nomeDoBaralho = (id: number | null | undefined) => opcoes?.baralhos.find((b) => b.id === id)?.nome;

  /** Troca o tipo: os campos ficam pela posição. Como no Anki, a matéria só muda (para a última usada com o tipo) se a
   *  preferência "Ao adicionar, usar o baralho atual" estiver desligada. `lembrar`: foi a pessoa que escolheu. */
  const CHAVE_TIPO = "ritfer:ultimo-tipo";
  const chaveTipo = (t: { valor: string; estoque: number | null }) => (t.estoque === null ? t.valor : `e${t.estoque}`);
  function ultimoTipo(): string | null { try { return localStorage.getItem(CHAVE_TIPO); } catch { return null; } }
  function trocarTipo(valor: string, lembrar = true) {
    escolha = valor;
    if (lembrar) deVolta = null;
    virado = false;
    const t = lista.find((x) => x.valor === valor);
    if (!t) return;
    if (lembrar) try { localStorage.setItem(CHAVE_TIPO, chaveTipo(t)); } catch { /* vale só agora */ }
    campos = Array.from({ length: Math.max(t.campos.length, campos.length) }, (_, i) => campos[i] ?? "").filter((c, i) => i < t.campos.length || c.trim());
    const b = opcoes?.baralho_segue_tipo && !materia ? nomeDoBaralho(t.baralho) : undefined;
    if (b && lembrar) baralho = b;
  }
  /** a forma escolhida fica à vista na fita do celular */
  let formas = $state<HTMLElement>();
  $effect(() => { void escolha; void tick().then(() => { const b = formas?.querySelector<HTMLElement>('[aria-pressed="true"], .ligado'); if (b && formas) formas.scrollLeft = b.offsetLeft - formas.offsetLeft - 60; }); });
  /** A lacuna num cartão de pergunta e resposta: ele vira um cartão de lacuna, e só ele. */
  function virarLacuna() {
    const t = doEstoque(4);
    if (!t || !tipo || tipo.cloze) return;
    const antes = escolha;
    trocarTipo(t.valor, false);
    deVolta = antes;
  }

  // ---- os modelos do tipo, para o cartão ao lado
  let completos = $state.raw<Record<string, TipoCompleto>>({});
  $effect(() => {
    const t = tipo;
    if (!t || t.novo || completos[t.valor]) return;
    let vale = true;
    nucleo.tipoLer(Number(t.valor.slice(1))).then((x) => { if (vale) completos = { ...completos, [t.valor]: x }; }, () => {});
    return () => { vale = false; };
  });
  const modelo = $derived.by((): TipoPrevia | null => {
    if (comImagem) return TIPO_IMAGEM;
    if (!tipo) return null;
    const x = completos[tipo.valor];
    if (x) return { campos: x.campos.map((c) => c.nome), modelos: x.modelos, css: x.css, cloze: x.cloze };
    return tipo.novo || tipo.estoque !== null ? tipoPadrao(tipo.estoque ?? 0, tipo.campos) : null;
  });
  const cartoes = $derived(comImagem ? cartoesDaImagem(imagem?.dados ?? "", imagem?.partes ?? [], imagem?.cabecalho ?? "", imagem?.extra ?? "") : modelo ? cartoesDaNota(modelo, campos) : []);
  const vazio = $derived(tipo?.cloze ? { frente: "Escreva a frase e marque a lacuna", verso: "" } : { frente: "Sua pergunta aparece aqui", verso: "E a resposta, aqui" });
  const nomeDoCartao = (c: { ord: number; nome: string }, i: number) => (tipo && !tipo.cloze && [1, 2].includes(tipo.estoque ?? 0) ? ["Ida", "Volta"][i] ?? c.nome : tipo && !tipo.cloze ? c.nome : `${c.ord}`);

  async function carregar() {
    erroAbrir = "";
    try {
      const o = await navegador.opcoesNovoCartao();
      opcoes = o;
      await tick();
      // o tipo que a pessoa escolheu aqui por último; o que o leitor e a importação criam não conta
      const inicial = lista.find((t) => chaveTipo(t) === ultimoTipo()) ?? lista.find((t) => t.estoque === 0) ?? lista[0];
      // o "Default" vazio não vem na lista (como no Anki): aí vale a última matéria do tipo
      const ultimoAqui = ultimoBaralho(), aberta = materias.achar(materia);
      const daTela = aberta && (nomeDoBaralho(recorte.assunto) ?? nomeDoBaralho(aberta.partes[0]?.baralho.id));
      baralho = daTela || (nomeDoBaralho(o.padrao.deck_id) ?? nomeDoBaralho(inicial?.baralho)
        ?? (o.baralhos.some((b) => b.nome === ultimoAqui) ? ultimoAqui : o.baralhos[0]?.nome) ?? "Padrão");
      if (inicial) {
        escolha = inicial.valor;
        campos = inicial.campos.map(() => "");
      }
      const antes = guardado.ler();
      if (antes && (antes.campos.some((c) => c.trim()) || antes.imagem)) {
        const t = lista.find((x) => x.valor === antes.escolha);
        if (antes.escolha === "imagem") { escolha = "imagem"; imagem = antes.imagem ?? null; } else if (t) escolha = t.valor;
        campos = (t ?? inicial)?.campos.map((_, i) => antes.campos[i] ?? "") ?? antes.campos;
        baralho = antes.baralho || baralho;
        etiquetas = antes.etiquetas;
        deVolta = antes.deVolta ?? null;
        voltou = true;
      } else if (temRascunho()) irPara("varios");
      await tick();
      if (aba === "um") caixas[0]?.focarFim();
    } catch (x) {
      erroAbrir = `A criação de cartões não abriu: ${x instanceof Error ? x.message : x}`;
    }
  }

  onMount(() => { void carregar(); return guardado.soltar; });

  /** o cartão ainda não criado não se perde num toque fora: pergunta antes */
  let descartar = $state(false);
  function podeFechar(porVoltar: boolean): boolean {
    if (ocupado || varios?.ocupada()) return false;
    // no voltar do sistema não se pergunta: o escrito fica guardado e volta ao reabrir. Em "Vários", também não
    if (!escrito || porVoltar || aba === "varios") return true;
    descartar = true;
    return false;
  }
  /** nos tipos de pergunta e resposta, os dois primeiros campos são o próprio cartão */
  const nasFaces = $derived(!tipo ? 0 : tipo.cloze ? 1 : Math.min(2, tipo.campos.length));
  function nomeTipo(t: { nome: string; estoque: number | null }) {
    return (t.estoque === null ? null : ["Frente e verso", "Frente e verso, mais o invertido", "Frente e verso, invertido opcional", "Digitar a resposta", "Lacunas no texto"][t.estoque]) ?? t.nome;
  }
  const podeCriar = $derived(!ocupado && (comImagem ? !!imagem?.partes.length : !!tipo && !!campos[0]?.trim()));

  async function criar(e?: Event) {
    e?.preventDefault();
    if (ocupado || !opcoes) return;
    if (!baralho.trim()) { erro = "Escolha uma matéria ou escreva o nome de uma nova."; return; }
    if (comImagem) return criarImagem();
    if (!tipo) return;
    if (!campos[0]?.trim()) {
      erro = tipo.cloze ? "Escreva a frase e marque a lacuna." : `Escreva ${nomeCampo(tipo.campos[0] ?? "o primeiro campo").toLowerCase()}: é o que aparece primeiro.`;
      caixas[0]?.focarFim();
      return;
    }
    if (tipo.cloze && !/\{\{c\d+::/.test(campos.join(" "))) {
      erro = "Falta a lacuna: marque uma palavra e toque em Lacuna.";
      caixas[0]?.focarFim();
      return;
    }
    ocupado = true;
    erro = "";
    try {
      const html = campos.slice(0, tipo.campos.length).map((c) => c.trim());
      const id = opcoes.baralhos.find((b) => b.nome === baralho.trim())?.id;
      const r = await navegador.notaAdicionar(
        tipo.novo ? { estoque: tipo.estoque ?? 0 } : Number(tipo.valor.slice(1)),
        id ?? baralho.trim(), html, etiquetas.split(/\s+/).filter(Boolean));
      const texto = (h: string) => limpo(formulasNaLinha(h).replace(/\[sound:[^\]]*\]/g, "")).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\{\{c\d+::([^}]*?)(::[^}]*)?\}\}/g, "[$1]").replace(/\s+/g, " ");
      let dito = (texto(campos[0]) || "um cartão com imagem").slice(0, 60);
      if (r.aviso === "duplicada") dito += " (já havia um igual)";
      else if (r.aviso === "lacuna_sem_cloze") dito += " (a lacuna só vale no tipo Lacuna)";
      else if (r.aviso === "lacuna_fora") dito += " (há uma lacuna num campo que o cartão não usa)";
      criou(r.cartoes || 1, dito);
      // o tipo padrão que faltava agora existe: as opções voltam do núcleo com o id dele
      if (tipo.novo || !id) {
        const eraEstoque = tipo.novo ? tipo.estoque : null, voltarPara = deVolta && lista.find((t) => t.valor === deVolta)?.estoque;
        opcoes = await navegador.opcoesNovoCartao();
        if (eraEstoque !== null) escolha = `t${r.tipo_id}`;
        if (typeof voltarPara === "number") deVolta = doEstoque(voltarPara)?.valor ?? deVolta;
      }
      limpar();
      await tick();
      caixas[0]?.focarFim();
    } catch (x) {
      erro = `O cartão não foi criado: ${x instanceof Error ? x.message : x}`;
    } finally {
      ocupado = false;
    }
  }
  function criou(n: number, dito: string) {
    lembrarBaralho(baralho.trim());
    criados += n; desfaz = n; desfeito = false; ultimo = dito; feita = acaoFeita();
  }
  async function criarImagem() {
    if (!imagem) return;
    if (!imagem.partes.length) { erro = "Cubra pelo menos uma parte da imagem."; return; }
    ocupado = true;
    erro = "";
    try {
      const x = $state.snapshot(imagem) as Imagem;
      const r = await criarDaImagem({ ...x, baralho: baralho.trim(), etiquetas: ["ritfer-oclusao", ...etiquetas.split(/\s+/).filter(Boolean)] });
      criou(r.cartoes, x.cabecalho || "partes da imagem");
      opcoes = await navegador.opcoesNovoCartao();
      limpar();
    } catch (x) { erro = `Os cartões não foram criados: ${x instanceof Error ? x.message : x}`; } finally { ocupado = false; }
  }

  function tecla(e: KeyboardEvent) {
    if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || (e.target as Element | null)?.closest?.("dialog:not(.janela)")) return;
    e.preventDefault();
    if (aba === "varios") varios?.criar(); else void criar();
  }
  /** Tab vai da frente direto ao verso; os botões do verso ficam no caminho de volta (Shift+Tab) */
  function adiante(e: KeyboardEvent, i: number) {
    if (e.key !== "Tab" || e.shiftKey || e.defaultPrevented || i + 1 >= nasFaces || !(e.target as Element).classList.contains("rico")) return;
    e.preventDefault(); caixas[i + 1]?.focarFim();
  }
  const abas = { um: "Um cartão", varios: "Vários" } as const;
  let podeVarios = $state(0);
</script>

<svelte:window onkeydown={tecla} />

<Janela titulo="Criar cartões" {podeFechar} onfechar={() => onfechar(criados > 0)}>
  {#snippet topo(fechar)}
    {#if largo}<h2>Criar cartões</h2>{:else}<button type="button" class="texto" onclick={fechar} aria-label="Fechar"><Icone nome="fechar" tamanho={22} /></button><h2 class="so-leitor">Criar cartões</h2>{/if}
    <div class="abas" role="tablist" aria-label="Quantos">
      {#each ["um", "varios"] as const as a (a)}<button type="button" role="tab" id="aba-{a}" aria-selected={aba === a} aria-controls="painel-{a}" onclick={() => irPara(a)}>{abas[a]}</button>{/each}
    </div>
    {#if largo}<button type="button" class="texto" onclick={fechar} aria-label="Fechar" title="Fechar (Esc)"><Icone nome="fechar" tamanho={22} /></button>{:else}{@render criarBotao()}{/if}
  {/snippet}

  {#if erroAbrir}
    <div class="so"><p class="v-erro" role="alert">{erroAbrir}</p><button type="button" class="v-contorno" onclick={carregar}>Tentar de novo</button></div>
  {:else if !opcoes || (!tipo && !comImagem)}
    <p class="so v-apoio" aria-busy="true">Abrindo…</p>
  {:else}
    <form id="form-novo" class="um" class:com-imagem={comImagem && imagem} hidden={aba !== "um"} onsubmit={criar} role="tabpanel" aria-labelledby="aba-um">
      <div class="escrever">
        {#if voltou}<AvisoRascunho ondescartar={jogarFora} />{/if}
        <div class="formas" bind:this={formas} role="group" aria-label="Como é o cartão">
          {#each FORMAS as f (f.estoque)}{@const t = doEstoque(f.estoque)}{#if t}<button type="button" aria-pressed={!comImagem && tipo?.estoque === f.estoque} onclick={() => { trocarTipo(t.valor); void tick().then(() => caixas[0]?.focarFim()); }}>{f.nome}</button>{/if}{/each}
          <button type="button" aria-pressed={comImagem} aria-label="Imagem com partes" title="Imagem com partes escondidas" onclick={() => { if (!comImagem) { deVolta = null; escolha = "imagem"; } }}>Imagem</button>
          <label class="mais" class:ligado={!!outro && !comImagem}><span aria-hidden="true">{comImagem ? "Mais" : outro || "Mais"}</span>
            <select value={escolha} aria-label="Tipo de cartão" onchange={(e) => trocarTipo(e.currentTarget.value)}>
              {#if comImagem}<option value="imagem">Imagem com partes</option>{/if}
              {#each lista as t (t.valor)}<option value={t.valor}>{nomeTipo(t)}</option>{/each}
            </select></label>
        </div>

        {#if comImagem}
          {#if imagem}
            <div class="partes"><Partes url={imagem.dados} bind:partes={imagem.partes} /></div>
            <label class="v-quieto v-arquivo trocar">Trocar a imagem<input type="file" accept="image/*" onchange={escolherImagem} /></label>
          {:else}
            <label class="solta v-arquivo" ondragover={(e) => e.preventDefault()} ondrop={(e) => { const f = [...(e.dataTransfer?.files ?? [])].find(ehImagem); if (f) { e.preventDefault(); void abrirImagem(f); } }}>
              <Icone nome="imagem" tamanho={30} /><b>Escolher uma imagem</b><span>Cubra partes dela. Cada parte vira um cartão.</span>
              <input type="file" accept="image/*" onchange={escolherImagem} /></label>
          {/if}
          {#if imagem}
            <div class="v-campo"><label for="img-titulo">Título na frente</label><input id="img-titulo" bind:value={imagem.cabecalho} placeholder="Opcional" autocomplete="off" /></div>
            <div class="v-campo"><label for="img-verso">Texto no verso</label><input id="img-verso" bind:value={imagem.extra} placeholder="Opcional" autocomplete="off" /></div>
          {/if}
        {:else if tipo}
          <div class="v-escreve" class:escondido={vendo && !largo}>
            {#each tipo.campos.slice(0, nasFaces) as nome, i (`${tipo.valor}-${i}`)}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class="face" onfocusin={() => (virado = i > 0)} onkeydown={(e) => adiante(e, i)}>
                <span class="rotulo"><span aria-hidden="true">{nomeCampo(nome)}</span>
                  <Formato campo={caixas[i]} valor={campos[i] ?? ""} lacunas={tipo.cloze} onlacuna={tipo.estoque === 0 && i === 0 ? virarLacuna : undefined} />
                </span>
                <CampoRico id="campo-{i}" bind:this={caixas[i]} bind:valor={campos[i]} rotulo={nomeCampo(nome)} lacunas={tipo.cloze}
                  oncolar={(t) => colou(i, t)} onaviso={(t) => (erro = t)}
                  dica={i === 0 ? (tipo.cloze ? "Escreva a frase, marque a palavra e toque em Lacuna" : "O que você quer lembrar") : "A resposta"} />
              </div>
            {/each}
          </div>
          {#if vendo && !largo}<div class="previa-aqui"><Previa {cartoes} css={modelo?.css ?? ""} bind:revelado={virado} pe={porExtenso(baralho)} nomes={nomeDoCartao} {vazio} /></div>{/if}
          {#if !largo}<button type="button" class="ver" onclick={() => { vendo = !vendo; virado = false; }}><Icone nome={vendo ? "lapis" : "olho"} tamanho={19} />{vendo ? "Voltar a escrever" : "Ver o cartão"}</button>{/if}
        {/if}
        {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
        {#if repetido && !comImagem}<p class="v-apoio aviso" role="status">Já existe um cartão igual a este.</p>{/if}
        {#if !largo}{@render oUltimo()}{/if}
        {#if avisos.length && !comImagem}<ul class="avisos" aria-live="polite">{#each avisos as a (a)}<li>{a}</li>{/each}</ul>{/if}

        {#if tipo && !comImagem}
          {#each tipo.campos.slice(nasFaces) as nome, k (`${tipo.valor}-${k + nasFaces}`)}
            {@const i = k + nasFaces}
            {#if ehInverterOpcional(i)}
              <button type="button" class="v-op" role="checkbox" aria-checked={!!campos[i]?.trim()} onclick={() => (campos[i] = campos[i]?.trim() ? "" : "y")}>
                <span>Criar também o invertido<em>Outro cartão, do verso para a frente</em></span><i class="v-chave"></i></button>
            {:else}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class="v-campo a-mais" onfocusin={() => (virado = true)}><span class="v-rotulo"><span aria-hidden="true">{nomeCampo(nome)}</span><Formato campo={caixas[i]} valor={campos[i] ?? ""} /></span>
                <CampoRico id="campo-{i}" bind:this={caixas[i]} bind:valor={campos[i]} rotulo={nomeCampo(nome)} lacunas={tipo.cloze} onaviso={(t) => (erro = t)} dica={tipo.cloze ? "Opcional: aparece com a resposta" : ""} /></div>
            {/if}
          {/each}
        {/if}

        <div class="onde">
          <CampoBaralho bind:valor={baralho} nomes={nomesBaralhos} />
          <div class="v-campo"><label for="etiquetas-novo">Etiquetas</label>
            <input id="etiquetas-novo" bind:value={etiquetas} placeholder="Separadas por espaço" autocomplete="off" spellcheck="false" autocapitalize="off" /></div>
        </div>
      </div>
      {#if largo}
        <div class="ver-ao-lado">
          {#if comImagem && !imagem?.partes.length}<div class="espera-imagem"><p>{imagem ? "Arraste sobre a imagem para cobrir uma parte." : "O cartão aparece aqui."}</p></div>
          {:else}<Previa {cartoes} css={modelo?.css ?? ""} bind:revelado={virado} pe={porExtenso(baralho)} nomes={nomeDoCartao} {vazio} />{/if}
        </div>
      {/if}
    </form>
    {#if variosAberto}
      <div class="lote" id="painel-varios" hidden={aba !== "varios"} role="tabpanel" aria-labelledby="aba-varios">
        <Varios bind:this={varios} bind:opcoes bind:baralho bind:etiquetas {largo} aberta={aba === "varios"} bind:quantos={podeVarios}
          comoTexto={colado ? comoTexto : undefined} onimagem={abrirImagem} oncriou={(n) => (criados += n)} ondesfez={(n) => (criados = Math.max(0, criados - n))} onsair={() => onfechar(criados > 0)} />
      </div>
    {/if}
  {/if}

  {#snippet rodape()}
    {#if largo && opcoes && aba === "um"}<div class="barra">{@render oUltimo()}{@render criarBotao()}</div>{/if}
  {/snippet}
</Janela>

{#snippet criarBotao()}
  {#if aba === "um"}<button type="submit" form="form-novo" class="acima" disabled={!podeCriar}>{ocupado ? "Criando…" : comImagem && (imagem?.partes.length ?? 0) > 1 ? `Criar ${imagem!.partes.length}` : "Criar"}{#if largo}<kbd>Ctrl Enter</kbd>{/if}</button>
  {:else}<button type="button" class="acima" disabled={!podeVarios} onclick={() => varios?.criar()}>{podeVarios ? `Criar ${podeVarios}` : "Criar"}</button>{/if}
{/snippet}
{#snippet oUltimo()}
  {#if ultimo}<p class="criado" role="status"><span><b>{desfaz === 1 ? "Cartão criado" : `${desfaz} cartões criados`}.</b> {ultimo}</span>{#if desfaz}{" "}<button type="button" class="v-elo" onclick={desfazerUltimo}>Desfazer</button>{/if}</p>{:else if desfeito}<p class="criado" role="status">Desfeito.</p>{:else if largo}<p class="criado"></p>{/if}
{/snippet}

{#if descartar}
  <Dialogo titulo="Descartar o que você escreveu?" onfechar={() => (descartar = false)}>
    <p>O cartão ainda não foi criado.</p>
    <button class="v-grande" onclick={() => (descartar = false)}>Continuar escrevendo</button>
    <button class="v-quieto v-perigo" onclick={() => { descartar = false; guardado.apagar(); campos = campos.map(() => ""); imagem = null; onfechar(criados > 0); }}>Descartar</button>
  </Dialogo>
{/if}

<style>
  h2 { margin: 0; font-size: 1.1875rem; font-weight: 730; line-height: 1.2; }
  .texto { flex: none; width: 46px; height: 46px; display: grid; place-items: center; border: 0; background: none; color: var(--grafite); cursor: pointer; }
  .texto:hover { color: var(--tinta); }
  .acima { min-height: 46px; padding: 0 16px; border: 0; border-radius: 13px; background: var(--marca); color: var(--marca-tinta); font-size: 1rem; font-weight: 720; white-space: nowrap; cursor: pointer; }
  .acima:disabled { background: var(--superficie-2); color: var(--nevoa); cursor: default; }
  .abas { display: flex; gap: 3px; padding: 3px; border-radius: 13px; background: var(--superficie-2); }
  .abas button { min-height: 44px; padding: 0 13px; border: 0; border-radius: 10px; background: none; color: var(--grafite); font-size: 0.96875rem; font-weight: 640; white-space: nowrap; cursor: pointer; }
  .abas [aria-selected="true"] { background: var(--folha); color: var(--tinta); font-weight: 700; }
  :global(:root[data-apertada]) .abas button { padding: 0 8px; font-size: 0.90625rem; }
  :global(:root[data-apertada]) .acima { padding: 0 12px; font-size: 0.9375rem; }
  :global(:root[data-apertada]) .texto { width: 44px; margin-left: -6px; }
  .so { padding: 20px 22px; }
  .um, .lote { flex: 1; min-height: 0; }
  .um[hidden], .lote[hidden] { display: none; }
  .escrever { padding: 6px 22px calc(22px + env(safe-area-inset-bottom)); }
  .um { overflow: auto; overscroll-behavior: contain; }
  .lote { display: flex; flex-direction: column; }

  .formas { display: flex; gap: 6px; margin: 0 calc(-1 * var(--beira)) 14px; padding: 0 var(--beira); overflow-x: auto; scrollbar-width: none; }
  .formas::-webkit-scrollbar { display: none; }
  .formas > :is(button, label) { flex: none; min-height: 44px; padding: 0 14px; display: flex; align-items: center; border: 0; border-radius: 12px; background: var(--superficie-2); color: var(--tinta); font-size: 0.9375rem; font-weight: 640; cursor: pointer; }
  .formas > [aria-pressed="true"], .formas > .ligado { background: var(--marca); color: var(--marca-tinta); }
  .mais { position: relative; padding-right: 32px !important; }
  .mais span { max-width: 210px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mais::after { content: ""; position: absolute; right: 15px; top: 50%; width: 7px; height: 7px; border: solid currentColor; border-width: 0 2px 2px 0; transform: translateY(-70%) rotate(45deg); }
  .mais select { position: absolute; inset: 0; width: 100%; opacity: 0; font-size: 1rem; cursor: pointer; }
  .mais select option { color: var(--tinta); background: var(--folha); }
  .mais:has(select:focus-visible) { outline: 2px solid var(--foco); outline-offset: 2px; }

  .escondido { display: none; }
  .previa-aqui { height: min(420px, 54dvh); display: grid; }
  .v-escreve { margin-bottom: 6px; }
  .ver { min-height: 44px; margin: 0 0 10px -4px; padding: 0 4px; display: flex; align-items: center; gap: 9px; border: 0; background: none; color: var(--tinta); font-size: 0.96875rem; font-weight: 660; cursor: pointer; }
  .criado { margin: 0 0 16px; display: flex; align-items: center; justify-content: space-between; gap: 14px; font-size: 0.9375rem; color: var(--grafite); overflow-wrap: anywhere; }
  .criado b { color: var(--certo-texto); font-weight: 690; }
  .avisos { margin: 0 0 18px; padding: 0; list-style: none; display: grid; gap: 4px; font-size: 0.90625rem; line-height: 1.4; color: var(--quase-texto); }
  .aviso { margin-bottom: 14px; }
  .v-op { margin-bottom: 18px; }
  .v-campo > label { display: block; margin-bottom: 7px; font-size: 0.9375rem; font-weight: 640; }
  .a-mais .v-rotulo { margin-bottom: 4px; }
  .partes { --alto-imagem: 46dvh; }
  .trocar { margin: 6px 0 12px; }
  .solta { min-height: 250px; margin-bottom: 18px; padding: 24px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; border: 1.5px dashed var(--campo); border-radius: 18px; text-align: center; cursor: pointer; }
  .solta b { margin-top: 6px; font-size: 1.125rem; font-weight: 720; }
  .solta span { font-size: 0.9375rem; color: var(--grafite); }
  .solta input { height: 100%; }

  @media (min-width: 68.75em) {
    .texto { width: 44px; height: 44px; }
    .abas button { min-height: 38px; padding: 0 18px; }
    .um { display: grid; grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr); overflow: hidden; }
    .escrever { min-height: 0; overflow: auto; padding: 22px 26px 24px; display: flex; flex-direction: column; }
    .escrever > :global(*) { flex: none; }
    .ver-ao-lado { min-height: 0; padding: 22px 26px 12px; display: grid; background: var(--papel); }
    .formas { margin: 0 0 18px; padding: 0; flex-wrap: wrap; overflow: visible; }
    .formas > :is(button, label) { min-height: 40px; }
    /* no computador os campos são neutros: o cartão é o do lado */
    .v-escreve { flex: 1 0 auto; margin-bottom: 18px; border-radius: 0; box-shadow: none; overflow: visible; display: flex; flex-direction: column; }
    .v-escreve > .face { flex: 1 0 auto; display: flex; flex-direction: column; }
    .v-escreve > .face, .v-escreve > .face + .face { padding: 0; background: none; color: var(--tinta); box-shadow: none; border-radius: 0; }
    .v-escreve > .face + .face { margin-top: 18px; }
    .v-escreve > .face::after, .v-escreve > .face + .face::after { content: none; }
    .v-escreve .rotulo { font-size: 0.9375rem; font-weight: 640; }
    .v-escreve :global(.rico) { flex: 1 0 96px; max-height: 38dvh; overflow: auto; padding: 13px 15px; border: 1.5px solid var(--campo); border-radius: 13px; background: var(--superficie); font-size: 1.1875rem; line-height: 1.35; font-weight: 560; font-stretch: 100%; letter-spacing: -0.005em; }
    .v-escreve :global(.rico:focus-visible) { outline: 2px solid var(--foco); outline-offset: 0; border-color: var(--foco); }
    .v-escreve > .face:focus-within, .v-escreve > .face + .face:focus-within { box-shadow: none; }
    .onde { display: grid; grid-template-columns: 1.4fr 1fr; gap: 14px; }
    .onde :global(.v-campo) { margin-bottom: 0; }
    .barra { display: flex; align-items: center; justify-content: space-between; gap: 24px; min-height: 72px; padding: 10px 26px; border-top: 1px solid var(--linha); }
    .barra .criado { flex: 1; min-width: 0; margin: 0; justify-content: flex-start; font-size: 0.96875rem; }
    .barra .criado span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .barra .acima { min-width: 190px; min-height: 50px; display: flex; align-items: center; justify-content: center; gap: 12px; }
    .barra kbd { color: inherit; border-color: color-mix(in srgb, currentColor 40%, transparent); }
    .espera-imagem { display: grid; place-items: center; border: 1.5px dashed var(--linha-forte); border-radius: 16px; color: var(--grafite); }
    .partes { --alto-imagem: 42dvh; }
  }
</style>
