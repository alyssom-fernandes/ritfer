# Ritfer: corta frases em japonês em palavras e calcula a leitura de cada uma (furigana).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
#
# Entrada (stdin): lista JSON de frases. Saída: {frase: "今日[きょう]|は|雨[あめ]|です|。"}
#   "|" separa as palavras; "漢字[かな]" é a leitura do trecho em kanji logo antes; "食[た]べました>食べる"
#   diz a forma de dicionário quando ela é outra (é por ela que se acha o verbete).
# Analisador: MeCab (fugashi) com o UniDic lite (BSD/LGPL/GPL). As leituras que ele costuma errar para quem
# está começando estão em TROCAS; o que depende do sentido (方, 行った) o item resolve com "le".
import json
import re
import sys

import fugashi

sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")

# palavra -> leitura do dia a dia (o UniDic prefere a formal: わたくし, にっぽん, あす)
TROCAS = {
    "私": "わたし", "私達": "わたしたち", "日本": "にほん", "日本人": "にほんじん", "日本語": "にほんご", "明日": "あした", "昨日": "きのう", "一昨日": "おととい",
    "明後日": "あさって", "今朝": "けさ", "今年": "ことし", "昨年": "さくねん", "一人": "ひとり", "二人": "ふたり", "一日": "いちにち", "二十歳": "はたち", "他": "ほか",
    "何名": "なんめい", "何人": "なんにん", "何時": "なんじ", "何分": "なんぷん", "何曜日": "なんようび", "何月": "なんがつ", "何日": "なんにち", "何歳": "なんさい", "何回": "なんかい",
    "何階": "なんがい", "何番": "なんばん", "何本": "なんぼん", "何枚": "なんまい", "何冊": "なんさつ", "何年": "なんねん", "何円": "なんえん", "何度": "なんど", "何か": "なにか", "何も": "なにも",
    "一杯": "いっぱい", "上手": "じょうず", "下手": "へた", "大人": "おとな", "お母さん": "おかあさん", "お父さん": "おとうさん", "お兄さん": "おにいさん", "お姉さん": "おねえさん",
    "お婆さん": "おばあさん", "お爺さん": "おじいさん", "家": "いえ", "町": "まち", "十分": "じゅうぶん", "市場": "いちば", "風": "かぜ", "側": "そば", "後": "あと", "中": "なか", "開く": "あく",
}
KANJI = r"\u3400-\u9fff\uf900-\ufaff々〆ヵヶ"
RE_KANJI = re.compile(f"[{KANJI}0-9０-９]")
NUM = {"0": "", "1": "いち", "2": "に", "3": "さん", "4": "よん", "5": "ご", "6": "ろく", "7": "なな", "8": "はち", "9": "きゅう"}
KNUM = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9}


def hira(t):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in t)


def valor(s):
    """二十三 ou 23 -> 23; None quando não é número simples."""
    s = s.translate(str.maketrans("０１２３４５６７８９", "0123456789"))
    if s.isdigit():
        return int(s)
    total, atual = 0, 0
    for c in s:
        if c in KNUM:
            atual = KNUM[c]
        elif c in "十百千":
            total += (atual or 1) * {"十": 10, "百": 100, "千": 1000}[c]
            atual = 0
        elif c == "万":
            total, atual = (total + atual or 1) * 10000, 0
        elif c in "〇零" and len(s) == 1:
            return 0
        else:
            return None
    return total + atual


