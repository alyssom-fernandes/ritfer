# Ritfer: corta frases em japonês em palavras e calcula a leitura de cada uma (furigana).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
#
# Entrada (stdin): lista JSON de frases. Saída: {frase: "今日[きょう]|は|雨[あめ]|です|。"}
#   "|" separa as palavras; "漢字[かな]" é a leitura do trecho em kanji logo antes; "食[た]べました>食べる"
#   diz a forma de dicionário quando ela é outra (é por ela que se acha o verbete).
# Com --voz, a entrada é uma lista de [frase, corte feito à mão ou null] e a saída é o que a voz fala, em kana:
#   ["きょー わ みっか です 。"], na mesma ordem: は de partícula é わ, e a vogal longa leva ー.
# Analisador: MeCab (fugashi) com o UniDic lite (BSD/LGPL/GPL). As leituras que ele costuma errar para quem
# está começando estão em TROCAS; o que depende do sentido (方, 行った) o item resolve com "le".
import json
import re
import sys
import unicodedata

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
    "お婆さん": "おばあさん", "お爺さん": "おじいさん", "お兄ちゃん": "おにいちゃん", "お姉ちゃん": "おねえちゃん", "母さん": "かあさん", "父さん": "とうさん", "兄さん": "にいさん", "姉さん": "ねえさん", "家": "いえ", "町": "まち", "十分": "じゅうぶん", "市場": "いちば", "風": "かぜ", "側": "そば", "後": "あと", "中": "なか", "開く": "あく",
    "今日中": "きょうじゅう", "明日中": "あしたじゅう", "一日中": "いちにちじゅう", "中学校": "ちゅうがっこう", "階": "かい", "枚": "まい", "箱": "はこ", "米": "こめ", "歳": "さい", "通": "つう", "扇風機": "せんぷうき", "洗濯物": "せんたくもの", "洗面所": "せんめんじょ",
    "停留所": "ていりゅうじょ", "休憩所": "きゅうけいじょ", "御社": "おんしゃ", "川沿い": "かわぞい", "鶏肉": "とりにく", "豚汁": "とんじる", "餃子": "ぎょうざ", "一滴": "いってき", "一行": "いちぎょう", "月末": "げつまつ",
    "大通": "おおどおり", "大船": "おおふな", "三線": "さんしん", "奈良漬": "ならづけ", "雪吊り": "ゆきづり", "九十歳": "きゅうじゅっさい",
    "側": "がわ", "札": "ふだ", "お札": "おさつ", "角": "かど", "販売所": "はんばいじょ", "数": "かず", "半身揚げ": "はんみあげ", "何対何": "なんたいなん", "一部屋": "ひとへや", "何匹": "なんびき", "何時ごろ": "なんじごろ", "何時頃": "なんじごろ",
    "富士山": "ふじさん", "清水寺": "きよみずでら", "和菓子": "わがし", "和菓子屋": "わがしや", "座布団": "ざぶとん", "無沙汰": "ぶさた", "一晩": "ひとばん", "一晩中": "ひとばんじゅう", "光男": "みつお",
    "町中": "まちじゅう", "ご無沙汰": "ごぶさた", "高尾山": "たかおさん", "その節": "そのせつ", "小倉トースト": "おぐらとーすと", "烏丸通": "からすまどおり",
    # nomes de gente e de lugar dos textos, como o autor os lê
    "真理": "まり", "颯太": "そうた", "信夫": "のぶお", "伸子": "のぶこ", "武": "たけし", "純一": "じゅんいち", "潤": "じゅん", "透": "とおる", "航": "わたる", "陽子": "ようこ", "孝": "たかし", "満": "みのる",
    "樹": "いつき", "西田": "にしだ", "高山": "たかやま",
    "文雄": "ふみお", "麻里": "まり", "綾": "あや", "梓": "あずさ", "楓": "かえで", "浩": "ひろし", "宏": "ひろし", "大谷": "おおたに", "有紀": "ゆき", "勝": "まさる", "朱里": "あかり", "彩": "あや",
}
# as que se flexionam: a leitura do analisador trocada no radical (丸い não é まりい, nem 言う é ゆう)
RADICAIS = {"丸い": ("まり", "まる"), "言う": ("ゆ", "い"), "辛い": ("つら", "から"), "汚す": ("けが", "よご"), "描く": ("えが", "か"), "描ける": ("えが", "か"), "塗れる": ("まみ", "ぬ"), "抱く": ("いだ", "だ")}
# 中 depois do nome: o lugar ou o tempo inteiro (世界中 せかいじゅう); no resto, durante (仕事中 しごとちゅう)
JUU = {"世界", "一日", "1日", "一年", "1年", "一晩", "日本", "町", "街", "家", "国", "今日", "明日", "今年", "体", "部屋", "県", "市", "村", "島", "学校", "店", "会場", "顔", "年"}
# 人 depois do nome: a pessoa que faz aquilo (案内人 あんないにん); no resto, a gente de um lugar ou de um jeito (ブラジル人 じん)
NIN = {"案内", "管理", "世話", "保証", "料理", "通行", "見物", "弁護", "使用", "配達", "代理", "差出", "受取", "同居", "支配", "相談", "怪我", "苦労"}
# 何 antes destas é なに; antes das outras (で, と, の, です) é なん
NANI = ("を", "が", "も", "に", "へ", "から", "まで", "より", "か", "新聞", "色", "語", "県", "料理", "味", "線")


