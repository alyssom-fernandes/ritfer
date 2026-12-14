# Ritfer: coleção de teste sintética, sem dado pessoal (para o oráculo no CI).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Gera uma coleção determinística com o próprio Anki 26.11 (pacote `anki`).

- 2 baralhos, 400 notas do tipo "Basic (and reversed card)" (800 cartões), com
  frases inventadas a partir de uma lista fixa de palavras e uma semente;
- metade dos cartões vira revisão com intervalos variados (`set_due_date`), uma
  parte vencida hoje, para a fila ter revisões, novos e, depois das respostas,
  aprendizado e reaprendizado;
- nada vem da coleção do autor.

Uso: python colecao_sintetica.py SAIDA.anki2 [--semente 7]
"""

from __future__ import annotations

import argparse
import random
from pathlib import Path

import anki.collection  # noqa: F401  (antes de anki.scheduler, evita import circular)
from anki.collection import Collection

PALAVRAS = ("river stone lantern harbor meadow copper thread signal orchard window canvas "
            "ladder compass whisper garden anchor feather marble pocket candle bridge timber "
            "silver morning puzzle saddle velvet kettle shadow mirror basket ribbon").split()
TRADUCOES = ("rio pedra lanterna porto prado cobre fio sinal pomar janela tela escada bússola "
             "sussurro jardim âncora pena mármore bolso vela ponte madeira prata manhã quebra-cabeça "
             "sela veludo chaleira sombra espelho cesta fita").split()
MODELOS = ["Where is the {p}?", "I left the {p} near the door.", "The {p} was older than me.",
           "Bring the {p} tomorrow.", "Nobody saw the {p} that night."]
MODELOS_PT = ["Onde está o(a) {t}?", "Deixei o(a) {t} perto da porta.", "O(a) {t} era mais velho(a) que eu.",
              "Traga o(a) {t} amanhã.", "Ninguém viu o(a) {t} naquela noite."]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("saida", type=Path)
    ap.add_argument("--semente", type=int, default=7)
    args = ap.parse_args()

    rng = random.Random(args.semente)
    args.saida.parent.mkdir(parents=True, exist_ok=True)
    for sufixo in ("", "-wal", "-shm"):
        Path(str(args.saida) + sufixo).unlink(missing_ok=True)
    col = Collection(str(args.saida))
    try:
        modelo = col.models.by_name("Basic (and reversed card)")
        baralhos = [col.decks.id("Frases"), col.decks.id("Frases::Casa")]
        ids = []
        for i in range(400):
            k = rng.randrange(len(PALAVRAS))
            m = rng.randrange(len(MODELOS))
            nota = col.new_note(modelo)
            nota["Front"] = MODELOS[m].format(p=f"<b>{PALAVRAS[k]}</b>") + f" ({i})"
            nota["Back"] = MODELOS_PT[m].format(t=f"<b>{TRADUCOES[k]}</b>") + f" ({i})"
            col.add_note(nota, baralhos[i % 2])
            ids.append(nota.id)
        cartoes = sorted(col.find_cards("deck:Frases"))
        # metade vira revisão: 1/3 vence hoje, o resto em 1 a 60 dias
        revisao = cartoes[: len(cartoes) // 2]
        hoje = [c for i, c in enumerate(revisao) if i % 3 == 0]
        depois = [c for i, c in enumerate(revisao) if i % 3 != 0]
        col.sched.set_due_date(hoje, "0")
        for c in depois:
            col.sched.set_due_date([c], str(rng.randint(1, 60)))
        col.decks.select(baralhos[0])
        print(f"{len(ids)} notas, {len(cartoes)} cartões; {len(hoje)} revisões vencem hoje")
    finally:
        col.close()


if __name__ == "__main__":
    main()
