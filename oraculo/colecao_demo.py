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


if __name__ == "__main__":
    main()
