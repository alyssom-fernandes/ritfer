// Ritfer: as partes cobertas de um cartão de imagem, no formato que o Anki grava no primeiro campo:
//   {{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.1:oi=1}}<br>
// Ler, mudar e escrever de volta sem perder o que não se conhece (ângulo, cor, texto).
// Sem importações: roda também no teste de ui/tools/testar-conta.ts.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

export type Forma = "rect" | "ellipse" | "polygon";
export interface Parte {
  forma: Forma | "text";
  /** o número do cartão (c1, c2…); partes com o mesmo número são um cartão só. 0 = só tapa, sem cartão */
  n: number;
  left: number; top: number; width: number; height: number;
  pontos?: [number, number][];
  /** o nome da parte, que aparece na resposta (a propriedade `text`, que o Anki guarda e não desenha nestas formas) */
  nome?: string;
  /** o que veio do Anki e não se mexe aqui, na ordem em que veio */
  resto?: [string, string][];
}

export const ehImagemComPartes = (campo: string) => /\{\{c\d+::image-occlusion:/.test(campo);

/** Lê o campo; devolve null se houver algo que não dá para escrever de volta igual. */
export function lerPartes(campo: string): Parte[] | null {
  const partes: Parte[] = [];
  const sobra = campo.replace(/\{\{c(\d+)::image-occlusion:(\w+)((?::[^{}]*?)?)\}\}/g, (_t, n: string, forma: string, props: string) => {
    const v = new Map<string, string>();
    // o valor pode ter ":" escapado (\:)
    for (const p of props.split(/(?<!\\):/).filter(Boolean)) { const i = p.indexOf("="); v.set(i < 0 ? p : p.slice(0, i), i < 0 ? "" : p.slice(i + 1)); }
    const num = (k: string) => { const x = parseFloat(v.get(k) ?? "0"); v.delete(k); return Number.isFinite(x) ? x : 0; };
    const p: Parte = { forma: forma as Parte["forma"], n: Number(n), left: num("left"), top: num("top"), width: 0, height: 0 };
    if (forma === "rect") { p.width = num("width"); p.height = num("height"); }
    else if (forma === "ellipse") { p.width = num("rx") * 2; p.height = num("ry") * 2; }
    else if (forma === "polygon") {
      p.pontos = (v.get("points") ?? "").trim().split(/\s+/).map((q) => q.split(",").map(Number) as [number, number]);
      v.delete("points");
      Object.assign(p, caixaDosPontos(p.pontos));
    } else if (forma !== "text") return "?";
    if (forma !== "text" && v.has("text")) { p.nome = v.get("text")!.replace(/\\([\\:])/g, "$1"); v.delete("text"); }
    p.resto = [...v];
    partes.push(p);
    return "";
  }).replace(/<br\s*\/?>|<\/?div>|&nbsp;|\s/gi, "");
  return sobra ? null : partes;
}

export function caixaDosPontos(pts: [number, number][]) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const left = Math.min(...xs), top = Math.min(...ys);
  return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}

/** o nome como o editor do Anki grava um texto: barra e dois-pontos escapados, sem o que quebraria o campo */
const gravado = (nome: string) => nome.replace(/[{}<>\n]+/g, " ").trim().replace(/[\\:]/g, "\\$&");
const f = (x: number) => String(Math.round(Math.min(1, Math.max(0, x)) * 10_000) / 10_000);
export function escreverPartes(partes: Parte[]): string {
  return partes.map((p) => {
    const base = `left=${f(p.left)}:top=${f(p.top)}`;
    const medidas = p.forma === "rect" ? `:width=${f(p.width)}:height=${f(p.height)}`
      : p.forma === "ellipse" ? `:rx=${f(p.width / 2)}:ry=${f(p.height / 2)}`
        : p.forma === "polygon" ? `:points=${p.pontos!.map(([x, y]) => `${f(x)},${f(y)}`).join(" ")}` : "";
    const resto = (p.resto ?? [["oi", "1"]]).map(([k, v]) => `:${k}=${v}`).join("");
    const nome = p.nome && gravado(p.nome) ? `:text=${gravado(p.nome)}` : "";
    return `{{c${p.n}::image-occlusion:${p.forma}:${base}${medidas}${resto}${nome}}}`;
  }).join("<br>");
}

/** Move sem sair da imagem. */
export function mover(p: Parte, dx: number, dy: number): Parte {
  const x = Math.min(1 - p.width, Math.max(0, p.left + dx)) - p.left, y = Math.min(1 - p.height, Math.max(0, p.top + dy)) - p.top;
  return { ...p, left: p.left + x, top: p.top + y, pontos: p.pontos?.map(([a, b]) => [a + x, b + y]) };
}
export const MENOR = 0.012;
/** Leva um canto (0 = alto à esquerda, 1 = alto à direita, 2 = baixo à direita, 3 = baixo à esquerda)
 *  para um ponto; o canto oposto fica parado, e os pontos do polígono acompanham. */
export function redimensionar(p: Parte, canto: 0 | 1 | 2 | 3, x: number, y: number): Parte {
  const direita = canto === 1 || canto === 2, baixo = canto >= 2;
  const fx = direita ? p.left : p.left + p.width, fy = baixo ? p.top : p.top + p.height;
  const w = Math.max(MENOR, direita ? Math.min(1, x) - fx : fx - Math.max(0, x));
  const h = Math.max(MENOR, baixo ? Math.min(1, y) - fy : fy - Math.max(0, y));
  const left = direita ? fx : fx - w, top = baixo ? fy : fy - h;
  return { ...p, left, top, width: w, height: h,
           pontos: p.pontos?.map(([a, b]) => [left + ((a - p.left) / (p.width || 1)) * w, top + ((b - p.top) / (p.height || 1)) * h]) };
}
/** o número do próximo cartão: nunca reaproveita um que já existe, para não trocar o histórico */
export const proximoNumero = (partes: Parte[], usados: number[] = []) => Math.max(0, ...usados, ...partes.map((p) => p.n)) + 1;
