<!--
  Um campo de cartão escrito como ele aparece: negrito, itálico, listas e quebras de linha, e a
  lacuna como um trecho marcado, com o número dela, no lugar de {{c1::…}}. Só para o HTML que ele
  sabe devolver igual (`simples`); o resto continua na caixa de texto, com as marcas à vista, para
  nada se perder. O valor só muda quando a pessoa escreve: abrir e fechar não regrava o cartão.
  Colar entra como texto puro, com as quebras de linha.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
  const MARCAS = ["b", "strong", "i", "em", "u", "sub", "sup", "ul", "ol", "li"];
  /** depois de uma lacuna (ou de um negrito) no fim da linha, um texto vazio onde o cursor cabe: sem
   *  ele, o que se escreve em seguida entraria na marca. Não vai para o valor */
  const ZERO = "\u200b";

  const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\u00a0/g, "&nbsp;");
  function ler(no: Node): string {
    let s = "";
    for (const f of no.childNodes) {
      if (f.nodeType === Node.TEXT_NODE) { s += escapar((f.textContent ?? "").replaceAll(ZERO, "")).replace(/\n/g, "<br>"); continue; }
      if (!(f instanceof HTMLElement)) continue;
      const dentro = ler(f), nome = f.localName;
      if (nome === "br") s += "<br>";
      else if (nome === "ul" || nome === "ol") s += dentro ? `<${nome}>${dentro}</${nome}>` : "";
      else if (nome === "li") s += `<li>${dentro.replace(/<br>$/, "")}</li>`;
      else if (MARCAS.includes(nome)) s += dentro ? `<${nome}>${dentro}</${nome}>` : "";
      else if (f.classList.contains("lacuna")) s += dentro ? `{{c${f.dataset.c}::${dentro}}}` : "";
      else if (nome === "div" || nome === "p") s += (s && !/<(?:br|\/ul|\/ol)>$/.test(s) ? "<br>" : "") + dentro;
      else s += dentro;
    }
    return s;
  }
  /** O valor como se mostra. Só recebe o HTML que passou em `simples`: nenhuma marca com atributo. */
  function montar(e: HTMLElement, html: string) {
    e.innerHTML = html.replace(/\r?\n/g, " ").replace(/\{\{c(\d+)::|\}\}/g, (t, n) => (n ? `<span class="lacuna" data-c="${n}">` : t && "</span>"));
    e.querySelectorAll(".lacuna").forEach(folga);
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
    const permitidas = new RegExp(`</?(?:${MARCAS.join("|")})>|<br\\s*/?>`, "gi");
    if (/[<>]/.test(html.replace(permitidas, "")) || /&(?!(?:nbsp|amp|lt|gt|quot|#39);)/.test(html)) return false;
    // a prova é a ida e a volta: marca aberta, lacuna sem fim ou lista fora do lugar não voltam iguais
    const e = document.createElement("div");
    montar(e, html);
    const igual = (t: string) => t.replace(/\r?\n/g, " ").replace(/<br\s*\/?>/gi, "<br>").replace(/<[^>]+>/g, (m) => m.toLowerCase())
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\u00a0/g, "&nbsp;");
    return ler(e) === igual(html);
  }
  /** texto puro virando valor de campo */
  export const deTexto = (t: string) => escapar(t.trim()).replace(/[ \t]*\r?\n[ \t]*/g, "<br>");
</script>

<script lang="ts">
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
  function antes(e: InputEvent) {
    if (e.inputType === "formatBold") { e.preventDefault(); negrito(); }
    else if (e.inputType === "formatItalic") { e.preventDefault(); italico(); }
    else if (e.inputType.startsWith("format")) e.preventDefault();
    // na lista, Enter abre outro item (e sai dela no item vazio)
    else if (e.inputType === "insertParagraph" && !naLista()) { e.preventDefault(); if (!document.execCommand("insertLineBreak")) document.execCommand("insertText", false, "\n"); }
  }
  function colar(e: ClipboardEvent | DragEvent) {
    e.preventDefault();
    const t = ("clipboardData" in e ? e.clipboardData : (e as DragEvent).dataTransfer)?.getData("text/plain") ?? "";
    if (!t || oncolar?.(t)) return;
    const html = deTexto(t);
    if (html.includes("<br>")) document.execCommand("insertHTML", false, html);
    else document.execCommand("insertText", false, t.replace(/\s*\r?\n\s*/g, " "));
  }
  function tecla(e: KeyboardEvent) {
    if (lacunas && (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "c") { e.preventDefault(); lacuna(e.altKey); }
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
  data-dica={valor ? null : dica || null} oninput={mudou} onbeforeinput={antes} onkeydown={tecla} onpaste={colar} ondrop={colar}></div>

<style>
  .rico[data-dica]::before { content: attr(data-dica); float: left; height: 0; opacity: 0.8; font-weight: 520; pointer-events: none; }
  .rico :global(:is(ul, ol)) { margin: 0; padding-left: 1.2em; white-space: normal; }
  .rico :global(.lacuna) { padding: 0 3px; border-radius: 5px; background: color-mix(in srgb, currentColor 16%, transparent); box-shadow: inset 0 -2.5px 0 currentColor; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
  .rico :global(.lacuna::after) { content: attr(data-c); margin-left: 3px; font-size: 0.6em; font-weight: 750; vertical-align: super; line-height: 0; }
</style>
