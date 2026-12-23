# Ritfer: a voz vai falar o que o exercício ensina? Confere nos fonemas do espeak, os mesmos que o Kokoro e o Piper
# recebem, antes de gravar: par de sons que a voz não separa, homófono que não é, ligação que falta ou que sobra.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
#
#   python conteudo/ferramentas/fonemas.py fr [es de]      sai com 1 se houver erro; --ver mostra todos os fonemas
#   python conteudo/ferramentas/fonemas.py --palavras fr   compara cada palavra das falas (audio/lista.jsonl) com a
#                                                          pronúncia do dicionário; é uma lista para ler, não um erro
#
# O que a voz lê errado se conserta no item: "le" traz a escrita que ela lê direito (o texto da tela não muda).
import json
import os
import re
import sys

import espeakng_loader
from phonemizer import phonemize
from phonemizer.backend.espeak.wrapper import EspeakWrapper

sys.stdout.reconfigure(encoding="utf-8")
EspeakWrapper.set_library(espeakng_loader.get_library_path())
EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
CONTEUDO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
MARCA = {"fr": "fr-fr", "es": "es-419", "de": "de"}
VER = "--ver" in sys.argv


_leituras = {}


def leitura(lingua, texto):
    """O que a voz recebe de verdade: a montagem troca a escrita que ela lê errado (leitura-voz.mjs, voz.json)."""
    if lingua not in _leituras:
        p = os.path.join(CONTEUDO, lingua, "audio", "lista.jsonl")
        with open(p, encoding="utf-8") as f:
            _leituras[lingua] = {x["t"]: x["le"] for x in map(json.loads, f) if x.get("le")}
    return _leituras[lingua].get(texto, texto)


def fonemas(lingua, textos):
    textos = [leitura(lingua, t) for t in textos]
    if not textos:
        return []
    # a vírgula fica: é nela que a voz para, e ligação não atravessa pausa
    saida = phonemize(list(textos), language=MARCA[lingua], backend="espeak", with_stress=False, preserve_punctuation=True)
    return [re.sub(r"\((?:en|fr|de|es)[\w-]*\)", "", s).strip() for s in saida]


def pares(lingua, p, erro):
    todos = [(g, x) for g in p["itens"] for x in g["pares"]]
    a, b = fonemas(lingua, [x[0] for _, x in todos]), fonemas(lingua, [x[1] for _, x in todos])
    for (g, x), fa, fb in zip(todos, a, b):
        if VER:
            print(f"   {g['id']}: {x[0]} {fa} | {x[1]} {fb}")
        if fa == fb:
            erro(f"{p['ex']} {g['id']}: a voz não separa {x[0]} de {x[1]} ({fa})")
    return len(todos)


def iguais(lingua, p, erro):
    """Homófonos: as opções soam iguais. O e aberto e o fechado (est, et; ces, c'est) valem como iguais, que é como a
    escola francesa os ensina."""
    linhas = [(x, o) for x in p["itens"] for o in x["o"]]
    sons = fonemas(lingua, [o for _, o in linhas])
    por = {}
    for (x, o), s in zip(linhas, sons):
        por.setdefault(x["id"], (x, []))[1].append((o, s.replace(" ", "").replace("ɛ", "e")))
    for x, l in por.values():
        if VER:
            print(f"   {x['id']}: {l}")
        if len({s for _, s in l}) > 1:
            erro(f"{p['ex']} {x['id']}: não soam iguais: " + " | ".join(f"{o} {s}" for o, s in l))
    return len(por)


VOGAL = "aeiouyɑɛɔøœəɪʊɐæɜ"


def ligacoes(lingua, p, erro):
    """Cada divisa entre duas palavras: liga onde o item diz, não liga onde ele nega; no que é livre, tanto faz."""
    itens = [x for x in p["itens"] if x.get("vaos")]
    sons = fonemas(lingua, [x.get("le") or x["f"] for x in itens])
    # cada palavra sozinha, para saber se a consoante do fim é da ligação ou da própria palavra
    soltas = [fonemas(lingua, [re.sub(r"[.,?!]", "", w).strip() or "e" for w in x["partes"]]) for x in itens]
    for x, s, so in zip(itens, sons, soltas):
        palavras = [w for w in (re.sub(r"[.,?!;:]", "", w) for w in s.split(" ")) if w]
        if VER:
            print(f"   {x['id']}: {'|'.join(x['partes'])} → {s}")
        if len(palavras) != len(x["partes"]):
            # "de temps en temps" sai numa palavra só; confere-se de olho, com --ver
            print(f"   de olho, {x['id']}: {x['f']} → {s}")
            continue
        for k in range(len(palavras) - 1):
            # a consoante nova no fim, ou o s de six e dix, que sozinho soa s e na ligação soa z
            liga = palavras[k] != so[k] and palavras[k][-1] in "ztnʁpk" and palavras[k + 1][0] in VOGAL
            if k in x["certas"] and not liga:
                erro(f"{p['ex']} {x['id']}: a voz não liga {x['partes'][k]} a {x['partes'][k + 1]} ({s})")
            if liga and k not in x["certas"] and k not in x.get("livres", []):
                erro(f"{p['ex']} {x['id']}: a voz liga {x['partes'][k]} a {x['partes'][k + 1]}, e o item diz que não ({s})")
    return len(itens)


