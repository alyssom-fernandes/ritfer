// Ritfer: teste da escrita à mão. Na raiz: node ui/src/lib/lingua/exercicios/escrita.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import "../../../../tools/ts-no-node.mjs";
import { readFileSync } from "node:fs";
const E = await import("./escrita.ts");
const { sorteio } = await import("./rodada.ts");
let n = 0, ruins = 0;
const certo = (nome, ok, extra = "") => { n++; if (!ok) { ruins++; console.log(`ERRO ${nome} ${extra}`); } };
const ler = (ex) => JSON.parse(readFileSync(new URL(`../../../../../conteudo/ja/proprios/${ex}.json`, import.meta.url), "utf8")).itens;
const itens = [...ler("kana"), ...ler("kanji")], a = sorteio(7);
/** um dedo: treme, escorrega e faz a letra um pouco menor */
const dedo = (l, treme, dx, dy, escala) => l.map(([x, y]) => [(x - 54) * escala + 54 + dx + (a() - 0.5) * treme, (y - 54) * escala + 54 + dy + (a() - 0.5) * treme]);

// o dedo sorteado às vezes treme demais: vale a parte aceita, não cada risco
let dedos = 0, aceitos = 0;
const provar = (r, ts, i, folga) => { dedos++; if (E.julgar(r, ts, i, folga) === "certo") aceitos++; };
let contrarios = 0, tracosTotal = 0, trocas = [];
for (const x of itens) {
  certo(`${x.id} tem traços`, x.tracos?.length > 0);
  const ts = x.tracos.map(E.pontosDoTraco);
  for (const [i, t] of ts.entries()) {
    tracosTotal++;
    certo(`${x.sinal} ${i + 1}: exato`, E.julgar(t, ts, i, E.FOLGA.guia) === "certo");
    provar(dedo(t, 5, 6, -6, 1), ts, i, E.FOLGA.guia);
    provar(dedo(t, 5, -8, 8, 0.85), ts, i, E.FOLGA.livre); // de memória, menor e fora do lugar
    const volta = E.julgar([...t].reverse(), ts, i, E.FOLGA.guia);
    if (volta === "certo") ruins++, console.log(`ERRO ${x.sinal} ${i + 1}: aceitou ao contrário`); else if (volta === "contrario") contrarios++;
    n++;
    certo(`${x.sinal} ${i + 1}: toque sem riscar`, E.julgar([t[0], [t[0][0] + 0.5, t[0][1]]], ts, i, E.FOLGA.livre) !== "certo");
    // começar por outro traço bem diferente não vale
    for (const [k, o] of ts.entries()) if (k !== i && Math.hypot(o[0][0] - t[0][0], o[0][1] - t[0][1]) > 27 && E.julgar(o, ts, i, E.FOLGA.guia) === "certo") trocas.push(`${x.sinal} ${k + 1} por ${i + 1}`);
  }
}
certo("mais de 99,5% dos riscos com tremor de dedo valem", aceitos / dedos > 0.995, `${aceitos} de ${dedos}`);
certo("outro traço no lugar deste", !trocas.length, trocas.join(", "));
const ku = E.pontosDoTraco(itens.find((x) => x.sinal === "く").tracos[0]);
certo("く em linha reta não vale", E.julgar([ku[0], ku.at(-1)], [ku], 0, E.FOLGA.guia) !== "certo");

// ---- a rodada
const l = Array.from({ length: 12 }, (_, i) => ({ id: "x" + i })), ids = (y) => y.map((z) => z.id).join();
certo("primeira rodada: as cinco primeiras, em ordem", ids(E.proximas(l, {}, a)) === "x0,x1,x2,x3,x4");
const v = { x0: { n: 1, certas: 1, em: 5 }, x1: { n: 2, certas: 0, em: 9 }, x2: { n: 1, certas: 1, em: 1 }, x3: { n: 1, certas: 1, em: 2 }, x4: { n: 1, certas: 1, em: 3 } };
const r = E.proximas(l, v, a);
certo("depois: três revistas, com a que escapa e as mais antigas, e cinco novas", ids(r.slice(0, 3).sort((p, q) => p.id.localeCompare(q.id))) === "x1,x2,x3" && ids(r.slice(3)) === "x5,x6,x7,x8,x9", ids(r));
certo("tudo visto: oito revistas", E.proximas(l, Object.fromEntries(l.map((x, i) => [x.id, { n: 1, certas: 1, em: i }])), a).length === 8);
certo("sabidas não conta a que escapa", E.sabidas(l, v) === 4);

// ---- o conteúdo
const kana = ler("kana"), kanji = ler("kanji");
certo("ids sem repetir", new Set(itens.map((x) => x.id)).size === itens.length);
const quarenta = (re) => kana.filter((x) => re.test(x.grupo)).length;
certo("46 hiragana e 46 katakana", quarenta(/^Hiragana$/) === 46 && quarenta(/^Katakana$/) === 46);
certo("100 kanji no A1 e 60 no A2", kanji.filter((x) => x.nivel === "A1").length === 100 && kanji.filter((x) => x.nivel === "A2").length === 60 && new Set(kanji.map((x) => x.sinal)).size === 160);
for (const x of kana) certo(`${x.sinal}: quatro leituras diferentes`, new Set([x.som, ...x.confunde.map((y) => y[1])]).size === 4);
for (const x of kanji) certo(`${x.sinal}: frase, parte certa e opções`, x.partes.join("") === x.f && x.partes[x.certa].includes(x.sinal) && !x.partes.some((p, i) => i !== x.certa && p.includes(x.sinal)) && new Set([x.palavra.k, ...x.leituras]).size === 4 && new Set([x.pt, ...x.sentidos]).size === 4, x.f);
console.log(`${aceitos} de ${dedos} riscos com tremor aceitos; ${tracosTotal} traços, ${contrarios} reconhecidos ao contrário`);
console.log(ruins ? `${ruins} de ${n} falharam` : `${n} certos`);
process.exitCode = ruins ? 1 : 0;
