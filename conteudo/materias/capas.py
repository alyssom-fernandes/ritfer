# Ritfer: as capas da vitrine tiradas das pranchas (as outras saem do gerador de cada matéria). Só de prancha em domínio
# público, porque a capa aparece sem crédito ao lado.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
#
#   .ferramentas/kokoro/Scripts/python.exe conteudo/materias/capas.py
import json
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

AQUI = Path(__file__).parent
# matéria e prancha: o desenho sai solto, sem o fundo branco nem os nomes e as linhas de fora dele
CAPAS = [("corpo-humano", "corpo-coracao.png", 5), ("celula", "celula-animal.png", 7)]


def recortar(img, fino):
    """O desenho sem o que é fino (letras e linhas de chamada) por fora, com o fundo transparente."""
    w, h = img.size
    tinta = ImageChops.difference(img, Image.new("RGB", img.size, "white")).convert("L").point(lambda v: 255 if v > 14 else 0)
    # some com o que tem menos de `fino` pontos de largura, e o que sobra volta ao tamanho
    cheio = tinta.filter(ImageFilter.MinFilter(fino)).filter(ImageFilter.MaxFilter(fino))
    borda = Image.new("L", (w + 2, h + 2), 0); borda.paste(cheio, (1, 1))
    ImageDraw.floodfill(borda, (0, 0), 128)
    dentro = borda.crop((1, 1, w + 1, h + 1)).point(lambda v: 0 if v == 128 else 255)
    img = img.convert("RGBA"); img.putalpha(dentro.filter(ImageFilter.GaussianBlur(0.8)))
    return img.crop(dentro.getbbox())


for materia, prancha, fino in CAPAS:
    pasta = AQUI / materia
    registro = next(m for m in json.loads((pasta / "midia.json").read_text("utf8")) if m["arquivo"] == prancha)
    assert registro["licenca"] in ("domínio público", "CC0 1.0"), f"{prancha}: {registro['licenca']}"
    img = recortar(Image.open(pasta / "midia" / prancha).convert("RGB"), fino)
    img.thumbnail((264, 208), Image.LANCZOS)
    for q in range(88, 30, -4):
        img.save(pasta / "capa.webp", quality=q, method=6)
        if (pasta / "capa.webp").stat().st_size <= 11 * 1024: break
    print(materia, img.size, (pasta / "capa.webp").stat().st_size, "bytes, qualidade", q)