def mudas(lingua, p, erro):
    """Letras mudas: a consoante do fim que o item diz muda não pode soar, e a que ele não marca tem de soar."""
    itens = [x for x in p["itens"] if x.get("palavra") and not x.get("vaos")]
    sons = fonemas(lingua, [x["palavra"] for x in itens])
    for x, s in zip(itens, sons):
        fim, k = x["partes"][-1], len(x["partes"]) - 1
        som = {"t": "td", "d": "dt", "s": "sz", "x": "sz", "z": "z", "p": "p", "r": "ʁ", "c": "ks", "g": "ɡk", "b": "bp"}.get(fim, fim)
        if VER:
            print(f"   {x['id']}: {x['palavra']} {x['partes']} mudas {x['certas']} → {s}")
        if not re.fullmatch(r"[bcdfgklmpqrstxz]", fim):
            continue
        # vertes: o t que soa é o do meio, e não o s do fim
        antes = [y for i, y in enumerate(x["partes"][:-1]) if i not in x["certas"] and re.fullmatch(r"[bcdfgklmpqrstxz]+", y)]
        soa = s[-1] in som and not (antes and antes[-1][-1] in som)
        if k in x["certas"] and soa:
            erro(f"{p['ex']} {x['id']}: em {x['palavra']}, a voz fala o {fim} ({s})")
        if k not in x["certas"] and s[-1] not in som:
            erro(f"{p['ex']} {x['id']}: em {x['palavra']}, o {fim} devia soar ({s})")
    return len(itens)


def simples(lingua, s):
    """Só o que muda a palavra: sem acento tônico, duração, divisão nem as trocas que o dicionário e o espeak escrevem
    cada um do seu jeito (e aberto e fechado, o e mudo, semivogal, os vários r)."""
    s = re.sub(r"\(.*?\)|[/\[\]ˈˌː.‿͡\u0361\u032f\u0329\u031e\u031f\u0320\u02d1ʔ -]", "", s)
    if lingua == "fr":
        troca = {"ɑ̃": "Ã", "ɔ̃": "Õ", "ɛ̃": "Ẽ", "œ̃": "Ẽ", "ɑ": "a", "ɛ": "e", "ɔ": "o", "œ": "ø", "ə": "", "ɥ": "y", "j": "i", "w": "u", "g": "ɡ", "ʀ": "ʁ", "r": "ʁ", "ɲ": "ni"}
    elif lingua == "de":
        troca = {"ɐ": "r", "ɜ": "r", "ʁ": "r", "ʀ": "r", "ɾ": "r", "ɛ": "e", "ə": "", "ɪ": "i", "ʊ": "u", "ʏ": "y", "ɔ": "o", "œ": "ø", "ɑ": "a", "ç": "x", "χ": "x", "g": "ɡ", "j": "i", "ʋ": "v", "ʤ": "dʒ", "ʧ": "tʃ", "ã": "a", "\u0303": "ŋ", "l̩": "l"}
    else:
        troca = {"β": "b", "ð": "d", "ɣ": "ɡ", "g": "ɡ", "ɾ": "r", "ʝ": "Y", "ʎ": "Y", "θ": "s", "ŋ": "n", "ɱ": "n", "j": "i", "w": "u", "ʧ": "tʃ", "h": "x", "ɟ": "Y"}
    for a, b in troca.items():
        s = s.replace(a, b)
    if lingua == "de":
        # surda ou sonora no fim da sílaba (sagt, Abend), nk e o eu: a voz foi treinada com a escrita do espeak, e fala certo
        s = re.sub(r"[ʰ\u0325\u030a\u030d\u035c]", "", s).replace("oø", "oy").replace("oi", "oy")
        for a, b in {"b": "p", "d": "t", "ɡ": "k", "z": "s", "v": "f", "ʒ": "ʃ", "ɱ": "n", "ŋk": "nk"}.items():
            s = s.replace(a, b)
    if lingua == "fr":
        s = re.sub(r"b(?=[st])", "p", s)
    return re.sub(r"(.)\1+", r"\1", s)