LADOS = "駅海山川北南東西右左上下前奥町店橋島港森空窓門"


def sufixo(s, le, antes):
    if s == "中":
        return "じゅう" if antes in JUU else "ちゅう"
    if s == "人":
        return "にん" if antes in NIN else "じん"
    if s == "日" and re.search(f"[{KANJI}ァ-ヶー]$", antes):
        return "び"  # 給料日まで
    if s == "味":
        return "み" if antes in ("真剣", "人間", "新鮮", "現実") else "あじ"
    return {"後": "ご", "行き": "ゆき"}.get(s, le)


# o som que muda no fim de um nome composto: 旅行会社 がいしゃ, 腕時計 どけい, 備品係 がかり, 巻き寿司 ずし
NO_FIM = {"会社": "がいしゃ", "時計": "どけい", "係": "がかり", "寿司": "ずし", "豆腐": "どうふ", "箱": "ばこ", "口": "ぐち"}
# a palavra de tempo não faz nome composto: 今日箱を開けた
TEMPO = "(?:今日|昨日|明日|今朝|今年|去年|毎日|毎朝|毎晩|先週|今週|来週|先月|今月|来月|最近|時々|以前|当時|全部|一度|一緒|結局|普段|突然|多分)$"


def pelo_lugar(s, le, p1, base, frase, ini):
    """O que só o resto da frase decide: 窓が開く あく e 本を開く ひらく, 道を通って とおって e 学校に通って かよって."""
    antes, depois = re.split("[。、？！「」]", frase[:ini])[-1], frase[ini + len(s):]
    # o que abre numa estação do ano ou num ano inaugura: 来年の春に開く é ひらく
    if base == "開く" and le.startswith("ひら") and "を" not in antes and not depois.startswith("れ") and not re.search("[春夏秋冬年]に$", antes):
        return "あ" + le[2:]
    if s.startswith("通っ") and le[:2] in ("かよ", "とお"):
        return ("かよ" if re.search("[にへ]$|(?:年|か月|ヶ月|週間?|毎日|毎週|毎朝)(?:も|近く|ほど|くらい|ぐらい|以上|間)*$", antes) else "とお") + le[2:]
    if s.startswith("行っ") and le.startswith("おこな") and "を" not in antes:
        return "い" + le[3:]
    if s == "牛" and re.search("(?:飛騨|神戸|松阪|近江|米沢|但馬|仙台|前沢|佐賀|宮崎|国産|黒毛)$", antes):
        return "ぎゅう"
    if s == "間" and p1 != "接尾辞":
        return "ま" if antes.endswith("いつの") or re.match("を(?:置|あけ|空)|が(?:悪|持)", depois) else "あいだ" if re.search("[のるたい]$", antes) else le
    if s == "後" and antes.endswith("その"):
        return "ご" if re.match("[、。のは]", depois) else "あと"
    if s in NO_FIM and re.search(f"[{KANJI}ァ-ヶー]$|(?:覚まし|巻き|押し|置き|握り|掛け)$", antes) and not re.search("[お御同当両前]$|さん$|" + TEMPO, antes):
        return NO_FIM[s]
    if s == "数" and re.match("(?:[かヶカ]月|日|年|回|人|分|時間|週間|百|千|十|万|枚|本|個|秒|名|種)", depois):
        return "すう"
    if s == "札" and antes.endswith("円"):
        return "さつ"
    if s == "角" and antes.endswith("鹿の"):
        return "つの"
    if s == "額" and (frase == s or re.match("に(?!入れ|飾)|の(?:汗|傷|しわ)|を(?:拭|ふ|ぶつ)|が(?:広|熱)", depois)):
        return "ひたい"
    if s == "月" and re.match(N + "(?:円|回)", depois) and not re.search("[0-9０-９一二三四五六七八九十何毎今来先]$", antes):
        return "つき"
    if s == "通" and p1 in ("名詞", "接尾辞") and re.search(f"[{KANJI}]$", antes) and not re.search(N + "$|何$", antes):
        return "どおり"
    return None
