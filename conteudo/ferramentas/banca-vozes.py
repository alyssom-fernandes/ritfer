"""Ritfer: banca de vozes. As mesmas frases na boca de várias vozes livres, medidas sem ouvido humano:
  - quanto o reconhecedor (Whisper) entende diferente do texto, nas curtas e nas compridas;
  - a naturalidade prevista (UTMOS, de 1 a 5) e a certeza de que a língua é aquela (sotaque forte a derruba);
  - no japonês, os fonemas ouvidos contra a leitura em kana ("sons") e a entonação das palavras ("tom", de -1 a 1, e em
    quantos grupos a voz cai na mora certa), que mudam o sentido (ouvir_ja.py);
  - "gente:de_de" é gente de verdade lendo (FLEURS, CC BY 4.0), a régua das outras.

  python conteudo/ferramentas/banca-vozes.py LINGUA SAIDA VOZ...
  python conteudo/ferramentas/banca-vozes.py peneira ARQUIVO QUANTAS VOZ...   das vozes desenhadas (irodori:), mede só a
      amostra de cada uma e escreve no arquivo as melhores: a voz fala limpo quando a amostra é limpa

As frases estão em conteudo/audio/banca-<língua>.jsonl; "de-curtas" lê banca-de-curtas.jsonl, só com falas de frase curta,
onde o Piper e a Irodori tropeçam. Numa voz deles, "@solto" pede a fala sem o apoio, e "@calmo" com menos sorteio (falar.py).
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


def medir_ja(t, le, a, taxa):
    import ouvir_ja
    from kana_sons import diferenca, fonemas
    le = le or falar.leitura(t)
    p = ouvir_ja.quadros(a, taxa)
    ouviu = ouvir_ja.fones(a, taxa, p)
    return {"sons": round(diferenca(fonemas(le), ouviu), 3), "fones": " ".join(ouviu), **ouvir_ja.tom(t, a, taxa, p, le)}


def utmos():
    import torch
    return torch.hub.load("tarepan/SpeechMOS:v1.2.0", "utmos22_strong", trust_repo=True)


def peneira(arquivo, quantas, *vozes):
    import irodori
    import ouvir_ja
    import soundfile as sf
    import torch
    from kana_sons import diferenca, fonemas
    nota, le, linhas = utmos(), fonemas(falar.leitura(irodori.AMOSTRA)), []
    for voz in vozes:
        a, taxa = sf.read(irodori.arquivo(voz.partition(":")[2]), dtype="float32")
        x = ouvir_ja.em16k(a if a.ndim == 1 else a.mean(1), taxa)
        with torch.no_grad():
            mos = [float(nota(torch.from_numpy(x[de:ate]).unsqueeze(0), 16000)) for de, ate in ouvir_ja.partes(x) if ate - de > 16000]
        errou, st = diferenca(le, ouvir_ja.fones(x, 16000)), ouvir_ja.altura(x, 16000)[1]
        linhas.append((sum(mos) / len(mos) - 5 * errou, voz))
        print(f"{voz}: amostra com nota {sum(mos) / len(mos):.2f}, sons errados {errou:.3f}, altura {100 * 2 ** (float(np.nanmedian(st)) / 12):.0f} Hz", flush=True)
    boas = [v for _, v in sorted(linhas, reverse=True)[:int(quantas)]]
    print("ficam:", *boas, flush=True)
    with open(arquivo, "w", encoding="utf-8") as f:
        f.write(" ".join(boas))


def main():
    if sys.argv[1] == "peneira":
        return peneira(*sys.argv[2:])
    lista, saida, *vozes = sys.argv[1:]
    lingua = lista[:2]
    import torch
    nota = utmos()
    with open(f"conteudo/audio/banca-{lista}.jsonl", encoding="utf-8") as f:
        frases = [json.loads(x) for x in f if x.strip()]
    os.makedirs(saida, exist_ok=True)
    for voz in vozes:
        nome, linhas, t0 = re.sub(r"[^\w-]+", "_", voz), [], time.time()

        def falas():
            for x in frases:
                a, taxa = falar.sintetizar(voz, x["t"], 1.0, le=x.get("le"))
                yield x["t"], falar.aparar(np.asarray(a, dtype=np.float32), taxa), taxa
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
                if lingua == "ja":
                    linhas[-1].update(medir_ja(t, next((x["le"] for x in frases if x["t"] == t), None), a, taxa))
                if i % 12 == 11:
                    print(f"  {voz}: {i + 1} em {time.time() - t0:.0f} s", flush=True)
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
            if lingua == "ja":
                com = [x for x in linhas if x["grupos"]] or [{"ordem": 0, "grupos": 1, "quedas": 0}]
                print(f"{voz}: sons errados {media(linhas, 'sons'):.3f} (curtas {media(curtas, 'sons'):.3f}), {sum(x['sons'] > 0.05 for x in linhas)} falas com mais de 5%; "
                      f"tom {media(com, 'ordem'):.2f}; queda certa em {sum(x['quedas'] for x in com)} de {sum(x['grupos'] for x in com)} grupos", flush=True)


if __name__ == "__main__":
    main()
