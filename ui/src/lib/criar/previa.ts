// Ritfer: o cartão que ainda não existe, como ele vai ficar. O núcleo só desenha nota já gravada (`tipo_previa`), então
// aqui os modelos do tipo são preenchidos com o que está escrito, pelas regras do Anki: campos, condições, lacunas,
// digitar, dica e a frente repetida no verso. Módulo puro, com teste (previa.teste.mjs).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export interface Modelo { nome: string; frente: string; verso: string }
export interface TipoPrevia { campos: string[]; modelos: Modelo[]; css: string; cloze: boolean }
export interface CartaoPrevia {
  /** o número da lacuna (1…), ou a posição do modelo (0…) */
  ord: number;
  nome: string; frente: string; verso: string;
  /** a pessoa digita a resposta neste cartão */
  digitar: boolean;
}

const CSS = ".card {\n    font-family: arial;\n    font-size: 20px;\n    line-height: 1.5;\n    text-align: center;\n    color: black;\n    background-color: white;\n}\n";
const CSS_LACUNA = `${CSS}.cloze {\n    font-weight: bold;\n    color: blue;\n}\n.nightMode .cloze {\n    color: lightblue;\n}\n`;
/** Os tipos padrão do Anki que a coleção ainda não tem: nascem no primeiro cartão, com estes modelos. */
export function tipoPadrao(estoque: number, campos: string[]): TipoPrevia {
  const [a, b, c] = campos;
  const ida = { nome: "Cartão 1", frente: `{{${a}}}`, verso: `{{FrontSide}}\n\n<hr id=answer>\n\n{{${b}}}` };
  const volta = { nome: "Cartão 2", frente: `{{${b}}}`, verso: `{{FrontSide}}\n\n<hr id=answer>\n\n{{${a}}}` };
  if (estoque === 4) return { campos, cloze: true, css: CSS_LACUNA, modelos: [{ nome: "Lacunas", frente: `{{cloze:${a}}}`, verso: `{{cloze:${a}}}<br>\n{{${b}}}` }] };
  const modelos = estoque === 1 ? [ida, volta]
    : estoque === 2 ? [ida, { ...volta, frente: `{{#${c}}}{{${b}}}{{/${c}}}` }]
      : estoque === 3 ? [{ ...ida, frente: `{{${a}}}\n\n{{type:${b}}}`, verso: `{{${a}}}\n\n<hr id=answer>\n\n{{type:${b}}}` }] : [ida];
  return { campos, cloze: false, css: CSS, modelos };
}

/** vazio como o Anki entende: só espaço, quebra de linha ou caixa sem nada */
const vazio = (html: string) => !html.replace(/<\/?(?:br|div)\s*\/?>|&nbsp;|\s/gi, "");
const semMarcas = (html: string) => html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").trim();

