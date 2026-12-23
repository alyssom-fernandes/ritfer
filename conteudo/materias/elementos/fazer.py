# Ritfer: baralho "Elementos químicos". Uso: .ferramentas/kokoro/Scripts/python.exe -X utf8 conteudo/materias/elementos/fazer.py
# Nomes em português do Brasil conferidos com o Wikidata; cada uso tem a página da Wikipédia onde se confere.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
import sys, urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "capitais"))
from rede import fonte, gravar

# símbolo e nome, na ordem do número atômico
TABELA = """H Hidrogênio|He Hélio|Li Lítio|Be Berílio|B Boro|C Carbono|N Nitrogênio|O Oxigênio|F Flúor|Ne Neônio|Na Sódio|Mg Magnésio|Al Alumínio|
Si Silício|P Fósforo|S Enxofre|Cl Cloro|Ar Argônio|K Potássio|Ca Cálcio|Sc Escândio|Ti Titânio|V Vanádio|Cr Cromo|Mn Manganês|Fe Ferro|Co Cobalto|
Ni Níquel|Cu Cobre|Zn Zinco|Ga Gálio|Ge Germânio|As Arsênio|Se Selênio|Br Bromo|Kr Criptônio|Rb Rubídio|Sr Estrôncio|Y Ítrio|Zr Zircônio|Nb Nióbio|
Mo Molibdênio|Tc Tecnécio|Ru Rutênio|Rh Ródio|Pd Paládio|Ag Prata|Cd Cádmio|In Índio|Sn Estanho|Sb Antimônio|Te Telúrio|I Iodo|Xe Xenônio|Cs Césio|
Ba Bário|La Lantânio|Ce Cério|Pr Praseodímio|Nd Neodímio|Pm Promécio|Sm Samário|Eu Európio|Gd Gadolínio|Tb Térbio|Dy Disprósio|Ho Hólmio|Er Érbio|
Tm Túlio|Yb Itérbio|Lu Lutécio|Hf Háfnio|Ta Tântalo|W Tungstênio|Re Rênio|Os Ósmio|Ir Irídio|Pt Platina|Au Ouro|Hg Mercúrio|Tl Tálio|Pb Chumbo|
Bi Bismuto|Po Polônio|At Astato|Rn Radônio|Fr Frâncio|Ra Rádio|Ac Actínio|Th Tório|Pa Protactínio|U Urânio|Np Netúnio|Pu Plutônio|Am Amerício|
Cm Cúrio|Bk Berquélio|Cf Califórnio|Es Einstênio|Fm Férmio|Md Mendelévio|No Nobélio|Lr Laurêncio|Rf Rutherfórdio|Db Dúbnio|Sg Seabórgio|Bh Bóhrio|
Hs Hássio|Mt Meitnério|Ds Darmstádtio|Rg Roentgênio|Cn Copernício|Nh Nihônio|Fl Fleróvio|Mc Moscóvio|Lv Livermório|Ts Tenessino|Og Oganessônio"""
EL = [tuple(x.split(" ")) for x in TABELA.replace("\n", "").split("|")]
assert len(EL) == 118
Z = {s: i + 1 for i, (s, _) in enumerate(EL)}
NOME = dict(EL)

FAMILIAS = {
    "Hidrogênio e alcalinos": "H Li Na K Rb Cs Fr", "Alcalinoterrosos": "Be Mg Ca Sr Ba Ra", "Família do boro": "B Al Ga In Tl Nh",
    "Família do carbono": "C Si Ge Sn Pb Fl", "Família do nitrogênio": "N P As Sb Bi Mc", "Calcogênios": "O S Se Te Po Lv",
    "Halogênios": "F Cl Br I At Ts", "Gases nobres": "He Ne Ar Kr Xe Rn Og",
    "Metais de transição": " ".join(s for s, z in Z.items() if 21 <= z <= 30 or 39 <= z <= 48 or 72 <= z <= 80 or 104 <= z <= 112),
    "Lantanídeos": " ".join(s for s, z in Z.items() if 57 <= z <= 71), "Actinídeos": " ".join(s for s, z in Z.items() if 89 <= z <= 103),
}
FAM = {s: f for f, x in FAMILIAS.items() for s in x.split()}
assert len(FAM) == 118

