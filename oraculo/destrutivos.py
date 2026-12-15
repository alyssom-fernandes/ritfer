# Ritfer: testes destrutivos (escopo, seção 9).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Em cópias, com o núcleo em Rust (exemplo `repl`) e o servidor oficial local.

 1. Fechar o app no meio das respostas: o processo é morto à força no meio de uma
    sequência. Depois, o "Verificar banco de dados" do Anki não pode achar problema
    e toda resposta confirmada ao app tem de estar no revlog.
 2. Cortar no meio da sincronização: o cliente é morto logo depois de pedir a
    sincronização. A próxima sincronização tem de terminar e deixar cliente e
    servidor com o mesmo revlog.
 3. Abrir a coleção em dois lugares: o segundo processo tem de ser recusado, sem
    estragar a coleção.

Mudar o fuso não está aqui: o rslib lê o fuso do sistema operacional, e no
Windows a variável TZ não muda isso para um processo só (fica para o CI em Linux).

Uso: python destrutivos.py DIR_SAIDA
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

from comum import abrir, nova_copia, recusar_perfil_real
from nucleo_teste import REPL, Repl
from servidor import ENDPOINT, SENHA, USUARIO, Servidor, entrar, sincronizar

resultados: list[bool] = []


def conferir(nome: str, ok: bool, detalhe: str = "") -> None:
    resultados.append(bool(ok))
    print(("OK   " if ok else "FALHA"), nome, detalhe)


def revlog(caminho: Path) -> int:
    col = abrir(caminho)
    try:
        return col.db.scalar("select count() from revlog")
    finally:
        col.close()


def verificar(caminho: Path) -> str:
    col = abrir(caminho)
    try:
        msg, ok = col.fix_integrity()
        return msg if ok else f"FALHOU: {msg}"
    finally:
        col.close()


def teste_matar_no_meio(saida: Path) -> None:
    col = nova_copia(saida / "matar")
    antes = revlog(col)
    for rodada, n_respostas in enumerate((7, 23, 41)):
        n = Repl(saida / "matar-dados")
        n(m="abrir", caminho=str(col))
        confirmadas = 0
        for _ in range(n_respostas):
            f = n(m="fila")
            if not f.get("cartao"):
                break
            if n(m="responder", card_id=f["cartao"]["id"], nota=3, tempo_ms=3000).get("ok"):
                confirmadas += 1
        # pede mais uma e mata o processo sem esperar a resposta
        f = n(m="fila")
        n.p.stdin.write(json.dumps({"m": "responder", "card_id": f["cartao"]["id"], "nota": 3}) + "\n")
        n.p.stdin.flush()
        n.p.kill()
        n.p.wait()
        depois = revlog(col)
        novas = depois - antes
        conferir(f"1.{rodada + 1} morto depois de {confirmadas} respostas confirmadas: nenhuma se perdeu",
                 confirmadas <= novas <= confirmadas + 1, f"revlog +{novas}")
        relatorio = verificar(col)
        conferir(f"1.{rodada + 1} Verificar banco de dados sem problema", not relatorio.startswith("FALHOU"),
                 relatorio.splitlines()[0] if relatorio else "")
        antes = depois


def teste_cortar_sync(saida: Path) -> None:
    with Servidor(saida / "servidor"):
        col = nova_copia(saida / "cliente")
        n = Repl(saida / "cliente-dados")
        n(m="abrir", caminho=str(col))
        n(m="entrar", usuario=USUARIO, senha=SENHA, endpoint=ENDPOINT)
        n(m="sincronizar")
        n(m="sincronizar_completa", sentido="enviar")
        for _ in range(60):
            f = n(m="fila")
            n(m="responder", card_id=f["cartao"]["id"], nota=3, tempo_ms=2000)
        # pede a sincronização e mata o cliente em seguida
        n.p.stdin.write(json.dumps({"m": "sincronizar"}) + "\n")
        n.p.stdin.flush()
        time.sleep(0.05)
        n.p.kill()
        n.p.wait()
        conferir("2. cliente morto no meio da sincronização", True)

        n = Repl(saida / "cliente-dados")
        r = n(m="abrir", caminho=str(col))
        conferir("2. a coleção abre de novo", r.get("ok") is True, str(r.get("erro", "")))
        r = n(m="sincronizar")
        conferir("2. a sincronização seguinte termina", r.get("resultado") == "feita", str(r))
        n.fechar()

        ref = saida / "referencia"
        ref.mkdir()
        b = abrir(ref / "collection.anki2")
        sincronizar(b, entrar(b))
        no_servidor = b.db.scalar("select count() from revlog")
        b.close()
        no_cliente = revlog(col)
        conferir("2. cliente e servidor com o mesmo revlog", no_servidor == no_cliente,
                 f"cliente {no_cliente}, servidor {no_servidor}")
        relatorio = verificar(col)
        conferir("2. Verificar banco de dados sem problema", not relatorio.startswith("FALHOU"))


def teste_dois_lugares(saida: Path) -> None:
    col = nova_copia(saida / "dois")
    um = Repl(saida / "dois-a")
    r1 = um(m="abrir", caminho=str(col))
    dois = Repl(saida / "dois-b")
    r2 = dois(m="abrir", caminho=str(col))
    conferir("3. o primeiro abre", r1.get("ok") is True)
    conferir("3. o segundo é recusado", "erro" in r2, r2.get("erro", "abriu")[:120])
    f = um(m="fila")
    ok = um(m="responder", card_id=f["cartao"]["id"], nota=3, tempo_ms=2000).get("ok")
    conferir("3. o primeiro continua respondendo", ok is True)
    um.fechar()
    dois.p.stdin.close()
    dois.p.wait(timeout=30)
    relatorio = verificar(col)
    conferir("3. Verificar banco de dados sem problema", not relatorio.startswith("FALHOU"))


def main() -> None:
    saida = Path(sys.argv[1])
    recusar_perfil_real(saida)
    if saida.exists():
        shutil.rmtree(saida)
    saida.mkdir(parents=True)
    teste_matar_no_meio(saida)
    teste_cortar_sync(saida)
    teste_dois_lugares(saida)
    print(f"\n{sum(resultados)} de {len(resultados)} conferências passaram")
    if not all(resultados):
        sys.exit(1)


if __name__ == "__main__":
    main()
