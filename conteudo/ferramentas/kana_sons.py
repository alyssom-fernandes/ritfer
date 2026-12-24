"""Ritfer: da leitura em kana para os sons.

A leitura chega pronta e separada em palavras, como leituras.py a escreve: "あさ しちじ 、 けんたさん わ いきます 。".
  sons(leitura)     os sinais com que a voz japonesa do Kokoro-82M aprendeu a falar
  fonemas(leitura)  os fonemas que o reconhecedor de sons escreve (banca-vozes.py, falar.py), para comparar

A tabela de sons() e as regras do ん, do っ e dos espaços são adaptadas do cutlet, de Paul O'Leary McCann (MIT), na
versão do misaki, de hexgrad (Apache-2.0), que é a que preparou os textos do treino do Kokoro. Lá quem decide a leitura
do kanji é a biblioteca; aqui, a nossa, conferida.

Copyright (C) 2026 Alyssom Fernandes
Licença: GNU AGPL-3.0-or-later
"""
import re

SONS = dict(zip(
    "ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞただちぢつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽ"
    "まみむめもゃやゅゆょよらりるれろゎわゐゑをゔゕゖ",
    ("a a i i ɯ ɯ e e o o ka ɡa kʲi ɡʲi kɯ ɡɯ ke ɡe ko ɡo sa ʣa ɕi ʥi sɨ zɨ se ʣe so ʣo ta da ʨi ʥi ʦɨ zɨ te de to do na ɲi nɯ ne no "
     "ha ba pa çi bʲi pʲi ɸɯ bɯ pɯ he be pe ho bo po ma mʲi mɯ me mo ja ja jɯ jɯ jo jo ɾa ɾʲi ɾɯ ɾe ɾo βa βa i e o vɯ ka ke").split()))
JUNTOS = dict(x.split("=") for x in (
    "いぇ=je うぃ=βi うぇ=βe うぉ=βo きぇ=kʲe きゃ=kʲa きゅ=kʲɨ きょ=kʲo ぎゃ=ɡʲa ぎゅ=ɡʲɨ ぎょ=ɡʲo くぁ=kᵝa くぃ=kᵝi くぇ=kᵝe くぉ=kᵝo "
    "ぐぁ=ɡᵝa ぐぃ=ɡᵝi ぐぇ=ɡᵝe ぐぉ=ɡᵝo しぇ=ɕe しゃ=ɕa しゅ=ɕɨ しょ=ɕo じぇ=ʥe じゃ=ʥa じゅ=ʥɨ じょ=ʥo ちぇ=ʨe ちゃ=ʨa ちゅ=ʨɨ ちょ=ʨo "
    "ぢゃ=ʥa ぢゅ=ʥɨ ぢょ=ʥo つぁ=ʦa つぃ=ʦʲi つぇ=ʦe つぉ=ʦo てぃ=tʲi てゅ=tʲɨ でぃ=dʲi でゅ=dʲɨ とぅ=tɯ どぅ=dɯ にぇ=ɲe にゃ=ɲa にゅ=ɲɨ "
    "にょ=ɲo ひぇ=çe ひゃ=ça ひゅ=çɨ ひょ=ço びゃ=bʲa びゅ=bʲɨ びょ=bʲo ぴゃ=pʲa ぴゅ=pʲɨ ぴょ=pʲo ふぁ=ɸa ふぃ=ɸʲi ふぇ=ɸe ふぉ=ɸo ふゅ=ɸʲɨ "
    "ふょ=ɸʲo みゃ=mʲa みゅ=mʲɨ みょ=mʲo りゃ=ɾʲa りゅ=ɾʲɨ りょ=ɾʲo ゔぁ=va ゔぃ=vʲi ゔぇ=ve ゔぉ=vo ゔゅ=bʲɨ ゔょ=bʲo").split())
MIUDOS = "ぁぃぅぇぉゃゅょゎ"
SINAIS = {"。": ".", "、": ",", "，": ",", "？": "?", "！": "!", "「": "“", "『": "“", "」": "”", "』": "”", "：": ":", "；": ";",
          "（": "(", "）": ")", "…": "…", "—": "—", "〜": "—", "～": "—"}


def hira(t):
    """O katakana vira hiragana: o som é o mesmo."""
    return "".join(chr(ord(c) - 96) if "ァ" <= c <= "ヶ" else c for c in t)


def partes(palavra):
    """Os kana de uma palavra, com o miúdo junto do que vem antes: きょー -> きょ, ー."""
    saida, i = [], 0
    while i < len(palavra):
        par = palavra[i:i + 2]
        if par in JUNTOS or len(par) == 2 and par[1] in MIUDOS and par[0] in SONS:
            saida.append(par)
            i += 2
        else:
            saida.append(palavra[i])
            i += 1
    return saida


def som(p):
    # um par fora da tabela ("ゎ" solto, "すぃ") perde a vogal do primeiro e ganha a do miúdo
    return JUNTOS.get(p) or (SONS[p[0]][:-1] + SONS[p[1]] if len(p) == 2 else SONS.get(p, ""))


