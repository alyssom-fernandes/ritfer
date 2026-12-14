# Ritfer: servidor de sincronização local para os experimentos da fase 0.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Sobe o servidor de sincronização oficial do Anki 26.11 (`python -m anki.syncserver`).

Ouve só em 127.0.0.1. Usuário e senha são de teste, sem relação com contas reais.
"""

from __future__ import annotations

import os
import socket
import subprocess
import sys
import time
from pathlib import Path

USUARIO = "ritfer"
SENHA = "teste-local"
PORTA = 27701
ENDPOINT = f"http://127.0.0.1:{PORTA}/"


class Servidor:
    def __init__(self, pasta: Path, log: Path | None = None):
        self.pasta = pasta
        self.log = log or pasta.parent / "servidor.log"
        self.proc: subprocess.Popen | None = None

    def __enter__(self) -> "Servidor":
        self.pasta.mkdir(parents=True, exist_ok=True)
        env = dict(os.environ, SYNC_USER1=f"{USUARIO}:{SENHA}", SYNC_BASE=str(self.pasta),
                   SYNC_HOST="127.0.0.1", SYNC_PORT=str(PORTA), RUST_LOG="anki=info")
        self._arq = open(self.log, "ab")
        self.proc = subprocess.Popen([sys.executable, "-m", "anki.syncserver"], env=env,
                                     stdout=self._arq, stderr=subprocess.STDOUT)
        for _ in range(100):
            if self.proc.poll() is not None:
                raise RuntimeError(f"servidor saiu com código {self.proc.returncode}; veja {self.log}")
            try:
                socket.create_connection(("127.0.0.1", PORTA), timeout=0.2).close()
                return self
            except OSError:
                time.sleep(0.1)
        raise RuntimeError("servidor não abriu a porta em 10 s")

    def __exit__(self, *exc) -> None:
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()  # só o processo que este script abriu
            self.proc.wait(timeout=10)
        self._arq.close()


def entrar(col):
    return col.sync_login(USUARIO, SENHA, ENDPOINT)


def sincronizar(col, auth, midia: bool = False, preferir_envio: bool | None = None) -> str:
    """Sincroniza; se o servidor pedir sincronização completa, faz no sentido indicado.

    Devolve o que aconteceu: "normal" (a sincronização normal já foi feita, ou não havia
    nada a fazer), "completa-envio" ou "completa-recebe".
    """
    from anki.sync_pb2 import SyncCollectionResponse as R

    saida = col.sync_collection(auth, midia)
    if saida.new_endpoint:
        auth.endpoint = saida.new_endpoint
    req = saida.required
    if req in (R.NO_CHANGES, R.NORMAL_SYNC):
        feito = "normal"
    else:
        if req == R.FULL_UPLOAD:
            enviar = True
        elif req == R.FULL_DOWNLOAD:
            enviar = False
        else:  # FULL_SYNC: os dois lados mudaram; quem chama decide
            if preferir_envio is None:
                raise RuntimeError("o servidor pediu sincronização completa sem sentido definido")
            enviar = preferir_envio
        col.close_for_full_sync()
        col.full_upload_or_download(auth=auth, server_usn=saida.server_media_usn, upload=enviar)
        col.reopen(after_full_sync=True)
        feito = "completa-envio" if enviar else "completa-recebe"
    if midia:
        col.sync_media(auth)
        esperar_midia(col)
    return feito


def esperar_midia(col) -> None:
    while col.media_sync_status().active:
        time.sleep(0.2)


if __name__ == "__main__":
    # Uso: python servidor.py PASTA  -> roda o servidor até ser encerrado
    pasta = Path(sys.argv[1])
    with Servidor(pasta, log=pasta.parent / "servidor.log") as s:
        print(f"servidor de sincronização em {ENDPOINT} (pid {s.proc.pid}), dados em {pasta}", flush=True)
        s.proc.wait()
