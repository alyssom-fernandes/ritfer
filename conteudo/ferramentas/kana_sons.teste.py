# Prova da tabela de sons do japonês: python kana_sons.teste.py
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
import sys

from kana_sons import FONES, JUNTOS, SONS, diferenca, fonemas, sons

sys.stdout.reconfigure(encoding="utf-8")
# a leitura -> o que a voz do Kokoro recebe
VOZ = {
    "おはよー ございます 。": "ohajoː ɡoʣaimasɨ.",
    "あさ しちじ 、 けんたさん わ いきます 。": "asa ɕiʨiʥi, kentasaɴ βa ikʲimasɨ.",
    "さんびゃく えん": "sambʲakɯ eɴ", "まんが": "maŋɡa", "こんにゃく": "koɲɲakɯ", "ほん お": "hoɴ o", "きって": "kʲiʔte",
    "いって きます": "iʔte kʲimasɨ", "「 はい 」 と いった 。": "“hai” to iʔta.", "えっ 、 ほんと ？": "eʔ, honto?",
    "ぱーてぃー": "paːtʲiː", "ちぇっく": "ʨeʔkɯ", "しゅー まつ": "ɕɨː maʦɨ",
}
# a leitura -> os fonemas que o reconhecedor escreve
OUVIDO = {
    "おばーさん": "o b a a s a N", "おばさん": "o b a s a N", "きって": "k i cl t e", "びょーいん": "by o o i N", "びよーいん": "b i y o o i N",
    "ちゅーごく": "ch u u g o k u", "つかって": "ts u k a cl t e", "ぱーてぃー": "p a a t i i", "ふぁいる": "f a i r u", "しんぶん 。": "sh i N b u N",
    "じゅぎょー": "j u gy o o", "ヴァイオリン": "v a i o r i N", "うぇぶ": "w e b u",
}
# os sinais que o modelo conhece (config.json do Kokoro-82M)
KOKORO = set(' !"(),.:;?AIOQSTWYabcdefhijklmnopqrstuvwxyzæçðøŋœɐɑɒɔɕɖəɚɛɜɟɡɣɤɥɨɪɯɰɲɳɴɸɹɻɽɾʁʂʃʈʊʋʌʎʒʔʝʣʤʥʦʧʨʰʲˈˌːβθχᵊᵝᵻ—“”…→↓↗↘ꭧ')
ruins = [("voz", k, v, sons(k)) for k, v in VOZ.items() if sons(k) != v]
ruins += [("ouvido", k, v, " ".join(fonemas(k))) for k, v in OUVIDO.items() if " ".join(fonemas(k)) != v]
ruins += [("sinal", k, "", s) for k, s in [*SONS.items(), *JUNTOS.items()] if set(s) - KOKORO]
ruins += [("sem fonema", k, "", "") for k in SONS if k not in "ゃゅょゎ" and k not in FONES]
ruins += [("conta", str(c), str(q), str(diferenca(*c))) for c, q in [(("a b c".split(), "a b c".split()), 0), (("a b c d".split(), "a c d".split()), 0.25), (([], ["a"]), 1)] if diferenca(*c) != q]
for r in ruins:
    print("RUIM", *r, sep=" | ")
print(f"{len(VOZ) + len(OUVIDO) - sum(r[0] in ('voz', 'ouvido') for r in ruins)} de {len(VOZ) + len(OUVIDO)} leituras certas; {len(SONS) + len(JUNTOS)} kana na tabela")
sys.exit(1 if ruins else 0)
