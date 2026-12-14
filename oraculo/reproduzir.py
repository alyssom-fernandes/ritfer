# Ritfer: reproduz um roteiro do oráculo com o pacote anki (fase 0.4).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Reproduz `roteiro.json` numa cópia nova da coleção, cartão por cartão.

Faz o mesmo que o programa Rust do Ritfer fará pela ponte única: para cada
passo, `GetSchedulingStates(card_id)` e depois `AnswerCard` com o estado novo
da nota escolhida e os horários fixos do roteiro. Serve para validar o próprio
método de comparação (Python contra Python) antes de existir o lado Rust.

Uso: python reproduzir.py DIR_ROTEIRO DIR_SAIDA
"""

from __future__ import annotations

import argparse
from pathlib import Path

from comum import abrir, extrair_estado, ler_json, nova_copia, salvar_json


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("roteiro", type=Path)
    ap.add_argument("saida", type=Path)
    args = ap.parse_args()

    from anki.scheduler.v3 import CardAnswer

    NOTAS = [CardAnswer.AGAIN, CardAnswer.HARD, CardAnswer.GOOD, CardAnswer.EASY]

    roteiro = ler_json(args.roteiro / "roteiro.json")
    caminho = nova_copia(args.saida / "colecao", origem=args.roteiro / roteiro["base"])
    col = abrir(caminho)
    fora_de_ordem = 0
    try:
        if col.sched.today != roteiro["dia_do_anki"]:
            raise SystemExit(f"dia do Anki mudou: {roteiro['dia_do_anki']} -> {col.sched.today}; "
                             "gere o roteiro de novo")
        for p in roteiro["passos"]:
            if p.get("origem", "fila") == "fila":
                fila = col.sched.get_queued_cards(fetch_limit=1)
                if not fila.cards or fila.cards[0].card.id != p["card_id"]:
                    fora_de_ordem += 1
            card = col.get_card(p["card_id"])
            estados = col._backend.get_scheduling_states(card.id)
            card.start_timer()  # build_answer lê o cronômetro; o tempo é trocado abaixo
            resposta = col.sched.build_answer(card=card, states=estados,
                                              rating=NOTAS[p["nota"] - 1])
            resposta.answered_at_millis = p["answered_at_millis"]
            resposta.milliseconds_taken = p["milliseconds_taken"]
            col.sched.answer_card(resposta)
    finally:
        col.close()

    salvar_json(args.saida / "estado.json", extrair_estado(caminho))
    print(f"{len(roteiro['passos'])} respostas reproduzidas; "
          f"fila em outra ordem em {fora_de_ordem} passos")


if __name__ == "__main__":
    main()
