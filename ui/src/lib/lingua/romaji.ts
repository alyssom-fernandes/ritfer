// Ritfer: o japonês em letras latinas, nos dois sentidos: para quem ainda não lê kana, e para quem escreve num
// teclado sem japonês.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// A grafia é a mesma da tabela de kana do app (Hepburn, letra por letra): ありがとう é "arigatou", コーヒー é
// "koohii". Assim, cada pedaço em letras latinas corresponde a uma letra que a pessoa vai aprender.

import { paraHiragana, type Token } from "./texto";

const LINHAS: Record<string, string> = {
  あいうえお: "a i u e o", かきくけこ: "ka ki ku ke ko", さしすせそ: "sa shi su se so", たちつてと: "ta chi tsu te to", なにぬねの: "na ni nu ne no",
  はひふへほ: "ha hi fu he ho", まみむめも: "ma mi mu me mo", やゆよ: "ya yu yo", らりるれろ: "ra ri ru re ro", わゐゑを: "wa i e o", んゔ: "n vu",
  がぎぐげご: "ga gi gu ge go", ざじずぜぞ: "za ji zu ze zo", だぢづでど: "da ji zu de do", ばびぶべぼ: "ba bi bu be bo", ぱぴぷぺぽ: "pa pi pu pe po",
  ぁぃぅぇぉ: "a i u e o", ゃゅょゎ: "ya yu yo wa",
};
const LETRA = new Map(Object.entries(LINHAS).flatMap(([k, r]) => { const s = r.split(" "); return [...k].map((c, i) => [c, s[i]] as const); }));
/** duas letras que se leem como uma: きゃ, ティ, ファ */
const DUPLA = new Map<string, string>();
for (const [k, r] of Object.entries({ き: "ky", ぎ: "gy", に: "ny", ひ: "hy", び: "by", ぴ: "py", み: "my", り: "ry", し: "sh", ち: "ch", じ: "j", ぢ: "j" }))
  for (const [p, v] of [["ゃ", "a"], ["ゅ", "u"], ["ょ", "o"], ["ぇ", "e"]]) DUPLA.set(k + p, r + (v === "e" && r.endsWith("y") ? "e" : v));
for (const [k, r] of Object.entries({ てぃ: "ti", でぃ: "di", とぅ: "tu", どぅ: "du", てゅ: "tyu", でゅ: "dyu", ふぁ: "fa", ふぃ: "fi", ふぇ: "fe", ふぉ: "fo", ふゅ: "fyu", うぃ: "wi", うぇ: "we", うぉ: "wo", ゔぁ: "va", ゔぃ: "vi", ゔぇ: "ve", ゔぉ: "vo", つぁ: "tsa", つぃ: "tsi", つぇ: "tse", つぉ: "tso", いぇ: "ye" })) DUPLA.set(k, r);

/** As partículas は, へ e を soam "wa", "e" e "o"; dentro de uma palavra, は é "ha". */
export function comoSoa(palavra: string): string {
  if (palavra === "は") return "わ";
  if (palavra === "へ") return "え";
  if (palavra === "を") return "お";
  return palavra.replace(/^(それでは|それは|これは|あれは|では|には|とは|からは|までは|こんにちは|こんばんは)(?=$|な|あ)/, (s) => s.slice(0, -1) + "わ");
}

/** Kana para letras latinas. O que não é kana passa como está. */
export function paraRomaji(kana: string): string {
  const s = paraHiragana(kana);
  let r = "";
  for (let i = 0; i < s.length; i++) {
    const dois = DUPLA.get(s.slice(i, i + 2));
    if (dois) { r += dois; i++; continue; }
    if (s[i] === "っ") {
      const seg = DUPLA.get(s.slice(i + 1, i + 3)) ?? LETRA.get(s[i + 1] ?? "") ?? "";
      r += seg.startsWith("ch") ? "t" : /^[^aeioun]/.test(seg) ? seg[0] : "";
      continue;
    }
    if (s[i] === "ー") { r += /[aeiou]$/.exec(r)?.[0] ?? ""; continue; }
    // "n'" separa o ん da vogal: こんや é kon'ya, e não ko-nya
    if (s[i] === "ん" && /^[あいうえおやゆよ]/.test(s.slice(i + 1))) { r += "n'"; continue; }
    r += LETRA.get(s[i]) ?? s[i];
  }
  return r;
}

