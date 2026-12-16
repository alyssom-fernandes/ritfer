# Ritfer: gera o áudio da prática com o Kokoro-82M (Apache-2.0), no PC.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
#
# O app do Windows (WebView2) só tem vozes pt-BR do sistema, e o iPhone não roda voz neural no
# navegador de forma usável. Por isso o áudio em inglês da prática é gerado aqui, uma vez, e vai
# como arquivo: pares mínimos em seis vozes, diálogos, roleplays, fala conectada, perguntas, o
# ditado e os textos próprios (CC0) por frase. Retoma de onde parou (pula arquivo que já existe).
#
# Uso (na raiz do repositório):
#   .ferramentas/kokoro/Scripts/python.exe conteudo/ferramentas/vozes.py [pares dialogos roleplays conectada fala ditado textos]
# Precisa de .ferramentas/kokoro/kokoro-v1.0.onnx e voices-v1.0.bin e do ffmpeg no PATH.

import json
import os
import re
import subprocess
import sys
import tempfile
import time

import soundfile as sf
from kokoro_onnx import Kokoro

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PACOTE = os.path.join(RAIZ, "ui", "public", "pacotes", "en")
PRATICA = os.path.join(PACOTE, "pratica")
AUDIO = os.path.join(PRATICA, "audio")
KOKORO = os.path.join(RAIZ, ".ferramentas", "kokoro")

k = Kokoro(os.path.join(KOKORO, "kokoro-v1.0.onnx"), os.path.join(KOKORO, "voices-v1.0.bin"))
gerados = 0


def lingua(voz):
    return "en-gb" if voz.startswith("b") else "en-us"


def gravar(texto, voz, destino, kbps=32, velocidade=1.0):
    """Gera um mp3 mono. Pula se o arquivo já existe."""
    global gerados
    if os.path.exists(destino):
        return
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    amostras, taxa = k.create(texto, voice=voz, speed=velocidade, lang=lingua(voz))
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        caminho = tmp.name
    try:
        sf.write(caminho, amostras, taxa)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", caminho, "-ac", "1", "-codec:a", "libmp3lame",
                        "-b:a", f"{kbps}k", destino + ".tmp.mp3"], check=True)
        os.replace(destino + ".tmp.mp3", destino)
    finally:
        os.remove(caminho)
    gerados += 1


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def ler(nome):
    with open(os.path.join(PRATICA, nome), encoding="utf-8") as f:
        return json.load(f)


def pares():
    d = ler("pares.json")
    palavras = sorted({w for c in d["contrastes"] for p in c["pares"] for w in p[:2]})
    for voz in d["vozes"]:
        for w in palavras:
            gravar(w, voz, os.path.join(AUDIO, "pares", voz, slug(w) + ".mp3"))
    print("pares:", len(palavras), "palavras x", len(d["vozes"]), "vozes", flush=True)


def dialogos():
    d = ler("dialogos.json")
    for dl in d["dialogos"]:
        for i, f in enumerate(dl["falas"]):
            gravar(f["en"], dl["vozes"][f["q"]], os.path.join(AUDIO, "dialogos", f"{dl['id']}-{i + 1:02d}.mp3"))
    print("diálogos:", len(d["dialogos"]), flush=True)


def roleplays():
    d = ler("roleplays.json")
    for rp in d["roleplays"]:
        for no, n in rp["nos"].items():
            gravar(n["en"], rp["voz"], os.path.join(AUDIO, "roleplay", f"{rp['id']}-{no}.mp3"))
    print("roleplays:", len(d["roleplays"]), flush=True)


def conectada():
    d = ler("conectada.json")
    vozes = ["af_heart", "am_michael", "af_sarah", "am_adam"]
    for i, f in enumerate(d["frases"]):
        gravar(f["fala"], vozes[i % len(vozes)], os.path.join(AUDIO, "conectada", f"{i + 1:02d}.mp3"), velocidade=1.1)
    print("conectada:", len(d["frases"]), flush=True)


def fala():
    d = ler("fala.json")
    vozes = ["af_heart", "am_michael", "bf_emma", "bm_george"]
    for i, p in enumerate(d["perguntas"]):
        gravar(p["en"], vozes[i % len(vozes)], os.path.join(AUDIO, "fala", f"{p['id']}.mp3"))
    print("perguntas:", len(d["perguntas"]), flush=True)


def ditado():
    d = ler("ditado.json")
    for f in d["frases"]:
        gravar(f["en"], f["voz"], os.path.join(AUDIO, "ditado", f"{f['id']}.mp3"))
    print("ditado:", len(d["frases"]), flush=True)


FIM_DE_FRASE = re.compile(r"(?<=[.!?])[\"”’)]?\s+(?=[\"“‘(]?[A-Z0-9])")


def frases_do_texto(texto):
    """Parágrafos por linha em branco; frases pela pontuação final seguida de maiúscula."""
    saida = []
    for p, par in enumerate([x.strip() for x in re.split(r"\n\s*\n", texto) if x.strip()]):
        inicio = 0
        for m in FIM_DE_FRASE.finditer(par):
            saida.append({"p": p, "t": par[inicio:m.start()].strip() + par[m.start():m.end()].strip()})
            inicio = m.end()
        resto = par[inicio:].strip()
        if resto:
            saida.append({"p": p, "t": resto})
    return saida


def textos(niveis=("A1", "A2", "B1")):
    with open(os.path.join(PACOTE, "textos.json"), encoding="utf-8") as f:
        lista = [t for t in json.load(f) if t["fonte"] == "Ritfer" and t["nivel"] in niveis]
    vozes = ["af_heart", "am_michael", "af_sarah", "am_adam", "bf_emma", "bm_george"]
    manifesto_caminho = os.path.join(PRATICA, "textos-audio.json")
    manifesto = {}
    if os.path.exists(manifesto_caminho):
        with open(manifesto_caminho, encoding="utf-8") as f:
            manifesto = json.load(f)
    ordem = {"A1": 0, "A2": 1, "B1": 2}
    lista.sort(key=lambda t: (ordem.get(t["nivel"], 9), t["id"]))
    for i, t in enumerate(lista):
        voz = vozes[i % len(vozes)]
        frases = frases_do_texto(t["texto_en"])
        for j, fr in enumerate(frases):
            gravar(fr["t"], voz, os.path.join(AUDIO, "textos", t["id"], f"{j + 1:03d}.mp3"), kbps=24)
        manifesto[t["id"]] = {"voz": voz, "frases": frases}
        # grava o manifesto a cada texto: se parar no meio, o que já existe já serve
        with open(manifesto_caminho, "w", encoding="utf-8") as f:
            json.dump(manifesto, f, ensure_ascii=False, separators=(",", ":"))
        print(f"texto {i + 1}/{len(lista)} {t['id']} ({len(frases)} frases)", flush=True)


ETAPAS = {"pares": pares, "dialogos": dialogos, "roleplays": roleplays, "conectada": conectada, "fala": fala,
          "ditado": ditado, "textos": textos}

if __name__ == "__main__":
    pedidas = sys.argv[1:] or list(ETAPAS)
    inicio = time.time()
    for e in pedidas:
        ETAPAS[e]()
    print(f"pronto: {gerados} arquivos novos em {time.time() - inicio:.0f} s", flush=True)
