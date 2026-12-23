# Ritfer: baralho "Quadros famosos". Uso: .ferramentas/kokoro/Scripts/python.exe -X utf8 conteudo/materias/quadros-famosos/fazer.py
# Pintores mortos há mais de 70 anos; reproduções em domínio público ou CC0 no Commons, conferidas uma a uma.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
import io, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "capitais"))
from rede import MATERIAS, commons, fonte, gravar, licenca, pegar, registro, sem_tags
from PIL import Image

REN, BAR, ROM, IMP, POS, BR = "Renascimento", "Barroco e rococó", "Neoclassicismo e romantismo", "Realismo e impressionismo", "Depois do impressionismo", "Pintura brasileira"
# chave | título no Brasil | pintor | ano | onde está | assunto | arquivo no Commons; a ordem é a de estudo
OBRAS = """mona-lisa|Mona Lisa|Leonardo da Vinci|c. 1503–1519|Museu do Louvre, Paris|R|Mona Lisa, by Leonardo da Vinci, from C2RMF retouched.jpg
independencia-ou-morte|Independência ou Morte|Pedro Américo|1888|Museu do Ipiranga (Museu Paulista), São Paulo|N|Pedro Américo - Independência ou Morte - cores ajustadas.jpg
noite-estrelada|A Noite Estrelada|Vincent van Gogh|1889|MoMA, Nova York|P|VanGogh-starry night ballance1.jpg
ultima-ceia|A Última Ceia|Leonardo da Vinci|1495–1498|Santa Maria delle Grazie, Milão|R|The Last Supper - Leonardo Da Vinci - High Resolution 32x16.jpg
criacao-de-adao|A Criação de Adão|Michelangelo|c. 1511|Capela Sistina, Vaticano|R|Michelangelo - Creation of Adam (cropped).jpg
o-grito|O Grito|Edvard Munch|1893|Museu Nacional, Oslo|P|Edvard Munch, 1893, The Scream, oil, tempera and pastel on cardboard, 91 x 73 cm, National Gallery of Norway.jpg
nascimento-de-venus|O Nascimento de Vênus|Sandro Botticelli|c. 1485|Galeria Uffizi, Florença|R|Sandro Botticelli - La nascita di Venere - Google Art Project - edited.jpg
primeira-missa|A Primeira Missa no Brasil|Victor Meirelles|1860|Museu Nacional de Belas Artes, Rio de Janeiro|N|Meirelles-primeiramissa2.jpg
brinco-de-perola|Moça com Brinco de Pérola|Johannes Vermeer|c. 1665|Mauritshuis, Haia|B|1665 Girl with a Pearl Earring.jpg
liberdade-guiando|A Liberdade Guiando o Povo|Eugène Delacroix|1830|Museu do Louvre, Paris|O|La Liberté guidant le peuple - Eugène Delacroix - Musée du Louvre Peintures RF 129 - après restauration 2024.jpg
meninas|As Meninas|Diego Velázquez|1656|Museu do Prado, Madri|B|Las Meninas, by Diego Velázquez, from Prado in Google Earth.jpg
escola-de-atenas|A Escola de Atenas|Rafael|1509–1511|Museus do Vaticano|R|"The School of Athens" by Raffaello Sanzio da Urbino.jpg
caipira-picando-fumo|Caipira Picando Fumo|Almeida Júnior|1893|Pinacoteca de São Paulo|N|Almeida Júnior - Caipira Cutting Tobacco - Google Art Project.jpg
ronda-noturna|A Ronda Noturna|Rembrandt|1642|Rijksmuseum, Amsterdã|B|La ronda de noche, por Rembrandt van Rijn.jpg
girassois|Os Girassóis|Vincent van Gogh|1888|National Gallery, Londres|P|Vincent Willem van Gogh 127.jpg
o-beijo|O Beijo|Gustav Klimt|1907–1908|Galeria Belvedere, Viena|P|The Kiss - Gustav Klimt - Google Cultural Institute.jpg
impressao-nascer-do-sol|Impressão, Nascer do Sol|Claude Monet|1872|Museu Marmottan Monet, Paris|I|Monet - Impression, Sunrise.jpg
tres-de-maio|O Três de Maio de 1808|Francisco de Goya|1814|Museu do Prado, Madri|O|El Tres de Mayo, by Francisco de Goya, from Prado thin black margin.jpg
primavera|A Primavera|Sandro Botticelli|c. 1480|Galeria Uffizi, Florença|R|Botticelli-primavera.jpg
casal-arnolfini|O Casal Arnolfini|Jan van Eyck|1434|National Gallery, Londres|R|The Arnolfini portrait (1434).jpg
jardim-das-delicias|O Jardim das Delícias Terrenas|Hieronymus Bosch|c. 1500|Museu do Prado, Madri|R|The Garden of earthly delights.jpg
morte-de-marat|A Morte de Marat|Jacques-Louis David|1793|Museus Reais de Belas-Artes, Bruxelas|O|Death of Marat by David.jpg
napoleao-alpes|Napoleão Cruzando os Alpes|Jacques-Louis David|1801|Castelo de Malmaison, França|O|David - Napoleon crossing the Alps - Malmaison1.jpg
moema|Moema|Victor Meirelles|1866|MASP, São Paulo|N|Victor Meirelles - Moema.jpg
balsa-da-medusa|A Balsa da Medusa|Théodore Géricault|1818–1819|Museu do Louvre, Paris|O|JEAN LOUIS THÉODORE GÉRICAULT - La Balsa de la Medusa (Museo del Louvre, 1818-19).jpg
moulin-de-la-galette|Baile no Moulin de la Galette|Pierre-Auguste Renoir|1876|Museu d'Orsay, Paris|I|Renoir, Pierre-Auguste - Dance at Le Moulin de la Galette, 1876.jpg
grande-jatte|Uma Tarde de Domingo na Ilha de Grande Jatte|Georges Seurat|1884–1886|Art Institute de Chicago|P|A Sunday on La Grande Jatte, Georges Seurat, 1884.jpg
almoco-na-relva|Almoço na Relva|Édouard Manet|1863|Museu d'Orsay, Paris|I|Edouard Manet - Luncheon on the Grass - Google Art Project.jpg
quarto-em-arles|O Quarto em Arles|Vincent van Gogh|1888|Museu Van Gogh, Amsterdã|P|Vincent van Gogh - De slaapkamer - Google Art Project.jpg
redencao-de-cam|A Redenção de Cam|Modesto Brocos|1895|Museu Nacional de Belas Artes, Rio de Janeiro|N|Redenção.jpg
dama-com-arminho|Dama com Arminho|Leonardo da Vinci|c. 1489–1491|Museu Czartoryski, Cracóvia|R|Lady with an Ermine - Leonardo da Vinci (adjusted levels).jpg
saturno|Saturno Devorando um Filho|Francisco de Goya|c. 1819–1823|Museu do Prado, Madri|O|Francisco de Goya, Saturno devorando a su hijo (1819-1823).jpg
respigadeiras|As Respigadeiras|Jean-François Millet|1857|Museu d'Orsay, Paris|I|Jean-François Millet - Gleaners - Google Art Project 2.jpg
caminhante|Caminhante sobre o Mar de Névoa|Caspar David Friedrich|c. 1818|Kunsthalle de Hamburgo|O|Caspar David Friedrich - Wanderer above the Sea of Fog.jpeg
leiteira|A Leiteira|Johannes Vermeer|c. 1658|Rijksmuseum, Amsterdã|B|Johannes Vermeer - Het melkmeisje - Google Art Project.png
olimpia|Olímpia|Édouard Manet|1863|Museu d'Orsay, Paris|I|Edouard Manet - Olympia - Google Art ProjectFXD.jpg
batalha-do-avai|Batalha do Avaí|Pedro Américo|1872–1877|Museu Nacional de Belas Artes, Rio de Janeiro|N|Pedro Américo - Batalha do Avaí.jpg
madona-sistina|Madona Sistina|Rafael|c. 1513|Pinacoteca dos Mestres Antigos, Dresden|R|RAFAEL - Madonna Sixtina (Gemäldegalerie Alter Meister, Dresden, 1513-14. Óleo sobre lienzo, 265 x 196 cm).jpg
venus-de-urbino|Vênus de Urbino|Ticiano|1538|Galeria Uffizi, Florença|R|Tiziano - Venere di Urbino - Google Art Project.jpg
torre-de-babel|A Torre de Babel|Pieter Bruegel, o Velho|1563|Museu de História da Arte, Viena|R|Pieter Bruegel the Elder - The Tower of Babel (Vienna) - Google Art Project - edited.jpg
juramento-dos-horacios|O Juramento dos Horácios|Jacques-Louis David|1784|Museu do Louvre, Paris|O|Le Serment des Horaces - Jacques-Louis David - Musée du Louvre Peintures INV 3692 ; MR 1432.jpg
o-violeiro|O Violeiro|Almeida Júnior|1899|Pinacoteca de São Paulo|N|Almeida Júnior - O Violeiro.jpg
ofelia|Ofélia|John Everett Millais|1851–1852|Tate Britain, Londres|I|John Everett Millais - Ophelia - Google Art Project.jpg
barqueiros|O Almoço dos Barqueiros|Pierre-Auguste Renoir|1880–1881|Phillips Collection, Washington|I|Pierre-Auguste Renoir - Luncheon of the Boating Party - Google Art Project.jpg
terraco-do-cafe|Terraço do Café à Noite|Vincent van Gogh|1888|Museu Kröller-Müller, Países Baixos|P|Van Gogh - Terrace of a Café at Night (Place du Forum) 1888.jpg
a-fonte|A Fonte|Jean-Auguste-Dominique Ingres|1856|Museu d'Orsay, Paris|O|Jean Auguste Dominique Ingres - The Spring - Google Art Project 2.jpg
licao-de-anatomia|A Lição de Anatomia do Dr. Tulp|Rembrandt|1632|Mauritshuis, Haia|B|Rembrandt - The Anatomy Lesson of Dr Nicolaes Tulp.jpg
angelus|O Angelus|Jean-François Millet|1857–1859|Museu d'Orsay, Paris|I|JEAN-FRANÇOIS MILLET - El Ángelus (Museo de Orsay, 1857-1859. Óleo sobre lienzo, 55.5 x 66 cm).jpg
ultimo-tamoio|O Último Tamoio|Rodolfo Amoedo|1883|Museu Nacional de Belas Artes, Rio de Janeiro|N|Ultimo tamoio 1883.jpg
embaixadores|Os Embaixadores|Hans Holbein, o Jovem|1533|National Gallery, Londres|R|Hans Holbein the Younger - The Ambassadors - Google Art Project.jpg
vocacao-de-sao-mateus|A Vocação de São Mateus|Caravaggio|c. 1600|Igreja de São Luís dos Franceses, Roma|B|Caravaggio — The Calling of Saint Matthew.jpg
grande-odalisca|A Grande Odalisca|Jean-Auguste-Dominique Ingres|1814|Museu do Louvre, Paris|O|La grande odalisque - Jean-Auguste Dominique Ingres - Musée du Louvre Peintures RF 1158.jpg
folies-bergere|Um Bar no Folies-Bergère|Édouard Manet|1882|Courtauld Gallery, Londres|I|"Un Bar aux Folies-Bergère" by Édouard Manet (1882).jpg
autorretrato-durer|Autorretrato com casaco de pele|Albrecht Dürer|1500|Antiga Pinacoteca, Munique|R|Dürer Alte Pinakothek.jpg
o-balanco|O Balanço|Jean-Honoré Fragonard|c. 1767|Wallace Collection, Londres|B|The Swing (P430).jpg
maja-nua|A Maja Nua|Francisco de Goya|c. 1797–1800|Museu do Prado, Madri|O|Goya Maja naga2.jpg
guararapes|Batalha dos Guararapes|Victor Meirelles|1879|Museu Nacional de Belas Artes, Rio de Janeiro|N|Victor Meirelles - 'Battle of Guararapes', 1879, oil on canvas, Museu Nacional de Belas Artes, Rio de Janeiro.JPG
comedores-de-batata|Os Comedores de Batata|Vincent van Gogh|1885|Museu Van Gogh, Amsterdã|P|De aardappeleters - s0005V1962 - Van Gogh Museum.jpg
de-onde-viemos|De Onde Viemos? O Que Somos? Para Onde Vamos?|Paul Gauguin|1897–1898|Museu de Belas-Artes de Boston|P|Gauguin - Where Do We Come From? What Are We? Where Are We Going? (1897-98).jpg
mulher-com-sombrinha|Mulher com Sombrinha|Claude Monet|1875|Galeria Nacional de Arte, Washington|I|Claude Monet - Woman with a Parasol - Madame Monet and Her Son - Google Art Project.jpg
jogadores-de-cartas|Os Jogadores de Cartas|Paul Cézanne|c. 1894–1895|Museu d'Orsay, Paris|P|Card Players-Paul Cezanne.jpg
aula-de-danca|A Aula de Dança|Edgar Degas|1874|Museu Metropolitano de Arte, Nova York|I|Edgar Degas The Dance Class.jpg
carroca-de-feno|A Carroça de Feno|John Constable|1821|National Gallery, Londres|O|John Constable - The Hay Wain (1821) - National Gallery.jpg
temeraire|O Último Reboque do Temeraire|J. M. W. Turner|1839|National Gallery, Londres|O|The Fighting Temeraire, JMW Turner, National Gallery.jpg
pesadelo|O Pesadelo|Johann Heinrich Füssli|1781|Instituto de Artes de Detroit|O|Johann Heinrich Füssli - The Nightmare 55.5.A-d1-2019-04-15.jpg
arrufos|Arrufos|Belmiro de Almeida|1887|Museu Nacional de Belas Artes, Rio de Janeiro|N|Belmiro de Almeida - Arrufos, 1887.jpg
ninfeias|Ninfeias|Claude Monet|1906|Art Institute de Chicago|I|Claude Monet - Water Lilies - 1906, Ryerson.jpg
mae-de-whistler|Arranjo em Cinza e Preto (a mãe do pintor)|James Whistler|1871|Museu d'Orsay, Paris|I|Whistlers Mother high res.jpg
menino-azul|O Menino Azul|Thomas Gainsborough|c. 1770|Biblioteca Huntington, Califórnia|B|The Blue Boy.jpg
judite|Judite Decapitando Holofernes|Artemisia Gentileschi|c. 1620|Galeria Uffizi, Florença|B|Judit decapitando a Holofernes, por Artemisia Gentileschi.jpg
cavaleiro-sorridente|O Cavaleiro Sorridente|Frans Hals|1624|Wallace Collection, Londres|B|Cavalier soldier Hals-1624x.jpg
cacadores-na-neve|Caçadores na Neve|Pieter Bruegel, o Velho|1565|Museu de História da Arte, Viena|R|Pieter Bruegel the Elder - Hunters in the Snow (Winter) - Google Art Project.jpg
tempestade|A Tempestade|Giorgione|c. 1508|Galeria da Academia, Veneza|R|Giorgione - Das Gewitter.jpg
assuncao|Assunção da Virgem|Ticiano|1516–1518|Basílica dei Frari, Veneza|R|Tizian 041.jpg
moulin-rouge|No Moulin Rouge|Henri de Toulouse-Lautrec|c. 1892–1895|Art Institute de Chicago|P|Henri de Toulouse-Lautrec, At the Moulin Rouge.jpg
adele|Retrato de Adele Bloch-Bauer I|Gustav Klimt|1907|Neue Galerie, Nova York|P|Gustav Klimt, 1907, Adele Bloch-Bauer I, Neue Galerie New York.jpg
dama-de-shalott|A Dama de Shalott|John William Waterhouse|1888|Tate Britain, Londres|I|John William Waterhouse - The Lady of Shalott - Google Art Project edit.jpg
madame-x|Madame X|John Singer Sargent|1884|Museu Metropolitano de Arte, Nova York|I|Madame X (Madame Pierre Gautreau), John Singer Sargent, 1884 (unfree frame crop).jpg
cigana-adormecida|A Cigana Adormecida|Henri Rousseau|1897|MoMA, Nova York|P|La Bohémienne endormie.jpg
composicao-8|Composição VIII|Wassily Kandinsky|1923|Museu Guggenheim, Nova York|P|Vassily Kandinsky, 1923 - Composition 8, huile sur toile, 140 cm x 201 cm, Musée Guggenheim, New York.jpg"""
ASSUNTO = {"R": REN, "B": BAR, "O": ROM, "I": IMP, "P": POS, "N": BR}
OBRAS = [x.split("|") for x in OBRAS.split("\n")]
assert len(OBRAS) == 80 and sum(o[5] == "N" for o in OBRAS) == 10 and len({o[0] for o in OBRAS}) == 80, (len(OBRAS), sum(o[5] == "N" for o in OBRAS))