ELISAO = {"l": "l", "d": "d", "j": "ʒ", "qu": "k", "n": "n", "s": "s", "m": "m", "t": "t", "c": "s", "jusqu": "ʒysk", "lorsqu": "loʁsk", "puisqu": "pyisk", "quelqu": "kelk", "presqu": "pʁesk"}


def esperadas(lingua, w, sabidas):
    """Todas as leituras que o Wiktionary dá para a palavra, já simplificadas; nada se ele não a conhece."""
    for c in (w, w.lower(), w[:1].upper() + w[1:].lower()):
        if c in sabidas:
            return {simples(lingua, i) for i in sabidas[c]}
    if "'" in w:
        antes, _, resto = w.partition("'")
        r = esperadas(lingua, resto, sabidas)
        if antes.lower() in ELISAO and r:
            return {re.sub(r"(.)\1+", r"\1", ELISAO[antes.lower()] + x) for x in r}
    if "-" in w:
        todas = {""}
        for parte in w.split("-"):
            r = {"t"} if parte == "t" else esperadas(lingua, parte, sabidas)
            if not r or len(todas) * len(r) > 200:
                return set()
            todas = {re.sub(r"(.)\1+", r"\1", a + liga + x) for a in todas for x in r for liga in ("", "z", "t", "n")}
        return todas
    return set()


def palavras_das_falas(lingua):
    """As palavras que a voz, dentro da frase, fala de um jeito que o dicionário não traz; da mais usada à menos usada."""
    from collections import Counter
    with open(os.path.join(CONTEUDO, lingua, "dados", "pronuncia.json"), encoding="utf-8") as f:
        sabidas = json.load(f)
    with open(os.path.join(CONTEUDO, lingua, "audio", "lista.jsonl"), encoding="utf-8") as f:
        falas = [json.loads(x) for x in f]
    limpa = lambda s: re.sub(r"[^\w'’-]|(?<!\w)[-'’]|[-'’](?!\w)", "", s).replace("’", "'")
    vezes, onde, voz, sem = Counter(), {}, {}, Counter()
    lidas = fonemas(lingua, [x.get("le") or x["t"] for x in falas])
    for x, s in zip(falas, lidas):
        ps = [w for w in (limpa(w) for w in x["t"].split()) if w]
        fs = [w for w in (re.sub(r"[^\w̩̃]", "", w) for w in s.split()) if w]
        if len(ps) != len(fs):
            continue
        for w, f in zip(ps, fs):
            if re.search(r"\d", w):
                continue
            certas = esperadas(lingua, w, sabidas)
            if not certas:
                sem[w.lower()] += 1
                continue
            y = simples(lingua, f)
            # a consoante de ligação no fim não é erro
            if y in certas or (lingua == "fr" and y[:-1] in certas and y[-1] in "ztnʁpk") or (lingua == "fr" and y.replace("Ẽ", "en") in certas):
                continue
            k = (w.lower() if lingua != "de" else w, f)
            vezes[k] += 1
            onde.setdefault(k, x["t"])
            voz[k] = sorted(certas)[:3]
    for (w, f), n in vezes.most_common():
        print(f"{w}\t{n}\tvoz {f}\tcerto {' '.join(voz[(w, f)])}\t{onde[(w, f)]}")
    print(f"{lingua}: {len(falas)} falas, {len(vezes)} leituras diferentes do dicionário; {len(sem)} palavras sem pronúncia nele: {' '.join(w for w, _ in sem.most_common(60))}")


PROVA = {"pares": pares, "homophones": iguais, "liaison": ligacoes, "lettres-muettes": mudas}
if "--palavras" in sys.argv:
    for lingua in [x for x in sys.argv[1:] if not x.startswith("-")]:
        palavras_das_falas(lingua)
    sys.exit(0)
ruins = 0
for lingua in [x for x in sys.argv[1:] if not x.startswith("-")]:
    if lingua not in MARCA:
        print(f"{lingua}: sem fonemas do espeak (a voz usa outra leitura)")
        continue
    pasta = os.path.join(CONTEUDO, lingua, "proprios")
    achados = []
    for arq in sorted(os.listdir(pasta)):
        with open(os.path.join(pasta, arq), encoding="utf-8") as f:
            p = json.load(f)
        prova = PROVA.get(p["ex"]) or PROVA.get(p["motor"])
        if prova:
            n = prova(lingua, p, achados.append)
            print(f"{lingua} {p['ex']}: {n} conferidos")
    for a in achados:
        print("ERRO " + a)
    ruins += len(achados)
print(f"{ruins} erros")
sys.exit(1 if ruins else 0)