# ordem de estudo dos símbolos: do que mais aparece na escola ao mais raro
COMUNS = """H O C N Na Cl Fe Ca K He S P Mg Al Cu Au Ag Zn F Si Ne Li Pb Hg Sn I U Br Ni Ar B Be Mn Cr Co Pt Ti Ba As W Ra Rn Kr Xe Se Sr Cs
Pu Th Po Sb Cd Bi V Ge Ga Nb Mo Pd""".split()
ORDEM = COMUNS + [s for s, _ in EL if s not in COMUNS]
NUMEROS = [s for s in ORDEM if Z[s] <= 36 or s in "Ag Sn I Ba Pt Au Hg Pb U".split()]

# família: (símbolo, como se diz "o elemento")
FAMILIA_DE = "Na Ca Cl He O K Mg F Ne C N Fe Al Li Br I Ar S P Si Cu Ba B U Kr Pb Ce Sr Se As".split()
RESPOSTA = {"Na": "Metais alcalinos (grupo 1)", "K": "Metais alcalinos (grupo 1)", "Li": "Metais alcalinos (grupo 1)",
            "Ca": "Metais alcalinoterrosos (grupo 2)", "Mg": "Metais alcalinoterrosos (grupo 2)", "Ba": "Metais alcalinoterrosos (grupo 2)", "Sr": "Metais alcalinoterrosos (grupo 2)",
            "Fe": "Metais de transição (grupo 8)", "Cu": "Metais de transição (grupo 11)", "Ce": "Lantanídeos", "U": "Actinídeos",
            "B": "Família do boro (grupo 13)", "Al": "Família do boro (grupo 13)", "C": "Família do carbono (grupo 14)", "Si": "Família do carbono (grupo 14)", "Pb": "Família do carbono (grupo 14)",
            "N": "Família do nitrogênio (grupo 15)", "P": "Família do nitrogênio (grupo 15)", "As": "Família do nitrogênio (grupo 15)",
            "O": "Calcogênios (grupo 16)", "S": "Calcogênios (grupo 16)", "Se": "Calcogênios (grupo 16)",
            "F": "Halogênios (grupo 17)", "Cl": "Halogênios (grupo 17)", "Br": "Halogênios (grupo 17)", "I": "Halogênios (grupo 17)",
            "He": "Gases nobres (grupo 18)", "Ne": "Gases nobres (grupo 18)", "Ar": "Gases nobres (grupo 18)", "Kr": "Gases nobres (grupo 18)"}

# uso marcante: (símbolo, pergunta, palavra que a página da fonte precisa trazer)
USOS = [
    ("Si", "Que elemento é a base dos chips de computador?", "semicondutor"),
    ("Fe", "Que metal é o principal componente do aço?", "aço"),
    ("O", "Que gás a respiração humana tira do ar para viver?", "respiração"),
    ("Ca", "Que elemento é o principal mineral de ossos e dentes?", "ossos"),
    ("Cl", "Que elemento se usa para desinfetar água de piscina?", "piscina"),
    ("F", "Que elemento vai na pasta de dente contra cáries?", "cárie"),
    ("He", "Que gás nobre, mais leve que o ar, enche balões de festa?", "balões"),
    ("I", "Que elemento, somado ao sal de cozinha, previne o bócio?", "bócio"),
    ("Al", "De que metal leve são feitas as latinhas de refrigerante?", "latas"),
    ("Cu", "Que metal avermelhado é o mais usado em fios elétricos?", "fios"),
    ("Li", "Que metal dá nome às baterias recarregáveis dos celulares?", "baterias"),
    ("W", "De que metal é o filamento das lâmpadas incandescentes?", "filamento"),
    ("Ne", "Que gás nobre dá a luz vermelho-alaranjada dos letreiros?", "letreiros"),
    ("U", "Que elemento é o combustível mais usado nas usinas nucleares?", "combustível"),
    ("Hg", "Que metal é líquido à temperatura ambiente e ia em termômetros?", "termômetros"),
    ("N", "Que gás é cerca de 78% do ar seco?", "78"),
    ("H", "Que elemento é o mais abundante do Universo?", "abundante"),
    ("C", "De que elemento são feitos o diamante e o grafite?", "diamante"),
    ("Zn", "Que metal reveste o aço na galvanização contra ferrugem?", "galvaniza"),
    ("Cr", "Que metal dá ao aço inoxidável a resistência à corrosão?", "inoxidável"),
    ("Ti", "Que metal leve e resistente é muito usado em implantes dentários?", "implantes"),
    ("Nb", "Que metal, abundante no Brasil, deixa o aço mais resistente?", "Brasil"),
    ("Pb", "Que metal pesado e tóxico se usa como blindagem contra raios X?", "raios-X"),
    ("Sn", "Que metal se junta ao cobre para fazer o bronze?", "bronze"),
    ("Au", "Que metal amarelo quase não se oxida e serve de reserva de valor?", "reserva"),
    ("S", "Que elemento amarelo se usa na vulcanização da borracha?", "vulcaniza"),
    ("P", "Que elemento, na forma branca, pega fogo sozinho em contato com o ar?", "espontaneamente"),
    ("K", "Que elemento, abundante na banana, faz par com o sódio nas células?", "banana"),
    ("Mg", "Que metal fica no centro da molécula de clorofila?", "clorofila"),
    ("Ar", "Que gás nobre é o mais abundante na atmosfera da Terra?", "atmosfera"),
    ("Ra", "Que elemento radioativo Marie e Pierre Curie descobriram com o polônio?", "Curie"),
    ("Ag", "Que metal é o melhor condutor de eletricidade?", "condu"),
    ("Ba", "Que elemento está no contraste engolido em exames de raio X?", "contraste"),
    ("Am", "Que elemento radioativo é usado em detectores de fumaça?", "fumaça"),
    ("Pt", "Que metal nobre é muito usado em catalisadores de carros?", "conversor"),
    ("Cs", "Que elemento radioativo, em forma de isótopo 137, contaminou Goiânia em 1987?", "Goiânia"),
]
PAGINA = {"Hg": "Mercúrio (elemento químico)", "Au": "Ouro", "Pt": "Platina", "Ag": "Prata", "P": "Fósforo", "S": "Enxofre", "Ra": "Rádio (elemento químico)",
          "C": "Carbono", "Cs": "Acidente radiológico de Goiânia", "Ar": "Argônio", "Ne": "Neon", "Cu": "Cobre", "Fe": "Ferro", "Si": "Silício"}