def main():
    info = commons([o[6] for o in OBRAS], 960)
    ruins = [(o[6], sem_tags(info[o[6]]["meta"].get("LicenseShortName")) if o[6] in info else "NÃO EXISTE") for o in OBRAS
             if o[6] not in info or licenca(info[o[6]]["meta"]) not in ("domínio público", "CC0 1.0")]
    if ruins:
        raise SystemExit("\n".join(map(str, ruins)))
    pasta = MATERIAS / "quadros-famosos"
    (pasta / "midia").mkdir(parents=True, exist_ok=True)

    def jpeg(img, caminho, teto):
        while True:
            for q in (82, 75, 68, 60, 52, 45):
                img.save(caminho, "JPEG", quality=q, optimize=True, progressive=True)
                if caminho.stat().st_size <= teto:
                    return
            img = img.resize((img.width * 9 // 10, img.height * 9 // 10), Image.LANCZOS)

    cartoes, midia = [], []
    for k, titulo, pintor, ano, onde, a, arq in OBRAS:
        i = info[arq]
        img = Image.open(io.BytesIO(pegar(i["mini"], pausa=1.0))).convert("RGB")
        img.thumbnail((640, 640), Image.LANCZOS)
        nome = f"{k}.jpg"
        jpeg(img, pasta / "midia" / nome, 54 * 1024)
        r = registro(nome, i, f"{titulo}, de {pintor}", "reduzida para até 640 px, JPEG")
        r["autor"] = pintor
        midia.append(r)
        onde_ = f"{ano[0].upper() + ano[1:] if not ano.startswith('c.') else ano}, {onde}."
        cartoes.append({"k": f"{k}-pintor", "a": ASSUNTO[a], "tipo": "basico", "imagem": nome, "frente": "Quem pintou?", "verso": pintor, "extra": f"<i>{titulo}</i>, {onde_}"})
        cartoes.append({"k": f"{k}-titulo", "a": ASSUNTO[a], "tipo": "basico", "imagem": nome, "frente": "Que quadro é este?", "verso": titulo, "extra": f"{pintor}, {onde_}"})
        if k == "mona-lisa":
            capa = img.copy()
            capa.thumbnail((240, 240), Image.LANCZOS)
            jpeg(capa, pasta / "capa.jpg", 11 * 1024)

    # primeiro quem pintou e o título de dez em dez, para não vir o par em seguida
    ordem = []
    for n in range(0, len(cartoes), 20):
        bloco = cartoes[n : n + 20]
        ordem += bloco[0::2] + bloco[1::2]
    gravar("quadros-famosos", {
        "id": "quadros-famosos", "nome": "Quadros famosos", "resumo": "Oitenta obras: quem pintou e como se chama.", "area": "Arte",
        "amostra": "mona-lisa-pintor", "capa": "capa.jpg",
        "fontes": [fonte("Wikimedia Commons", "https://commons.wikimedia.org/", "domínio público"),
                   fonte("Wikipédia (título, ano e museu)", "https://pt.wikipedia.org/", "CC BY-SA 4.0")],
        "cartoes": ordem}, midia)


if __name__ == "__main__":
    main()
