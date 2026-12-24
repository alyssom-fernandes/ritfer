"""A prova da voz compara o texto com o que o reconhecedor escreveu, e ele escreve números em algarismos. Aqui, as
falas certas que ele escreve de outro jeito têm de passar, e as erradas têm de ser acusadas.
Uso: python conteudo/ferramentas/falar.teste.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import falar  # noqa: E402

CERTAS = [
    ("en", "Forty dollars.", "$40."),
    ("en", "That is twelve hundred and eighty dollars.", "That is $1,280."),
    ("en", "Two pounds cost three dollars.", "£2 cost $3."),
    ("en", "“That is five dollars and fifty cents.”", "That is $5.50."),
    ("en", "It is a jump from nine hundred to eleven hundred dollars.", "It is a jump from $900 to $1100."),
    ("en", "We have a plan with ten gigabytes for thirty dollars a month.", "We have a plan with 10GB for $30 a month."),
    ("de", "Macht zwei Euro achtzig.", "Macht 2,80 Euro."),
    ("de", "Er ist zwei Meter fünfzig hoch, und die Decke dort nur zwei Meter vierzig.", "Er ist 2,50 Meter hoch und die Decke dort nur 2,40 Meter."),
    ("de", "Sie ist von neunzehnhundertsechzig.", "Sie ist von 1960."),
    ("de", "Die Party ist am dritten Mai.", "Die Party ist am 3. Mai."),
    ("de", "Der Tausch läuft vom ersten bis zum einunddreißigsten August.", "Der Tausch läuft vom 1. bis zum 31. August."),
    ("de", "Hundert Euro?", "100 Euro"),
    ("de", "Oswald geht immer um 8.00 Uhr los, nach seiner Uhr.", "Oswald geht immer um 8 Uhr los nach seiner Uhr."),
    ("fr", "Septante euros pour la visite.", "70 euros pour la visite."),
    ("fr", "Le facteur dit : “C'est au septante-deux.”", "Le facteur dit, c'est au 72."),
]
ERRADAS = [
    ("de", "Und du?", "Bildu."),
    ("en", "It is forty dollars.", "It is $60."),
    ("de", "Die Party ist am dritten Mai.", "Die Party ist am 5. Mai."),
    ("fr", "Septante euros.", "60 euros."),
    ("es", "Lo tomo.", "Los tomos."),
]
falhas = []
for lingua, texto, ouviu in CERTAS:
    e = falar.quanto_errou(texto, ouviu, lingua)
    if e > 0.12:
        falhas.append(f"acusou a fala certa ({e:.2f}): {texto} | {ouviu}")
for lingua, texto, ouviu in ERRADAS:
    e = falar.quanto_errou(texto, ouviu, lingua)
    if e <= 0.12:
        falhas.append(f"deixou passar a errada ({e:.2f}): {texto} | {ouviu}")
print("\n".join(falhas) or f"voz: {len(CERTAS) + len(ERRADAS)} casos certos")
sys.exit(1 if falhas else 0)
