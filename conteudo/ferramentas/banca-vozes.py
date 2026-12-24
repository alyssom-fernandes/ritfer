"""Ritfer: banca de vozes. As mesmas frases na boca de várias vozes livres, medidas sem ouvido humano:
  - quanto o reconhecedor (Whisper) entende diferente do texto, nas curtas e nas compridas;
  - a naturalidade prevista (UTMOS, de 1 a 5) e a certeza de que a língua é aquela (sotaque forte a derruba);
  - "gente:de_de" é gente de verdade lendo (FLEURS, CC BY 4.0), a régua das outras.

  python conteudo/ferramentas/banca-vozes.py LINGUA SAIDA VOZ...

As frases estão em conteudo/audio/banca-<língua>.jsonl; "de-curtas" lê banca-de-curtas.jsonl, só com falas de frase curta,
onde o Piper tropeça. Numa voz do Piper, "@solto" pede a fala sem o apoio, e "@calmo" com menos sorteio (falar.py).
Serve para escolher o elenco de uma língua (lingua.json) e o jeito de falar de cada voz.
Copyright (C) 2026 Alyssom Fernandes
Licença: GNU AGPL-3.0-or-later
"""
import json
import os
import re
import sys
import tarfile
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import falar  # noqa: E402


def gente(quais, n=40):
    """Áudios de gente lendo, com o texto lido."""
    import soundfile as sf
    from huggingface_hub import hf_hub_download
    pasta = f"data/{quais}"
    tsv = hf_hub_download("google/fleurs", f"{pasta}/dev.tsv", repo_type="dataset")
    textos = {c[1]: (c[2], c[-1]) for c in (x.rstrip("\n").split("\t") for x in open(tsv, encoding="utf-8")) if len(c) > 3}
    with tarfile.open(hf_hub_download("google/fleurs", f"{pasta}/audio/dev.tar.gz", repo_type="dataset")) as t:
        for m in t:
            nome = os.path.basename(m.name)
            if m.isfile() and nome in textos and n:
                a, taxa = sf.read(t.extractfile(m), dtype="float32")
                n -= 1
                yield textos[nome][0], a, taxa


def main():
    lista, saida, *vozes = sys.argv[1:]
    lingua = lista[:2]
    import torch
    nota = torch.hub.load("tarepan/SpeechMOS:v1.2.0", "utmos22_strong", trust_repo=True)
    with open(f"conteudo/audio/banca-{lista}.jsonl", encoding="utf-8") as f:
        frases = [json.loads(x)["t"] for x in f if x.strip()]
    os.makedirs(saida, exist_ok=True)
    for voz in vozes:
        nome, linhas, t0 = re.sub(r"[^\w-]+", "_", voz), [], time.time()

        def falas():
            for t in frases:
                a, taxa = falar.sintetizar(voz, t, 1.0)
                yield t, falar.aparar(np.asarray(a, dtype=np.float32), taxa), taxa
        try:
            seg = 0.0
            for i, (t, a, taxa) in enumerate(gente(voz[6:]) if voz.startswith("gente:") else falas()):
                seg += len(a) / taxa
                ouviu = falar.ouvir(a, taxa, lingua)
                erro = falar.quanto_errou(t, ouviu, lingua)
                # palavra solta: a mesma segunda escuta da gravação de verdade
                if erro > 0.12 and len(falar.normal(t, lingua)) <= 12 and not voz.startswith("gente:"):
                    com, outra = falar.ouvir_curta(a, taxa, lingua, voz, t)
                    erro, ouviu = min((erro, ouviu), (com, outra))
                x = np.interp(np.linspace(0, len(a) - 1, int(len(a) * 16000 / taxa)), np.arange(len(a)), a).astype(np.float32)
                _, _, todas = falar._whisper.detect_language(x)
                with torch.no_grad():
                    mos = float(nota(torch.from_numpy(x).unsqueeze(0), 16000))
                linhas.append({"voz": voz, "t": t, "ouviu": ouviu, "erro": round(erro, 3),
                               "mos": round(mos, 3), "lingua": round(dict(todas).get(lingua, 0), 3), "ms": round(1000 * len(a) / taxa)})
                if not voz.startswith("gente:"):
                    falar.gravar_mp3(a, taxa, os.path.join(saida, f"{nome}-{i:02d}.mp3"), 48)
        except Exception as e:  # uma voz que não abre não derruba a banca
            print(f"{voz}: parou em {len(linhas)}: {type(e).__name__}: {str(e)[:300]}", flush=True)
        with open(os.path.join(saida, f"{nome}.json"), "w", encoding="utf-8") as f:
            json.dump(linhas, f, ensure_ascii=False, indent=0)
        if linhas:
            curtas = [x for x in linhas if len(x["t"]) <= 14] or linhas
            media = lambda l, c: sum(x[c] for x in l) / len(l)  # noqa: E731
            print(f"{voz}: nota {media(linhas, 'mos'):.2f} (curtas {media(curtas, 'mos'):.2f}); erro {media(linhas, 'erro'):.3f} (curtas {media(curtas, 'erro'):.3f}); "
                  f"mal entendidas {sum(x['erro'] > 0.12 for x in linhas)} de {len(linhas)}; língua {media(linhas, 'lingua'):.2f}; {time.time() - t0:.0f} s para {seg:.0f} s de fala", flush=True)


if __name__ == "__main__":
    main()
