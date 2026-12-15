# Ritfer: baralho de estresse, para as capturas dos cartões difíceis de desenhar.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
"""Acrescenta à coleção de demonstração o baralho "Estresse": um Basic com texto
longo, uma imagem PNG alta (gerada aqui, sem arquivo externo), uma lacuna (Cloze),
uma frente lida pela marca {{tts}} do Anki e uma resposta digitada ({{type:Back}}). Nenhum dado do autor.

Uso: python colecao_estresse.py COLECAO.anki2   (normalmente dados/demo/collection.anki2)
"""

from __future__ import annotations

import struct
import sys
import zlib
from pathlib import Path

import anki.collection  # noqa: F401
from anki.collection import Collection

from comum import recusar_perfil_real


def png(larg: int, alt: int, cor: tuple[int, int, int]) -> bytes:
    linha = b"\x00" + bytes(cor) * larg
    dados = zlib.compress(linha * alt)

    def bloco(t: bytes, d: bytes) -> bytes:
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))

    cabecalho = struct.pack(">IIBBBBB", larg, alt, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + bloco(b"IHDR", cabecalho) + bloco(b"IDAT", dados) + bloco(b"IEND", b"")


def modelo_digitar(col: Collection, nome: str):
    mm = col.models
    if m := mm.by_name(nome):
        return m
    m = mm.new(nome)
    for c in ("Front", "Back"):
        mm.add_field(m, mm.new_field(c))
    t = mm.new_template("Card 1")
    t["qfmt"] = "{{Front}}\n\n{{type:Back}}"
    t["afmt"] = "{{Front}}\n\n<hr id=answer>\n\n{{type:Back}}"
    mm.add_template(m, t)
    mm.add(m)
    return mm.by_name(nome)


def modelo_tts(col: Collection, nome: str):
    """Frente lida pela marca {{tts}} do Anki (o texto da marca não aparece no cartão)."""
    mm = col.models
    if m := mm.by_name(nome):
        return m
    m = mm.new(nome)
    for c in ("Front", "Back"):
        mm.add_field(m, mm.new_field(c))
    t = mm.new_template("Card 1")
    t["qfmt"] = "{{Front}}{{tts en_US:Front}}"
    t["afmt"] = "{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}"
    mm.add_template(m, t)
    mm.add(m)
    return mm.by_name(nome)


def main() -> None:
    saida = Path(sys.argv[1])
    recusar_perfil_real(saida)
    col = Collection(str(saida))
    try:
        imagem = col.media.write_data("retrato.png", png(300, 520, (90, 110, 160)))
        d = col.decks.id("Estresse")
        basico = col.models.by_name("Basic")
        longa = ("The committee, after weighing every argument that had been raised during the long afternoon "
                 "session, decided that the proposal should be postponed until the following spring, when more "
                 "data would be available and the members who had been absent could finally be heard on the matter.")
        n = col.new_note(basico)
        n["Front"] = longa
        n["Back"] = "<br>".join([
            "O comitê, depois de pesar cada argumento levantado durante a longa sessão da tarde,",
            "decidiu que a proposta deveria ser adiada até a primavera seguinte,",
            "quando haveria mais dados disponíveis",
            "e os membros que estiveram ausentes poderiam finalmente ser ouvidos.",
            "", "<i>weigh</i> = pesar, ponderar", "<i>postpone</i> = adiar", "<i>raise</i> (an argument) = levantar",
            "<i>be heard on</i> = ser ouvido sobre", "<i>absent</i> = ausente"])
        col.add_note(n, d)
        n = col.new_note(basico)
        n["Front"] = f'Who is in the picture?<br><img src="{imagem}">'
        n["Back"] = "Ninguém: é só um bloco de cor."
        col.add_note(n, d)
        cloze = col.models.by_name("Cloze")
        n = col.new_note(cloze)
        n["Text"] = "She {{c1::looked forward to}} the trip for {{c2::months}}."
        n["Back Extra"] = "look forward to = aguardar com expectativa"
        col.add_note(n, d)
        n = col.new_note(modelo_tts(col, "Basic (tts) Ritfer"))
        n["Front"] = "I'm looking forward to the weekend."
        n["Back"] = "Estou ansioso pelo fim de semana."
        col.add_note(n, d)
        n = col.new_note(modelo_digitar(col, "Basic (type in the answer) Ritfer"))
        n["Front"] = "Como se diz <b>ponte</b> em inglês?"
        n["Back"] = "bridge"
        col.add_note(n, d)
    finally:
        col.close()
    print("baralho Estresse criado em", saida)


if __name__ == "__main__":
    main()
