# Ritfer: roda o oráculo do lado Rust e extrai o estado (fase 0.4).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Copia a base do roteiro, roda `ritfer-oraculo` sobre a cópia e grava `estado.json`.

A extração usa a mesma função do lado Python (`comum.extrair_estado`), lendo o
SQLite direto, para que a comparação não dependa de quem escreveu a coleção.

Uso: python rodar_rust.py DIR_ROTEIRO DIR_SAIDA [EXECUTAVEL]
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from comum import extrair_estado, ler_json, nova_copia, salvar_json

RAIZ = Path(__file__).resolve().parent.parent
EXE_PADRAO = RAIZ / "target" / "debug" / ("ritfer-oraculo.exe" if sys.platform == "win32" else "ritfer-oraculo")


def main() -> None:
    roteiro_dir, saida = Path(sys.argv[1]), Path(sys.argv[2])
    exe = Path(sys.argv[3]) if len(sys.argv) > 3 else EXE_PADRAO
    roteiro = ler_json(roteiro_dir / "roteiro.json")
    caminho = nova_copia(saida / "colecao", origem=roteiro_dir / roteiro["base"])
    subprocess.run([str(exe), str(caminho), str(roteiro_dir / "roteiro.json")], check=True)
    salvar_json(saida / "estado.json", extrair_estado(caminho))


if __name__ == "__main__":
    main()