KANJI = r"\u3400-\u9fff\uf900-\ufaff々〆ヵヶ"
RE_KANJI = re.compile(f"[{KANJI}0-9０-９]")
NUM = {"0": "", "1": "いち", "2": "に", "3": "さん", "4": "よん", "5": "ご", "6": "ろく", "7": "なな", "8": "はち", "9": "きゅう"}
KNUM = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9}


def hira(t):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in t)


def valor(s):
    """二十三 ou 23 -> 23; None quando não é número simples."""
    s = s.translate(str.maketrans("０１２３４５６７８９", "0123456789", ",，"))
    if s.isdigit():
        return int(s)
    total, atual = 0, 0
    for c in s:
        if c in KNUM:
            atual = KNUM[c]
        elif c.isdigit():  # 2万1千
            atual = atual * 10 + int(c)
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
        out += {1: "いっせん" if out else "せん", 3: "さんぜん", 8: "はっせん"}.get(m, NUM[str(m)] + "せん")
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
    "度": ("ど", {}), "倍": ("ばい", {}), "秒": ("びょう", {}), "人前": ("にんまえ", {4: ("よ", "にんまえ")}), "泊": P("はく", "ぱく", "ぱく"), "号": ("ごう", {}), "号室": ("ごうしつ", {}), "年間": ("ねんかん", {4: ("よ", "ねんかん")}), "日間": ("にちかん", {}), "曲": P("きょく", "きょく"), "通": ("つう", {1: ("いっ", "つう"), 8: ("はっ", "つう"), 0: ("じゅっ", "つう")}),
}
# os de contagem antiga só mudam em 1 e 2, e os da caixa ainda pegam o som forte
CONT.update({"件": P("けん", "けん"), "羽": ("わ", {}), "条": ("じょう", {}), "皿": ("さら", {}), "袋": ("ふくろ", {}), "箱": ("はこ", {3: ("さん", "ぱこ"), 6: ("ろっ", "ぱこ"), 8: ("はっ", "ぱこ"), 0: ("じゅっ", "ぱこ")}),
             "キロ": ("きろ", {0: ("じゅっ", "きろ")}), "ページ": ("ぺーじ", {0: ("じゅっ", "ぺーじ")}), "パーセント": ("ぱーせんと", {0: ("じゅっ", "ぱーせんと")}), "ポイント": ("ぽいんと", {0: ("じゅっ", "ぽいんと")}),
             "日間": ("にちかん", {}), "部屋": ("へや", {}), "センチ": ("せんち", {1: ("いっ", "せんち"), 8: ("はっ", "せんち"), 0: ("じゅっ", "せんち")}),
             "周年": ("しゅうねん", {1: ("いっ", "しゅうねん"), 8: ("はっ", "しゅうねん"), 0: ("じゅっ", "しゅうねん")}), "周": ("しゅう", {1: ("いっ", "しゅう"), 8: ("はっ", "しゅう"), 0: ("じゅっ", "しゅう")}),
             "トン": ("とん", {1: ("いっ", "とん"), 8: ("はっ", "とん"), 0: ("じゅっ", "とん")}), "さい": CONT["歳"]})
