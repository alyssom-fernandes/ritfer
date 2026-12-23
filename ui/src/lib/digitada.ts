// Ritfer: a resposta digitada, dita por palavras. O Anki pinta de erro a maiúscula, o acento e o ponto
// que faltam, e nunca diz "certo". Aqui, se a resposta é a mesma, o cartão diz "Certo" e o que mudou
// vira detalhe; se é outra, fica a comparação do Anki, letra a letra.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

const espacos = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();
const semPonto = (s: string) => espacos(s.replace(/[.,;:!?¡¿"“”«»()…]/g, " ").replace(/[’‘]/g, "'"));
// o ñ é outra letra, não um n com acento
const semAcento = (s: string) => s.replace(/ñ/g, "\u0001").replace(/Ñ/g, "\u0002").normalize("NFD").replace(/\p{M}/gu, "").replace(/\u0001/g, "ñ").replace(/\u0002/g, "Ñ");
const minuscula = (s: string) => s.toLowerCase();

/** O que mudou entre as duas, ou nulo se são respostas diferentes. Vazio: iguais. */
export function detalhes(digitado: string, certa: string): string[] | null {
  const a = espacos(digitado), b = espacos(certa);
  if (!a || !b) return null;
  if (a === b) return [];
  const junto = (s: string) => minuscula(semAcento(semPonto(s)));
  if (!junto(a) || junto(a) !== junto(b)) return null;
  const r: string[] = [];
  if (semPonto(minuscula(semAcento(a))) !== minuscula(semAcento(a)) || semPonto(b) !== b) { if (minuscula(semAcento(a)) !== minuscula(semAcento(b))) r.push("pontuação"); }
  if (minuscula(semPonto(a)) !== minuscula(semPonto(b))) r.push("acento");
  if (semAcento(semPonto(a)) !== semAcento(semPonto(b))) r.push("maiúscula ou minúscula");
  return r;
}

/** O verso com "Certo" no lugar da comparação, quando a resposta é a mesma. */
export function versoConferido(verso: string, digitado: string): { verso: string; certo: boolean; detalhe: string } {
  const nada = { verso, certo: false, detalhe: "" };
  if (!digitado.trim()) return nada;
  const doc = new DOMParser().parseFromString(`<body>${verso}</body>`, "text/html");
  const caixa = doc.querySelector("#typeans");
  if (!caixa) return nada;
  // com diferença: o digitado, a seta e a certa embaixo; sem diferença, só a certa
  const seta = caixa.querySelector("#typearrow");
  let certa = caixa.textContent ?? "";
  if (seta) {
    const r = doc.createRange();
    r.setStartAfter(seta);
    r.setEndAfter(caixa.lastChild!);
    certa = r.toString();
  }
  const d = detalhes(digitado, certa);
  if (!d) return nada;
  const detalhe = d.length ? `Detalhe: ${d.length > 1 ? `${d.slice(0, -1).join(", ")} e ${d.at(-1)}` : d[0]}.` : "";
  const no = (tag: string, texto: string, classe: string) => { const e = doc.createElement(tag); e.className = classe; e.textContent = texto; return e; };
  caixa.replaceChildren(no("b", "Certo", "ritfer-certo"), no("span", certa.trim(), "typeGood"), ...(detalhe ? [no("small", detalhe, "ritfer-detalhe")] : []));
  return { verso: doc.body.innerHTML, certo: true, detalhe };
}
