// Ritfer: as formas de dicionário possíveis de um pedaço de verbo ou adjetivo japonês (思っ → 思う, 良かっ → 良い).
// O corte de palavras parte a conjugação ("思っ|た"), e a lista de frequência conta os pedaços. Quem chama confere no
// dicionário qual delas existe. Teste: node conteudo/ferramentas/inteiras-ja.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
const LINHAS = ["わいうえお", "かきくけこ", "がぎぐげご", "さしすせそ", "たちつてと", "なにぬねの", "ばびぶべぼ", "まみむめも", "らりるれろ"];
export function inteirasDe(w) {
  const base = w.slice(0, -1), fim = w.at(-1), out = [w + "る"];
  if (w.endsWith("かっ")) out.push(w.slice(0, -2) + "い");
  if (fim === "く") out.push(base + "い");
  if (fim === "っ") out.push(...["う", "つ", "る", "く"].map((k) => base + k));
  if (fim === "ん") out.push(...["む", "ぶ", "ぬ"].map((k) => base + k));
  if (fim === "い") out.push(...["く", "ぐ", "う"].map((k) => base + k));
  for (const l of LINHAS) if (l.includes(fim)) out.push(base + l[2]);
  return [...new Set(out)];
}