ANTIGOS = ("皿", "袋", "箱", "晩", "部屋")
DIAS = {1: "ついたち", 2: "ふつか", 3: "みっか", 4: "よっか", 5: "いつか", 6: "むいか", 7: "なのか", 8: "ようか", 9: "ここのか", 10: "とおか", 14: "じゅうよっか", 20: "はつか", 24: "にじゅうよっか"}
TSU = {1: "ひとつ", 2: "ふたつ", 3: "みっつ", 4: "よっつ", 5: "いつつ", 6: "むっつ", 7: "ななつ", 8: "やっつ", 9: "ここのつ"}
N = r"(?:[0-9０-９]+(?:[,，][0-9０-９]{3})+|[0-9０-９〇一二三四五六七八九十百千万]+)"
RE_CONT = re.compile("(" + N + ")(" + "|".join(sorted([*CONT, "日", "つ"], key=len, reverse=True)) + ")")


def contado(num, c):
    n = valor(num)
    if n is None:
        return None
    if c == "つ":
        return TSU.get(n)
    if c == "日":
        return DIAS.get(n) or numero(n) + "にち"
    if c == "日間" and n in DIAS:
        return ("いちにち" if n == 1 else DIAS[n]) + "かん"
    if c in ANTIGOS and n in (1, 2):
        return {1: "ひと", 2: "ふた"}[n] + CONT[c][0]
    # 300個 さんびゃっこ, 100本 ひゃっぽん
    if n % 100 == 0 and n % 1000 and CONT.get(c) and CONT[c][1].get(0) and CONT[c][1][0][1][0] in "かけこぱぴぷぺぽ" and c not in ("箱", "キロ", "ページ", "パーセント", "ポイント"):
        return numero(n)[:-1] + "っ" + CONT[c][1][0][1]
    # o quarto 302 se diz algarismo por algarismo, com まる no zero
    if c == "号室" and re.fullmatch("[1-9]0[1-9]", str(n)):
        return "".join(NUM[x] or "まる" for x in str(n)) + CONT[c][0]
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
    # 4,000円: o número e o contador se leem como uma coisa só
    if re.fullmatch(f"[0-9０-９]+(?:[,，][0-9０-９]+)+[{KANJI}]+", forma):
        return forma + "{" + leitura + "}"
    partes = re.findall(f"[{KANJI}0-9０-９]+|[^{KANJI}0-9０-９]+", forma)
    padrao = "".join("(.+?)" if RE_KANJI.match(p) else re.escape(hira(p)) for p in partes)
    m = re.fullmatch(padrao, leitura)
    if not m:
        return f"{forma}[{leitura}]" if all(RE_KANJI.match(p) for p in partes) else forma + "{" + leitura + "}"
    g = iter(m.groups())
    return "".join(f"{p}[{next(g)}]" if RE_KANJI.match(p) else p for p in partes)


