# Ritfer: coleção de demonstração (sintética, com histórico inventado).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Para capturas de tela e revisões de design, sem nenhum dado do autor.

Parte da coleção sintética (colecao_sintetica.py) e acrescenta ao revlog um
histórico inventado: alguns meses de estudo quase diário, depois uma pausa longa
até hoje, que é o caso que o Ritfer quer resolver. As linhas de revlog são só para
a tela de histórico: o estado dos cartões não é recalculado a partir delas.

Uso: python colecao_demo.py SAIDA.anki2 [--pausa 120]
"""

from __future__ import annotations

import argparse
import random
import sqlite3
import subprocess
import sys
import time
from pathlib import Path


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("saida", type=Path)
    ap.add_argument("--pausa", type=int, default=120, help="dias sem estudo até hoje")
    args = ap.parse_args()
    aqui = Path(__file__).resolve().parent
    subprocess.run([sys.executable, str(aqui / "colecao_sintetica.py"), str(args.saida)], check=True)

    rng = random.Random(11)
    con = sqlite3.connect(args.saida)
    try:
        cartoes = [r[0] for r in con.execute("select id from cards")]
        agora_ms = int(time.time() * 1000)
        dia_ms = 86_400_000
        linhas = []
        # ~140 dias de estudo antes da pausa, com alguns dias de folga
        for atras in range(args.pausa + 140, args.pausa, -1):
            if rng.random() < 0.18:
                continue
            n = rng.randint(12, 70)
            base = agora_ms - atras * dia_ms + rng.randint(8, 20) * 3_600_000
            for k in range(n):
                ease = rng.choices([1, 2, 3, 4], [12, 6, 72, 10])[0]
                linhas.append((base + k * 9_000 + rng.randint(0, 999), rng.choice(cartoes), -1, ease,
                               rng.randint(1, 90), rng.randint(1, 60), 2500, rng.randint(3000, 14000), 1))
        con.executemany("insert or ignore into revlog (id, cid, usn, ease, ivl, lastIvl, factor, time, type) "
                        "values (?, ?, ?, ?, ?, ?, ?, ?, ?)", linhas)
        con.commit()
        print(f"histórico inventado: {len(linhas)} revisões; pausa de {args.pausa} dias até hoje")
    finally:
        con.close()
    frases_naturais(args.saida)


# A coleção sintética usa "o(a)" e numera as frases (serve ao oráculo). Na
# demonstração, as frases ficam em português correto e sem número.
GENERO = dict(zip(
    ("rio pedra lanterna porto prado cobre fio sinal pomar janela tela escada bússola sussurro jardim "
     "âncora pena mármore bolso vela ponte madeira prata manhã quebra-cabeça sela veludo chaleira "
     "sombra espelho cesta fita").split(),
    "o a a o o o o o o a a a a o o a a o o a a a a a o a o a a o a a".split()))
FRASES = {
    "Where is the {p}?": "Onde está {a} {t}?",
    "I left the {p} near the door.": "Deixei {a} {t} perto da porta.",
    "The {p} was older than me.": "{A} {t} era mais {velho} que eu.",
    "Bring the {p} tomorrow.": "Traga {a} {t} amanhã.",
    "Nobody saw the {p} that night.": "Ninguém viu {a} {t} naquela noite.",
}


def frases_naturais(caminho: Path) -> None:
    import re

    import anki.collection  # noqa: F401
    from anki.collection import Collection

    col = Collection(str(caminho))
    try:
        notas = []
        for nid in col.find_notes(""):
            nota = col.get_note(nid)
            frente = re.sub(r"\s*\(\d+\)$", "", nota["Front"])
            verso = re.sub(r"\s*\(\d+\)$", "", nota["Back"])
            palavra = re.search(r"<b>(.*?)</b>", frente).group(1)
            traducao = re.search(r"<b>(.*?)</b>", verso).group(1)
            molde = re.sub(r"<b>.*?</b>", "{p}", frente)
            g = GENERO[traducao]
            nota["Front"] = frente
            nota["Back"] = FRASES[molde].format(
                a=g, A=g.upper(), t=f"<b>{traducao}</b>", velho="velho" if g == "o" else "velha")
            notas.append(nota)
            assert palavra
        col.update_notes(notas)
    finally:
        col.close()


if __name__ == "__main__":
    main()
