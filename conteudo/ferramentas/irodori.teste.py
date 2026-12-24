# Prova do que cerca a voz japonesa sem precisar do modelo: a conta das moras, o corte depois da pausa e o áudio comprido
# partido nas pausas: python irodori.teste.py
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
import sys

import numpy as np

from irodori import CURTA, depois_da_pausa, frases, moras, sem_silencio
from ouvir_ja import partes

sys.stdout.reconfigure(encoding="utf-8")
T, ruins, certas = 16000, [], 0


def ver(nome, veio, quer):
    global certas
    if veio == quer:
        certas += 1
    else:
        ruins.append(f"{nome}: veio {veio}, era {quer}")


def som(*trechos):
    """(segundos, com voz?) → o áudio, com um chiado baixo em tudo, como sai do modelo."""
    r = np.random.default_rng(1)
    return np.concatenate([(np.sin(2 * np.pi * 180 * np.arange(int(s * T)) / T) * 0.4 if v else 0) + r.normal(0, 0.0005, int(s * T)) for s, v in trechos]).astype(np.float32)


for le, n in {"あ": 1, "ぎょ": 1, "ん": 1, "きって": 3, "びょーいん": 4, "おばーさん 。": 5, "ぱーてぃー": 4, "ヴァいおりん": 5}.items():
    ver(le, moras(le), n)
ver("curta", moras("こーひー") <= CURTA < moras("いってらっしゃい"), True)

# frase, pausa, "きって": o corte cai na pausa, e não na parada do っ
a = depois_da_pausa(som((0.2, 0), (1.6, 1), (0.5, 0), (0.15, 1), (0.14, 0), (0.15, 1), (0.2, 0)), T)
ver("corte na pausa", 0.8 < len(a) / T < 0.98, True)
ver("sem pausa que separe", depois_da_pausa(som((0.2, 0), (1.6, 1), (0.1, 0), (0.2, 1), (0.2, 0)), T), None)
ver("silêncio", depois_da_pausa(np.zeros(T, np.float32), T), None)

# frase por frase
ver("duas frases", frases("ありがとうございます。待っています。"), ["ありがとうございます。", "待っています。"])
ver("pergunta e exclamação", frases("えっ、山？じゃ、今井さんも山ですね！"), ["えっ、山？", "じゃ、今井さんも山ですね！"])
ver("uma só", frases("はい、今、持っています。"), ["はい、今、持っています。"])
ver("entre aspas não parte", frases("太郎は「麺でしょ？知ってるよ」と言った。"), ["太郎は「麺でしょ？知ってるよ」と言った。"])
ver("sem silêncio nas pontas", round(len(sem_silencio(som((0.5, 0), (1, 1), (0.7, 0)), T)) / T, 1), 1.1)

# a fala comprida: pedaços de até 8 s, emendados sem sobra, com o corte dentro de uma pausa
x = som((5, 1), (0.4, 0), (5.5, 1), (0.4, 0), (4.5, 1))
p = partes(x)
ver("pedaços", len(p), 3)
ver("emendas", [p[0][0]] + [a[1] - b[0] for a, b in zip(p, p[1:])] + [p[-1][1] - len(x)], [0] * (len(p) + 1))
ver("até 8 s", all(b - a <= 8 * T for a, b in p), True)
ver("em quadros", all((b - a) % 320 == 0 for a, b in p[:-1]), True)
ver("o corte cai na pausa", [5 <= p[0][1] / T <= 5.4, 10.9 <= p[1][1] / T <= 11.3], [True, True])
ver("a curta fica inteira", partes(som((7, 1))), [(0, 7 * T)])
# duas frases com quase 1 s entre elas: o reconhecedor perdia a primeira
x = som((0.4, 0), (1.2, 1), (0.9, 0), (1.5, 1), (0.6, 0))
ver("a pausa comprida parte no meio", [(round(a / T, 1), round(b / T, 1)) for a, b in partes(x)], [(0.0, 2.0), (2.0, 4.6)])
ver("a pausa curta não parte", len(partes(som((1.2, 1), (0.4, 0), (1.5, 1)))), 1)

for r in ruins:
    print("RUIM", r)
print(f"{certas} de {certas + len(ruins)} certas")
sys.exit(1 if ruins else 0)