# os contadores escritos em kana, que o analisador parte ao meio: 本がいっさつあります, はっぴゃく
EM_KANA = sorted({x for x in [*DIAS.values(), *TSU.values(), "さんびゃく", "ろっぴゃく", "はっぴゃく", *(contado(str(n), c) for c in CONT for n in range(1, 11))] if x and re.fullmatch("[ぁ-ゖー]{3,}", x)}, key=len, reverse=True)
RE_KANA = re.compile("(?:^|(?<=[がをはにも、。]))(?:" + "|".join(EM_KANA) + ")(?=$|[のをとがだで。、い]|あり|くだ|[食飲買借読電乗行来会見聞言使試練確変])")

tagger = fugashi.Tagger()
# conjunções que o analisador parte em pedaços; "でも" só no começo da frase (nem 私でも, nem 日本でも)
JUNTAS = ("それから", "それでは", "それで", "それに", "それとも", "ですから", "だから", "けれども", "どうして", "どうやって")
INICIAIS = ("でも", "では", "じゃあ", "ですが", "だけど")


VOGAL = {v: linha for v, linha in {"a": "あかさたなはまやらわがざだばぱぁゃ", "i": "いきしちにひみりぎじぢびぴぃ", "u": "うくすつぬふむゆるぐずづぶぷぅゅゔ", "e": "えけせてねへめれげぜでべぺぇ", "o": "おこそとのほもよろをごぞどぼぽぉょ"}.items()}
DE_VOGAL = {c: v for v, linha in VOGAL.items() for c in linha}


def falada(le):
    """Uma leitura como se fala: とうきょう é とーきょー, せんせい é せんせー, おおきい é おーきー."""
    out = ""
    for c in le:
        v = DE_VOGAL.get(out[-1:]) if out else None
        out += "ー" if (c == "う" and v in ("o", "u")) or (c == "い" and v in ("e", "i")) or (c, v) in (("あ", "a"), ("え", "e"), ("お", "o")) else c
    return out


def analisar(frase):
    # a lacuna de um exercício separa duas frases para o analisador
    if "___" in frase:
        lados = re.split("(_{3,})", frase)
        return "|".join(p if p[0] == "_" else analisar(p) for p in lados if p)
    return "|".join(alinhar(s, le) + (f">{b}" if b and b != s else "") for s, le, b, _, _ in cortar(frase))


