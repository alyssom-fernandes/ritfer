# Ritfer: baralho "Estados do Brasil". Uso: .ferramentas/kokoro/Scripts/python.exe -X utf8 conteudo/materias/estados-do-brasil/fazer.py
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
import io, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "capitais"))
from rede import MATERIAS, commons, fonte, gravar, pegar, registro
from PIL import Image, ImageDraw, ImageFont

SE, SU, NE, NO, CO = "Sudeste", "Sul", "Nordeste", "Norte", "Centro-Oeste"
# sigla, nome, capital, região, artigo ("de", "do", "da"), e onde a sigla vai no mapa de 1280 px (ponto do estado, ponto da sigla)
UF = [
    ("SP", "São Paulo", "São Paulo", SE, "de", (700, 780), None), ("RJ", "Rio de Janeiro", "Rio de Janeiro", SE, "do", (905, 797), (995, 850)),
    ("MG", "Minas Gerais", "Belo Horizonte", SE, "de", (850, 680), None), ("ES", "Espírito Santo", "Vitória", SE, "do", (955, 725), (1055, 735)),
    ("PR", "Paraná", "Curitiba", SU, "do", (650, 855), None), ("SC", "Santa Catarina", "Florianópolis", SU, "de", (675, 930), None),
    ("RS", "Rio Grande do Sul", "Porto Alegre", SU, "do", (595, 1010), None),
    ("BA", "Bahia", "Salvador", NE, "da", (900, 500), None), ("PE", "Pernambuco", "Recife", NE, "de", (1075, 385), (1200, 385)),
    ("CE", "Ceará", "Fortaleza", NE, "do", (985, 305), None), ("MA", "Maranhão", "São Luís", NE, "do", (850, 300), None),
    ("PB", "Paraíba", "João Pessoa", NE, "da", (1080, 355), (1200, 335)), ("RN", "Rio Grande do Norte", "Natal", NE, "do", (1075, 318), (1190, 280)),
    ("AL", "Alagoas", "Maceió", NE, "de", (1062, 434), (1165, 448)), ("PI", "Piauí", "Teresina", NE, "do", (915, 385), None),
    ("SE", "Sergipe", "Aracaju", NE, "de", (1045, 460), (1135, 505)),
    ("AM", "Amazonas", "Manaus", NO, "do", (260, 250), None), ("PA", "Pará", "Belém", NO, "do", (610, 270), None),
    ("AC", "Acre", "Rio Branco", NO, "do", (130, 420), None), ("RO", "Rondônia", "Porto Velho", NO, "de", (335, 465), None),
    ("RR", "Roraima", "Boa Vista", NO, "de", (385, 85), None), ("AP", "Amapá", "Macapá", NO, "do", (630, 105), None),
    ("TO", "Tocantins", "Palmas", NO, "do", (740, 420), None),
    ("GO", "Goiás", "Goiânia", CO, "de", (690, 625), None), ("MT", "Mato Grosso", "Cuiabá", CO, "do", (545, 530), None),
    ("MS", "Mato Grosso do Sul", "Campo Grande", CO, "do", (575, 740), None), ("DF", "Distrito Federal", "Brasília", CO, "do", (755, 607), (1080, 610)),
]
assert len(UF) == 27 and len({u[0] for u in UF}) == 27
MAPAS = [("mapa-sudeste-sul", "Regiões Sudeste e Sul", (SE, SU), SE), ("mapa-nordeste", "Região Nordeste", (NE,), NE),
         ("mapa-norte", "Região Norte", (NO,), NO), ("mapa-centro-oeste", "Região Centro-Oeste", (CO,), CO)]
FONTE = "C:/Windows/Fonts/arialbd.ttf"
LARGURA = 1200

pasta = MATERIAS / "estados-do-brasil"
(pasta / "midia").mkdir(parents=True, exist_ok=True)
info = commons(["Brazil Blank Map.svg"], 1280)["Brazil Blank Map.svg"]
base = Image.open(io.BytesIO(pegar(info["mini"], pausa=1))).convert("RGBA")
assert base.width == 1280, base.size
tela = Image.new("RGB", (1280, base.height + 20), "white")
tela.paste(base, (0, 10), base)
FATOR = LARGURA / 1280


