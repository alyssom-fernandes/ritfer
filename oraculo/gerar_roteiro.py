# Ritfer: gera o roteiro de respostas do oráculo (fase 0.4).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Responde N cartões numa cópia da coleção, na ordem da fila do Anki, e grava o roteiro.

O roteiro (JSON) guarda, para cada resposta: o cartão, a nota (1 a 4), o
horário da resposta (`answered_at_millis`) e o tempo gasto. Os horários são
fixos: começam em `--inicio-ms` e avançam por passos determinados pela semente.
Outro programa (o Rust do Ritfer ou `reproduzir.py`) reproduz o roteiro numa
segunda cópia idêntica, e `comparar.py` confere o resultado.

Uso: python gerar_roteiro.py DIR_SAIDA [--respostas 80] [--semente 42] [--inicio-ms N]
"""

from __future__ import annotations

import argparse
import random
import time
from pathlib import Path

from comum import abrir, extrair_estado, nova_copia, preparar, salvar_json


def tem_novo_na_frente(col) -> bool:
    fila = col.sched.get_queued_cards(fetch_limit=1)
    return bool(fila.cards) and fila.cards[0].queue == 0


def afastar_virada(caminho: Path, respostas: int) -> None:
    """O dia do Anki não pode virar no meio do roteiro: o cartão em aprendizado iria para o dia seguinte, e a
    resposta seria recusada ("not at top of queue"). Cada resposta avança até 20 s; perto da virada, ela muda de hora."""
    col = abrir(caminho)
    falta = col.sched.day_cutoff - time.time()
    if falta < respostas * 20 + 1800:
        col.set_config("rollover", (time.localtime().tm_hour + 12) % 24)
        print(f"o dia do Anki viraria em {falta / 60:.0f} min: na cópia, ele vira 12 horas depois")
    col.close()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("saida", type=Path)
    ap.add_argument("--respostas", type=int, default=80)
    ap.add_argument("--semente", type=int, default=42)
    ap.add_argument("--inicio-ms", type=int, default=None,
                    help="horário da 1ª resposta; padrão: agora, arredondado ao segundo")
    ap.add_argument("--fsrs", action="store_true", help="liga o FSRS na cópia antes de responder")
    ap.add_argument("--novos", type=int, default=30,
                    help="quantos cartões viram novos na cópia antes de responder (a coleção do autor não tem novos)")
    args = ap.parse_args()

    from anki.scheduler.v3 import CardAnswer

    notas = [CardAnswer.AGAIN, CardAnswer.HARD, CardAnswer.GOOD, CardAnswer.EASY]
    pesos = [15, 15, 60, 10]
    rng = random.Random(args.semente)
    t = args.inicio_ms if args.inicio_ms is not None else int(time.time()) * 1000

    # O preparo roda uma vez, numa cópia-base; o oráculo e quem reproduz partem
    # dela. Assim as linhas que o preparo grava com a hora real (o "esquecer"
    # grava uma linha manual no revlog) são iguais nos dois lados.
    base = nova_copia(args.saida / "base")
    afastar_virada(base, args.respostas)
    col = abrir(base)
    preparo = {"fsrs": args.fsrs, "esquecer": [], "novos_extra_hoje": args.novos}
    if args.novos:
        preparo["esquecer"] = sorted(col.find_cards("deck:current is:review -is:suspended"))[: args.novos]
    preparar(col, preparo)
    col.close()

    caminho = nova_copia(args.saida / "colecao", origem=base)
    col = abrir(caminho)
    dia = col.sched.today
    passos = []
    try:
        for i in range(args.respostas):
            # Os cartões em (re)aprendizado só voltam à fila minutos depois, em tempo
            # real. Para cobri-los, 1 passo em 5 responde um deles antes da hora (o
            # rslib aceita: eles ficam na lista de aprendizado do dia). Cartão novo
            # fora da ordem da fila o rslib recusa ("not at top of queue"); os
            # novos vêm da própria fila, com o limite de hoje aumentado no preparo.
            forcado = None
            if i % 5 == 2 and not tem_novo_na_frente(col):
                forcado = next(iter(col.find_cards("is:learn -is:suspended", order=True)), None)
            if forcado is not None:
                card = col.get_card(forcado)
                estados = col._backend.get_scheduling_states(card.id)
                origem = "forçado"
            else:
                fila = col.sched.get_queued_cards(fetch_limit=1)
                if not fila.cards:
                    break
                card = col.get_card(fila.cards[0].card.id)
                estados = fila.cards[0].states
                origem = "fila"
            tipo = card.type  # 0 novo, 1 aprendizado, 2 revisão, 3 reaprendizado
            nota = rng.choices(notas, pesos)[0]
            ms = rng.randint(2000, 15000)
            card.start_timer()  # build_answer lê o cronômetro; o tempo é trocado abaixo
            resposta = col.sched.build_answer(card=card, states=estados, rating=nota)
            resposta.answered_at_millis = t
            resposta.milliseconds_taken = ms
            col.sched.answer_card(resposta)
            passos.append({
                "card_id": card.id,
                "nota": int(nota) + 1,  # 1 = de novo ... 4 = fácil
                "answered_at_millis": t,
                "milliseconds_taken": ms,
                "tipo_antes": tipo,
                "origem": origem,
            })
            t += ms + rng.randint(1000, 5000)
    finally:
        col.close()

    salvar_json(args.saida / "roteiro.json", {"dia_do_anki": dia, "semente": args.semente,
                                             "preparo": preparo, "base": "base/collection.anki2",
                                             "passos": passos})
    salvar_json(args.saida / "estado.json", extrair_estado(caminho))
    tipos = {k: sum(1 for p in passos if p["tipo_antes"] == k) for k in (0, 1, 2, 3)}
    print(f"{len(passos)} respostas (novo {tipos[0]}, aprendizado {tipos[1]}, "
          f"revisão {tipos[2]}, reaprendizado {tipos[3]}), FSRS {args.fsrs}, dia do Anki {dia}")


if __name__ == "__main__":
    main()
