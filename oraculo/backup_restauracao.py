# Ritfer: servidor local, sincronização com mídia, backup e restauração (fase 0.3).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Experimento 0.3, em cópias e com o servidor oficial do Anki 26.11 em 127.0.0.1.

 1. Cliente 1 = cópia da coleção + mídia (toda, ou as primeiras N para testar o
    mecanismo). Sincronização completa (envio) + mídia.
 2. Cliente 2 = coleção vazia. Sincronização completa (recebe) + mídia. Tem de
    ficar igual ao cliente 1: cartões, notas, revlog e cada arquivo de mídia (SHA-256).
 3. Backup: o cliente 1 exporta um .colpkg com mídia.
 4. Restauração: o .colpkg é importado numa pasta vazia; tem de ficar igual ao cliente 1.
 5. Registra o que o servidor pede depois da restauração (o Anki marca a coleção
    importada para sincronização completa).

Uso: python backup_restauracao.py DIR_SAIDA [--midia N]   (N = 0: a mídia inteira)
"""

from __future__ import annotations

import argparse
import hashlib
import shutil
import sqlite3
from pathlib import Path

from comum import ORIGINAL, PERFIL_REAL, abrir, extrair_estado, nova_copia, recusar_perfil_real
from servidor import Servidor, entrar, sincronizar

MIDIA_REAL = PERFIL_REAL / "Usuário 1" / "collection.media"


def hashes_midia(pasta: Path) -> dict[str, str]:
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(pasta.iterdir()) if p.is_file()}


def conteudo(caminho: Path) -> dict:
    """Estado de cartões e revlog + notas, para comparar coleções inteiras."""
    estado = extrair_estado(caminho)
    con = sqlite3.connect(f"file:{caminho.as_posix()}?mode=ro", uri=True)
    try:
        estado["notes"] = con.execute(
            "select id, guid, mid, mod, tags, flds from notes order by id").fetchall()
        estado["decks"] = con.execute("select id, name from decks order by id").fetchall()
    finally:
        con.close()
    del estado["config"]  # a config muda com a própria sincronização (usn, chaves de sync)
    return estado


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("saida", type=Path)
    ap.add_argument("--midia", type=int, default=300, help="0 = a mídia inteira")
    args = ap.parse_args()
    saida = args.saida
    recusar_perfil_real(saida)
    if saida.exists():
        shutil.rmtree(saida)
    resultados = []

    def conferir(nome: str, ok: bool, detalhe: str = "") -> None:
        resultados.append(ok)
        print(("OK   " if ok else "FALHA"), nome, detalhe)

    # cliente 1: cópia da coleção + mídia (o Anki cria o banco de mídia ao varrer a pasta)
    c1_col = nova_copia(saida / "cliente1")
    c1_midia = saida / "cliente1" / "collection.media"
    c1_midia.mkdir()
    arquivos = sorted(p for p in MIDIA_REAL.iterdir() if p.is_file())
    if args.midia:
        arquivos = arquivos[: args.midia]
    for p in arquivos:
        shutil.copy2(p, c1_midia / p.name)  # só leitura do perfil real
    ref_midia = hashes_midia(c1_midia)
    print(f"mídia do teste: {len(ref_midia)} arquivos, "
          f"{sum(p.stat().st_size for p in c1_midia.iterdir()) / 2**20:.1f} MB")

    with Servidor(saida / "servidor"):
        c1 = abrir(c1_col)
        auth1 = entrar(c1)
        feito = sincronizar(c1, auth1, midia=True)
        conferir("1. cliente 1 envia coleção e mídia", feito == "completa-envio", feito)
        c1.close()
        ref = conteudo(c1_col)

        (saida / "cliente2").mkdir()
        c2_col = saida / "cliente2" / "collection.anki2"
        c2 = abrir(c2_col)
        feito = sincronizar(c2, entrar(c2), midia=True)
        c2.close()
        conferir("2. cliente 2 recebe a coleção inteira", feito == "completa-recebe", feito)
        conferir("2. cliente 2 igual ao 1 (cartões, notas, revlog, baralhos)", conteudo(c2_col) == ref)
        m2 = hashes_midia(saida / "cliente2" / "collection.media")
        conferir("2. mídia do cliente 2 igual (SHA-256 de cada arquivo)", m2 == ref_midia,
                 f"{len(m2)} de {len(ref_midia)} arquivos")

        # backup com mídia
        backup = saida / "backup.colpkg"
        c1 = abrir(c1_col)
        c1.export_collection_package(str(backup), include_media=True, legacy=False)
        c1.reopen()
        c1.close()
        conferir("3. backup .colpkg com mídia criado", backup.exists(),
                 f"{backup.stat().st_size / 2**20:.1f} MB")

        # restauração numa pasta vazia
        from anki._backend import RustBackend

        restaurado = saida / "restaurado"
        restaurado.mkdir()
        r_col = restaurado / "collection.anki2"
        RustBackend().import_collection_package(
            col_path=str(r_col), backup_path=str(backup),
            media_folder=str(restaurado / "collection.media"),
            media_db=str(restaurado / "collection.media.db2"))
        conferir("4. restaurado igual ao cliente 1 (cartões, notas, revlog, baralhos)",
                 conteudo(r_col) == ref)
        mr = hashes_midia(restaurado / "collection.media")
        conferir("4. mídia restaurada igual (SHA-256 de cada arquivo)", mr == ref_midia,
                 f"{len(mr)} de {len(ref_midia)} arquivos")

        r = abrir(r_col)
        from anki.sync_pb2 import SyncStatusResponse as S

        status = r.sync_status(entrar(r)).required
        r.close()
        nome = {S.NO_CHANGES: "nada a fazer", S.NORMAL_SYNC: "sincronização normal",
                S.FULL_SYNC: "sincronização completa"}.get(status, str(status))
        print(f"INFO  5. depois da restauração, o servidor pede: {nome}")

    print(f"\n{sum(resultados)} de {len(resultados)} conferências passaram")


if __name__ == "__main__":
    main()
