// Ritfer: prova do japonês em letras latinas (romaji.ts) e da correção do que se digita assim (comparar.ts).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// node src/lib/lingua/romaji.teste.mjs [frases.json]  — com o arquivo {frase: [corte, leitura da voz]}, confere também
// se as letras latinas de cada frase dizem o mesmo que a leitura conferida da voz.
import "../../../tools/ts-no-node.mjs";
import { existsSync, readFileSync } from "node:fs";
const R = await import("./romaji.ts"), { lerCorte } = await import("./texto.ts"), { comparar } = await import("./comparar.ts");

let n = 0, ruins = 0;
const igual = (nome, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ruins++; if (ruins <= 40) console.log(`ERRO ${nome}: ${JSON.stringify(a)}, e não ${JSON.stringify(b)}`); } };

for (const [k, r] of Object.entries({
  ありがとう: "arigatou", コーヒー: "koohii", きって: "kitte", ざっし: "zasshi", まっちゃ: "matcha", こんや: "kon'ya", れんあい: "ren'ai", こんにち: "konnichi", しんぶん: "shinbun",
  じゃあ: "jaa", きょう: "kyou", パーティー: "paatii", ファイル: "fairu", シェフ: "shefu", チェック: "chekku", ジェット: "jetto", ウェブ: "webu", ヴァイオリン: "vaiorin", デュエット: "dyuetto", あっ: "a", ビール: "biiru", つづく: "tsuzuku", はなぢ: "hanaji",
})) igual(`${k} em letras latinas`, R.paraRomaji(k), r);

const romaji = (corte) => lerCorte(corte).map((k) => (k.palavra ? R.romajiDe(k) : k.t)).join(" ");
igual("partículas", romaji("私[わたし]|は|学校[がっこう]|へ|本[ほん]|を|持[も]って|行[い]きます>行く|。"), "watashi wa gakkou e hon o motte ikimasu 。");
igual("は dentro da palavra", romaji("母[はは]|は|はじめて|花[はな]|を|見[み]ました"), "haha wa hajimete hana o mimashita");
igual("ではありません", romaji("学生[がくせい]|ではありません|。"), "gakusei dewaarimasen 。");
igual("こんにちは", romaji("こんにちは|。"), "konnichiwa 。");
igual("número com leitura", romaji("4,000円{よんせんえん}|です"), "yonsen'en desu");
igual("sem leitura não inventa", R.romajiDe({ t: "山", palavra: true }), null);

for (const [r, k] of Object.entries({
  arigatou: "ありがとう", kitte: "きって", zasshi: "ざっし", matcha: "まっちゃ", "kon'ya": "こんや", konnichiwa: "こんにちわ", shinbun: "しんぶん", watashi: "わたし", "koohii": "こおひい", "ko-hi-": "こーひー",
  kyou: "きょう", ryokou: "りょこう", paatii: "ぱあてぃい", syasin: "しゃしん", tsuzuku: "つずく", hon: "ほん", onna: "おんな", annai: "あんない", tōkyō: "とうきょう", "watashi wa": "わたし わ", CD: "CD", sannin: "さんにん",
})) igual(`${r} em kana`, R.paraKana(r), k);
igual("n no meio da digitação espera", R.paraKana("hon", false), "ほn");
igual("japonês passa intacto", R.paraKana("明日はCDを買います"), "明日はCDを買います");

// ida e volta: toda letra da tabela do app volta a ser ela mesma, ou a gêmea de mesmo som
const kana = JSON.parse(readFileSync(new URL("../../../../conteudo/ja/proprios/kana.json", import.meta.url), "utf8")).itens;
for (const x of kana) {
  const alvo = x.mostra ?? x.sinal;
  igual(`som de ${alvo} na tabela`, R.paraRomaji(alvo), x.som);
  igual(`volta de ${alvo}`, R.soar(R.paraKana(x.som)), R.soar(alvo));
}

// o que se digita em letras latinas vale como resposta
const cortes = { "私はコーヒーを飲みます。": "私[わたし]|は|コーヒー|を|飲[の]みます>飲む|。", "東京へ行きます。": "東京[とうきょう]|へ|行[い]きます>行く|。", "こんにちは。": "こんにちは|。", "続きを読む。": "続[つづ]き|を|読[よ]む|。" };
const certo = (e, d) => comparar("ja", e, d, { cortes }).certo;
for (const [e, d, ok] of [
  ["私はコーヒーを飲みます。", "watashi wa koohii o nomimasu", true], ["私はコーヒーを飲みます。", "わたしはこーひーをのみます", true], ["私はコーヒーを飲みます。", "私はコーヒーを飲みます", true],
  ["私はコーヒーを飲みます。", "watashi ha ko-hi- wo nomimasu", true], ["私はコーヒーを飲みます。", "watashi ga koohii o nomimasu", false], ["私はコーヒーを飲みます。", "watashi wa kohi o nomimasu", false],
  ["東京へ行きます。", "toukyou e ikimasu", true], ["東京へ行きます。", "tōkyō e ikimasu", true], ["東京へ行きます。", "Toukyou ni ikimasu", false],
  ["こんにちは。", "konnichiwa", true], ["こんにちは。", "こんにちは", true], ["続きを読む。", "tsuzuki o yomu", true],
]) igual(`"${d}" por ${e}`, certo(e, d), ok);

const f = process.argv[2];
if (f && existsSync(f)) {
  // a leitura da voz escreve o som: わ para a partícula は, ー para a vogal longa, ゆう para 言う. Palavra por palavra,
  // porque の + うえ não é vogal longa
  const longa = (w) => R.soar(w).replace(/(?<=[おこそとのほもよろごぞどぼぽょ])う/g, "お").replace(/(?<=[えけせてねへめれげぜでべぺぇ])い/g, "え").replace(/っ$/, "");
  const som = (ws) => ws.map(longa).join("").replace(/[^ぁ-ゔ]/g, "").replace(/なぁ/g, "なあ").replaceAll("ゆう", "いう");
  let fora = 0, frases = 0;
  for (const [t, [corte, le]] of Object.entries(JSON.parse(readFileSync(f, "utf8")))) {
    const todos = lerCorte(corte), ks = todos.filter((k) => k.palavra);
    // fora da conta: a letra ou o par de sons soltos (は, さっか), que a tela mostra sem letras latinas ou letra por letra,
    // a marca ○○, que a voz diz まるまる e não tem o que escrever em cima, e a letra ou o número soltos (o tamanho M, ①), que a voz lê e a tela mostra como é
    if (/^[ぁ-ゖァ-ヶー]{1,2}$/.test(t) || kana.some((x) => x.palavra.t === t) || t.includes("○") || todos.some((k) => !k.palavra && /[\p{L}\p{N}]/u.test(k.t)) || ks.some((k) => R.romajiDe(k) === null)) { fora++; continue; }
    frases++;
    igual(`${t} ${ks.map((k) => R.romajiDe(k)).join(" ")}`, som(ks.map((k) => R.paraKana(R.romajiDe(k)))), som(le.split(/[^ぁ-ゔー]+/)));
  }
  console.log(`${frases} frases contra a leitura da voz, ${fora} fora da conta`);
}
console.log(`${n - ruins} de ${n} certos`);
process.exit(ruins ? 1 : 0);
