<!--
  Um campo de nota escrito como ele aparece no cartão: o negrito é negrito, e a quebra é quebra.
  Só para o HTML simples (texto, <b>, <strong> e <br>); o resto continua na caixa de texto, com as
  marcas à vista, para nada se perder. O valor só muda quando a pessoa escreve: abrir e fechar não
  regrava a nota. Colar entra como texto puro.
  Copyright (C) 2026 Alyssom Fernandes
  Licença: GNU AGPL-3.0-or-later
-->
<script lang="ts" module>
  /** o que este campo sabe mostrar e devolver sem perda */
  export function simples(html: string): boolean {
    const semMarcas = html.replace(/<(\/?(?:b|strong)|br\s*\/?)>/gi, "");
    if (/[<>]/.test(semMarcas) || /&(?!(?:nbsp|amp|lt|gt|quot|#39);)/.test(semMarcas)) return false;
    // cada <b> fecha antes de abrir outro
    let aberta = "";
    for (const [, fecha, nome] of html.matchAll(/<(\/?)(b|strong)>/gi)) {
      if (!fecha === !!aberta || (fecha && nome.toLowerCase() !== aberta)) return false;
      aberta = fecha ? "" : nome.toLowerCase();
    }
    return !aberta;
  }
</script>

<script lang="ts">
  import { untrack } from "svelte";

  let { valor = $bindable(), rotulo, focar = false }: { valor: string; rotulo: string; focar?: boolean } = $props();
  let el = $state<HTMLDivElement>();

  /** o começo é o valor da nota; depois, quem manda é o que está escrito */
  $effect(() => {
    const e = el;
    if (!e) return;
    untrack(() => {
      e.innerHTML = valor.replace(/\r?\n/g, " ");
      if (!focar) return;
      e.focus();
      getSelection()?.selectAllChildren(e);
      getSelection()?.collapseToEnd();
    });
  });

  const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\u00a0/g, "&nbsp;");
  function ler(no: Node): string {
    let s = "";
    for (const f of no.childNodes) {
      if (f.nodeType === Node.TEXT_NODE) { s += escapar(f.textContent ?? "").replace(/\n/g, "<br>"); continue; }
      if (!(f instanceof HTMLElement)) continue;
      const dentro = ler(f), nome = f.localName;
      if (nome === "br") s += "<br>";
      else if (nome === "b" || nome === "strong") s += dentro ? `<${nome}>${dentro}</${nome}>` : "";
      else if (nome === "div" || nome === "p") s += (s && !s.endsWith("<br>") ? "<br>" : "") + dentro;
      else s += dentro;
    }
    return s;
  }
  // o navegador deixa um <br> no fim para o cursor caber na linha vazia
  function mudou() { if (el) valor = ler(el).replace(/(?:<br>)+$/, ""); }

  function antes(e: InputEvent) {
    if (e.inputType === "formatBold") { e.preventDefault(); negrito(); }
    else if (e.inputType.startsWith("format")) e.preventDefault();
    else if (e.inputType === "insertParagraph") { e.preventDefault(); if (!document.execCommand("insertLineBreak")) document.execCommand("insertText", false, "\n"); }
  }
  function colar(e: ClipboardEvent | DragEvent) {
    e.preventDefault();
    const t = ("clipboardData" in e ? e.clipboardData : (e as DragEvent).dataTransfer)?.getData("text/plain") ?? "";
    if (t) document.execCommand("insertText", false, t.replace(/\s*\r?\n\s*/g, " "));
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

  /** Põe ou tira o negrito do trecho escolhido; sem trecho, da palavra em que está o cursor. */
  export function negrito() {
    const s = getSelection();
    if (!el || !s?.rangeCount || !el.contains(s.anchorNode)) return;
    const soCursor = s.isCollapsed;
    const r = soCursor ? palavraDoCursor(s.anchorNode!, s.anchorOffset) : s.getRangeAt(0);
    if (!r) return;
    // o espaço que veio junto no fim da seleção não entra
    const sobra = /\s+$/.exec(r.toString())?.[0].length ?? 0;
    if (sobra && r.endContainer.nodeType === Node.TEXT_NODE && r.endOffset >= sobra) r.setEnd(r.endContainer, r.endOffset - sobra);
    if (r.collapsed) return;
    // já é negrito quando todo o texto escolhido está dentro de um: aí sai, inteiro
    const textos = textosDe().filter((n) => {
      if (!r.intersectsNode(n)) return false;
      return (n === r.endContainer ? r.endOffset : n.length) > (n === r.startContainer ? r.startOffset : 0);
    });
    const marcas = textos.map((n) => n.parentElement?.closest("b, strong"));
    if (textos.length && marcas.every((m) => m && el!.contains(m))) {
      for (const m of new Set(marcas)) m!.replaceWith(...m!.childNodes);
      r.setStartBefore(textos[0]); r.setEndAfter(textos.at(-1)!);
    } else {
      const trecho = r.extractContents();
      trecho.querySelectorAll("b, strong").forEach((x) => x.replaceWith(...x.childNodes));
      const b = document.createElement("b");
      b.append(trecho);
      r.insertNode(b);
      r.selectNodeContents(b);
    }
    el.querySelectorAll("b:empty, strong:empty").forEach((x) => x.remove());
    el.normalize();
    // com o cursor solto, ele volta para o fim da palavra: escrever não apaga nada
    if (soCursor) r.collapse(false);
    s.removeAllRanges(); s.addRange(r);
    mudou();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="rico" bind:this={el} contenteditable="true" role="textbox" tabindex="0" aria-multiline="true" aria-label={rotulo} spellcheck="true"
  oninput={mudou} onbeforeinput={antes} onpaste={colar} ondrop={colar}></div>