/** Troca cada lacuna, também a que está dentro de outra. */
export function lacunas(html: string, trocar: (n: number, dentro: string, dica: string) => string): string {
  let saida = "", i = 0;
  while (i < html.length) {
    const m = /^\{\{c(\d+)::/.exec(html.slice(i, i + 12));
    if (!m) { saida += html[i++]; continue; }
    let j = i + m[0].length, fundo = 1;
    const ini = j;
    for (; j < html.length; j++) {
      if (/^\{\{c\d+::/.test(html.slice(j, j + 12))) { fundo++; j++; continue; }
      if (html.startsWith("}}", j)) { if (--fundo === 0) break; j++; }
    }
    if (fundo) { saida += html.slice(i); break; }
    const corpo = html.slice(ini, j);
    // a dica é o que vem depois do último "::" fora de outra lacuna
    let corte = -1, f = 0;
    for (let k = 0; k < corpo.length - 1; k++) {
      if (/^\{\{c\d+::/.test(corpo.slice(k, k + 12))) { f++; k += /^\{\{c\d+::/.exec(corpo.slice(k, k + 12))![0].length - 1; } else if (corpo.startsWith("}}", k)) { f--; k++; } else if (!f && corpo.startsWith("::", k)) { corte = k; break; }
    }
    saida += trocar(Number(m[1]), corte < 0 ? corpo : corpo.slice(0, corte), corte < 0 ? "" : corpo.slice(corte + 2));
    i = j + 2;
  }
  return saida;
}
export function numerosDeLacuna(html: string): number[] {
  const l = new Set<number>();
  const andar = (t: string): string => lacunas(t, (n, dentro) => { l.add(n); andar(dentro); return ""; });
  andar(html);
  return [...l].sort((a, b) => a - b);
}
const FORMAS = /^image-occlusion:(\w+)((?::[\s\S]*)?)$/;
/** a parte de uma imagem, com os atributos que lib/cartao.ts desenha */
function parte(corpo: string, classe: string, n: number): string {
  const m = FORMAS.exec(corpo)!;
  const attrs = m[2].split(/(?<!\\):/).filter(Boolean).map((p) => { const i = p.indexOf("="); return ` data-${i < 0 ? p : p.slice(0, i) === "oi" ? "occludeinactive" : p.slice(0, i)}="${i < 0 ? "" : p.slice(i + 1)}"`; }).join("");
  return `<div class="${classe}" data-ordinal="${n}" data-shape="${m[1]}"${attrs}></div>`;
}
function comLacuna(html: string, ativa: number, lado: "frente" | "verso"): string {
  return lacunas(html, (n, dentro, dica) => {
    if (FORMAS.test(dentro)) return parte(dentro, n !== ativa ? "cloze-inactive" : lado === "frente" ? "cloze" : "cloze-highlight", n);
    const texto = comLacuna(dentro, ativa, lado);
    if (n !== ativa) return `<span class="cloze-inactive" data-ordinal="${n}">${texto}</span>`;
    return `<span class="cloze" data-ordinal="${n}">${lado === "frente" ? `[${dica || "..."}]` : texto}</span>`;
  });
}

interface Lugar { campos: Record<string, string>; ord: number; lado: "frente" | "verso"; cloze: boolean; frente: string }
function preencher(modelo: string, l: Lugar): { html: string; usou: boolean; digitar: boolean } {
  let usou = false, digitar = false;
  const tem = (nome: string) => (/^c\d+$/.test(nome) ? l.cloze && Number(nome.slice(1)) === l.ord : !vazio(l.campos[nome] ?? ""));
  // as condições, de dentro para fora
  let t = modelo, antes = "";
  while (t !== antes) {
    antes = t;
    t = t.replace(/\{\{([#^])([^{}]+)\}\}((?:(?!\{\{[#^])[\s\S])*?)\{\{\/\2\}\}/g, (_x, s: string, nome: string, dentro: string) => (tem(nome.trim()) === (s === "#") ? dentro : ""));
  }
  const html = t.replace(/\{\{([^{}]+)\}\}/g, (_x, tudo: string) => {
    const partes = tudo.trim().split(":"), nome = partes.pop()!.trim(), filtros = partes.map((f) => f.trim());
    if (nome === "FrontSide") return l.frente;
    if (!(nome in l.campos)) return "";
    let v = l.campos[nome];
    if (!vazio(v)) usou = true;
    if (filtros.includes("type")) {
      digitar = true;
      if (l.lado === "frente") return "";
      const certo = filtros.includes("cloze") ? certas(v, l.ord) : v;
      return vazio(certo) ? "" : `<code id="typeans">${semMarcas(certo)}</code>`;
    }
    for (const f of filtros.reverse()) {
      if (f === "cloze") v = comLacuna(v, l.ord, l.lado);
      else if (f === "text") v = semMarcas(v);
      // a marca que o núcleo devolve, com o que o cartão manda ler em voz alta (voz.ts)
      else if (f.startsWith("tts ")) v = vazio(v) ? "" : `[anki:tts lang=${f.slice(4).trim()}]${v}[/anki:tts]`;
      else if (f === "hint") v = vazio(v) ? "" : `<details><summary>${nome}</summary>${v}</details>`;
    }
    return v;
  });
  return { html, usou, digitar };
}
function certas(html: string, ord: number): string {
  const l: string[] = [];
  lacunas(html, (n, dentro) => { if (n === ord) l.push(semMarcas(dentro)); return ""; });
  return l.join(", ");
}

/** Os cartões que esta nota vai criar. Sem nada escrito ainda, o primeiro vem mesmo assim, para a tela ter o que mostrar. */
export function cartoesDaNota(tipo: TipoPrevia, valores: string[]): CartaoPrevia[] {
  const campos = Object.fromEntries(tipo.campos.map((n, i) => [n, valores[i] ?? ""]));
  const um = (m: Modelo, ord: number): CartaoPrevia & { usou: boolean } => {
    const f = preencher(m.frente, { campos, ord, lado: "frente", cloze: tipo.cloze, frente: "" });
    const v = preencher(m.verso, { campos, ord, lado: "verso", cloze: tipo.cloze, frente: f.html });
    return { ord, nome: m.nome, frente: f.html, verso: v.html, digitar: f.digitar, usou: f.usou };
  };
  const limpo = ({ usou: _u, ...c }: CartaoPrevia & { usou: boolean }): CartaoPrevia => c;
  if (!tipo.modelos.length) return [];
  if (tipo.cloze) {
    const nums = numerosDeLacuna(valores.join(" "));
    return (nums.length ? nums : [1]).map((n) => limpo(um(tipo.modelos[0], n)));
  }
  const l = tipo.modelos.map((m, i) => um(m, i)), cheios = l.filter((c) => c.usou);
  return (cheios.length ? cheios : l.slice(0, 1)).map(limpo);
}
