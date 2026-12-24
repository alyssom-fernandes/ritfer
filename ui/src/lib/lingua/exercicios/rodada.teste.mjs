// Ritfer: teste da rodada dos exercícios próprios. Na pasta ui: node src/lib/lingua/exercicios/rodada.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import "../../../../tools/ts-no-node.mjs";
import { existsSync, readdirSync, readFileSync } from "node:fs";
const R = await import("./rodada.ts");
const { comparar } = await import("../comparar.ts");
let ruins = 0, n = 0;
const igual = (nome, veio, esperado) => { n++; const a = JSON.stringify(veio), b = JSON.stringify(esperado); if (a !== b) { ruins++; console.log(`ERRO ${nome}\n  veio     ${a}\n  esperado ${b}`); } };
const ids = (l) => l.map((x) => x.id), ord = (l) => [...l].sort();

// ---- que itens entram
const item = (id, nivel = "A1") => ({ id, nivel });
const vinte = Array.from({ length: 20 }, (_, i) => item("a" + i)), a = (s) => R.sorteio(s);
igual("oito por rodada", R.escolherItens(vinte, { acaso: a(1) }).length, 8);
igual("a mesma semente dá a mesma rodada", ids(R.escolherItens(vinte, { acaso: a(7) })), ids(R.escolherItens(vinte, { acaso: a(7) })));
igual("outra semente, outra rodada", JSON.stringify(ids(R.escolherItens(vinte, { acaso: a(7) }))) === JSON.stringify(ids(R.escolherItens(vinte, { acaso: a(8) }))), false);
const misto = [...Array.from({ length: 8 }, (_, i) => item("f" + i, "A1")), ...Array.from({ length: 8 }, (_, i) => item("d" + i, "B1"))];
igual("só do nível ou abaixo", ord(ids(R.escolherItens(misto, { nivel: "A2", acaso: a(3) }))), ord(misto.slice(0, 8).map((x) => x.id)));
igual("faltou item: completa com o nível seguinte", ord(ids(R.escolherItens([...misto.slice(0, 6), item("m0", "A2"), item("m1", "A2"), ...misto.slice(8)], { nivel: "A1", acaso: a(3) }))), ord(["f0", "f1", "f2", "f3", "f4", "f5", "m0", "m1"]));
const v = (n, certas, em) => ({ n, certas, em });
const doze = Array.from({ length: 12 }, (_, i) => item("x" + i));
const vistos = { x0: v(1, 1, 10), x1: v(1, 1, 5), x2: v(2, 0, 90), x3: v(2, 0, 20), x4: v(1, 0, 50), x5: v(3, 2, 1), x6: v(1, 1, 30) };
igual("nunca vistos, depois os errados há mais tempo", ord(ids(R.escolherItens(doze, { vistos, acaso: a(2) }))), ord(["x7", "x8", "x9", "x10", "x11", "x3", "x4", "x2"]));
igual("depois os vistos há mais tempo", ord(ids(R.escolherItens(doze.slice(0, 7), { vistos, acaso: a(2), quantos: 5 }))), ord(["x3", "x4", "x2", "x5", "x1"]));
igual("a lição diz quais e em que ordem", ids(R.escolherItens(doze, { so: ["x9", "x1", "nada"], vistos })), ["x9", "x1"]);

// ---- como a rodada anda
let r = R.comecar(["a", "b", "c", "d", "e"].map((x) => item(x)));
const anda = (ok) => { const id = R.vezDe(r).item.id + (R.vezDe(r).volta ? "*" : ""); r = R.avancar(R.responder(r, ok)); return id; };
igual("começo", R.progresso(r), "1 de 5");
igual("o errado volta depois de três", [anda(false), anda(true), anda(true), anda(true)], ["a", "b", "c", "d"]);
igual("de novo, sem aumentar a conta", [R.vezDe(r).volta, R.vezDe(r).item.id, R.progresso(r)], [true, "a", "5 de 5, de novo"]);
igual("errar de novo não volta outra vez", [anda(false), anda(false), anda(true), R.vezDe(r) ?? null], ["a*", "e", "e*", null]);
igual("só a primeira tentativa conta", r.feitas.map((f) => f.ok), [false, true, true, true, false]);
igual("fim sem progresso", R.progresso(r), "");

