# Ritfer: baralho "Bandeiras do mundo". Uso: .ferramentas/kokoro/Scripts/python.exe -X utf8 conteudo/materias/bandeiras/fazer.py
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
import io, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "capitais"))
from paises import PAISES
from rede import MATERIAS, commons, fonte, gravar, pegar, registro
from PIL import Image

# nome em inglês do arquivo "Flag of ….svg" no Commons
INGLES = dict(x.split(":", 1) for x in (
    "br:Brazil|ar:Argentina|uy:Uruguay|py:Paraguay|bo:Bolivia|pe:Peru|co:Colombia|ve:Venezuela|gy:Guyana|sr:Suriname|cl:Chile|ec:Ecuador|"
    "cn:the People's Republic of China|in:India|us:the United States|id:Indonesia|pk:Pakistan|ng:Nigeria|bd:Bangladesh|ru:Russia|mx:Mexico|et:Ethiopia|"
    "jp:Japan|eg:Egypt|ph:the Philippines|cd:the Democratic Republic of the Congo|vn:Vietnam|ir:Iran|tr:Turkey|de:Germany|fr:France|gb:the United Kingdom|"
    "th:Thailand|za:South Africa|tz:Tanzania|it:Italy|mm:Myanmar|ke:Kenya|kr:South Korea|es:Spain|ug:Uganda|af:Afghanistan (2013–2021)|dz:Algeria|"
    "ua:Ukraine|sd:Sudan|iq:Iraq|pl:Poland|ca:Canada|ma:Morocco|ao:Angola|uz:Uzbekistan|my:Malaysia|sa:Saudi Arabia|gh:Ghana|mg:Madagascar|mz:Mozambique|"
    "ci:Côte d'Ivoire|np:Nepal|cm:Cameroon|ye:Yemen|au:Australia (converted)|kp:North Korea|sy:Syria|bf:Burkina Faso|ml:Mali|ne:Niger|lk:Sri Lanka|"
    "kz:Kazakhstan|td:Chad|zm:Zambia|ro:Romania|gt:Guatemala|so:Somalia|mw:Malawi|gn:Guinea|nl:the Netherlands|sn:Senegal|kh:Cambodia|zw:Zimbabwe|rw:Rwanda|"
    "bj:Benin|bi:Burundi|ss:South Sudan|be:Belgium|tn:Tunisia|cu:Cuba|ht:Haiti|cz:the Czech Republic|do:the Dominican Republic|gr:Greece|se:Sweden|"
    "jo:Jordan|pt:Portugal|az:Azerbaijan|ae:the United Arab Emirates|il:Israel|hu:Hungary|tj:Tajikistan|by:Belarus|pg:Papua New Guinea|at:Austria|"
    "ch:Switzerland|hn:Honduras|tg:Togo|sl:Sierra Leone|kg:Kyrgyzstan|rs:Serbia|la:Laos|bg:Bulgaria|ly:Libya|cg:the Republic of the Congo|tm:Turkmenistan|"
    "lb:Lebanon|dk:Denmark|sg:Singapore|fi:Finland|no:Norway|sk:Slovakia|cr:Costa Rica|nz:New Zealand|lr:Liberia|cf:the Central African Republic|ie:Ireland|"
    "ps:Palestine|ni:Nicaragua|om:Oman|mr:Mauritania|pa:Panama|kw:Kuwait|hr:Croatia|ge:Georgia|ba:Bosnia and Herzegovina|er:Eritrea|mn:Mongolia|am:Armenia|"
    "lt:Lithuania|jm:Jamaica|al:Albania|qa:Qatar|gm:The Gambia|na:Namibia|bw:Botswana|md:Moldova|ga:Gabon|ls:Lesotho|si:Slovenia|gw:Guinea-Bissau|lv:Latvia|"
    "gq:Equatorial Guinea|mk:North Macedonia|bh:Bahrain|tt:Trinidad and Tobago|cy:Cyprus|tl:East Timor|ee:Estonia|mu:Mauritius|sz:Eswatini|dj:Djibouti|"
    "fj:Fiji|km:the Comoros|bt:Bhutan|lu:Luxembourg|sb:the Solomon Islands|me:Montenegro|mt:Malta|sv:El Salvador|cv:Cape Verde|bn:Brunei|mv:Maldives|"
    "bz:Belize|bs:the Bahamas|is:Iceland|vu:Vanuatu|bb:Barbados|ws:Samoa|st:São Tomé and Príncipe|lc:Saint Lucia|sc:Seychelles|ki:Kiribati|gd:Grenada|"
    "vc:Saint Vincent and the Grenadines|to:Tonga|ag:Antigua and Barbuda|ad:Andorra|fm:the Federated States of Micronesia|dm:Dominica|"
    "mh:the Marshall Islands|kn:Saint Kitts and Nevis|mc:Monaco|li:Liechtenstein|sm:San Marino|pw:Palau|nr:Nauru|tv:Tuvalu|va:Vatican City|"
).split("|") if x)