def desenhar(regioes):
    """o mapa com os estados da região pintados e só as siglas deles; devolve a imagem e as máscaras"""
    img = tela.copy()
    for s, _, _, r, _, (x, y), _ in UF:
        if r in regioes and s != "DF":
            ImageDraw.floodfill(img, (x, y + 10), (188, 214, 240), thresh=40)
    if CO in regioes:
        ImageDraw.floodfill(img, (755, 617), (120, 160, 205), thresh=40)
    img = img.resize((LARGURA, round(img.height * FATOR)), Image.LANCZOS)
    d, f, mascaras = ImageDraw.Draw(img), ImageFont.truetype(FONTE, 34), []
    for s, nome, _, r, _, (x, y), fora in UF:
        if r not in regioes:
            continue
        px, py = x * FATOR, (y + 10) * FATOR
        lx, ly = (fora[0] * FATOR, (fora[1] + 10) * FATOR) if fora else (px, py)
        cx0, cy0, cx1, cy1 = d.textbbox((lx, ly), s, font=f, anchor="mm")
        if fora:
            d.line([(px, py), (cx0 - 8, ly)], fill=(20, 20, 20), width=3)
            d.ellipse([px - 4, py - 4, px + 4, py + 4], fill=(20, 20, 20))
        caixa = (cx0 - 5, cy0 - 5, cx1 + 5, cy1 + 5)
        d.rounded_rectangle(caixa, radius=4, fill="white")
        d.text((lx, ly), s, font=f, fill=(0, 0, 0), anchor="mm")
        mascaras.append({"x": round(caixa[0] / LARGURA, 4), "y": round(caixa[1] / img.height, 4),
                         "w": round((caixa[2] - caixa[0] + 1) / LARGURA, 4), "h": round((caixa[3] - caixa[1] + 1) / img.height, 4), "r": f"{s}: {nome}"})
    return img, mascaras


cartoes, midia = [], []
por_regiao = {r: [u for u in UF if u[3] == r] for r in (SE, SU, NE, NO, CO)}


def cartoes_de(u):
    s, nome, capital, r, de, _, _ = u
    k = s.lower()
    o = {"de": "", "do": "o ", "da": "a "}[de]
    if nome == capital:
        cap = {"k": f"cap-{k}", "a": r, "tipo": "basico", "frente": f"Qual é a capital do estado {de} {nome}?", "verso": f"{capital} (a cidade tem o nome do estado)"}
    else:
        cap = {"k": f"cap-{k}", "a": r, "tipo": "invertido", "frente": nome, "verso": capital}
    return [cap,
            {"k": f"sig-{k}", "a": r, "tipo": "digitar", "frente": f"Qual é a sigla {de} {nome}?", "verso": s},
            {"k": f"reg-{k}", "a": r, "tipo": "basico", "frente": f"Em que região fica {o}{nome}?", "verso": r}]


for k, titulo, regioes, assunto in MAPAS:
    img, mascaras = desenhar(regioes)
    nome = f"{k}.png"
    img.quantize(48, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(pasta / "midia" / nome, "PNG", optimize=True)
    midia.append(registro(nome, info, f"Mapa do Brasil, {titulo}", "regiões pintadas, siglas escritas e reduzido a 1200 px"))
    mapa = {"k": k, "a": assunto, "tipo": "imagem", "imagem": nome, "mascaras": mascaras, "cabecalho": f"Que sigla está escondida? {titulo}"}
    # primeiro as capitais da região, depois o mapa, as siglas e as regiões
    for r in regioes:
        cartoes += [cartoes_de(u)[0] for u in por_regiao[r]]
    cartoes.append(mapa)
    for i in (1, 2):
        for r in regioes:
            cartoes += [cartoes_de(u)[i] for u in por_regiao[r]]

gravar("estados-do-brasil", {
    "id": "estados-do-brasil", "nome": "Estados do Brasil", "resumo": "Capital, sigla, região e mapa das 27 unidades.", "area": "Geografia", "amostra": "cap-mg",
    "fontes": [fonte("IBGE Localidades", "https://servicodados.ibge.gov.br/api/v1/localidades/estados", "ato oficial (Lei 9.610, art. 8º, IV)"),
               fonte("Mapa de Felipe Menegaz, Wikimedia Commons", info["pagina"], "CC BY-SA 3.0")],
    "cartoes": cartoes}, midia)