// ---- sons parecidos
const g = { id: "r-rr", motor: "pares", titulo: "", dica: "", pares: [["pero", "perro"], ["caro", "carro"], ["coro", "corro"], ["cero", "cerro"], ["ahora", "ahorra", "controle"]] };
for (let s = 1; s <= 40; s++) {
  const t = R.rodadaDePares(g, 3, a(s));
  if (t.length !== 20 || t.slice(0, 16).some((x) => x.teste || x.par[0] === "ahora") || t.slice(16).some((x) => !x.teste || x.par[0] !== "ahora")) igual("16 de treino e 4 de controle, semente " + s, t.length, 20);
  if (new Set(t.map((x) => x.voz)).size < 2 || t.some((x) => !x.par.includes(x.certa))) igual("duas vozes, semente " + s, false, true);
  if (t.some((x, i) => i && i < 16 && x.par[0] === t[i - 1].par[0])) igual("o mesmo par nunca em seguida, semente " + s, false, true);
}
igual("na lição, mais curta", R.rodadaDePares(g, 2, a(1), { treino: 6, teste: 2 }).map((x) => x.teste), [false, false, false, false, false, false, true, true]);
// a voz sai só de onde as duas palavras têm som: "th-t" tem quatro vozes de seis, e uma delas não separa "thin" de "tin"
const gs = { ...g, pares: [["thin", "tin"], ["thank", "tank"], ["three", "tree", "controle"]], sons: { thin: ["a0", "a1", null, "a3"], tin: ["b0", "b1", "b2", "b3"], thank: ["c0", null, null, null], tank: [null, "d1", "d2", "d3"], three: ["e0", "e1", "e2", "e3"], tree: ["f0", "f1", "f2", "f3"] } };
for (let s = 1; s <= 40; s++) {
  const t = R.rodadaDePares(gs, 6, a(s));
  if (t.some((x) => !gs.sons[x.certa][x.voz])) igual("toda pergunta tem som, semente " + s, false, true);
  if (t.some((x) => x.certa.startsWith("t") && x.certa !== "tank" && x.certa !== "thank" && !x.par.every((w) => gs.sons[w][x.voz]))) igual("as duas palavras na mesma voz, semente " + s, false, true);
}
igual("vozes do par", [R.vozesDoPar(gs, "thin", "tin"), R.vozesDoPar(gs, "thank", "tank"), R.vozesDoPar(gs, "tank", "thank")], [[0, 1, 3], [0], [1, 2, 3]]);
igual("sem pares de treino não trava", R.rodadaDePares({ ...g, pares: [] }, 2, a(1)), []);

// ---- frases e peças
igual("completa no começo", R.completa("___ viaje fue largo.", "el"), "El viaje fue largo.");
igual("completa com nada", R.completa("Vou ___ amanhã.", "—"), "Vou amanhã.");
igual("completa em japonês", R.completa("コーヒー___飲みます。", "を"), "コーヒーを飲みます。");
igual("opções em português", [R.opcoesEmPortugues({ f: "La calle es larga.", o: ["comprida"] }), R.opcoesEmPortugues({ f: "___ sal", o: ["la"] }), R.opcoesEmPortugues({ o: ["¿Qué?"] }), R.opcoesEmPortugues({ f: "水", o: ["みず"] })], [true, false, false, false]);
igual("trechos marcados", R.trechos("Doy [el pan] [a Ana]."), { t: "Doy el pan a Ana.", marcas: [[4, 10], [11, 16]] });
igual("peças que colam", [R.juntar("es", ["quiero", "ver", "-la"]), R.juntar("de", ["ich", "will", "an-", "rufen"]), R.juntar("fr", ["j'", "ai", "faim"]), R.juntar("ja", ["駅", "で", "待ちます"])], ["quiero verla", "ich will anrufen", "j'ai faim", "駅で待ちます"]);
igual("quantas peças", [R.pecasDaResposta(["la", "-la", "quiero", "ver"], "Quiero verla."), R.pecasDaResposta(["ich", "Hunger", "habe"], "habe ich Hunger")], [3, 3]);
igual("por que errou", [R.erroDeMontar("es", ["quiero", "la", "ver"], ["La quiero ver."]), R.erroDeMontar("es", ["lo", "quiero", "ver"], ["La quiero ver."])], ["ordem", "peca"]);

// ---- o conteúdo escrito: toda resposta se monta com as peças, e a tela a aceita
const base = new URL("../../../../../conteudo/", import.meta.url);
for (const l of ["es", "fr", "de", "ja"]) {
  const pasta = new URL(`${l}/proprios/`, base);
  if (!existsSync(pasta)) continue;
  for (const arq of readdirSync(pasta).filter((x) => x.endsWith(".json"))) for (const x of R.itensDe(JSON.parse(readFileSync(new URL(arq, pasta), "utf8")))) {
    if (x.motor !== "montar") continue;
    for (const resp of x.r) {
      const monta = (feitas, livres) => { const s = R.juntar(l, feitas); if (feitas.length && comparar(l, resp, s).certo) return feitas; if (s.length > resp.length) return null; for (const [k, y] of livres.entries()) { const m = monta([...feitas, y], livres.filter((_, q) => q !== k)); if (m) return m; } return null; };
      n++; if (!monta([], x.pecas)) { ruins++; console.log(`ERRO ${l}/${arq} ${x.id}: "${resp}" não se monta com ${x.pecas.join(" | ")}`); }
    }
  }
}
console.log(ruins ? `${ruins} de ${n} falharam` : `${n} certos`);
process.exitCode = ruins ? 1 : 0;
