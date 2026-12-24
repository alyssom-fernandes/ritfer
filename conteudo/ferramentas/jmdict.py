"""Ritfer: as palavras que o dicionário do japonês precisa ter, com a leitura de cada uma.

São as do nosso conteúdo (textos, prática, frases) e as 15.000 mais comuns, na forma de dicionário: o wordfreq conta
pedaços (終わっ, 進ん). Leituras e sentidos em inglês do JMdict (EDRDG, CC BY-SA 4.0), que se baixa de
http://ftp.edrdg.org/pub/Nihongo/JMdict_e.gz para dados/acervo/linguas/japones/; para atualizar, baixe de novo e rode:
  python conteudo/ferramentas/jmdict.py
Sai em conteudo/ja/dados/ (fora do git):
  alvo.json     [{w, le, de: "conteudo"|"comum", n, rank, pri, sentidos: [{pos, en}], tem}], na ordem de importância
  nossas.json   {formas: {palavra: a do verbete}, nomes: {palavra: [leitura, "pessoa"|"lugar"|"nome"]}, sobra: [...]}
                as do conteúdo que o JMdict não traz assim: 買える é 買う, お城 é 城, 健太さん é nome de pessoa
Precisa antes de: lingua.mjs ja frases dicionario; montar-lingua.mjs ja falas --todas.

Copyright (C) 2026 Alyssom Fernandes
Licença: GNU AGPL-3.0-or-later
"""
import gzip
import json
import os
import re
import sys
from collections import Counter, defaultdict
from xml.etree import ElementTree as ET

sys.stdout.reconfigure(encoding="utf-8")
from leituras import RE_KANJI, cortar, hira, tagger  # noqa: E402

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..") + "/"
bruto = gzip.open(R + "dados/acervo/linguas/japones/JMdict_e.gz", "rt", encoding="utf-8").read()
# as entidades (&n; &v5r;) viram o próprio nome
bruto = re.sub(r"<!DOCTYPE.*?\]>", "", bruto, flags=re.S)
bruto = re.sub(r"&(?!amp;|lt;|gt;|quot;|apos;|#)([\w-]+);", r"\1", bruto)
JM, porforma = [], defaultdict(list)
for e in ET.fromstring(bruto).iter("entry"):
    ks = [(k.findtext("keb"), [p.text for p in k.findall("ke_pri")], [i.text for i in k.findall("ke_inf")]) for k in e.findall("k_ele")]
    rs = [(r.findtext("reb"), [p.text for p in r.findall("re_pri")], [x.text for x in r.findall("re_restr")]) for r in e.findall("r_ele")]
    pos, sent = [], []
    for s in e.findall("sense"):
        pos = [p.text for p in s.findall("pos")] or pos
        misc = [m.text for m in s.findall("misc")]
        sent.append({"pos": pos, "misc": misc, "en": [g.text for g in s.findall("gloss") if g.text and not g.get("g_type")],
                     "so": [x.text for x in s.findall("stagk")] + [x.text for x in s.findall("stagr")]})
    i = len(JM)
    JM.append({"k": ks, "r": rs, "s": sent})
    for f, _, inf in ks:
        porforma[f].append((i, "K", bool(set(inf) & {"rK", "sK", "oK", "iK"})))
    for f, _, _ in rs:
        porforma[f].append((i, "R", False))
print(len(JM), "verbetes do JMdict", flush=True)


def prioridade(i, forma):
    e = JM[i]
    p = {x for f, ps, _ in e["k"] + e["r"] if f == forma for x in ps}
    n = min([int(x[2:]) for x in p if x.startswith("nf")] or [60])
    return (0 if p & {"ichi1", "news1", "spec1", "gai1"} else 1, n)


def verbete(forma, leitura=None):
    """O verbete do JMdict de uma forma escrita; pela leitura, se há mais de um."""
    c = [(i, t, r) for i, t, r in porforma.get(forma, [])]
    # em kana, só vale o verbete que se escreve em kana (sem kanji, ou "uk")
    if not RE_KANJI.search(forma):
        em_kana = [(i, t, r) for i, t, r in c if not JM[i]["k"] or any("uk" in s["misc"] for s in JM[i]["s"])]
        c = em_kana or c
    if leitura:
        c = [(i, t, r) for i, t, r in c if any(hira(x[0]) == hira(leitura) for x in JM[i]["r"])] or c
    return min(c, key=lambda x: (x[2], prioridade(x[0], forma), x[0]))[0] if c else None


conta, leituras = Counter(), defaultdict(Counter)
textos = [json.loads(x)["t"] for x in open(R + "conteudo/ja/audio/todas.jsonl", encoding="utf-8")]
textos += [x.split("\t")[0] for x in open(R + "conteudo/ja/dados/frases.tsv", encoding="utf-8").read().split("\n")[1:] if x.strip()]
for t in dict.fromkeys(textos):
    try:
        for s, le, b, p1, _ in cortar(t):
            w = b or s
            if p1 in ("num", "補助記号", "記号", "空白") or not re.search("[ぁ-ゖァ-ヶ一-鿿々]", w):
                continue
            conta[w] += 1
            if not b:
                leituras[w][hira(le or "")] += 1
    except Exception as erro:
        print("não cortou:", t[:40], erro)
print(len(conta), "palavras no conteúdo", flush=True)