def palavra_em_sons(palavra):
    kana, saida = partes(palavra), []
    for i, p in enumerate(kana):
        depois = som(kana[i + 1]) if i + 1 < len(kana) else ""
        if p == "ー":
            saida.append("ː")
        elif p == "っ":
            saida.append("ʔ")
        elif p == "ん":
            saida.append("m" if depois[:1] in tuple("mpb") else "ŋ" if depois[:1] in tuple("kɡ") else "ɲ" if depois[:1] in tuple("ɲʨʥ")
                         else "n" if depois[:1] in tuple("ntdɾz") else "ɴ")
        else:
            saida.append(som(p))
    return "".join(saida)


def sons(leitura):
    saida = ""
    for peca in re.findall(r"[ぁ-ゖー]+|[^ぁ-ゖー\s]", hira(leitura)):
        s = palavra_em_sons(peca) or SINAIS.get(peca, "")
        if not s:
            continue
        # o sinal que fecha gruda na palavra de antes; o que abre, na de depois
        if saida and s not in ".,?!:;”)…" and saida[-1] not in "“(":
            saida += " "
        saida += s
    # a parada do っ une as duas palavras, a não ser depois de um sinal
    return re.sub(r'(?<![!",.:;?»—…”]) (?=ʔ)|(?<=ʔ) (?!["«“])', "", saida).strip()


# ------------------------------------------------------------------ fonemas, como o reconhecedor os escreve
VOGAL = dict(zip("あいうえお", "aiueo"))
LINHAS = {"か": "k", "が": "g", "さ": "s", "ざ": "z", "た": "t", "だ": "d", "な": "n", "は": "h", "ば": "b", "ぱ": "p", "ま": "m", "ら": "r"}
COLUNAS = {"か": "かきくけこ", "が": "がぎぐげご", "さ": "さしすせそ", "ざ": "ざじずぜぞ", "た": "たちつてと", "だ": "だぢづでど", "な": "なにぬねの",
           "は": "はひふへほ", "ば": "ばびぶべぼ", "ぱ": "ぱぴぷぺぽ", "ま": "まみむめも", "ら": "らりるれろ"}
FONES = {**{k: [v] for k, v in VOGAL.items()}, **{k: [v] for k, v in zip("ぁぃぅぇぉ", "aiueo")}}
for _l, _c in LINHAS.items():
    for _k, _v in zip(COLUNAS[_l], "aiueo"):
        FONES[_k] = [_c, _v]
FONES.update({"し": ["sh", "i"], "じ": ["j", "i"], "ち": ["ch", "i"], "つ": ["ts", "u"], "ぢ": ["j", "i"], "づ": ["z", "u"], "ふ": ["f", "u"],
              "や": ["y", "a"], "ゆ": ["y", "u"], "よ": ["y", "o"], "わ": ["w", "a"], "ゎ": ["w", "a"], "ゐ": ["i"], "ゑ": ["e"], "を": ["o"],
              "ゔ": ["v", "u"], "ゕ": ["k", "a"], "ゖ": ["k", "e"], "ん": ["N"], "っ": ["cl"]})
ALTA = {"き": "ky", "ぎ": "gy", "し": "sh", "じ": "j", "ち": "ch", "ぢ": "j", "に": "ny", "ひ": "hy", "び": "by", "ぴ": "py", "み": "my", "り": "ry"}
MIUDO = {"ゃ": "a", "ゅ": "u", "ょ": "o", "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o", "ゎ": "a"}
OUTROS = {"う": "w", "ゔ": "v", "ふ": "f", "つ": "ts", "て": "ty", "で": "dy", "と": "t", "ど": "d", "く": "kw", "ぐ": "gw", "い": "y"}


def fonemas(leitura):
    """A lista de fonemas da leitura. A vogal longa conta duas vezes, como no OpenJTalk: おはよー -> o h a y o o."""
    saida = []
    for peca in re.findall(r"[ぁ-ゖー]+", hira(leitura)):
        for p in partes(peca):
            if p == "ー":
                ultima = next((x for x in reversed(saida) if x in "aiueo"), None)
                saida += [ultima] if ultima else []
            elif len(p) == 2:
                c = ALTA.get(p[0]) or OUTROS.get(p[0])
                # "てぃ" e "でぃ" são t e d simples; "ふゅ" e "てゅ" levam o y
                if p in ("てぃ", "でぃ"):
                    c = FONES[p[0]][0]
                elif p == "ふゅ":
                    c = "fy"
                elif p in ("ゔゅ", "ゔょ"):
                    c = "by"
                saida += [c or FONES[p[0]][0], MIUDO[p[1]]]
            else:
                saida += FONES.get(p, [])
    return saida


def diferenca(a, b):
    """Quantas trocas, faltas e sobras separam as duas listas, sobre o tamanho da primeira."""
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        antes, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            antes, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, antes + (x != y))
    return d[-1] / max(1, len(a))
