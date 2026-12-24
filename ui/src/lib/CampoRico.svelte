<!--
  Um campo de cartão escrito como ele aparece: negrito, itálico, listas e quebras de linha, e a
  lacuna como um trecho marcado, com o número dela, no lugar de {{c1::…}}. A imagem, o som e a fórmula
  aparecem no lugar (tocar na fórmula a reabre), e o código fica em letra de máquina, com o recuo. Só para o HTML que ele
  sabe devolver igual (`simples`); o resto continua na caixa de texto, com as marcas à vista, para
  nada se perder. O valor só muda quando a pessoa escreve: abrir e fechar não regrava o cartão.
  Colar entra como texto puro, com as quebras de linha.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
  import { comFormulas, formulaEmTexto } from "./formulas";
  import { ehImagem, guardarImagem, urlDaMidia } from "./criar/midia";
  const MARCAS = ["b", "strong", "i", "em", "u", "sub", "sup", "ul", "ol", "li"];
  /** depois de uma lacuna (ou de um negrito) no fim da linha, um texto vazio onde o cursor cabe: sem
   *  ele, o que se escreve em seguida entraria na marca. Não vai para o valor */
  const ZERO = "\u200b";

  /** o que não é texto: abre e fecha código, imagem, som, fórmula; e a lacuna */
  const PECAS = /(<pre(?: style="[^"<>]*")?><code>)|(<\/code><\/pre>)|(<img src="[^"<>]*"(?: ?\/)?>)|(\[sound:[^\]<>]+\])|(\\\((?:(?!\\\)|<)[\s\S])*\\\)|\\\[(?:(?!\\\]|<)[\s\S])*\\\])|\{\{c(\d+)::|\}\}|\r?\n/g;
  const CODIGO = '<pre style="text-align:left"><code>';

  const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\u00a0/g, "&nbsp;");
  /** dentro do código, a quebra de linha é quebra de linha */
  function lerCodigo(no: Node): string {
    let s = "";
    for (const f of no.childNodes) {
      if (f.nodeType === Node.TEXT_NODE) s += escapar((f.textContent ?? "").replaceAll(ZERO, ""));
      else if (f instanceof HTMLElement) s += f.localName === "br" ? "\n" : f.classList.contains("lacuna") ? `{{c${f.dataset.c}::${lerCodigo(f)}}}` : lerCodigo(f);
    }
    return s;
  }
  function ler(no: Node): string {
    let s = "";
    for (const f of no.childNodes) {
      if (f.nodeType === Node.TEXT_NODE) { s += escapar((f.textContent ?? "").replaceAll(ZERO, "")).replace(/\n/g, "<br>"); continue; }
      if (!(f instanceof HTMLElement)) continue;
      if (f.dataset.cru !== undefined) { s += f.dataset.cru; continue; }
      if (f.localName === "pre") { const c = lerCodigo(f).replace(/\n$/, ""); if (c.trim()) s += `${f.dataset.abre ?? CODIGO}${c}</code></pre>`; continue; }
      const dentro = ler(f), nome = f.localName;
      if (nome === "br") s += "<br>";
      else if (nome === "ul" || nome === "ol") s += dentro ? `<${nome}>${dentro}</${nome}>` : "";
      else if (nome === "li") s += `<li>${dentro.replace(/<br>$/, "")}</li>`;
      else if (MARCAS.includes(nome)) s += dentro ? `<${nome}>${dentro}</${nome}>` : "";
      else if (f.classList.contains("lacuna")) s += dentro ? `{{c${f.dataset.c}::${dentro}}}` : "";
      else if (nome === "div" || nome === "p") s += (s && !/<(?:br|\/ul|\/ol|\/pre)>$/.test(s) ? "<br>" : "") + dentro;
      else s += dentro;
    }
    return s;
  }
  const atributo = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  /** O valor como se mostra. Só recebe o HTML que passou em `simples`: atributo, só o da imagem e o do código. */
  function montar(e: HTMLElement, html: string) {
    let codigo = false;
    e.innerHTML = html.replace(PECAS, (t, abre, fecha, img, som, formula, n) => {
      // a primeira quebra depois de <pre> o navegador come: vai uma a mais
      if (abre) { codigo = true; return `<pre class="codigo" data-abre="${atributo(abre)}">\n`; }
      if (fecha) { codigo = false; return "</pre>"; }
      if (n) return `<span class="lacuna" data-c="${n}">`;
      if (t === "}}") return "</span>";
      if (/^\r?\n$/.test(t)) return codigo ? "\n" : " ";
      if (codigo) return t;
      return `<span class="embutido ${img ? "imagem" : som ? "som" : "formula"}" contenteditable="false" data-cru="${atributo(t)}"></span>`;
    });
    e.querySelectorAll<HTMLElement>(".embutido").forEach(vestir);
    e.querySelectorAll(".lacuna, .embutido, pre").forEach(folga);
  }
  /** a peça como se vê: a imagem, o som que se ouve, a fórmula desenhada */
  function vestir(p: HTMLElement) {
    const cru = p.dataset.cru!;
    if (p.classList.contains("imagem")) {
      const i = new Image();
      i.alt = "Imagem"; i.draggable = false;
      i.src = urlDaMidia(/src="([^"]*)"/.exec(cru)![1]);
      p.replaceChildren(i);
    } else if (p.classList.contains("som")) {
      const b = document.createElement("button");
      b.type = "button"; b.tabIndex = -1; b.setAttribute("aria-label", "Ouvir o som"); b.textContent = "Som";
      p.replaceChildren(b);
    } else {
      p.textContent = formulaEmTexto(cru.slice(2, -2));
      p.title = "Tocar para mudar a fórmula";
      void comFormulas(cru).then((h) => { if (p.dataset.cru === cru) p.innerHTML = h; });
    }
  }
  /** o lugar do cursor depois da lacuna, se ela é a última coisa da linha */
  function folga(l: Element): Text | null {
    const d = l.nextSibling;
    if (d instanceof Text && d.data) return d;
    const t = document.createTextNode(ZERO);
    l.after(t);
    return t;
  }
  /** o que este campo sabe mostrar e devolver sem perda */
  export function simples(html: string): boolean {
    const permitidas = new RegExp(`</?(?:${MARCAS.join("|")})>|<br\\s*/?>|<img src="[^"<>]*"(?: ?/)?>|<pre(?: style="[^"<>]*")?><code>|</code></pre>`, "gi");
    if (/[<>]/.test(html.replace(permitidas, "")) || /&(?!(?:nbsp|amp|lt|gt|quot|#39);)/.test(html)) return false;
    // a prova é a ida e a volta: marca aberta, lacuna sem fim ou lista fora do lugar não voltam iguais
    const e = document.createElement("div");
    montar(e, html);
    const igual = (t: string) => t.replace(/\r?\n/g, " ").replace(/<br\s*\/?>/gi, "<br>").replace(/<[^>]+>/g, (m) => m.toLowerCase())
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\u00a0/g, "&nbsp;");
    return igual(ler(e)) === igual(html);
  }
  /** código em letra de máquina, com o recuo */
  export const deCodigo = (t: string) => `${CODIGO}${escapar(t.replace(/\r\n?/g, "\n").replace(/^\n+|\s+$/g, ""))}</code></pre>`;
  /** texto puro virando valor de campo */
  export const deTexto = (t: string) => escapar(t.trim()).replace(/[ \t]*\r?\n[ \t]*/g, "<br>");
</script>

<script lang="ts">
  import Audio from "./criar/Audio.svelte";
  import Formula from "./criar/Formula.svelte";
  let { valor = $bindable(), rotulo, focar = false, id, dica = "", lacunas = false, oncolar, onaviso }: {
    valor: string; rotulo: string; focar?: boolean; id?: string;
    /** o que aparece com o campo vazio */
    dica?: string;
    /** Ctrl+Shift+C marca lacuna */
    lacunas?: boolean;
    /** o texto colado, antes de entrar: verdadeiro = já foi tratado */
    oncolar?: (texto: string) => boolean;
    onaviso?: (texto: string) => void;
  } = $props();
  let el = $state<HTMLDivElement>();

  /** Mostra o valor ao abrir e quando ele muda por fora; o que se escreve aqui não se remonta. */
  let escrito: string | null = null;
  $effect(() => {
    const e = el, v = valor;
    if (!e || v === escrito) return;
    const primeira = escrito === null;
    escrito = v;
    montar(e, v);
    if (primeira && focar) aoFim();
  });
  function aoFim() {
    if (!el) return;
    el.focus();
    getSelection()?.selectAllChildren(el);
    getSelection()?.collapseToEnd();
  }
  export const focarFim = aoFim;

  // o navegador deixa um <br> no fim para o cursor caber na linha vazia
  function mudou() { if (el) valor = escrito = ler(el).replace(/(?:<br>)+$/, ""); }

  const naLista = () => !!(getSelection()?.anchorNode && (getSelection()!.anchorNode instanceof Element ? getSelection()!.anchorNode as Element : getSelection()!.anchorNode!.parentElement)?.closest("li"));
  const noCodigo = () => { const n = getSelection()?.anchorNode; return (n instanceof Element ? n : n?.parentElement)?.closest<HTMLElement>("pre") ?? null; };
  function antes(e: InputEvent) {
    const pre = e.inputType === "insertParagraph" || e.inputType === "insertLineBreak" ? noCodigo() : null;
    if (pre) {
      // a linha nova começa no recuo da de cima
      e.preventDefault();
      const r = document.createRange(); r.selectNodeContents(pre); r.setEnd(getSelection()!.anchorNode!, getSelection()!.anchorOffset);
      const recuo = /(?:^|\n)([ \t]*)[^\n]*$/.exec(lerCodigo(r.cloneContents()).replace(/&nbsp;/g, " "))?.[1] ?? "";
      const noFim = !pre.textContent?.slice(r.toString().length).replaceAll(ZERO, "");
      document.execCommand("insertHTML", false, `\n${recuo}${noFim && !recuo ? ZERO : ""}`);
      return;
    }
    if (e.inputType === "formatBold") { e.preventDefault(); negrito(); }
    else if (e.inputType === "formatItalic") { e.preventDefault(); italico(); }
    else if (e.inputType.startsWith("format")) e.preventDefault();
    // na lista, Enter abre outro item (e sai dela no item vazio)
    else if (e.inputType === "insertParagraph" && !naLista()) { e.preventDefault(); if (!document.execCommand("insertLineBreak")) document.execCommand("insertText", false, "\n"); }
  }
  function colar(e: ClipboardEvent | DragEvent) {
    e.preventDefault();
    const d = "clipboardData" in e ? e.clipboardData : (e as DragEvent).dataTransfer;
    const t = d?.getData("text/plain") ?? "", fotos = [...(d?.files ?? [])].filter(ehImagem);
    // o recorte de tela não traz texto; o que o Word copia traz os dois, e vale o texto
    if (fotos.length && !t) { marcarLugar(); void porImagens(fotos); return; }
    if (t && noCodigo()) { document.execCommand("insertHTML", false, escapar(t.replace(/\r\n?/g, "\n"))); return; }
    if (!t || oncolar?.(t)) return;
    const html = deTexto(t);
    if (html.includes("<br>")) document.execCommand("insertHTML", false, html);
    else document.execCommand("insertText", false, t.replace(/\s*\r?\n\s*/g, " "));
  }
  function tecla(e: KeyboardEvent) {
    if (lacunas && (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "c") { e.preventDefault(); lacuna(e.altKey); }
  }

  // ---- imagem, som, fórmula e código: entram onde o cursor estava
  let lugar: Range | null = null;
  let pedindo = $state<"som" | "formula" | null>(null);
  let mudando = $state.raw<HTMLElement | null>(null);
  let arquivo = $state<HTMLInputElement>();
  /** Guarda o lugar do cursor: a janela que abre leva o foco. */
  export function marcarLugar() {
    const s = getSelection();
    lugar = el && s?.rangeCount && el.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null;
  }
  function inserir(html: string) {
    if (!el) return;
    if (lugar && el.contains(lugar.startContainer)) { el.focus(); const s = getSelection()!; s.removeAllRanges(); s.addRange(lugar); } else aoFim();
    const caixa = document.createElement("div"), r = getSelection()!.getRangeAt(0);
    montar(caixa, html);
    const fim = caixa.lastChild!;
    r.deleteContents();
    const f = document.createDocumentFragment(); f.append(...caixa.childNodes); r.insertNode(f);
    r.setStart(fim, fim instanceof Text && fim.data.startsWith(ZERO) ? 1 : 0); r.collapse(true);
    getSelection()!.removeAllRanges(); getSelection()!.addRange(r);
    lugar = null;
    mudou();
  }
  async function porImagens(l: File[]) {
    for (const f of l) {
      try { inserir(await guardarImagem(f)); marcarLugar(); }
      catch (x) { onaviso?.(`A imagem não entrou: ${x instanceof Error ? x.message : x}`); }
    }
  }
  export function imagem() { marcarLugar(); arquivo?.click(); }
  export function som() { marcarLugar(); pedindo = "som"; }
  /** A fórmula encostada no cursor se muda; sem ela, nasce outra. */
  export function formula(peca: HTMLElement | null = null) {
    marcarLugar();
    const r = lugar, antes = r && (r.startContainer instanceof Text && !r.startContainer.data.slice(0, r.startOffset).replaceAll(ZERO, "") ? r.startContainer.previousSibling : r.startContainer.childNodes[r.startOffset - 1]);
    mudando = peca ?? (antes instanceof HTMLElement && antes.classList.contains("formula") ? antes : null);
    pedindo = "formula";
  }
  function formulaPronta(cru: string) {
    pedindo = null;
    if (mudando?.isConnected) { mudando.dataset.cru = cru; vestir(mudando); mudou(); el?.focus(); } else inserir(cru);
    mudando = null;
  }
  /** O trecho escolhido vira código; dentro de um, volta a ser texto. */
  export function codigo() {
    if (!el) return;
    if (!el.contains(getSelection()?.anchorNode ?? null)) aoFim();
    const pre = noCodigo();
    if (pre) {
      const t = document.createElement("div"); montar(t, lerCodigo(pre).replace(/\n$/, "").replace(/\n/g, "<br>"));
      pre.replaceWith(...t.childNodes); mudou(); return;
    }
    const texto = getSelection()!.toString();
    marcarLugar();
    inserir(texto ? deCodigo(texto) : `${CODIGO}${ZERO}</code></pre>`);
    if (texto) return;
    // vazio: o cursor fica dentro dele
    const novo = [...el.querySelectorAll("pre")].find((x) => !(x.textContent ?? "").replaceAll(ZERO, ""));
    if (novo) { getSelection()!.selectAllChildren(novo); getSelection()!.collapseToEnd(); }
  }
  let tocando: HTMLAudioElement | null = null;
  function tocarPeca(e: MouseEvent) {
    const p = (e.target as Element).closest<HTMLElement>(".embutido");
    if (p?.classList.contains("formula")) formula(p);
    else if (p?.classList.contains("som")) { tocando?.pause(); tocando = new window.Audio(urlDaMidia(/^\[sound:(.+)\]$/.exec(p.dataset.cru!)![1])); void tocando.play().catch(() => {}); }
  }

  /** todos os textos do campo, na ordem */
  function textosDe(): Text[] {
    const w = document.createTreeWalker(el!, NodeFilter.SHOW_TEXT), l: Text[] = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) l.push(n as Text);
    return l;
  }
  /** A palavra em que está o cursor. No começo ou no fim dela também vale, mesmo quando o navegador
   *  devolve o cursor no texto vizinho (antes ou depois de um negrito) ou no próprio campo. */
  function palavraDoCursor(no: Node, onde: number): Range | null {
    const l = textosDe();
    let i = no instanceof Text ? l.indexOf(no) : -1, o = onde;
    if (i < 0) {
      const r = document.createRange();
      r.setStart(no, onde);
      i = l.filter((t) => r.comparePoint(t, 0) < 0).length - 1;
      if (i < 0) { i = 0; o = 0; } else o = l[i].length;
    }
    // o texto vazio depois de uma marca (ZERO) não separa o cursor da palavra dela
    if (o && !l[i].data.slice(0, o).replaceAll(ZERO, "")) o = 0;
    const letra = /[\p{L}\p{M}\p{N}'’-]/u;
    const em = (t: Text | undefined, p: number) => {
      if (!t) return null;
      let a = p, b = p;
      while (a > 0 && letra.test(t.data[a - 1])) a--;
      while (b < t.length && letra.test(t.data[b])) b++;
      if (a === b) return null;
      const r = document.createRange();
      r.setStart(t, a); r.setEnd(t, b);
      return r;
    };
    return em(l[i], o) ?? (o === 0 ? em(l[i - 1], l[i - 1]?.length ?? 0) : null) ?? (o === l[i]?.length ? em(l[i + 1], 0) : null);
  }

  /** Envolve o trecho escolhido (sem trecho, a palavra do cursor) em `nova`; se ele todo já está
   *  dentro de `marca`, ela sai, inteira. Falso = não havia o que marcar. */
  function marcar(marca: string, nova: () => HTMLElement): boolean {
    const s = getSelection();
    if (!el || !s?.rangeCount || !el.contains(s.anchorNode)) return false;
    const soCursor = s.isCollapsed;
    const r = soCursor ? palavraDoCursor(s.anchorNode!, s.anchorOffset) : s.getRangeAt(0);
    if (!r) return false;
    // o espaço que veio junto nas pontas da seleção não entra
    const texto = r.toString(), sobra = /\s+$/.exec(texto)?.[0].length ?? 0, frente = /^\s+/.exec(texto)?.[0].length ?? 0;
    if (sobra && r.endContainer.nodeType === Node.TEXT_NODE && r.endOffset >= sobra) r.setEnd(r.endContainer, r.endOffset - sobra);
    if (frente && r.startContainer instanceof Text && r.startOffset + frente <= r.startContainer.length) r.setStart(r.startContainer, r.startOffset + frente);
    if (r.collapsed) return false;
    const textos = textosDe().filter((n) => {
      if (!r.intersectsNode(n) || n.data === ZERO) return false;
      return (n === r.endContainer ? r.endOffset : n.length) > (n === r.startContainer ? r.startOffset : 0);
    });
    if (!textos.length) return false;
    const marcas = textos.map((n) => n.parentElement?.closest(marca));
    let feita: HTMLElement | null = null;
    if (marcas.every((m) => m && el!.contains(m))) {
      for (const m of new Set(marcas)) m!.replaceWith(...m!.childNodes);
      r.setStartBefore(textos[0]); r.setEndAfter(textos.at(-1)!);
    } else {
      // de um item da lista para outro, cada pedaço ganha a sua marca: a lista não se quebra
      const itens = new Set(textos.map((n) => n.parentElement?.closest("li") ?? null));
      const partes = itens.size < 2 ? [r] : textos.map((n) => {
        const p = document.createRange();
        p.setStart(n, n === r.startContainer ? r.startOffset : 0); p.setEnd(n, n === r.endContainer ? r.endOffset : n.length);
        return p;
      });
      const feitas = partes.map((p) => {
        const trecho = p.extractContents(), b = nova();
        trecho.querySelectorAll(marca).forEach((x) => x.replaceWith(...x.childNodes));
        b.append(trecho);
        p.insertNode(b);
        return b;
      });
      feita = feitas.at(-1)!;
      r.setStart(feitas[0], 0); r.setEnd(feita, feita.childNodes.length);
    }
    el.querySelectorAll(":is(b, strong, i, em, .lacuna):empty").forEach((x) => x.remove());
    el.normalize();
    if (feita && (soCursor || feita.classList.contains("lacuna"))) {
      // o cursor vai para depois da marca: a frase continua fora dela
      const d = folga(feita)!;
      r.setStart(d, d.data.startsWith(ZERO) ? 1 : 0); r.collapse(true);
    } else if (soCursor) r.collapse(false); // o cursor volta para o fim da palavra: escrever não apaga nada
    s.removeAllRanges(); s.addRange(r);
    mudou();
    return true;
  }
  export function negrito() { marcar("b, strong", () => document.createElement("b")); }
  export function italico() { marcar("i, em", () => document.createElement("i")); }
  export function lista() {
    if (!el) return;
    if (!el.contains(getSelection()?.anchorNode ?? null)) aoFim();
    document.execCommand("insertUnorderedList");
    mudou();
  }
  /** Marca o trecho (ou a palavra do cursor) como lacuna, com o próximo número; `junto`: com o
   *  número da última, para as duas sumirem no mesmo cartão. Numa lacuna, desmarca. */
  export function lacuna(junto = false) {
    const maior = Math.max(0, ...[...valor.matchAll(/\{\{c(\d+)::/g)].map((m) => Number(m[1])));
    const n = junto ? Math.max(1, maior) : maior + 1;
    const ok = marcar(".lacuna", () => { const s = document.createElement("span"); s.className = "lacuna"; s.dataset.c = String(n); return s; });
    if (!ok) onaviso?.("Marque a palavra que vai sumir e toque em Lacuna.");
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="rico" {id} bind:this={el} contenteditable="true" role="textbox" tabindex="0" aria-multiline="true" aria-label={rotulo} spellcheck="true"
  data-dica={valor ? null : dica || null} oninput={mudou} onbeforeinput={antes} onkeydown={tecla} onpaste={colar} ondrop={colar} onclick={tocarPeca}></div>
<input bind:this={arquivo} type="file" accept="image/*" multiple hidden onchange={(e) => { const l = [...(e.currentTarget.files ?? [])]; e.currentTarget.value = ""; void porImagens(l); }} />
{#if pedindo === "formula"}<Formula cru={mudando?.dataset.cru ?? ""} onpronto={formulaPronta} onfechar={() => { pedindo = null; }} />{/if}
{#if pedindo === "som"}<Audio onpronto={(h) => { pedindo = null; inserir(h); }} onfechar={() => { pedindo = null; }} />{/if}

<style>
  .rico[data-dica]::before { content: attr(data-dica); float: left; height: 0; opacity: 0.8; font-weight: 520; pointer-events: none; }
  .rico :global(:is(ul, ol)) { margin: 0; padding-left: 1.2em; white-space: normal; }
  .rico :global(.codigo) { margin: 6px 0; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, currentColor 11%, transparent); font: 500 0.9375rem/1.5 ui-monospace, Consolas, monospace; letter-spacing: 0; white-space: pre-wrap; tab-size: 4; }
  .rico :global(.imagem img) { display: inline-block; max-width: 100%; max-height: 170px; margin: 4px 0; border-radius: 10px; vertical-align: bottom; }
  .rico :global(.formula) { display: inline-block; max-width: 100%; overflow-x: auto; vertical-align: middle; padding: 1px 5px; border-radius: 6px; background: color-mix(in srgb, currentColor 10%, transparent); cursor: pointer; }
  /* sem max-width: dentro de duas caixas que se ajustam ao conteúdo, a porcentagem zera a largura do desenho */
  .rico :global(.formula svg) { display: block; }
  .rico :global(.ritfer-formula.bloco) { display: block; padding: 6px 0; }
  .rico :global(.som button) { min-height: 34px; padding: 0 12px 0 30px; border: 1.5px solid color-mix(in srgb, currentColor 45%, transparent); border-radius: 9px; background: none; position: relative; color: inherit; font: 640 0.875rem/1 var(--fonte); letter-spacing: 0; cursor: pointer; vertical-align: middle; }
  .rico :global(.som button::before) { content: ""; position: absolute; left: 12px; top: 50%; margin-top: -6px; border: 6px solid transparent; border-left: 10px solid currentColor; border-right: 0; }
  .rico :global(.lacuna) { padding: 0 3px; border-radius: 5px; background: color-mix(in srgb, currentColor 16%, transparent); box-shadow: inset 0 -2.5px 0 currentColor; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .rico :global(.lacuna::after) { content: attr(data-c); margin-left: 3px; font-size: 0.6em; font-weight: 750; vertical-align: super; line-height: 0; }
</style>
