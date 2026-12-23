// Ritfer: a escrita à mão dos exercícios próprios (kana e kanji): o que é um traço certo e que letras entram na
// rodada. Sem Svelte e sem DOM: prova em escrita.teste.mjs.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O traço da pessoa é comparado ponto a ponto com o do KanjiVG, no quadro de 109 × 109. Vale pelo começo, pelo
// fim, pela direção e pela forma, com folga de dedo: a letra pode sair menor ou um pouco fora do lugar.
import type { ItemEscrita } from "../conteudo";
import { escapa, misturar, type Visto } from "./rodada";

export type Ponto = [number, number];
/** O lado do quadro do KanjiVG. */
export const QUADRO = 109;
const N = 24;
/** quanto o dedo pode fugir, em pontos do quadro: por cima do traço e de memória */
export const FOLGA = { guia: 26, livre: 32 };

const longe = (a: Ponto, b: Ponto) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const comprimento = (l: Ponto[]) => l.reduce((s, p, i) => (i ? s + longe(l[i - 1], p) : 0), 0);

/** Os pontos de um traço "Mx,yCx1,y1,x2,y2,x,y…" (conteudo/ferramentas/tracos.mjs só grava curvas absolutas). */
export function pontosDoTraco(d: string): Ponto[] {
  const n = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number), out: Ponto[] = [[n[0], n[1]]];
  for (let i = 2; i + 5 < n.length; i += 6) {
    const [x0, y0] = out[out.length - 1];
    for (let k = 1; k <= 12; k++) {
      const t = k / 12, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
      out.push([a * x0 + b * n[i] + c * n[i + 2] + e * n[i + 4], a * y0 + b * n[i + 1] + c * n[i + 3] + e * n[i + 5]]);
    }
  }
  return out;
}
/** O mesmo risco com N pontos à mesma distância uns dos outros. */
export function repartir(l: Ponto[], n = N): Ponto[] {
  const total = comprimento(l);
  if (l.length < 2 || !total) return Array.from({ length: n }, () => l[0]);
  const out: Ponto[] = [l[0]];
  let i = 1, andou = 0;
  for (let k = 1; k < n - 1; k++) {
    const alvo = (total * k) / (n - 1);
    while (i < l.length - 1 && andou + longe(l[i - 1], l[i]) < alvo) andou += longe(l[i - 1], l[i++]);
    const t = (alvo - andou) / (longe(l[i - 1], l[i]) || 1);
    out.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t]);
  }
  out.push(l[l.length - 1]);
  return out;
}
const media = (a: Ponto[], b: Ponto[]) => a.reduce((s, p, i) => s + longe(p, b[i]), 0) / a.length;
const centrar = (l: Ponto[]): Ponto[] => { const x = l.reduce((s, p) => s + p[0], 0) / l.length, y = l.reduce((s, p) => s + p[1], 0) / l.length; return l.map((p) => [p[0] - x, p[1] - y]); };

/** Para que lado o risco sai da reta entre as pontas, e quanto: く feito em linha reta não é く. */
const saida = (l: Ponto[]) => { const a = l[0], b = l[l.length - 1], d = longe(a, b); if (d < 10) return 0; return l.reduce((m, p) => { const s = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / d; return Math.abs(s) > Math.abs(m) ? s : m; }, 0); };
const dobra = (r: Ponto[], t: Ponto[]) => { const s = saida(t); return Math.abs(s) < 14 || saida(r) * Math.sign(s) > Math.abs(s) * 0.3; };
/** O dedo treme: ficam os pontos a mais de 4 do anterior, e o último. */
const alisar = (l: Ponto[]) => { const out = [l[0]]; for (const p of l) if (longe(p, out[out.length - 1]) > 4) out.push(p); if (out.length < 2 || longe(out[out.length - 1], l[l.length - 1]) > 1) out.push(l[l.length - 1]); return out; };

/** O risco serve para este traço? */
export function combina(bruto: Ponto[], traco: Ponto[], folga: number): boolean {
  const risco = alisar(bruto);
  const lr = comprimento(risco), lt = comprimento(traco);
  if (lr < Math.min(lt * 0.45, 40) || lr > lt * 2 + 20) return false;
  const r = repartir(risco), t = repartir(traco);
  if (longe(r[0], t[0]) > folga || longe(r[N - 1], t[N - 1]) > folga * 1.15) return false;
  const ida = media(r, t);
  return ida <= folga * 0.85 && media(centrar(r), centrar(t)) <= folga * 0.46 && dobra(r, t) && ida < media([...r].reverse(), t);
}
export type Julgamento = "certo" | "contrario" | "depois" | "longe";
/** O que dizer do risco, quando a vez é a do traço `i`. */
export function julgar(risco: Ponto[], tracos: Ponto[][], i: number, folga: number): Julgamento {
  if (combina(risco, tracos[i], folga)) return "certo";
  if (combina([...risco].reverse(), tracos[i], folga)) return "contrario";
  // outro traço da mesma letra só conta como fora de ordem se couber bem nele
  return tracos.some((t, k) => k > i && combina(risco, t, folga * 0.7)) ? "depois" : "longe";
}

// ---------------------------------------------------------------- a rodada
export const NOVAS = 5, RODADA = 8;
/** Até cinco novas, na ordem em que se aprendem; o resto são as já vistas: as que escapam e depois as mais antigas. */
export function proximas(itens: readonly ItemEscrita[], vistos: Record<string, Visto>, acaso: () => number = Math.random): ItemEscrita[] {
  const ja = itens.filter((x) => vistos[x.id]?.n), novas = itens.filter((x) => !vistos[x.id]?.n).slice(0, NOVAS);
  const antiga = (a: ItemEscrita, b: ItemEscrita) => Number(escapa(vistos[b.id])) - Number(escapa(vistos[a.id])) || vistos[a.id].em - vistos[b.id].em;
  const revistas = misturar(ja, acaso).sort(antiga).slice(0, RODADA - novas.length);
  return [...misturar(revistas, acaso), ...novas];
}
/** Quantas a pessoa já reconhece. */
export const sabidas = (itens: readonly ItemEscrita[], vistos: Record<string, Visto>) => itens.filter((x) => vistos[x.id]?.n && !escapa(vistos[x.id])).length;