F = json.load(open(R + "conteudo/ja/dados/frequencia.json", encoding="utf-8"))
rank = {}
for i, w in enumerate(F):
    if not re.fullmatch("[ぁ-ゖァ-ヶー一-鿿々]+", w):
        continue
    x = tagger(w)
    base = w if porforma.get(w) and not (len(x) == 1 and x[0].feature.pos1 in ("動詞", "形容詞", "助動詞") and x[0].feature.orthBase != w) else (x[0].feature.orthBase or w) if len(x) == 1 else None
    if base and base not in rank and porforma.get(base):
        rank[base] = i
D = json.load(open(R + "conteudo/ja/dados/dicionario.json", encoding="utf-8"))
FEIO = {"vulg", "X", "arch", "obs", "rare", "derog", "net-sl", "poet", "hist", "obsc"}
saida, fora = [], []
ordem = [(w, "conteudo", n) for w, n in conta.most_common()] + [(w, "comum", i) for w, i in sorted(rank.items(), key=lambda x: x[1])]
vistos = set()
for w, de, n in ordem:
    if w in vistos:
        continue
    vistos.add(w)
    le = leituras[w].most_common(1)[0][0] if leituras.get(w) else None
    i = verbete(w, le)
    if i is None:
        fora.append((w, de, n))
        continue
    e = JM[i]
    sent = [s for s in e["s"] if (not s["so"] or w in s["so"] or le in s["so"]) and s["en"] and not set(s["misc"]) & FEIO]
    if not sent:
        continue
    r = next((r[0] for r in e["r"] if le and hira(r[0]) == hira(le)), None) or next((r[0] for r in e["r"] if not r[2] or w in r[2]), e["r"][0][0])
    saida.append({"w": w, "le": r, "de": de, "n": n, "rank": rank.get(w), "pri": prioridade(i, w)[0] == 0, "sentidos": [{"pos": s["pos"], "en": s["en"][:4]} for s in sent[:4]], "tem": any(s.get("pt") for s in D.get(w, {}).get("s", []))})
json.dump(saida, open(R + "conteudo/ja/dados/alvo.json", "w", encoding="utf-8"), ensure_ascii=False)

# ------------------------------------------------------- as nossas que o JMdict não traz assim
tem = {x["w"] for x in saida}
VERBO = {**dict(zip("えけせてねべめれげ", "うくすつぬぶむるぐ"))}
DEPOIS = ["屋さん", "さん", "ちゃん", "くん", "たち", "だらけ", "らしい", "らしく", "じゃない", "でしょ", "なら", "べき", "行き", "君", "様", "氏", "達", "中", "用", "代", "屋", "後", "前"]
ANTES = ["お", "ご", "御", "何", "約", "当", "今", "全"]


def ha(w):
    return w in tem or verbete(w) is not None


def da_base(w):
    """A palavra de que esta é forma: 買える → 買う, お城 → 城, 店員さん → 店員."""
    if len(w) > 2 and w[-1] == "る" and w[-2] in VERBO and ha(w[:-2] + VERBO[w[-2]]) and any(p.startswith("v5") for s in JM[verbete(w[:-2] + VERBO[w[-2]])]["s"] for p in s["pos"]):
        return w[:-2] + VERBO[w[-2]]
    for f in DEPOIS:
        if w.endswith(f) and len(w) > len(f) and ha(w[:-len(f)]):
            return w[:-len(f)]
    for f in ANTES:
        if w.startswith(f) and len(w) > len(f) and ha(w[len(f):]):
            return w[len(f):]
    return None


# nome de gente que também é palavra: 陸くん não é "terra"
GENTE = set("誠 梓 杏 満 孝 陸 茜 さくら 樹 尚 諒 実 葵 綾 勝 真理 花 るり 弥生 楓 アナ 林 勇気 森 原 岸 薫 彩".split())
formas, nomes, sobra = {}, {}, []
TIPO = {"人名": "pessoa", "地名": "lugar"}
for w, de, n in fora:
    if de != "conteudo":
        continue
    nua = re.sub("(さんさん|さん|ちゃん|くん|君|様|氏)$", "", w) or w
    x = tagger(nua)
    # a leitura do corte, que tem os nomes conferidos (颯太 é そうた, 信夫 é のぶお)
    lida = re.sub("(さんさん|さん|ちゃん|くん|さま|し)$", "", leituras[w].most_common(1)[0][0]) if nua != w and leituras.get(w) else leituras[w].most_common(1)[0][0] if leituras.get(w) else ""
    if w in ("ご担当者様", "ホテル様", "会長様", "何名様", "ザ様"):
        formas[w] = {"ご担当者様": "担当者", "ホテル様": "ホテル", "会長様": "会長", "何名様": "何名"}.get(w, "様")
    elif nua != w and nua in GENTE:
        nomes[w] = [lida or nua, "pessoa"]
    elif re.fullmatch("(第|約)[0-9]+", w):
        formas[w] = w[0]
    elif all(t.feature.pos2 == "固有名詞" for t in x):
        le = "".join(hira(t.feature.kana or t.surface) for t in x)
        nomes[w] = [lida or le if RE_KANJI.search(nua) else nua, TIPO.get(x[0].feature.pos3, "nome")]
    elif (b := da_base(w)):
        formas[w] = b
    elif nua != w and nua not in tem:
        nomes[w] = [lida or nua, "pessoa"]
    else:
        sobra.append((w, n))
json.dump({"formas": formas, "nomes": nomes, "sobra": sobra}, open(R + "conteudo/ja/dados/nossas.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
print("do conteúdo:", sum(x["de"] == "conteudo" for x in saida), "no JMdict;", len(formas), "são formas,", len(nomes), "são nomes,", len(sobra), "sobram")
