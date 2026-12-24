<!--
  Vários cartões de uma vez, por uma entrada só: colar ou abrir. Texto, lista, tabela, foto e PDF levam à mesma prévia: os
  cartões propostos (propor.ts, por regras, sem IA), cada um com o trecho de onde saiu, para editar, marcar, dividir, juntar,
  trocar os lados e só então criar, com um desfazer do lote. No texto, tocar numa palavra a esconde.
  Baralho do Anki e planilha grande seguem para o importador do Anki (Importar.svelte).
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
  import { rascunho } from "../rascunho";
  import type { Item } from "./lote";
  interface Escrito { texto: string; origem: string; itens: Item[] }
  const guardado = rascunho<Escrito>("varios-cartoes");
  export const temRascunho = () => !!guardado.ler()?.texto.trim();
</script>

<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import AvisoRascunho from "../AvisoRascunho.svelte";
  import CampoBaralho, { lembrarBaralho, porExtenso } from "../CampoBaralho.svelte";
  import CampoRico from "../CampoRico.svelte";
  import { avisar, desfazer, type AcaoFeita } from "../desfazer.svelte";
  import Icone from "../Icone.svelte";
  import { temChaveIa } from "../idioma/ia";
  import Importar from "../Importar.svelte";
  import MenuContexto, { type Acao } from "../MenuContexto.svelte";
  import { navegador, nucleo, type OpcoesNovoCartao } from "../nucleo";
  import Fonte from "./Fonte.svelte";
  import { megas } from "./guardados";
  import { proporComIa, LIMITE_IA } from "./ia";
  import * as leitor from "./leitor";
  import { aPartirDe, dividir, emItem, juntar, tocar, trocar, type Trecho } from "./lote";
  import { ehImagem } from "./midia";
  import Paginas from "./Paginas.svelte";
  import { abrirPdf, type Pdf } from "./pdf";
  import { DE_ONDE, propor } from "./propor";
  import { lerTabela, nomeDaColuna, type Tabela } from "./tabela";

  let { opcoes = $bindable(), baralho = $bindable(), etiquetas = $bindable(), quantos = $bindable(0), largo, aberta, comoTexto, onimagem, oncriou, ondesfez, onsair }: {
    opcoes: OpcoesNovoCartao | null; baralho: string; etiquetas: string;
    /** quantos cartões o botão de criar vai criar */
    quantos?: number;
    largo: boolean; aberta: boolean;
    /** o texto veio de um campo de "Um cartão": dá para devolver */
    comoTexto?: () => void;
    /** a foto vira um cartão com partes escondidas */
    onimagem: (f: File) => void;
    oncriou: (n: number) => void; ondesfez: (n: number) => void;
    /** fecha a janela: a pessoa vai para outra tela */
    onsair: () => void;
  } = $props();

  let texto = $state(""), origem = $state(""), itens = $state<Item[]>([]);
  let tabela = $state.raw<Tabela | null>(null);
  let editando = $state(true);
  /** no celular, o que se vê: os cartões ou o texto */
  let lado = $state<"cartoes" | "texto">("cartoes");
  let foco = $state<number | null>(null);
  let erro = $state(""), ocupado = $state(false), voltou = $state(false);
  let andamento = $state<{ oque: string; parte: number } | null>(null);
  let pdf = $state.raw<{ doc: Pdf; nome: string } | null>(null), paginas = $state<number[]>([]);
  let foto = $state.raw<{ f: File; url: string } | null>(null);
  let temLeitor = $state(false);
  /** páginas do PDF que são só imagem, à espera do leitor de foto */
  let semTexto = $state.raw<number[]>([]);
  let importando = $state.raw<File | null>(null);
  let backup = $state(false), nota = $state("");
  let area = $state<HTMLTextAreaElement>(), lista = $state<HTMLElement>();
  export const ocupada = () => ocupado;

  const marcados = $derived(itens.filter((i) => i.marcado && i.frente.replace(/<[^>]+>|\s/g, "") && (i.tipo === "lacuna" ? /\{\{c\d+::/.test(i.frente) : i.verso.replace(/<(?!img)[^>]+>|\s/g, ""))));
  /** um cartão por lacuna de número diferente */
  const contar = (l: Item[]) => l.reduce((s, i) => s + (i.tipo === "lacuna" ? new Set([...i.frente.matchAll(/\{\{c(\d+)::/g)].map((m) => m[1])).size : 1), 0);
  $effect(() => { quantos = ocupado ? 0 : contar(marcados); });

  // ---- o que está aqui volta ao reabrir
  onMount(() => {
    const antes = guardado.ler();
    if (antes?.texto.trim() && !texto) {
      texto = antes.texto; origem = antes.origem; itens = antes.itens; aPartirDe(itens);
      tabela = propor(texto).tabela; editando = false; voltou = true;
    }
    void leitor.temLeitor().then((t) => (temLeitor = t));
    return () => { guardado.soltar(); pdf?.doc.fechar(); if (foto) URL.revokeObjectURL(foto.url); };
  });
  $effect(() => { guardado.guardar(texto.trim() ? { texto, origem, itens: $state.snapshot(itens) } : null); });

  // ---- do texto aos cartões
  function tirar(bruto: string) {
    const r = propor(bruto);
    // o que a pessoa já mudou fica, se o trecho dele ainda está no texto
    const meus = itens.filter((i) => i.regra === "mao" || i.regra === "ia").flatMap((i) => { const t = texto.slice(i.ini, i.fim), k = t ? r.texto.indexOf(t) : -1; return k < 0 ? [] : [{ ...i, ini: k, fim: k + t.length }]; });
    const novos = r.propostas.filter((p) => !meus.some((m) => m.ini === p.ini)).map(emItem);
    texto = r.texto; tabela = r.tabela;
    itens = [...novos, ...meus].sort((a, b) => a.ini - b.ini);
  }
  export function colar(t: string) { receber(t, "Texto colado"); }
  /** esvazia: o texto voltou para o campo de onde veio */
  export function esquecer() { recomecar(); }
  function receber(t: string, de: string) {
    pdf?.doc.fechar(); pdf = null; largarFoto(); semTexto = [];
    itens = []; origem = de; erro = ""; nota = ""; voltou = false; feito = null;
    tirar(t); editando = false;
    lado = itens.length ? "cartoes" : "texto";
    void tick().then(() => { if (aberta) (itens.length ? lista?.querySelector<HTMLElement>("[role=checkbox]") : null)?.focus(); });
  }
  function recomecar() {
    texto = ""; origem = ""; itens = []; tabela = null; editando = true; voltou = false; erro = ""; nota = ""; foco = null; backup = false; semTexto = [];
    pdf?.doc.fechar(); pdf = null; largarFoto(); guardado.apagar();
    // no celular, o teclado só sobe quando a pessoa toca no campo
    void tick().then(() => { if (largo && aberta) area?.focus(); });
  }
  let relogio: ReturnType<typeof setTimeout> | undefined;
  function escreveu() {
    // no computador os cartões acompanham a digitação; no celular, o botão os tira
    clearTimeout(relogio);
    if (largo) relogio = setTimeout(() => { const cru = texto; if (cru.trim()) { const pos = area?.selectionStart; tirar(cru); texto = cru; if (pos !== undefined) void tick().then(() => area?.setSelectionRange(pos, pos)); } else itens = []; }, 350);
  }
  function colouNaArea(e: ClipboardEvent) {
    const fotos = [...(e.clipboardData?.files ?? [])], t = e.clipboardData?.getData("text/plain") ?? "";
    if (fotos.length && !t) { e.preventDefault(); void abrir(fotos[0]); return; }
    if (texto.trim() || t.trim().length < 25) return;
    e.preventDefault(); receber(t, "Texto colado");
  }
  /** quem acabou de escolher "Vários" cola direto, sem clicar no campo antes */
  function colouFora(e: ClipboardEvent) {
    const alvo = e.target as HTMLElement | null;
    if (!aberta || !area || e.defaultPrevented || alvo?.closest("input, textarea, select, [contenteditable]")) return;
    colouNaArea(e);
    if (e.defaultPrevented) return;
    const t = e.clipboardData?.getData("text/plain") ?? "";
    if (!t) return;
    e.preventDefault(); area.focus(); document.execCommand("insertText", false, t);
  }
  const mudarTabela = (m: Partial<Tabela>) => { if (!tabela) return; const r = propor(texto, { ...tabela, ...m, ...(m.cabecalho === false ? { juntas: [] } : {}) }); tabela = r.tabela; itens = r.propostas.map(emItem); };
  const pronto = () => { clearTimeout(relogio); if (!texto.trim()) return; const eraVazia = !origem; tirar(texto); origem ||= "Texto escrito"; editando = false; if (eraVazia) lado = itens.length ? "cartoes" : "texto"; };

  // ---- abrir um arquivo
  const LINHAS_AQUI = 500;
  export async function abrir(f: File) {
    erro = ""; backup = false; nota = "";
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (ehImagem(f)) { largarFoto(); foto = { f, url: URL.createObjectURL(f) }; temLeitor = await leitor.temLeitor(); return; }
    if (ext === "pdf" || f.type === "application/pdf") return abrirOPdf(f);
    if (ext === "apkg") { importando = f; return; }
    if (ext === "colpkg") { backup = true; return; }
    if (!["csv", "tsv", "txt", "md"].includes(ext) && !f.type.startsWith("text/")) { erro = "Este arquivo não abre aqui. Escolha foto, PDF, planilha (CSV), texto ou baralho do Anki."; return; }
    const t = await lerTexto(f);
    // o que traz as instruções do Anki, ou é grande, vai para o importador dele
    if (/^#(?:separator|deck|notetype|tags|columns|html|guid|if matches)/im.test(t.slice(0, 3000)) || t.split("\n").length > LINHAS_AQUI) { importando = new File([f], ext === "md" ? `${f.name}.txt` : f.name, { type: f.type }); return; }
    receber(ext === "csv" ? emTabulacao(t) : t, f.name);
  }
  async function lerTexto(f: File) {
    const b = await f.arrayBuffer();
    try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
  }
  /** a vírgula só separa colunas num .csv: daqui para a frente, é uma tabela com tabulação */
  function emTabulacao(t: string): string {
    const primeira = t.split("\n")[0], sep = [";", ",", "\t", "|"].map((s) => [s, primeira.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0], x = lerTabela(t, sep);
    return x ? x.linhas.map((l) => l.celulas.map((c) => (/[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join("\t")).join("\n") : t;
  }
  async function comEspera(oque: string, fn: (feito: (p: number) => void) => Promise<void>, falha: string) {
    ocupado = true; erro = ""; andamento = { oque, parte: 0 };
    try { await fn((parte) => (andamento = { oque: andamento?.oque ?? oque, parte })); }
    catch (x) { erro = `${falha}: ${x instanceof Error ? x.message : x}.`; }
    finally { ocupado = false; andamento = null; }
  }
  const abrirOPdf = (f: File) => comEspera("Abrindo o PDF", async (feito) => {
    const doc = await abrirPdf(f, feito);
    pdf?.doc.fechar(); pdf = { doc, nome: f.name };
    paginas = doc.paginas <= 10 ? Array.from({ length: doc.paginas }, (_, i) => i + 1) : [];
  }, "O PDF não abriu");
  const lerPdf = () => comEspera("Lendo as páginas", async (feito) => {
    if (!pdf) return;
    const { doc, nome } = pdf, l = [...paginas], r = await doc.ler(l, feito);
    if (r.semTexto.length && !semTexto.length) { semTexto = r.semTexto; if (r.semTexto.length === l.length || r.texto) return; }
    let t = r.texto;
    if (semTexto.length && temLeitor) {
      for (const [k, n] of semTexto.entries()) {
        andamento = { oque: `Lendo a página ${n}, que é uma foto`, parte: k / semTexto.length };
        t += `\n\n${(await leitor.lerImagem(await doc.desenhar(n, 1700), (p) => feito((k + p) / semTexto.length))).texto}`;
      }
    }
    const de = `${nome}, ${l.length === 1 ? `página ${l[0]}` : `${l.length} páginas`}`;
    receber(t.trim(), de);
  }, "As páginas não foram lidas");
  /** as páginas que são foto ficam de fora, e a pessoa sabe quais */
  async function pularFotos() { const fora = semTexto; paginas = paginas.filter((n) => !fora.includes(n)); semTexto = []; if (paginas.length) await lerPdf(); }

  // ---- a foto
  function largarFoto() { if (foto) URL.revokeObjectURL(foto.url); foto = null; }
  const baixarLeitor = async (feito: (p: number) => void) => { if (temLeitor) return; andamento = { oque: "Baixando o leitor", parte: 0 }; await leitor.trazerLeitor(feito); temLeitor = true; };
  const lerFoto = () => comEspera("Preparando o leitor", async (feito) => {
    if (!foto) return;
    const { f } = foto;
    await baixarLeitor(feito);
    andamento = { oque: "Lendo a foto", parte: 0 };
    const r = await leitor.lerImagem(f, feito);
    if (r.texto.replace(/\s/g, "").length < 4) throw new Error("não achei texto nela; tente mais perto e com luz");
    receber(r.texto, f.name || "Foto");
    nota = r.certeza < 75 ? "A foto está difícil de ler: confira as palavras." : "Confira as palavras: a leitura pode errar.";
  }, "A foto não foi lida");
  const lerFotosDoPdf = async () => { await comEspera("Preparando o leitor", baixarLeitor, "O leitor não veio"); if (temLeitor) await lerPdf(); };

  // ---- a lista
  const mudar = (id: number, para: (i: Item) => Item[]) => { itens = itens.flatMap((i) => (i.id === id ? para(i) : [i])); };
  let menu = $state<{ x: number; y: number; id: number } | null>(null);
  const acoes = $derived.by((): Acao[] => {
    const k = itens.findIndex((i) => i.id === menu?.id), i = itens[k];
    if (!i) return [];
    const l: Acao[] = [], partes = dividir(i);
    if (i.tipo === "basico") l.push({ nome: "Trocar frente e verso", icone: "desfazer", fazer: () => mudar(i.id, (x) => [trocar(x)]) });
    if (partes) l.push({ nome: `Dividir em ${partes.length}`, icone: "baralhos", fazer: () => mudar(i.id, () => partes) });
    if (itens[k + 1]) l.push({ nome: "Juntar com o de baixo", icone: "seta", fazer: () => { const b = itens[k + 1]; itens = itens.flatMap((x) => (x === i ? [juntar(i, b)] : x === b ? [] : [x])); } });
    if (!largo) l.push({ nome: "Ver no texto", icone: "ler", fazer: () => { lado = "texto"; foco = null; void tick().then(() => (foco = i.id)); } });
    l.push({ nome: "Tirar da lista", icone: "lixo", perigo: true, fazer: () => mudar(i.id, () => []) });
    return l;
  });
  function abrirMenu(e: MouseEvent & { currentTarget: HTMLElement }, id: number) { const r = e.currentTarget.getBoundingClientRect(); menu = { x: r.right - 226, y: r.bottom + 4, id }; }
  const todosMarcados = $derived(itens.length > 0 && itens.every((i) => i.marcado));
  function noTexto(t: Trecho) {
    const r = tocar(texto, $state.snapshot(itens) as Item[], t);
    itens = r.lista; foco = r.id;
    if (r.id !== null) void tick().then(() => lista?.querySelector(`[data-item="${r.id}"]`)?.scrollIntoView({ block: "nearest" }));
  }
  const trecho = (i: Item) => { const t = texto.slice(i.ini, i.fim).replace(/\s+/g, " ").trim(); return t.length > 90 ? `${t.slice(0, 88)}…` : t; };

  // ---- a IA, para quem pôs a chave
  const comIa = temChaveIa();
  let avisoIa = $state(false);
  const pedirIa = () => { avisoIa = false; return comEspera("A IA está lendo o texto", async () => {
    const novas = (await proporComIa(texto)).map(emItem).filter((n) => !itens.some((i) => i.frente === n.frente));
    if (!novas.length) throw new Error("ela não trouxe nenhum cartão novo do texto");
    itens = [...itens, ...novas].sort((a, b) => a.ini - b.ini);
    nota = `A IA propôs ${novas.length}. Confira antes de criar.`;
  }, "A IA não respondeu"); };

  // ---- criar
  let feito = $state.raw<{ n: number; texto: string; acao: AcaoFeita | null; antes: { texto: string; origem: string; itens: Item[]; tabela: Tabela | null } } | null>(null);
  export async function criar() {
    if (editando && texto.trim()) pronto();
    if (ocupado || !marcados.length || !opcoes) return;
    if (!baralho.trim()) { erro = "Escolha uma matéria ou escreva o nome de uma nova."; return; }
    ocupado = true; erro = "";
    const antes = { texto, origem, itens: $state.snapshot(itens) as Item[], tabela }, iam = marcados.map((i) => i.id);
    let cartoes = 0, passos = 0, repetidas = 0;
    try {
      const nome = baralho.trim(), geral = etiquetas.split(/\s+/).filter(Boolean);
      let onde: number | string = opcoes.baralhos.find((b) => b.nome === nome)?.id ?? nome;
      for (const [t, estoque] of [["basico", 0], ["lacuna", 4]] as const) {
        const l = marcados.filter((i) => i.tipo === t);
        if (!l.length) continue;
        const tipo = opcoes.tipos.find((x) => x.estoque === estoque), vazios = (tipo?.campos ?? ["", ""]).slice(2).map(() => "");
        const r = await nucleo.notasCriar(onde, tipo ? tipo.id : { estoque }, l.map((i) => ({ campos: [i.frente.trim(), i.verso.trim(), ...vazios], etiquetas: [...new Set([...i.etiquetas, ...geral])] })), { pularRepetidas: true });
        cartoes += r.cartoes; repetidas += r.repetidas.length;
        if (r.criadas) { passos++; onde = r.deck_id; }
      }
      lembrarBaralho(nome);
      opcoes = await navegador.opcoesNovoCartao();
      const dito = `${cartoes === 1 ? "1 cartão criado" : `${cartoes} cartões criados`} em ${porExtenso(nome)}.${repetidas ? ` ${repetidas === 1 ? "1 já existia" : `${repetidas} já existiam`}.` : ""}`;
      const acao = cartoes ? avisar(dito, true, passos) : null;
      if (cartoes) oncriou(cartoes);
      const sobra = itens.filter((i) => !iam.includes(i.id));
      feito = { n: cartoes, texto: dito, acao, antes };
      if (sobra.length) itens = sobra; else { const f = feito; recomecar(); feito = f; }
    } catch (x) {
      erro = `Os cartões não foram criados: ${x instanceof Error ? x.message : x}`;
      if (passos) { avisar(`${cartoes} cartões criados.`, true, passos); oncriou(cartoes); }
    } finally { ocupado = false; }
  }
  async function voltarAtras() {
    if (!feito || !(await desfazer(feito.acao ?? undefined))) return;
    ondesfez(feito.n);
    ({ texto, origem, itens, tabela } = feito.antes);
    editando = false; feito = null; lado = "cartoes";
  }

  function soltar(e: DragEvent) { const f = e.dataTransfer?.files?.[0]; if (!f) return; e.preventDefault(); void abrir(f); }
  function escolher(e: Event & { currentTarget: HTMLInputElement }) { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (f) void abrir(f); }
  const ENTRADAS = [
    { nome: "Foto", diz: "Lê o texto ou esconde partes", icone: "imagem", aceita: "image/*" },
    { nome: "PDF", diz: "Escolha as páginas", icone: "ler", aceita: ".pdf,application/pdf" },
    { nome: "Planilha ou texto", diz: "CSV, TSV ou TXT", icone: "relatorios", aceita: ".csv,.tsv,.txt,.md,text/plain,text/csv" },
    { nome: "Baralho do Anki", diz: "Arquivo .apkg", icone: "baralhos", aceita: ".apkg,.colpkg" },
  ] as const;
  function irAosBackups() { onsair(); dispatchEvent(new CustomEvent("ritfer:ajustes", { detail: { secao: "dados" }, cancelable: true })); }
  const vazia = $derived(!pdf && !foto && !itens.length && (editando || !texto.trim()));
  const mostrarTexto = $derived(largo || vazia || lado === "texto");
  // a tela muda de forma: o foco da lista não fica num cartão que saiu
  $effect(() => { const l = itens; untrack(() => { if (foco !== null && !l.some((i) => i.id === foco)) foco = null; }); });
</script>

<svelte:window onpaste={colouFora} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="varios" class:vazia ondragover={(e) => e.preventDefault()} ondrop={soltar}>
  {#if andamento}
    <div class="espera" role="status"><i class="v-vira" aria-hidden="true"></i><p>{andamento.oque}{andamento.parte ? `, ${Math.round(andamento.parte * 100)}%` : "…"}</p></div>
  {:else if foto}
    <div class="meio foto">
      <img src={foto.url} alt="A foto escolhida" />
      <div class="escolha">
        <h3>O que fazer com a foto?</h3>
        {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
        <ul class="v-linhas">
          <li><button type="button" onclick={lerFoto}><Icone nome="ler" tamanho={22} /><span>Ler o texto<em>{temLeitor ? "Neste aparelho, sem internet" : `Baixa ${megas(leitor.TAMANHO)}, uma vez só`}</em></span></button></li>
          <li><button type="button" onclick={() => { const f = foto!.f; largarFoto(); onimagem(f); }}><Icone nome="imagem" tamanho={22} /><span>Esconder partes<em>Cada parte vira um cartão</em></span></button></li>
        </ul>
        <p class="v-apoio">A foto não sai do aparelho.</p>
        <button type="button" class="v-quieto" onclick={() => { erro = ""; largarFoto(); }}>Escolher outra coisa</button>
      </div>
    </div>
  {:else if pdf}
    <div class="meio paginas">
      <div class="topo"><h3>{pdf.nome}</h3><button type="button" class="v-elo" onclick={recomecar}>Trocar</button></div>
      {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
      {#if semTexto.length}
        <div class="fotos-do-pdf" role="status"><p><b>{semTexto.length === 1 ? `A página ${semTexto[0]} é uma foto.` : `${semTexto.length} páginas são fotos.`}</b> {temLeitor ? "Dá para ler neste aparelho." : `O leitor baixa ${megas(leitor.TAMANHO)}, uma vez só.`}</p>
          <button type="button" class="v-grande" onclick={lerFotosDoPdf}>Ler {semTexto.length === 1 ? "a foto" : "as fotos"}</button>
          {#if semTexto.length < paginas.length}<button type="button" class="v-quieto" onclick={pularFotos}>Deixar de fora</button>{/if}</div>
      {:else}<button type="button" class="v-grande usar" disabled={!paginas.length} onclick={lerPdf}>{paginas.length ? `Usar ${paginas.length === 1 ? "1 página" : `${paginas.length} páginas`}` : "Escolha as páginas"}</button>{/if}
      <Paginas pdf={pdf.doc} bind:escolhidas={() => paginas, (l) => { paginas = l; semTexto = []; }} />
    </div>
  {:else}
    {#if !largo && !vazia}
      <div class="v-seg lados" role="radiogroup" aria-label="Ver">
        <button type="button" role="radio" aria-checked={lado === "cartoes"} onclick={() => (lado = "cartoes")}>Cartões{itens.length ? ` (${itens.length})` : ""}</button>
        <button type="button" role="radio" aria-checked={lado === "texto"} onclick={() => (lado = "texto")}>Texto</button>
      </div>
    {/if}
    {#if mostrarTexto}
      <section class="origem" aria-label="De onde saem os cartões">
        {#if !vazia}
          <div class="topo"><h3 title={origem}>{origem || "Seu texto"}</h3>
            {#if comoTexto}<button type="button" class="v-elo" onclick={comoTexto}>É um cartão só</button>{/if}
            <button type="button" class="v-elo" onclick={() => { if (editando) pronto(); else { editando = true; void tick().then(() => area?.focus()); } }}>{editando ? "Pronto" : "Editar"}</button>
            <button type="button" class="v-elo" onclick={recomecar}>Limpar</button></div>
        {/if}
        {#if editando}
          <textarea bind:this={area} bind:value={texto} oninput={escreveu} onpaste={colouNaArea} aria-label="Cole ou escreva um texto, uma lista ou uma tabela" spellcheck="true"
            placeholder={"Cole aqui um texto, uma lista ou uma tabela.\n\ntermo: definição\npergunta? resposta"}></textarea>
          {#if !largo && texto.trim()}<button type="button" class="v-grande" onclick={pronto}>Tirar os cartões</button>{/if}
        {:else}
          <p class="dica-toque">{nota || tabela && `${itens.length} linhas, ${tabela.colunas} colunas.` || `${largo ? "Clique" : "Toque"} numa palavra para escondê-la.`}</p>
          {#if tabela}
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <div class="tabela" tabindex="0" role="region" aria-label="A tabela"><table>
              <thead><tr>{#each { length: tabela.colunas } as _, k}<th scope="col" class:usada={k === tabela.frente || k === tabela.verso}>{nomeDaColuna(tabela, k)}</th>{/each}</tr></thead>
              <tbody>{#each tabela.linhas.slice(tabela.cabecalho ? 1 : 0) as l (l.ini)}<tr class:atual={itens.find((i) => i.id === foco)?.ini === l.ini}>{#each { length: tabela.colunas } as _, k}<td class:usada={k === tabela.frente || k === tabela.verso}>{l.celulas[k] ?? ""}</td>{/each}</tr>{/each}</tbody>
            </table></div>
          {:else}<Fonte {texto} {itens} {foco} ontocar={noTexto} />{/if}
        {/if}
      </section>
    {/if}
    {#if vazia}
      <section class="abrir" aria-label="Abrir um arquivo">
        {#if feito}<p class="criado feito" role="status"><span>{feito.texto}</span><button type="button" class="v-elo" onclick={voltarAtras}>Desfazer</button></p>{/if}
        {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
        {#if backup}<div class="v-erro" role="alert">Este arquivo é a coleção inteira, e substitui a sua. Ele entra por Ajustes. <button type="button" class="v-elo" onclick={irAosBackups}>Abrir Ajustes</button></div>{/if}
        <h3>Ou abra um arquivo</h3>
        <ul class="v-linhas">
          {#each ENTRADAS as x (x.nome)}<li><label class="v-linha v-arquivo"><Icone nome={x.icone} tamanho={22} /><span>{x.nome}<em>{x.diz}</em></span><input type="file" accept={x.aceita} onchange={escolher} /></label></li>{/each}
        </ul>
        {#if largo}<p class="v-apoio">Ou solte o arquivo nesta janela.</p>{/if}
      </section>
    {:else if largo || lado === "cartoes"}
      <section class="propostos" aria-label="Cartões propostos">
        <div class="alto">
          {#if feito && !largo}<p class="criado feito" role="status"><span>{feito.texto}</span><button type="button" class="v-elo" onclick={voltarAtras}>Desfazer</button></p>{/if}
          {#if voltou}<AvisoRascunho ondescartar={recomecar} texto="Estes cartões ainda não foram criados." />{/if}
          {#if erro}<p class="v-erro" role="alert">{erro}</p>{/if}
          <div class="onde"><CampoBaralho bind:valor={baralho} nomes={opcoes?.baralhos.map((b) => b.nome) ?? []} />
            <div class="v-campo"><label for="etiquetas-varios">Etiquetas</label><input id="etiquetas-varios" bind:value={etiquetas} placeholder="Em todos" autocomplete="off" spellcheck="false" autocapitalize="off" /></div></div>
          {#if tabela}
            <div class="colunas">
              <label>Frente<select value={tabela.frente} onchange={(e) => mudarTabela({ frente: Number(e.currentTarget.value) })}>{#each { length: tabela.colunas } as _, k}<option value={k}>{nomeDaColuna(tabela, k)}</option>{/each}</select></label>
              <button type="button" class="troca" onclick={() => mudarTabela({ frente: tabela!.verso, verso: tabela!.frente })} aria-label="Trocar as colunas" title="Trocar as colunas"><svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true"><path d="M3 7h13l-3.5-3.5M17 13H4l3.5 3.5" /></svg></button>
              <label>Verso<select value={tabela.verso} onchange={(e) => mudarTabela({ verso: Number(e.currentTarget.value) })}>{#each { length: tabela.colunas } as _, k}<option value={k}>{nomeDaColuna(tabela, k)}</option>{/each}</select></label>
              <button type="button" class="titulos" role="checkbox" aria-checked={tabela.cabecalho} onclick={() => mudarTabela({ cabecalho: !tabela!.cabecalho })}>{@render marca()}A primeira linha é título</button>
            </div>
          {/if}
          {#if itens.length}
            <div class="conta">
              <button type="button" class="todos" role="checkbox" aria-checked={todosMarcados} onclick={() => { const m = !todosMarcados; itens = itens.map((i) => ({ ...i, marcado: m })); }}>{@render marca()}<span>{itens.filter((i) => i.marcado).length} de {itens.length}{contar(marcados) > marcados.length ? `, ${contar(marcados)} cartões` : ""}</span></button>
              {#if !tabela && itens.some((i) => i.tipo === "basico")}<button type="button" class="v-elo" onclick={() => (itens = itens.map(trocar))}>Trocar os lados</button>{/if}
              {#if comIa}<button type="button" class="v-elo" aria-expanded={avisoIa} onclick={() => (avisoIa = !avisoIa)}>Pedir à IA</button>{/if}
            </div>
            {#if avisoIa}{@render antesDaIa()}{/if}
          {/if}
        </div>
        {#if itens.length}
          <ul class="lista" bind:this={lista}>
            {#each itens as i, k (i.id)}
              <li data-item={i.id} class:fora={!i.marcado} class:atual={foco === i.id} onfocusin={() => (foco = i.id)}>
                <button type="button" class="marcar" role="checkbox" aria-checked={i.marcado} aria-label="Criar o cartão {k + 1}" onclick={() => (itens[k].marcado = !i.marcado)}>{@render marca()}</button>
                <div class="lados-do-cartao">
                  <CampoRico bind:valor={itens[k].frente} rotulo={i.tipo === "lacuna" ? "Frase" : "Frente"} lacunas={i.tipo === "lacuna"} dica={i.tipo === "lacuna" ? "Frase" : "Frente"} />
                  {#if i.tipo === "basico" || i.verso}<div class="v"><CampoRico bind:valor={itens[k].verso} rotulo="Verso" dica="Resposta" /></div>{/if}
                  <p class="de">{#if i.regra === "ia"}<b class="selo">IA</b>{/if}<span>{i.regra === "ia" ? "Do trecho" : i.regra === "tabela" ? `Linha ${texto.slice(0, i.ini).split("\n").length}` : DE_ONDE[i.regra]}{(i.tipo === "basico" || i.regra === "ia") && !tabela && trecho(i) ? `: “${trecho(i)}”` : ""}</span></p>
                </div>
                <button type="button" class="pontos" aria-label="Mais para o cartão {k + 1}" aria-haspopup="menu" onclick={(e) => abrirMenu(e, i.id)}><Icone nome="pontos" tamanho={20} /></button>
              </li>
            {/each}
          </ul>
        {:else}
          <div class="nada"><p><b>Nenhuma frase virou cartão sozinha.</b></p><p>{largo ? "Clique numa palavra do texto para escondê-la." : "Abra o texto e toque numa palavra para escondê-la."}</p>
            {#if !largo}<button type="button" class="v-contorno" onclick={() => (lado = "texto")}>Ver o texto</button>{/if}
            {#if comIa}{@render antesDaIa()}{/if}</div>
        {/if}
      </section>
    {/if}
  {/if}
</div>
{#if largo && !foto && !pdf && !andamento}
  <div class="barra">
    <p class="criado" role="status">{#if feito && !vazia}<span><b>{feito.texto}</b></span> <button type="button" class="v-elo" onclick={voltarAtras}>Desfazer</button>{:else if !vazia && itens.length}<span>Nada é criado antes do seu sim.</span>{/if}</p>
    <button type="button" class="acima" disabled={!quantos} onclick={criar}>{ocupado ? "Criando…" : quantos ? `Criar ${quantos} ${quantos === 1 ? "cartão" : "cartões"}` : "Criar"}<kbd>Ctrl Enter</kbd></button>
  </div>
{/if}
{#snippet antesDaIa()}<div class="antes-da-ia"><p>{texto.length > LIMITE_IA ? "O começo do texto" : "O texto"} vai para a Groq, com a sua chave.</p><button type="button" class="v-contorno" onclick={pedirIa}>Enviar o texto</button></div>{/snippet}
{#snippet marca()}<i class="v-marca"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 6.3 2.7 2.7L10 3.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg></i>{/snippet}
{#if menu}<MenuContexto x={menu.x} y={menu.y} itens={acoes} rotulo="O que fazer com o cartão" onfechar={() => (menu = null)} />{/if}
{#if importando}<Importar arquivoInicial={importando} onmudou={() => { importando = null; oncriou(1); }} onfim={() => (importando = null)} />{/if}

<style>
  .varios { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: auto; overscroll-behavior: contain; }
  h3 { margin: 0; font-size: 1rem; font-weight: 700; line-height: 1.3; }
  .topo { flex: none; min-height: 44px; display: flex; align-items: center; gap: 16px; padding: 0 22px; }
  .topo h3 { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .topo .v-elo { font-size: 0.9375rem; }
  .lados { flex: none; margin: 4px 22px 10px; }
  .espera { flex: 1; display: grid; place-content: center; justify-items: center; gap: 16px; padding: 40px 22px; font-size: 1.0625rem; font-weight: 640; text-align: center; }
  .espera p { margin: 0; }
  .espera .v-vira { width: 26px; height: 37px; border-radius: 6px; }

  .origem { flex: none; display: flex; flex-direction: column; min-height: 0; }
  .varios:not(.vazia) .origem { flex: 1; }
  textarea { width: auto; min-height: 176px; margin: 6px 22px 12px; padding: 15px 17px; border: 1.5px solid var(--campo); border-radius: 16px; background: var(--superficie); color: var(--tinta); font: 500 1.0625rem/1.55 var(--fonte); resize: none; }
  .varios:not(.vazia) textarea { flex: 1; }
  textarea::placeholder { color: var(--grafite); opacity: 1; }
  textarea:focus-visible { outline: 2px solid var(--foco); outline-offset: 0; border-color: var(--foco); border-radius: 16px; }
  .origem > .v-grande { width: auto; margin: 0 22px 18px; }
  .dica-toque { flex: none; margin: 0 26px 8px; font-size: 0.90625rem; color: var(--grafite); }
  .tabela { flex: 1; min-height: 0; overflow: auto; padding: 0 26px 26px; }
  table { width: 100%; border-collapse: collapse; font-size: 0.96875rem; line-height: 1.4; color: var(--grafite); }
  th, td { padding: 9px 14px 9px 0; border-bottom: 1px solid var(--linha); text-align: left; vertical-align: top; }
  th { font-weight: 640; }
  .usada { color: var(--tinta); }
  th.usada { font-weight: 730; }
  tr.atual td { background: var(--ritmo-suave); }
  .abrir { padding: 4px 22px 22px; }
  .abrir h3 { margin: 8px 0 4px; }
  .abrir .v-linha > span, .escolha li span { flex: 1; min-width: 0; font-weight: 620; }
  .abrir .v-linhas { margin-bottom: 0; }
  .abrir li:last-child .v-linha { border-bottom: 0; }
  .feito { margin: 0 0 14px; display: flex; align-items: center; justify-content: space-between; gap: 14px; color: var(--certo-texto); font-weight: 660; }

  .propostos { display: flex; flex-direction: column; min-height: 0; }
  .alto { flex: none; padding: 4px 22px 0; }
  .onde { display: grid; grid-template-columns: 1.35fr 1fr; gap: 0 12px; }
  .v-campo > label { display: block; margin-bottom: 7px; font-size: 0.9375rem; font-weight: 640; }
  .colunas { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 6px 8px; margin: 0 0 12px; }
  .colunas label { flex: 1; min-width: 110px; font-size: 0.90625rem; font-weight: 640; }
  .colunas select { display: block; width: 100%; min-height: 46px; margin-top: 5px; padding: 0 10px; border: 1.5px solid var(--campo); border-radius: 11px; background: var(--superficie); color: var(--tinta); font: 560 1rem/1 var(--fonte); }
  .troca { width: 44px; height: 46px; display: grid; place-items: center; border: 0; background: none; color: var(--grafite); cursor: pointer; }
  .troca svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .titulos { min-height: 44px; display: flex; align-items: center; gap: 12px; padding: 0; border: 0; background: none; color: var(--tinta); font-size: 0.9375rem; font-weight: 600; cursor: pointer; }
  .conta { display: flex; align-items: center; gap: 18px; min-height: 48px; border-bottom: 1px solid var(--linha); font-size: 0.9375rem; }
  .todos { flex: 1; min-height: 44px; padding: 0; display: flex; align-items: center; gap: 14px; border: 0; background: none; color: var(--tinta); font-size: 0.9375rem; font-weight: 660; cursor: pointer; }
  .lista { list-style: none; margin: 0; padding: 0 22px calc(20px + env(safe-area-inset-bottom)); }
  li[data-item] { position: relative; display: grid; grid-template-columns: 32px minmax(0, 1fr) 40px; padding: 12px 0; border-bottom: 1px solid var(--linha); content-visibility: auto; contain-intrinsic-size: auto 104px; }
  .marcar { width: 44px; height: 44px; margin: -6px 0 0 -8px; padding: 0 0 0 8px; display: grid; place-items: center start; border: 0; background: none; cursor: pointer; }
  .pontos { width: 44px; height: 44px; margin: -8px -4px 0 0; display: grid; place-items: center; border: 0; background: none; color: var(--grafite); cursor: pointer; }
  .pontos:hover { color: var(--tinta); }
  .lados-do-cartao { min-width: 0; }
  .lados-do-cartao :global(.rico) { min-height: 28px; padding: 2px 6px; margin: 0 -6px; border-radius: 8px; font-size: 1.0625rem; line-height: 1.4; font-weight: 640; }
  .v :global(.rico) { font-weight: 500; }
  .lados-do-cartao :global(.rico:focus-visible) { outline: 2px solid var(--foco); outline-offset: 0; }
  @media (hover: hover) { .lados-do-cartao :global(.rico:hover:not(:focus)) { background: var(--ritmo-suave); } }
  .fora .lados-do-cartao { opacity: 0.55; }
  .de { margin: 4px 0 0; display: flex; align-items: baseline; gap: 7px; font-size: 0.875rem; line-height: 1.4; color: var(--grafite); }
  .de span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .selo { flex: none; padding: 0 6px; border-radius: 5px; box-shadow: inset 0 0 0 1.5px var(--campo); font-weight: 700; color: var(--tinta); }
  .antes-da-ia { padding: 12px 0 14px; border-bottom: 1px solid var(--linha); display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; font-size: 0.9375rem; }
  .antes-da-ia p { flex: 1; min-width: 200px; margin: 0; }
  .antes-da-ia .v-contorno { width: auto; margin: 0; }
  .nada .antes-da-ia { border: 0; justify-content: center; }
  .nada { padding: 34px 22px; text-align: center; color: var(--grafite); }
  .nada p { margin: 0 0 6px; } .nada b { color: var(--tinta); font-size: 1.0625rem; }
  .nada .v-contorno { max-width: 260px; margin: 14px auto 6px; }

  .meio { padding: 8px 22px 24px; }
  .foto { display: grid; gap: 20px; align-content: start; }
  .foto img { display: block; max-width: 100%; max-height: 38dvh; margin: 0 auto; border-radius: 14px; }
  .escolha .v-linhas { margin: 6px 0 12px; }
  .paginas .topo { padding: 0; margin-bottom: 8px; }
  .usar, .fotos-do-pdf { margin-bottom: 18px; }
  .fotos-do-pdf p { margin: 0 0 12px; }
  .barra .acima { min-height: 50px; padding: 0 18px; border: 0; border-radius: 13px; background: var(--marca); color: var(--marca-tinta); font-size: 1rem; font-weight: 720; white-space: nowrap; cursor: pointer; }
  .barra .acima:disabled { background: var(--superficie-2); color: var(--nevoa); cursor: default; }

  @media (min-width: 68.75em) {
    .varios { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr); overflow: hidden; }
    .varios:has(> :is(.meio, .espera)) { display: block; overflow: auto; }
    .espera { height: 100%; }
    .origem { padding-top: 14px; background: var(--papel); }
    .topo { padding: 0 26px; }
    .varios:is(.vazia, :not(.vazia)) textarea { flex: 1; margin: 8px 26px 22px; font-size: 1.125rem; }
    .abrir { padding: 24px 32px; overflow: auto; }
    .abrir h3 { font-size: 1.1875rem; }
    .propostos { overflow: auto; }
    .alto { padding: 20px 26px 0; }
    .onde { gap: 0 14px; }
    .conta { position: sticky; }
    .lista { padding: 0 26px 24px; }
    li[data-item] { grid-template-columns: 36px minmax(0, 1fr) 40px; }
    li.atual::before { content: ""; position: absolute; inset: 4px -12px; z-index: -1; border-radius: 12px; background: var(--ritmo-suave); }
    li[data-item] { isolation: isolate; content-visibility: visible; }
    .foto { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 40px; padding: 30px 34px; align-items: start; }
    .foto img { max-height: 62dvh; }
    .paginas { padding: 18px 34px 30px; }
    .usar { width: auto; min-width: 260px; }
    .barra { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 24px; min-height: 72px; padding: 10px 26px; border-top: 1px solid var(--linha); }
    .barra .acima { min-width: 190px; display: flex; align-items: center; justify-content: center; gap: 12px; }
    .barra kbd { color: inherit; border-color: color-mix(in srgb, currentColor 40%, transparent); }
    .criado { flex: 1; min-width: 0; margin: 0; display: flex; align-items: center; gap: 14px; font-size: 0.9375rem; color: var(--grafite); }
    .criado b { color: var(--certo-texto); }
  }
</style>
