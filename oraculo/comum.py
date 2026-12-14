# Ritfer: funções comuns do oráculo (fase 0.4).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Funções usadas pelos scripts do oráculo.

O oráculo usa o pacote Python `anki` 26.11, que traz o mesmo rslib da tag
fixada no submódulo (build hash 3bd44804). Os scripts só trabalham em cópias
da coleção, nunca no perfil do Anki.
"""

from __future__ import annotations

import json
import os
import shutil
import sqlite3
import sys
from pathlib import Path

import anki.collection  # noqa: F401  (importar antes de anki.scheduler evita import circular)

# a cópia de partida; no CI, a coleção sintética (RITFER_ORIGINAL), sem dado pessoal
ORIGINAL = Path(os.environ.get("RITFER_ORIGINAL") or
                Path(__file__).resolve().parent.parent / "dados" / "original" / "collection.anki2")
PERFIL_REAL = Path.home() / "AppData" / "Roaming" / "Anki2"


def recusar_perfil_real(caminho: Path) -> None:
    """Aborta se o caminho estiver dentro do perfil real do Anki."""
    real = PERFIL_REAL.resolve()
    alvo = caminho.resolve()
    if alvo == real or real in alvo.parents:
        sys.exit(f"recusado: {alvo} fica no perfil real do Anki; use uma cópia")


def nova_copia(destino: Path, origem: Path = ORIGINAL) -> Path:
    """Copia `origem` (padrão: a cópia original, somente leitura) para `destino`/collection.anki2."""
    recusar_perfil_real(destino)
    recusar_perfil_real(origem)
    destino.mkdir(parents=True, exist_ok=True)
    alvo = destino / "collection.anki2"
    for sufixo in ("", "-wal", "-shm"):
        Path(str(alvo) + sufixo).unlink(missing_ok=True)
    shutil.copyfile(origem, alvo)
    return alvo


def abrir(caminho: Path):
    from anki.collection import Collection

    recusar_perfil_real(caminho)
    return Collection(str(caminho))


def preparar(col, preparo: dict) -> None:
    """Aplica o preparo do roteiro na cópia, igual nos dois lados: FSRS e cartões esquecidos."""
    if preparo.get("fsrs"):
        col.set_config("fsrs", True)
    if preparo.get("esquecer"):
        col.sched.schedule_cards_as_new(sorted(preparo["esquecer"]), restore_position=False,
                                        reset_counts=False)
    if preparo.get("novos_extra_hoje"):
        # o limite de revisões já esgota o dia; sem isto a fila não mostra novos
        col.set_config("newCardsIgnoreReviewLimit", True)
        col.sched.extend_limits(preparo["novos_extra_hoje"], 0)


CAMPOS_CARDS = (
    "id nid did ord mod usn type queue due ivl factor reps lapses left odue odid flags data"
).split()
CAMPOS_REVLOG = "id cid usn ease ivl lastIvl factor time type".split()


def extrair_estado(caminho: Path) -> dict:
    """Lê o revlog inteiro e todos os cartões direto do SQLite (coleção fechada)."""
    recusar_perfil_real(caminho)
    con = sqlite3.connect(f"file:{caminho.as_posix()}?mode=ro", uri=True)
    try:
        cards = [dict(zip(CAMPOS_CARDS, r)) for r in con.execute(
            f"select {', '.join(CAMPOS_CARDS)} from cards order by id")]
        revlog = [dict(zip(CAMPOS_REVLOG, r)) for r in con.execute(
            f"select {', '.join(CAMPOS_REVLOG)} from revlog order by id")]
        config = {k: v.decode("utf-8", "replace") if isinstance(v, bytes) else v
                  for k, v in con.execute("select key, val from config order by key")}
    finally:
        con.close()
    return {"cards": cards, "revlog": revlog, "config": config}


def salvar_json(caminho: Path, dados) -> None:
    caminho.write_text(json.dumps(dados, ensure_ascii=False, indent=1), encoding="utf-8")


def ler_json(caminho: Path):
    return json.loads(caminho.read_text(encoding="utf-8"))
