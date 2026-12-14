# Ritfer: apoio ao experimento 0.5 (núcleo wasm no navegador).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Com o servidor local já rodando (python servidor.py PASTA):

  preparar DIR   cópia da coleção -> sincronização completa (envio) -> fica em
                 DIR/navegador/collection.anki2, servida pelo Caddy em /teste/.
                 Como essa cópia é a que enviou, a sincronização do navegador é a normal.
  conferir DIR   coleção vazia -> recebe do servidor; mostra as revisões que
                 chegaram depois do preparo (as respondidas no navegador).
"""

from __future__ import annotations

import shutil
import sys
from pathlib import Path

from comum import abrir, ler_json, nova_copia, recusar_perfil_real, salvar_json
from servidor import entrar, sincronizar


def preparar(d: Path) -> None:
    recusar_perfil_real(d)
    caminho = nova_copia(d / "navegador")
    col = abrir(caminho)
    feito = sincronizar(col, entrar(col))
    ultimo = col.db.scalar("select max(id) from revlog")
    col.close()  # fecha e faz o checkpoint do WAL: o arquivo fica completo
    salvar_json(d / "preparo.json", {"ultimo_revlog": ultimo})
    print(f"preparado: {feito}; último revlog {ultimo}; arquivo {caminho}")


def conferir(d: Path) -> None:
    ultimo = ler_json(d / "preparo.json")["ultimo_revlog"]
    pasta = d / "conferencia"
    if pasta.exists():
        shutil.rmtree(pasta)
    pasta.mkdir(parents=True)
    col = abrir(pasta / "collection.anki2")
    feito = sincronizar(col, entrar(col))
    novas = col.db.all("select id, cid, ease, ivl, type from revlog where id > ? order by id", ultimo)
    col.close()
    print(f"conferência: {feito}; revisões novas no servidor: {len(novas)}")
    for linha in novas:
        print("  ", linha)


if __name__ == "__main__":
    {"preparar": preparar, "conferir": conferir}[sys.argv[1]](Path(sys.argv[2]))
