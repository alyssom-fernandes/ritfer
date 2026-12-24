# Ritfer: chaves próprias na tabela config (fase 0.4, escopo 17.9 e 17.13).
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Confere se chaves `ritfer:*` na tabela config sobrevivem à sincronização.

Etapas, todas em cópias e com o servidor local:
 1. A (cópia da coleção) grava `ritfer:estado` e faz a sincronização completa (envio).
 2. B (coleção vazia) faz a sincronização completa (recebe) e confere a chave.
 3. B passa pelo "Verificar banco de dados" do Anki e responde 3 cartões;
    sincronização normal de B e depois de A; a chave tem de continuar igual.
 4. Conflito: A muda a chave; depois B responde um cartão (sem tocar na chave)
    e sincroniza primeiro; A sincroniza depois. Mostra quem vence só com o
    protocolo do Anki (o código manda a tabela config inteira do lado mais novo).
 5. O mesmo conflito com a regra do Ritfer (escopo 17.13): antes de sincronizar,
    guardar as chaves `ritfer:*`; depois, juntar por chave (vence o maior
    `mtime`), gravar o que mudou e sincronizar de novo.
 6. O conflito da 5 com o relógio de A atrás do relógio do servidor.

Uso: python chaves_config.py DIR_SAIDA
"""

from __future__ import annotations

import shutil
import sys
import time
from pathlib import Path

from comum import abrir, nova_copia, recusar_perfil_real
from servidor import Servidor, entrar, sincronizar

CHAVE = "ritfer:estado"


def responder(col, n: int) -> None:
    from anki.scheduler.v3 import CardAnswer

    for _ in range(n):
        qc = col.sched.get_queued_cards(fetch_limit=1).cards[0]
        card = col.get_card(qc.card.id)
        card.start_timer()
        col.sched.answer_card(col.sched.build_answer(card=card, states=qc.states,
                                                     rating=CardAnswer.GOOD))


def chaves_ritfer(col) -> dict:
    return {k: v for k, v in col.all_config().items() if k.startswith("ritfer:")}


def sincronizar_com_juncao(col, auth, atraso: int = 0) -> str:
    """Regra do Ritfer: por chave, vence o maior mtime; nada da tabela inteira se perde.
    `atraso`: quantos ms o relógio deste lado está atrás do relógio do servidor."""
    antes = chaves_ritfer(col)
    feito = sincronizar(col, auth)
    do_servidor = col.db.scalar("select mod from col")
    mudou = False
    for k, local in antes.items():
        remoto = col.get_config(k, None)
        if remoto is None or local.get("mtime", 0) > remoto.get("mtime", 0):
            col.set_config(k, local)
            mudou = True
    if mudou:
        if atraso:
            col.db.execute("update col set mod = mod - ?", atraso)
        # como no núcleo (sync.rs, juntar_chaves): quem manda a config é o lado mais novo, e gravar no mesmo
        # milésimo do servidor, ou com o relógio atrasado, faria a segunda sincronização não levar nada
        if col.db.scalar("select mod from col") <= do_servidor:
            col.db.execute("update col set mod = ?", do_servidor + 1)
        feito += " + junção + " + sincronizar(col, auth)
    return feito


def revlog_igual(a, b) -> bool:
    q = "select id, cid, ease, ivl from revlog order by id"
    return a.db.all(q) == b.db.all(q)


def main() -> None:
    saida = Path(sys.argv[1])
    recusar_perfil_real(saida)
    if saida.exists():
        shutil.rmtree(saida)
    resultados: list[tuple[str, bool, str]] = []

    def conferir(nome: str, ok: bool, detalhe: str = "") -> None:
        resultados.append((nome, ok, detalhe))
        print(("OK   " if ok else "FALHA"), nome, detalhe)

    with Servidor(saida / "servidor"):
        a = abrir(nova_copia(saida / "a"))
        (saida / "b").mkdir(parents=True)
        b = abrir(saida / "b" / "collection.anki2")  # coleção nova, vazia
        try:
            v1 = {"versao": 1, "plano": {"dias": 14}, "mtime": int(time.time() * 1000)}
            a.set_config(CHAVE, v1)
            auth_a, auth_b = entrar(a), entrar(b)

            feito = sincronizar(a, auth_a)
            conferir("1. A envia a coleção inteira", feito == "completa-envio", feito)

            feito = sincronizar(b, auth_b)
            conferir("2. B recebe a coleção inteira", feito == "completa-recebe", feito)
            conferir("2. chave chega em B", b.get_config(CHAVE, None) == v1,
                     str(b.get_config(CHAVE, None)))

            msg, _ = b.fix_integrity()
            conferir("3. chave sobrevive ao Verificar banco de dados", b.get_config(CHAVE, None) == v1,
                     msg.splitlines()[0] if msg else "")
            responder(b, 3)
            fb = sincronizar(b, auth_b)
            fa = sincronizar(a, auth_a)
            conferir("3. sincronização normal leva as respostas de B para A", revlog_igual(a, b),
                     f"revlog com {a.db.scalar('select count() from revlog')} linhas nos dois")
            conferir("3. sincronização normal B e A mantém a chave",
                     a.get_config(CHAVE, None) == v1 and b.get_config(CHAVE, None) == v1)

            time.sleep(1.1)
            v2 = dict(v1, versao=2, mtime=int(time.time() * 1000))
            a.set_config(CHAVE, v2)  # mudança offline em A
            time.sleep(1.1)
            responder(b, 1)  # B mexe na coleção depois, sem tocar na chave
            fb = sincronizar(b, auth_b)
            fa = sincronizar(a, auth_a)
            fb2 = sincronizar(b, auth_b)
            va, vb = a.get_config(CHAVE, None), b.get_config(CHAVE, None)
            perdeu = va == v1 and vb == v1
            # achado esperado pelo código do rslib (a config vai inteira do lado mais novo):
            # informativo, não conta como falha
            print("INFO ", "4. conflito só com o protocolo do Anki:",
                  f"A ficou com versao {va['versao']}, B com {vb['versao']}"
                  + ("; a mudança de A foi perdida, como o código indica" if perdeu else "; a mudança sobreviveu"))

            time.sleep(1.1)
            v3 = dict(v1, versao=3, mtime=int(time.time() * 1000))
            a.set_config(CHAVE, v3)  # nova mudança offline em A
            time.sleep(1.1)
            responder(b, 1)
            fb = sincronizar_com_juncao(b, auth_b)
            fa = sincronizar_com_juncao(a, auth_a)
            fb2 = sincronizar_com_juncao(b, auth_b)
            va, vb = a.get_config(CHAVE, None), b.get_config(CHAVE, None)
            conferir("5. conflito com a junção do Ritfer: a mudança de A sobrevive",
                     va == v3 and vb == v3 and revlog_igual(a, b),
                     f"A: {fa}; A ficou com versao {va['versao']}, B com {vb['versao']}")

            time.sleep(1.1)
            v4 = dict(v1, versao=4, mtime=int(time.time() * 1000))
            a.set_config(CHAVE, v4)
            time.sleep(1.1)
            responder(b, 1)
            sincronizar_com_juncao(b, auth_b)
            sincronizar_com_juncao(a, auth_a, atraso=60_000)
            sincronizar_com_juncao(b, auth_b)
            va, vb = a.get_config(CHAVE, None), b.get_config(CHAVE, None)
            conferir("6. o mesmo conflito com o relógio de A um minuto atrasado",
                     va == v4 and vb == v4 and revlog_igual(a, b),
                     f"A ficou com versao {va['versao']}, B com {vb['versao']}")
        finally:
            a.close()
            b.close()

    falhas = [r for r in resultados if not r[1]]
    print(f"\n{len(resultados) - len(falhas)} de {len(resultados)} conferências passaram")
    if falhas:
        sys.exit(1)


if __name__ == "__main__":
    main()