const ehKana = (s: string) => /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(s);
/** A palavra inteira em kana, como se escreve; nulo se há kanji ou número sem leitura. */
export function kanaDe(k: Token): string | null {
  const s = (k.leitura ?? [[k.t, null] as const]).map(([base, leitura]) => leitura ?? base).join("");
  return k.palavra && ehKana(s) ? s : null;
}
/** A palavra em letras latinas, com o som das partículas; nulo quando não se sabe a leitura. */
export function romajiDe(k: Token): string | null {
  const s = kanaDe(k);
  return s === null ? null : paraRomaji(k.leitura ? s : comoSoa(s));
}

// ---------------------------------------------------------------- o que se digita
const DE_VOLTA = new Map<string, string>();
for (const [k, r] of [...DUPLA].reverse()) DE_VOLTA.set(r, k);
for (const [k, r] of [...LETRA].reverse()) if (!/[ぁぃぅぇぉゃゅょゎゐゑをぢづ]/.test(k)) DE_VOLTA.set(r, k);
// o que os teclados japoneses também aceitam
for (const [r, k] of Object.entries({ wo: "を", si: "し", hu: "ふ", zi: "じ", dzu: "づ", dji: "ぢ", la: "ら", li: "り", lu: "る", le: "れ", lo: "ろ", sya: "しゃ", syu: "しゅ", syo: "しょ", tya: "ちゃ", tyo: "ちょ", cya: "ちゃ", cyu: "ちゅ", cyo: "ちょ", jya: "じゃ", jyu: "じゅ", jyo: "じょ", zya: "じゃ", zyu: "じゅ", zyo: "じょ", xtu: "っ", xtsu: "っ" })) DE_VOLTA.set(r, k);
const MACRO: Record<string, string> = { ā: "aa", ī: "ii", ū: "uu", ē: "ei", ō: "ou", â: "aa", î: "ii", û: "uu", ê: "ei", ô: "ou" };

/** Letras latinas para hiragana; o que não forma sílaba fica como foi digitado. O "n" do fim só vira ん com `fim`,
 *  porque ainda pode ser o começo de "na". */
export function paraKana(texto: string, fim = true): string {
  const s = texto.normalize("NFC").toLowerCase().replace(/[āīūēōâîûêô]/g, (c) => MACRO[c]);
  let r = "";
  for (let i = 0; i < s.length;) {
    const c = s[i], prox = s[i + 1] ?? "";
    if (c === "n" && !/[aeiouy]/.test(prox)) {
      if (prox === "" && !fim) { r += texto[i] ?? c; i++; continue; }
      r += "ん"; i += prox === "'" || prox === "’" ? 2 : prox === "n" && !/[aeiouy]/.test(s[i + 2] ?? "") ? 2 : 1;
      continue;
    }
    // consoante dobrada: kitte, zasshi, matcha
    if (/[bcdfghjkmprstwyz]/.test(c) && (prox === c || (c === "t" && s.startsWith("ch", i + 1)))) { r += "っ"; i++; continue; }
    let achou = false;
    for (let n = Math.min(4, s.length - i); n > 0; n--) { const k = DE_VOLTA.get(s.slice(i, i + n)); if (k) { r += k; i += n; achou = true; break; } }
    if (achou) continue;
    r += c === "-" && /[ぁ-ん]$/.test(r) ? "ー" : texto.length === s.length ? texto[i] : c;
    i++;
  }
  return r;
}
/** Há letras latinas para converter? "CD" e "T" ficam como estão. */
export const temLatina = (s: string) => /[a-zāīūēōâîûêô]/i.test(s) && paraKana(s) !== s;

const VOGAL: Record<string, string> = Object.fromEntries([...LETRA, ...DUPLA].map(([k, r]) => [k.at(-1)!, { a: "あ", i: "い", u: "う", e: "え", o: "お" }[r.at(-1)!] ?? ""]));
/** Só o som, para comparar: コーヒー e こおひい, ぢ e じ, づ e ず dão no mesmo. */
export function soar(kana: string): string {
  let r = "";
  for (const c of paraHiragana(kana)) r += c === "ー" ? VOGAL[r.at(-1) ?? ""] ?? "" : c === "ぢ" ? "じ" : c === "づ" ? "ず" : c === "を" ? "お" : c;
  return r;
}
