// Ritfer: prova de que letras do japonês a pessoa já lê (letras.ts).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import "../../../tools/ts-no-node.mjs";
import { readFileSync } from "node:fs";
const L = await import("./letras.ts");
const kana = JSON.parse(readFileSync(new URL("../../../../conteudo/ja/proprios/kana.json", import.meta.url), "utf8")).itens;
const kanji = JSON.parse(readFileSync(new URL("../../../../conteudo/ja/proprios/kanji.json", import.meta.url), "utf8")).itens;
let n = 0, ruins = 0;
const igual = (nome, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ruins++; console.log(`ERRO ${nome}: ${JSON.stringify(a)}, e não ${JSON.stringify(b)}`); } };
const id = (s) => kana.find((x) => x.sinal === s).id;
const sabendo = (letras, v = { certas: 2, ultimo: true }) => L.conhecidas(kana, new Map(letras.map((s) => [id(s), v])), null);

igual("sem saber nada, falta ler", L.faltaLer("あお", sabendo([])), true);
igual("sabendo as duas", L.faltaLer("あお", sabendo(["あ", "お"])), false);
igual("falta uma", L.faltaLer("あおい", sabendo(["あ", "お"])), true);
igual("uma certa só não basta", L.faltaLer("あお", sabendo(["あ", "お"], { certas: 1, ultimo: true })), true);
igual("a que escapou por último volta a ter ajuda", L.faltaLer("あお", sabendo(["あ", "お"], { certas: 3, ultimo: false })), true);
igual("き e や não ensinam きゃ", L.faltaLer("きゃ", sabendo(["き", "や"])), true);
igual("きゃ ensina o ゃ de りゃ", L.faltaLer("りゃ", sabendo(["きゃ", "り"])), false);
igual("きゃ ensina o ャ de キャ, sabendo キ", L.faltaLer("キャ", sabendo(["きゃ", "キ"])), false);
igual("っ vale para ッ", L.faltaLer("ベッド", sabendo(["っ", "ベ", "ド"])), false);
igual("a vogal longa não é letra a aprender", L.faltaLer("コーヒー", sabendo(["コ", "ヒ"])), false);
igual("hiragana não ensina katakana", L.faltaLer("コ", sabendo(["こ"])), true);
igual("quem lê hiragana lê tudo em hiragana", L.faltaLer("ちょっとりゃくごをびょういんで", L.conhecidas(kana, new Map(), "hiragana")), false);
igual("e ainda não lê katakana", L.faltaLer("テレビ", L.conhecidas(kana, new Map(), "hiragana")), true);
igual("quem lê kana lê os dois", ["テレビ", "パーティー", "ファイル", "ジェット", "ミュージック", "シャワー", "きょう"].map((w) => L.faltaLer(w, L.conhecidas(kana, new Map(), "kana"))), Array(7).fill(false));

const vez = (vistos, o = {}) => L.letrasDaVez(kana, kanji, (x) => vistos.get(x.id), { le: null, antes: 1000, licoes: 0, texto: "", ...o }).map((y) => (y.nova ? "+" : "") + y.x.sinal).join(" ");
igual("a primeira lição", vez(new Map()), "+あ +い +う +え");
igual("a que escapou vem antes da que saiu certa uma vez", vez(new Map([[id("あ"), { certas: 1, ultimo: true, em: 1 }], [id("い"), { certas: 0, ultimo: false, em: 5 }], [id("う"), { certas: 2, ultimo: true, em: 2 }]])), "い あ +え +お +か");
igual("o que se viu hoje não volta hoje", vez(new Map([[id("あ"), { certas: 0, ultimo: false, em: 2000 }]])), "+い +う +え +お");
igual("quem lê hiragana começa no katakana", vez(new Map(), { le: "hiragana" }), "+ア +イ +ウ +エ");
igual("e na lição seguinte vê dois kanji, primeiro os do texto", vez(new Map(), { le: "hiragana", licoes: 1, texto: "毎日水を飲みます。" }).split(" ").every((c) => "毎日水飲".includes(c[1])), true);
igual("quem lê kana só tem kanji", vez(new Map(), { le: "kana" }).split(" ").length, 2);
console.log(`${n - ruins} de ${n} certos`);
process.exit(ruins ? 1 : 0);
