// Ritfer: provas do montador que não pedem as fontes baixadas. node conteudo/ferramentas/montar-lingua.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { completar } from "./conferir.mjs";
import { fontesDeAudio, completarJapones, textoDaVoz } from "./montar-lingua.mjs";
import { limpaPt } from "./pt.mjs";

let n = 0, ruins = 0;
const igual = (nome, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ruins++; console.log("FALHOU", nome, "|", JSON.stringify(a), "≠", JSON.stringify(b)); } };

// ---- a leva mais nova vence, menos onde ela mesma diz que saiu pior
const t = mkdtempSync(join(tmpdir(), "ritfer-montar-"));
try {
  const leva = (nome, falas, fora) => {
    const p = join(t, nome); mkdirSync(p);
    let ini = 0; const i = {};
    for (const [k, v] of Object.entries(falas)) { i[k] = [1, ini, v.length, 100]; ini += v.length; }
    writeFileSync(join(p, "audio-001.bin"), Object.values(falas).join("")); writeFileSync(join(p, "indice.json"), JSON.stringify(i));
    if (fora) writeFileSync(join(p, "ignorar.json"), JSON.stringify(fora));
    return p;
  };
  const f = fontesDeAudio([leva("um", { a: "velho-a", b: "velho-b" }), leva("dois", { a: "novo-a", b: "novo-b", c: "novo-c", d: "novo-d" }, ["b", "d"])], join(t, "nenhum"));
  igual("a nova vence", String(f.mp3("a")), "novo-a");
  igual("a ignorada fica com a antiga", String(f.mp3("b")), "velho-b");
  igual("a que só existe na nova entra", String(f.mp3("c")), "novo-c");
  igual("a ignorada sem antiga falta", f.tem("d"), false);
} finally { rmSync(t, { recursive: true, force: true }); }

// ---- japonês: leitura no verbete, forma que leva ao verbo, nome em letras latinas
const s = (classe, ...pt) => ({ ipa: null, sentidos: [{ classe, pt }] });
const dic = { 買う: s("verb", "comprar"), 城: s("noun", "castelo"), 買える: { ipa: null, sentidos: [{ classe: "verb", pt: [], defs: ["to be able to buy"] }] }, トム: s("name", "Tom") }, formas = {};
completarJapones(dic, formas, [{ w: "買う", le: "かう" }, { w: "城", le: "しろ" }, { w: "無い", le: "ない" }],
  { formas: { 買える: "買う", お城: "城", 消え物: "無い" }, nomes: { 健太さん: ["けんた", "pessoa"], 大野さん: ["おおの", "pessoa"], 井上さん: ["いのうえ", "pessoa"], 裕子さん: ["ゆうこ", "pessoa"], トムさん: ["トム", "pessoa"], 新宿: ["しんじゅく", "lugar"] } });
igual("leitura", [dic.買う.leitura, dic.城.leitura], ["かう", "しろ"]);
igual("formas", formas, { 買える: "買う", お城: "城" });
igual("a forma não fica como verbete vazio", "買える" in dic, false);
igual("nomes", ["健太さん", "大野さん", "井上さん", "裕子さん", "トムさん", "新宿"].map((w) => dic[w].sentidos[0].pt[0]), ["Kenta", "Ono", "Inoue", "Yuko", "Tom", "Shinjuku"]);
igual("leitura do nome com o tratamento", dic.健太さん.leitura, "けんたさん");

// ---- a citação tem a mesma chave na lista de falas e no pacote, com a aspa da língua ou com a do teclado
const NB = "\u00a0";
igual("aspa do francês", [textoDaVoz("fr", `Il dit « Bonjour ».`), textoDaVoz("fr", `Il dit «${NB}Bonjour${NB}».`), textoDaVoz("fr", "Il dit “Bonjour”.")], Array(3).fill("Il dit “Bonjour”."));
igual("aspa do alemão", [textoDaVoz("de", "„Hallo“, sagt er."), textoDaVoz("de", "“Hallo”, sagt er."), textoDaVoz("de", "Zu Hause.“") + textoDaVoz("de", "Zu Hause.”")], ["„Hallo“, sagt er.", "„Hallo“, sagt er.", "Zu Hause.“Zu Hause.“"]);
igual("aspa do japonês", [textoDaVoz("ja", "「はい」と言う。"), textoDaVoz("ja", "“はい”と言う。")], Array(2).fill("「はい」と言う。"));
igual("lacuna completa com o espaço francês", [completar("Tu as ___ la chance !", "de"), completar("Tu as ___ la chance\u202f!", "de")], Array(2).fill("Tu as de la chance !"));

// ---- definição não é tradução: num cartão, "fazer algo ficar azul" não ensina blue
igual("definição fora", ["fazer algo ficar azul", "presente do verbo borrow", "ato de fumar", "aquele que move algo", "relativo à impressão", "prenome feminino", "plural de cat"].map(limpaPt), Array(7).fill(""));
igual("tradução fica", ["fazer", "relativo", "plural", "ato", "usado", "nome", "sem querer"].map(limpaPt), ["fazer", "relativo", "plural", "ato", "usado", "nome", "sem querer"]);

console.log(ruins ? `${ruins} de ${n} falharam` : `${n} casos certos`);
process.exitCode = ruins ? 1 : 0;