def url(s):
    return "https://pt.wikipedia.org/wiki/" + urllib.parse.quote(PAGINA.get(s, NOME[s]).replace(" ", "_"), safe="_()")


def artigo(s):
    return f"{'da' if s in ('Ag', 'Pt') else 'do'} {NOME[s].lower()}"


cartoes = []


def simbolo(s):
    return {"k": f"s-{Z[s]}", "a": FAM[s], "tipo": "invertido", "frente": s, "verso": NOME[s]}


def numero(s):
    return {"k": f"z-{Z[s]}", "a": FAM[s], "tipo": "digitar", "frente": f"Qual é o número atômico {artigo(s)}?", "verso": str(Z[s])}


def familia(s):
    nome = artigo(s)
    if s in ("B", "C", "N"):  # o nome da família entregaria a resposta: pergunta-se o grupo
        o = "o " + NOME[s].lower()
        return {"k": f"f-{Z[s]}", "a": FAM[s], "tipo": "basico", "frente": f"Em que grupo da tabela periódica está {o}?", "verso": {"B": "Grupo 13", "C": "Grupo 14", "N": "Grupo 15"}[s]}
    return {"k": f"f-{Z[s]}", "a": FAM[s], "tipo": "basico", "frente": f"Qual é a família {nome} na tabela periódica?", "verso": RESPOSTA[s]}


def uso(u):
    s, pergunta, _ = u
    return {"k": f"u-{Z[s]}", "a": FAM[s], "tipo": "basico", "frente": pergunta, "verso": NOME[s], "fonte": url(s)}


# blocos: os símbolos dos 24 primeiros, depois números, famílias e usos deles, e assim por diante
usos = {u[0]: u for u in USOS}
for ini in range(0, len(ORDEM), 24):
    bloco = ORDEM[ini : ini + 24]
    cartoes += [simbolo(s) for s in bloco]
    cartoes += [familia(s) for s in bloco if s in FAMILIA_DE]
    cartoes += [uso(usos[s]) for s in bloco if s in usos]
    cartoes += [numero(s) for s in sorted(bloco, key=Z.get) if s in NUMEROS]

if __name__ == "__main__":
    gravar("elementos", {
        "id": "elementos", "nome": "Elementos químicos", "resumo": "Os 118: símbolo, número atômico, família e uso.", "area": "Química", "amostra": "s-11",
        "fontes": [fonte("Wikidata", "https://www.wikidata.org/", "CC0 1.0"),
                   fonte("Wikipédia em português (os usos)", "https://pt.wikipedia.org/", "CC BY-SA 4.0")],
        "cartoes": cartoes})