def numero(n):
    """Leitura de 0 a 99.999.999."""
    if n == 0:
        return "ゼロ"
    out = ""
    if n >= 10000:
        out, n = numero(n // 10000) + "まん", n % 10000
        out = out if not out.startswith("せんまん") else "いっ" + out
    m, c, d, u = n // 1000, n // 100 % 10, n // 10 % 10, n % 10
    if m:
        out += {1: "せん", 3: "さんぜん", 8: "はっせん"}.get(m, NUM[str(m)] + "せん")
    if c:
        out += {1: "ひゃく", 3: "さんびゃく", 6: "ろっぴゃく", 8: "はっぴゃく"}.get(c, NUM[str(c)] + "ひゃく")
    if d:
        out += ("" if d == 1 else NUM[str(d)]) + "じゅう"
    return out + (NUM[str(u)] if u else "")


# contador -> (leitura base, exceções pelo último algarismo; 0 é a dezena: 十本 じゅっぽん)
P = lambda base, forte, tres=None: (base, {1: ("いっ", forte), 6: ("ろっ", forte), 8: ("はっ", forte), 0: ("じゅっ", forte), 3: ("さん", tres or base)})
CONT = {
    "本": P("ほん", "ぽん", "ぼん"), "杯": P("はい", "ぱい", "ばい"), "匹": P("ひき", "ぴき", "びき"), "分": ("ふん", {1: ("いっ", "ぷん"), 3: ("さん", "ぷん"), 4: ("よん", "ぷん"), 6: ("ろっ", "ぷん"), 8: ("はっ", "ぷん"), 0: ("じゅっ", "ぷん")}),
    "階": P("かい", "かい", "がい"), "回": P("かい", "かい"), "個": P("こ", "こ"), "軒": P("けん", "けん", "げん"), "足": P("そく", "そく", "ぞく"), "ヶ月": P("かげつ", "かげつ"), "か月": P("かげつ", "かげつ"), "カ月": P("かげつ", "かげつ"),
    "冊": ("さつ", {1: ("いっ", "さつ"), 8: ("はっ", "さつ"), 0: ("じゅっ", "さつ")}), "歳": ("さい", {1: ("いっ", "さい"), 8: ("はっ", "さい"), 0: ("じゅっ", "さい")}), "才": ("さい", {1: ("いっ", "さい"), 8: ("はっ", "さい"), 0: ("じゅっ", "さい")}),
    "週間": ("しゅうかん", {1: ("いっ", "しゅうかん"), 8: ("はっ", "しゅうかん"), 0: ("じゅっ", "しゅうかん")}), "着": ("ちゃく", {1: ("いっ", "ちゃく"), 8: ("はっ", "ちゃく"), 0: ("じゅっ", "ちゃく")}), "頭": ("とう", {1: ("いっ", "とう"), 8: ("はっ", "とう"), 0: ("じゅっ", "とう")}),
    "時": ("じ", {4: ("よ", "じ"), 7: ("しち", "じ"), 9: ("く", "じ")}), "時間": ("じかん", {4: ("よ", "じかん"), 7: ("しち", "じかん"), 9: ("く", "じかん")}), "月": ("がつ", {4: ("し", "がつ"), 7: ("しち", "がつ"), 9: ("く", "がつ")}),
    "年": ("ねん", {4: ("よ", "ねん")}), "円": ("えん", {4: ("よ", "えん")}), "人": ("にん", {4: ("よ", "にん"), 7: ("しち", "にん")}), "名": ("めい", {}), "枚": ("まい", {}), "台": ("だい", {}), "番": ("ばん", {}), "番線": ("ばんせん", {}), "番目": ("ばんめ", {}),
    "度": ("ど", {}), "倍": ("ばい", {}), "秒": ("びょう", {}), "泊": P("はく", "ぱく", "ぱく"), "号": ("ごう", {}), "号室": ("ごうしつ", {}), "年間": ("ねんかん", {4: ("よ", "ねんかん")}), "日間": ("にちかん", {}), "曲": P("きょく", "きょく"), "通": ("つう", {1: ("いっ", "つう"), 8: ("はっ", "つう"), 0: ("じゅっ", "つう")}),
}
DIAS = {1: "ついたち", 2: "ふつか", 3: "みっか", 4: "よっか", 5: "いつか", 6: "むいか", 7: "なのか", 8: "ようか", 9: "ここのか", 10: "とおか", 14: "じゅうよっか", 20: "はつか", 24: "にじゅうよっか"}
TSU = {1: "ひとつ", 2: "ふたつ", 3: "みっつ", 4: "よっつ", 5: "いつつ", 6: "むっつ", 7: "ななつ", 8: "やっつ", 9: "ここのつ"}
N = r"[0-9０-９〇一二三四五六七八九十百千万]+"
RE_CONT = re.compile("(" + N + ")(" + "|".join(sorted([*CONT, "日", "つ"], key=len, reverse=True)) + ")")


def contado(num, c):
    n = valor(num)
    if n is None:
        return None
    if c == "つ":
        return TSU.get(n)
    if c == "日":
        return DIAS.get(n) or numero(n) + "にち"
    if c == "人" and n in (1, 2):
        return {1: "ひとり", 2: "ふたり"}[n]
    base, exc = CONT[c]
    u = n % 10
    if n and (u or n % 100 == 0 or u in exc) and u in exc and not (u == 0 and n % 100 == 0):
        ini, fim = exc[u]
        resto = n - u if u else n - 10
        meio = numero(resto) if resto else ""
        # 二十 + じゅっ: 20分 = にじゅっぷん
        if u == 0:
            dez = n // 10 % 10
            meio = (numero(n - n % 100) if n >= 100 else "") + ("" if dez == 1 else NUM[str(dez)])
        return meio + ini + fim
    return numero(n) + base


def alinhar(forma, leitura):
    """友だち + ともだち -> 友[とも]だち; 食べました + たべました -> 食[た]べました."""
    if not RE_KANJI.search(forma) or not leitura:
        return forma
    partes = re.findall(f"[{KANJI}0-9０-９]+|[^{KANJI}0-9０-９]+", forma)
    padrao = "".join("(.+?)" if RE_KANJI.match(p) else re.escape(hira(p)) for p in partes)
    m = re.fullmatch(padrao, leitura)
    if not m:
        return f"{forma}[{leitura}]" if all(RE_KANJI.match(p) for p in partes) else forma + "{" + leitura + "}"
    g = iter(m.groups())
    return "".join(f"{p}[{next(g)}]" if RE_KANJI.match(p) else p for p in partes)


tagger = fugashi.Tagger()
# conjunções que o analisador parte em pedaços; "でも" só no começo da frase (nem 私でも, nem 日本でも)
JUNTAS = ("それから", "それでは", "それで", "それに", "それとも", "ですから", "だから", "けれども", "どうして", "どうやって")
INICIAIS = ("でも", "では", "じゃあ", "ですが", "だけど")


def analisar(frase):
    # 1. números com contador têm leitura própria e formam uma palavra só
    fixos = {}
    for m in RE_CONT.finditer(frase):
        # 一日中, 十分 (bastante) e palavras maiores ficam com o analisador
        if m.group(0) in ("十分", "一日") or (m.end() < len(frase) and re.match(f"[{KANJI}]", frase[m.end()]) and frase[m.end()] not in "前後半目位分間"):
            continue
        le = TROCAS.get(m.group(0)) or contado(m.group(1), m.group(2))
        if le:
            fixos[m.start()] = (m.end(), le)
    itens, pos = [], 0
    for w in tagger(frase):
        ini = frase.index(w.surface, pos)
        pos = ini + len(w.surface)
        f = w.feature
        itens.append([ini, w.surface, hira(f.kana or f.pron or ""), f.pos1, f.pos2 or "", f.orthBase or w.surface, f.cForm or "", f.lemma or ""])
    # 2. junta o que é uma palavra para quem estuda: 食べ+まし+た, 日本+語, お+茶, 友だち+たち
    out, i = [], 0
    while i < len(itens):
        ini, s, le, p1, p2, base, cf, lema = itens[i]
        inicio = ini == 0 or frase[ini - 1] in "。、？！「"
        junta = next((c for c in JUNTAS + (INICIAIS if inicio else ()) if frase.startswith(c, ini)), None)
        if junta:
            j = i
            while j < len(itens) and itens[j][0] + len(itens[j][1]) <= ini + len(junta):
                j += 1
            if j > i + 1 and itens[j - 1][0] + len(itens[j - 1][1]) == ini + len(junta):
                out.append([junta, junta, None, "接続詞"])
                i = j
                continue
        if ini in fixos:
            fim, lf = fixos[ini]
            j = i
            while j < len(itens) and itens[j][0] < fim:
                j += 1
            if itens[j - 1][0] + len(itens[j - 1][1]) == fim:
                out.append([frase[ini:fim], lf, None, "num"])
                i = j
                continue
        # palavra composta que tem leitura fixa
        for n in (4, 3, 2):
            comp = "".join(x[1] for x in itens[i:i + n])
            if len(itens) >= i + n and comp in TROCAS:
                out.append([comp, TROCAS[comp], None, p1])
                i += n
                break
        else:
            le = TROCAS.get(s, le) if not cf or cf == "*" else le
            ant = out[-1] if out else None
            if p1 == "接頭辞" and i + 1 < len(itens):
                prox = itens[i + 1]
                out.append([s + prox[1], le + (TROCAS.get(prox[1], prox[2])), prox[5] if prox[5] != prox[1] else None, prox[3]])
                i += 2
                continue
            verbal = ant and ant[3] in ("動詞", "形容詞", "助動詞", "vb")
            # じゃありません, ではない: a negativa de です é uma coisa só
            negando = ant and re.search("(?:じゃ|では)$", ant[0]) and base in ("ある", "ない", "無い")
            if ant and (negando or (s == "半" and ant[3] == "num") or (p1 == "助動詞" and verbal and (lema == "た" or s not in ("だ", "です", "でし", "だろう", "でしょう"))) or (p1 == "接尾辞" and ant[3] != "補助記号")
                        or (p1 == "助詞" and p2 == "接続助詞" and s in ("て", "で", "ば", "ちゃ", "じゃ") and verbal)
                        or (p1 == "動詞" and p2 == "非自立可能" and verbal and re.search("[てで]$", ant[0]))
                        or (verbal and base in ("ない", "無い") and re.search("[くたら]$", ant[0]) and p1 in ("形容詞", "助動詞") and ant[0].endswith("く"))
                        or (verbal and s.startswith(("すぎ", "過ぎ")))
                        or (p1 == "助動詞" and ant[0].endswith("ません") and s in ("でし", "でした"))
                        or (p1 == "助詞" and s == "は" and ant[0] == "で" and ant[3] == "助動詞" and i + 1 < len(itens) and itens[i + 1][5] in ("ある", "ない", "無い"))):
                ant[0] += s
                ant[1] += le
                if p1 in ("助動詞", "助詞", "動詞", "形容詞"):
                    ant[3] = "vb"
            else:
                out.append([s, le, base if base != s and p1 in ("動詞", "形容詞", "助動詞") else None, p1])
            i += 1
    return "|".join(alinhar(s, le) + (f">{b}" if b and b != s else "") for s, le, b, _ in out)


if __name__ == "__main__":
    print(json.dumps({t: analisar(t) for t in json.load(sys.stdin)}, ensure_ascii=False))