# só quando ajuda a não confundir: o que separa da parecida (até 12 palavras)
EXTRA = {
    "td": "Azul mais escuro que o da Romênia; são quase iguais.", "ro": "Azul mais claro que o do Chade; são quase iguais.",
    "id": "Mais comprida que a de Mônaco, com as mesmas cores.", "mc": "Quase quadrada; a da Indonésia é mais comprida.",
    "pl": "Branco em cima; em Mônaco e na Indonésia é o vermelho.",
    "ie": "Verde junto ao mastro; na da Costa do Marfim, laranja.", "ci": "Laranja junto ao mastro; na da Irlanda, verde.",
    "ml": "Sem estrela; a do Senegal tem uma estrela verde.", "sn": "Como a do Mali, com uma estrela verde no meio.",
    "gn": "Vermelho junto ao mastro; na do Mali, verde.",
    "au": "Estrelas brancas; a da Nova Zelândia tem quatro vermelhas.", "nz": "Quatro estrelas vermelhas; na da Austrália elas são brancas.",
    "co": "O amarelo ocupa metade; a do Equador tem brasão.", "ec": "Como a da Colômbia, com o brasão no centro.",
    "nl": "Azul mais escuro que o da bandeira de Luxemburgo.", "lu": "Azul claro; o da bandeira dos Países Baixos é escuro.",
    "it": "A do México usa tons mais escuros e tem brasão.", "mx": "Como a da Itália, mais escura, com águia no centro.",
    "no": "Vermelha com cruz azul; a da Islândia é o inverso.", "is": "Azul com cruz vermelha; a da Noruega é o inverso.",
    "ps": "Como a da Jordânia, sem a estrela branca.", "jo": "A estrela branca a separa da bandeira da Palestina.",
    "sd": "Triângulo verde; na da Palestina ele é vermelho.",
    "bd": "Como a do Japão, em verde com disco vermelho.",
    "lv": "Grená com faixa branca fina; a da Áustria é vermelha viva.", "at": "Vermelho vivo; a da Letônia é grená, de faixa fina.",
    "qa": "Grená e muito comprida; a do Barein é vermelha.", "bh": "Vermelha; a do Catar é grená e mais comprida.",
    "li": "A coroa dourada a separa da bandeira do Haiti.",
    "eg": "Águia dourada no centro; a do Iêmen não tem nada.", "ye": "Três faixas sem emblema; Egito e Iraque têm no centro.",
    "af": "Usada pela República; o governo talibã hasteia outra, branca.",
    "ne": "Disco laranja; a da Índia tem uma roda azul.",
    "lr": "Uma estrela só; a dos Estados Unidos tem cinquenta.",
    "ni": "O brasão não tem a coroa de louros do de El Salvador.", "sv": "O brasão é cercado de louros, ao contrário do da Nicarágua.",
    "ru": "Sem brasão; a Eslováquia e a Eslovênia têm um.", "sk": "Cruz dupla sobre três montes; a da Eslovênia tem montanha.",
    "si": "Brasão com montanha; a da Eslováquia tem cruz dupla.",
}

arquivos = {iso: f"Flag of {INGLES[iso]}.svg" for iso, *_ in PAISES}
# o arquivo principal de Omã está em OGL-om, fora da lista: entra a versão 3:2 em domínio público
arquivos["om"] = "Flag of Oman (3-2).svg"
info = commons(list(arquivos.values()), 330)
pasta = MATERIAS / "bandeiras"
(pasta / "midia").mkdir(parents=True, exist_ok=True)


def gravar_png(img, caminho, cores=128):
    img = img.convert("RGBA")
    if img.getextrema()[3][0] < 255:  # só o Nepal não é retângulo
        img = img.quantize(cores, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    else:
        img = img.convert("RGB").quantize(cores, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    img.save(caminho, "PNG", optimize=True)


cartoes, midia = [], []
for iso, pais, _, cont in PAISES:
    i = info[arquivos[iso]]
    img = Image.open(io.BytesIO(pegar(i["mini"], pausa=0.6))).convert("RGBA")
    img = img.resize((320, round(img.height * 320 / img.width)), Image.LANCZOS)
    nome = f"{iso}.png"
    gravar_png(img, pasta / "midia" / nome)
    midia.append(registro(nome, i, f"Bandeira: {pais}", "reduzida a 320 px de largura, PNG com paleta"))
    cartoes.append({"k": iso, "a": cont, "tipo": "basico", "imagem": nome, "frente": "De que país é esta bandeira?", "verso": pais,
                    **({"extra": EXTRA[iso]} if iso in EXTRA else {})})
    if iso == "br":
        capa = img.resize((240, round(img.height * 240 / img.width)), Image.LANCZOS)
        gravar_png(capa, pasta / "capa.png", 64)

gravar("bandeiras", {
    "id": "bandeiras", "nome": "Bandeiras do mundo", "resumo": "As bandeiras dos 193 países da ONU, Vaticano e Palestina.", "area": "Geografia",
    "amostra": "br", "capa": "capa.png",
    "fontes": [fonte("Wikimedia Commons", "https://commons.wikimedia.org/", "domínio público")],
    "cartoes": cartoes}, midia)