# letras e unidades escritas em latim, como se dizem em japonês
LETRAS = dict(zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ", "えー びー しー でぃー いー えふ じー えいち あい じぇー けー える えむ えぬ おー ぴー きゅー あーる えす てぃー ゆー ぶい だぶりゅー えっくす わい ぜっと".split()))
LATIM = {"cm": "せんち", "mm": "みり", "km": "きろ", "kg": "きろ", "m": "めーとる", "g": "ぐらむ", "%": "ぱーせんと", "％": "ぱーせんと", "℃": "ど", "Wi-Fi": "わいふぁい", "OK": "おーけー"}


def chata(t):
    """A leitura para comparar: só os sons, sem espaço, com a vogal longa por extenso e as partículas como se escrevem ou
    como se dizem (は e わ, を e お) valendo o mesmo."""
    out = ""
    for c in re.sub("[^ぁ-ゖー]", "", hira(t)).translate(str.maketrans("をづぢはへ", "おずじわえ")):
        v = DE_VOGAL.get(out[-1:]) if out else None
        out += {"a": "あ", "i": "い", "u": "う", "e": "え", "o": "お"}[v] if c == "ー" and v else "お" if c == "う" and v == "o" else "え" if c == "い" and v == "e" else c
    return out


PEQUENA = re.compile("[ぁぃぅぇぉゃゅょ]")


def pronuncia(frase, corte=None, mao=None):
    """O que a voz fala, palavra por palavra. O corte feito à mão manda onde é diferente do analisador. `mao` é a leitura
    escrita com o item (telefone algarismo por algarismo): só vale onde diz outra coisa, porque em kana não se vê onde a
    palavra acaba (え|き|から|わ|っぷん)."""
    if mao:
        # a leitura à mão também passa pelo analisador, que em kana solto troca a palavra (かう vira こう): vale a comparação
        # com o que está escrito nela, e só depois com o que o analisador fez dela
        nossa, dela = pronuncia(frase, corte), pronuncia(mao)
        if chata(nossa) in (chata(mao), chata(dela)):
            return nossa
        return dela if RE_KANJI.search(mao) or chata(dela) == chata(mao) else falada(hira(mao))
    frase = re.sub("[①-⑳]", lambda m: f"{ord(m.group()) - 0x245F}、", re.sub("[【】]", "", frase.replace("___", "")).replace("○", "まる"))
    fala, onde = [], 0
    for s, le, _, _, pr in cortar(frase):
        onde = frase.index(s, onde)
        dito = "".join(pr) or s
        # はっぴゃくえん partido em はっぴ|ゃ|くえん: o analisador lê a letra pequena sozinha como a grande
        if PEQUENA.search(hira(s)) and re.fullmatch("[ぁ-ゖァ-ヶー]+", s) and not PEQUENA.search(hira(dito)):
            dito = falada(hira(s))
        fala.append((onde, onde + len(s), hira(le or s), dito))
        onde += len(s)
    if len(fala) > 1 and re.fullmatch("[ぁ-ゖァ-ヶー]{2,9}", frase) and not re.search("を|[はへ]$", frase) and not any(x[3] in ("ワ", "エ", "わ", "え") for x in fala):
        return falada(hira(frase))
    if corte:
        meus, onde = [], 0
        for p in corte.replace("___", "").split("|"):
            p = p.split(">")[0]
            s = re.sub(r"\[[^\]]*\]|\{[^}]*\}", "", p)
            le = hira(p[p.index("{") + 1:p.index("}")] if "{" in p else re.sub(f"[{KANJI}0-9０-９]+\\[([^\\]]*)\\]", r"\1", p))
            fim = onde + len(s)
            trecho = [x for x in fala if x[0] >= onde and x[1] <= fim]
            # onde o corte diz o mesmo que o analisador, vale a pronúncia dele
            if trecho and trecho[0][0] == onde and trecho[-1][1] == fim and "".join(x[2] for x in trecho) == le:
                meus += trecho
            elif s:
                meus.append((onde, fim, le, {"は": "わ", "へ": "え", "を": "お"}.get(s) or falada(le)))
            onde = fim
        fala = meus
    out = []
    for _, _, _, pr in fala:
        pr = hira(pr)
        if re.fullmatch("[0-9０-９,，]+", pr) and valor(pr) is not None:
            pr = falada(numero(valor(pr)))
        elif pr in LATIM or re.fullmatch("[A-ZＡ-Ｚ]+", pr):
            pr = LATIM.get(pr) or "".join(LETRAS[c] for c in unicodedata.normalize("NFKC", pr))
        out.append(pr)
    return " ".join(x for x in out if x.strip())


def cortar(frase):
    # 1. números com contador têm leitura própria e formam uma palavra só
    fixos = {}
    for m in RE_CONT.finditer(frase):
        # 十分 (bastante) e as palavras maiores (三日月) ficam com o analisador: só vale se ele também corta ali
        if m.group(0) in ("十分", "一日") and not re.match("の[一二三四五六七八九]|[後前間]", frase[m.end():]):
            continue
        n, depois = valor(m.group(1)), frase[m.end():]
        # 第3日曜日: o 日 é da palavra seguinte
        if m.group(2) == "日" and depois.startswith("曜"):
            continue
        if m.group(2) == "分" and re.match("の[0-9０-９一二三四五六七八九十]", depois):
            le = numero(n) + "ぶん"  # 三分の一
        elif m.group(2) == "日" and n == 1 and not re.search("月の?$", frase[:m.start()]) and not re.match("の[夜朝昼午]", depois):
            le = "いちにち"  # 1日に6回; em 9月1日 e 今月の1日 é ついたち
        else:
            le = (m.group(0) != "十分" and TROCAS.get(m.group(0))) or contado(m.group(1), m.group(2))
        if le:
            fixos[m.start()] = (m.end(), le)
    for m in RE_KANA.finditer(frase):
        fixos.setdefault(m.start(), (m.end(), m.group()))
    itens, pos = [], 0
    # 3日休みたい: o analisador junta 日休; o contador acaba onde a conta diz (三日月 é uma palavra só e fica)
    cortes, cru = [], [(w.surface) for w in tagger(frase)]
    onde = 0
    for x in cru:
        a, onde = frase.index(x, onde), frase.index(x, onde) + len(x)
        cortes += [fim for i0, (fim, _) in fixos.items() if i0 < a < fim < onde]
    dividida = "".join(c + (" " if i + 1 in cortes else "") for i, c in enumerate(frase)) if cortes else frase
    for w in tagger(dividida):
        ini = frase.index(w.surface, pos)
        pos = ini + len(w.surface)
        f = w.feature
        itens.append([ini, w.surface, hira(f.kana or f.pron or ""), f.pos1, f.pos2 or "", f.orthBase or w.surface, f.cForm or "", f.lemma or "", hira(f.pron or f.kana or w.surface)])
    # 2. junta o que é uma palavra para quem estuda: 食べ+まし+た, 日本+語, お+茶, 友だち+たち
    out, i = [], 0
    while i < len(itens):
        ini, s, le, p1, p2, base, cf, lema, pr = itens[i]
        dela = le
        inicio = ini == 0 or frase[ini - 1] in "。、？！「"
        junta = next((c for c in JUNTAS + (INICIAIS if inicio else ()) if frase.startswith(c, ini)), None)
        if junta:
            j = i
            while j < len(itens) and itens[j][0] + len(itens[j][1]) <= ini + len(junta):
                j += 1
            if j > i + 1 and itens[j - 1][0] + len(itens[j - 1][1]) == ini + len(junta):
                out.append([junta, junta, None, "接続詞", [falada(junta[:-1] + "わ" if junta.endswith("は") else junta)]])
                i = j
                continue
        if ini in fixos:
            fim, lf = fixos[ini]
            j = i
            while j < len(itens) and itens[j][0] < fim:
                j += 1
            if itens[j - 1][0] + len(itens[j - 1][1]) == fim:
                out.append([frase[ini:fim], lf, None, "num", [falada(lf)]])
                i = j
                continue
        # palavra composta que tem leitura fixa
        for n in (4, 3, 2):
            comp = "".join(x[1] for x in itens[i:i + n])
            if len(itens) >= i + n and comp in TROCAS:
                out.append([comp, TROCAS[comp], None, p1, [falada(TROCAS[comp])]])
                i += n
                break
        else:
            ant = out[-1] if out else None
            antes = itens[i - 1][1] if i else ""
            if p1 == "接尾辞":
                le = sufixo(s, le, ant[0] if ant and ant[3] == "num" else antes)
            elif s == "何":
                le = "なに" if i + 1 < len(itens) and (itens[i + 1][1] in NANI or itens[i + 1][3] == "動詞") else "なん"
            elif s == "方" and p1 == "名詞":
                # a pessoa (かた); o lado ou a comparação (ほう) têm sinais à volta
                prox = "".join(x[1] for x in itens[i + 1:i + 2])
                atras, adiante = frase[:ini], frase[ini + 1:]
                melhor = re.match("が(?:[^、。]{0,6}?)(?:いい|よ[いかくさ]|良|まし|安|早|速|楽|便利|好き|かわい|大切|おいし|きれい|大き|小さ|高|暖|涼)", adiante)
                le = "ほう" if (prox == "が" and "より" in frase) or re.search("[こそあど]っちの$", atras) or (melhor and re.search("(?:[ただる]|ない|[こそあど]ちらの)$", atras)) \
                    or (prox in ("に", "へ") and re.search("(?:[良悪好]い|いい|よい|わるい)$", atras)) or (prox in ("へ", "に", "から", "を") and re.search(f"(?<!以)[{LADOS}]の$", frase[:ini])) else "かた"
            elif base in RADICAIS and le.startswith(RADICAIS[base][0]):
                le = RADICAIS[base][1] + le[len(RADICAIS[base][0]):]
            elif (not cf or cf == "*") and p1 != "接頭辞":
                le = TROCAS.get(s, le)
            le = pelo_lugar(s, le, p1, base, frase, ini) or le
            if le != dela:
                pr = falada(le)
            if re.fullmatch("[ぁ-ゖァ-ヶー]{2,}", s) and hira(s) != le and p1 != "助詞":
                le, pr = hira(s), falada(hira(s))
            # verbo em kana: na forma do dicionário o う do fim se diz う (おもう); no convite, alonga (しよー). O ならう que o
            # analisador lê なろー, à antiga, se diz como se escreve
            if (p1 == "動詞" or base == "なり") and re.fullmatch("[ぁ-ゖ]+う", s):
                pr = falada(s[:-1]) + ("う" if cf.startswith(("終止形", "連体形")) else falada(s)[-1])
            if s in ("言う", "いう", "云う"):
                pr = "ゆー"
            # 月曜日, 誕生日, 給料日: uma palavra só, e o 日 vira び
            if s == "日" and p1 == "名詞" and ant and ant[3] == "名詞" and re.search(f"[{KANJI}]$", ant[0]):
                ant[0] += s
                ant[1] += "び"
                ant[4].append("び")
                i += 1
                continue
            # 一、二、三: contar em voz alta
            if re.fullmatch("[一二三四五六七八九十](?:、[一二三四五六七八九十])+", s):
                for c in s:
                    out.append([c, {"一": "いち", "二": "に", "三": "さん", "四": "し", "五": "ご", "六": "ろく", "七": "しち", "八": "はち", "九": "きゅう", "十": "じゅう"}.get(c, c), None, "名詞" if c != "、" else "補助記号", [falada({"一": "いち", "二": "に", "三": "さん", "四": "し", "五": "ご", "六": "ろく", "七": "しち", "八": "はち", "九": "きゅう", "十": "じゅう"}.get(c, c))]])
                i += 1
                continue
            if p1 == "接頭辞" and i + 1 < len(itens) and itens[i + 1][0] in fixos and s not in "おご御第":
                out.append([s, le, None, p1, [pr]])
                i += 1
                continue
            if p1 == "接頭辞" and i + 1 < len(itens):
                prox = itens[i + 1]
                if re.fullmatch("[0-9０-９]+", prox[1]):
                    prox = [*prox[:2], numero(valor(prox[1])), *prox[3:8], falada(numero(valor(prox[1])))]
                out.append([s + prox[1], le + (TROCAS.get(prox[1], prox[2])), prox[5] if prox[5] != prox[1] else None, prox[3], [pr, falada(TROCAS[prox[1]]) if prox[1] in TROCAS else prox[8]]])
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
                ant[4].append(pr)
                if p1 in ("助動詞", "助詞", "動詞", "形容詞"):
                    ant[3] = "vb"
            else:
                out.append([s, le, base if base != s and p1 in ("動詞", "形容詞", "助動詞") else None, p1, [pr]])
            i += 1
    return out


if __name__ == "__main__":
    if "--voz" in sys.argv:
        print(json.dumps([pronuncia(*x) for x in json.load(sys.stdin)], ensure_ascii=False))
    else:
        print(json.dumps({t: analisar(t) for t in json.load(sys.stdin)}, ensure_ascii=False))
