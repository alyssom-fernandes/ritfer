# Ritfer: compara dois estados extraídos pelo oráculo (fase 0.4).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Compara o revlog inteiro e todos os cartões de dois `estado.json`.

O rslib 26.11 não permite fixar o relógio: `TimestampSecs::now()` lê a hora do
sistema. Por isso duas colunas dependem do segundo em que o programa rodou e
são normalizadas (o resto tem de ser idêntico):

- `cards.mod`: hora da gravação; é ignorada;
- `cards.due` dos cartões em aprendizado no mesmo dia (`queue` 1): é um
  horário Unix calculado como "agora + intervalo com fuzz"; compara-se
  `due - mod`, que é o intervalo com fuzz (determinístico). Tolera 1 s, porque
  as duas leituras do relógio podem cair em segundos vizinhos.

O revlog é comparado coluna por coluna, sem normalização: o id é o horário fixo
da resposta.

Uso: python comparar.py ESTADO_A.json ESTADO_B.json
"""

from __future__ import annotations

import sys
from pathlib import Path

from comum import ler_json


def normalizar_cartao(c: dict) -> dict:
    c = dict(c)
    if c["queue"] == 1:
        c["due"] = ("relativo", c["due"] - c["mod"])
    del c["mod"]
    return c


def iguais_cartao(a: dict, b: dict) -> bool:
    if a.keys() != b.keys():
        return False
    for k in a:
        va, vb = a[k], b[k]
        if isinstance(va, tuple) or isinstance(vb, tuple):
            if not (isinstance(va, tuple) and isinstance(vb, tuple) and abs(va[1] - vb[1]) <= 1):
                return False
        elif va != vb:
            return False
    return True


def main() -> None:
    a, b = (ler_json(Path(p)) for p in sys.argv[1:3])
    falhas = []

    if len(a["revlog"]) != len(b["revlog"]):
        falhas.append(f"revlog: {len(a['revlog'])} linhas x {len(b['revlog'])}")
    for ra, rb in zip(a["revlog"], b["revlog"]):
        if ra != rb:
            falhas.append(f"revlog {ra['id']}: {ra} x {rb}")

    ca = {c["id"]: normalizar_cartao(c) for c in a["cards"]}
    cb = {c["id"]: normalizar_cartao(c) for c in b["cards"]}
    if ca.keys() != cb.keys():
        falhas.append(f"cartões: conjuntos diferentes ({len(ca)} x {len(cb)})")
    for cid in sorted(ca.keys() & cb.keys()):
        if not iguais_cartao(ca[cid], cb[cid]):
            difs = {k: (ca[cid].get(k), cb[cid].get(k)) for k in ca[cid]
                    if ca[cid].get(k) != cb[cid].get(k)}
            falhas.append(f"cartão {cid}: {difs}")

    aprend = sum(1 for c in ca.values() if c["queue"] == 1)
    print(f"revlog: {len(a['revlog'])} x {len(b['revlog'])} linhas; "
          f"cartões: {len(ca)} x {len(cb)} ({aprend} em aprendizado, due comparado como intervalo)")
    if falhas:
        print(f"DIFERENTES: {len(falhas)} diferenças")
        for f in falhas[:30]:
            print("  ", f)
        sys.exit(1)
    print("IGUAIS")


if __name__ == "__main__":
    main()
