"""Ritfer: a voz faz os sons da língua?

Um reconhecedor de fonemas (facebook/wav2vec2-lv-60-espeak-cv-ft, Apache-2.0) ouve a fala e escreve os sons, sem saber
que palavra era. Responde a duas perguntas que o Whisper não responde, porque ele completa a palavra pelo sentido:

  python sotaque.py banca LINGUA PASTA [VOZ...]
      quanto os sons de cada voz diferem dos que o texto pede. A régua é gente lendo ("gente:de_de", FLEURS, CC BY 4.0):
      a voz que erra muito mais que ela tem sotaque ou engole som. PASTA é a saída da banca de vozes (banca-vozes.py).
  python sotaque.py pares LISTA.jsonl PASTA SAIDA.jsonl
      {"k", "l", "voz", "t": "schon", "contra": "schön"}: a gravação PASTA/<k>.mp3 está mais perto de qual das duas? Duas
      opiniões: a dos sons ("margem") e a do Whisper obrigado a escolher entre as duas palavras ("palavra"). Cada uma tem
      viés (uma palavra comum ganha sempre); quem o desconta, comparando os dois lados do par, é o pares-fora.mjs.
  python sotaque.py regravar LISTA.jsonl PASTA SAIDA.jsonl
      grava cada palavra várias vezes, com a voz dela, e fica com a que mais se afasta das vizinhas (LISTA é a do
      pares-regravar.mjs). Só escreve PASTA/<k>.mp3 e a medida nova quando alguma saiu melhor que a de antes.

Copyright (C) 2026 Alyssom Fernandes
Licença: GNU AGPL-3.0-or-later
"""
import collections
import glob
import json
import os
import subprocess
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.stdout.reconfigure(encoding="utf-8")
MODELO = "facebook/wav2vec2-lv-60-espeak-cv-ft"
ESPEAK = {"de": "de", "fr": "fr-fr", "es": "es-419", "en": "en-us"}
# o que o brasileiro mais precisa ouvir certo em cada língua
SONS = {"de": ["y", "yː", "øː", "œ", "ç", "x", "ʃ", "ts", "ʁ", "ɾ", "ɐ", "ə", "ŋ", "h", "v", "z"],
        "fr": ["y", "ø", "œ", "ɛ̃", "ɑ̃", "ɔ̃", "ʁ", "ʒ", "ə", "ɲ", "z", "u"],
        "es": ["r", "ɾ", "x", "tʃ", "ɲ", "ʝ", "s", "β", "ɣ", "ð"],
        "en": ["θ", "ð", "ɪ", "iː", "æ", "ʌ", "h", "ŋ", "ɹ", "ʊ", "uː"]}
# grafias do espeak para o mesmo som: valem como certas entre si
IGUAIS = {"r": "ʁ", "ɾ": "ʁ", "ɹ": "ʁ", "ʀ": "ʁ"}
_m = None


def modelo():
    global _m
    if _m is None:
        import torch
        from transformers import AutoFeatureExtractor, AutoModelForCTC, AutoTokenizer
        torch.set_num_threads(os.cpu_count() or 4)
        _m = (AutoFeatureExtractor.from_pretrained(MODELO), AutoTokenizer.from_pretrained(MODELO), AutoModelForCTC.from_pretrained(MODELO).eval())
    return _m


def ler(arquivo):
    """Qualquer áudio em 16 kHz, um canal."""
    r = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", arquivo, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32)


def probabilidades(a):
    import torch
    fe, _, m = modelo()
    x = fe(a, sampling_rate=16000, return_tensors="pt").input_values
    with torch.no_grad():
        return torch.log_softmax(m(x).logits[0], dim=-1)


def ouvidos(p):
    """Os sons ouvidos, na ordem."""
    _, tk, _ = modelo()
    ids, antes, saida = p.argmax(-1).tolist(), None, []
    for i in ids:
        if i != antes and i not in (tk.pad_token_id, tk.bos_token_id, tk.eos_token_id, tk.unk_token_id):
            saida.append(tk.convert_ids_to_tokens(i))
        antes = i
    return saida


def pedidos(texto, lingua):
    _, tk, _ = modelo()
    v = tk.get_vocab()
    return [f for f in tk.phonemize(texto, phonemizer_lang=ESPEAK[lingua]).split() if f in v]


def alinhar(a, b, igual):
    """Distância de edição e os pares que casaram: [(pedido, ouvido ou None)]."""
    n, m = len(a), len(b)
    d = np.zeros((n + 1, m + 1), dtype=np.int32)
    d[:, 0], d[0, :] = np.arange(n + 1), np.arange(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (not igual(a[i - 1], b[j - 1])))
    pares, i, j = [], n, m
    while i or j:
        if i and j and d[i, j] == d[i - 1, j - 1] + (not igual(a[i - 1], b[j - 1])):
            i, j = i - 1, j - 1
            pares.append((a[i], b[j]))
        elif i and d[i, j] == d[i - 1, j] + 1:
            i -= 1
            pares.append((a[i], None))
        else:
            j -= 1
    return int(d[n, m]), pares[::-1]


def curto(f):
    f = f.replace("ː", "")
    return IGUAIS.get(f, f)


def mesma(a, b):
    return b is not None and curto(a) == curto(b)


def perda(p, sons):
    """Quanto a gravação se afasta destes sons (perda do CTC, por som)."""
    import torch
    _, tk, _ = modelo()
    alvo = torch.tensor([tk.convert_tokens_to_ids(s) for s in sons])
    return float(torch.nn.functional.ctc_loss(p.unsqueeze(1), alvo.unsqueeze(0), torch.tensor([p.shape[0]]), torch.tensor([len(alvo)]),
                                              blank=tk.pad_token_id, reduction="sum", zero_infinity=False))


def banca(lingua, pasta, pedidas):
    from importlib import import_module
    vozes = {}
    for f in sorted(glob.glob(os.path.join(pasta, "**", "*.json"), recursive=True)):
        with open(f, encoding="utf-8") as x:
            linhas = json.load(x)
        if linhas and not linhas[0]["voz"].startswith("gente:") and (not pedidas or linhas[0]["voz"] in pedidas):
            vozes[linhas[0]["voz"]] = [(y["t"], f[:-5] + f"-{i:02d}.mp3") for i, y in enumerate(linhas)]
    regua = {"de": "gente:de_de", "fr": "gente:fr_fr", "es": "gente:es_419", "en": "gente:en_us"}[lingua]

    def falas(voz):
        if voz == regua:
            for t, a, taxa in import_module("banca-vozes").gente(voz[6:]):
                yield t, np.interp(np.linspace(0, len(a) - 1, int(len(a) * 16000 / taxa)), np.arange(len(a)), a).astype(np.float32)
        else:
            for t, f in vozes[voz]:
                if os.path.exists(f):
                    yield t, ler(f)

    for voz in [regua, *vozes]:
        erros = total = 0
        pe, por, trocas = 0.0, collections.defaultdict(lambda: [0, 0]), collections.Counter()
        for t, a in falas(voz):
            p, quer = probabilidades(a), pedidos(t, lingua)
            if not quer or p.shape[0] < len(quer):
                continue
            d, pares = alinhar(quer, ouvidos(p), mesma)
            erros, total, pe = erros + d, total + len(quer), pe + perda(p, quer)
            for x, y in pares:
                por[x][0] += mesma(x, y)
                por[x][1] += 1
                if not mesma(x, y):
                    trocas[f"{x}>{y or '-'}"] += 1
        if total:
            print(f"{voz}: sons errados {100 * erros / total:.1f}% de {total}; perda por som {pe / total:.3f}; "
                  + " ".join(f"{s} {por[s][0]}/{por[s][1]}" for s in SONS[lingua] if por[s][1]) + "; trocas " + " ".join(f"{k} {n}" for k, n in trocas.most_common(12)), flush=True)


def chances(a, palavras, lingua):
    """O log da chance que o Whisper dá a cada palavra, ouvindo a gravação (16 kHz)."""
    import falar
    if falar._whisper is None:
        falar.ouvir(np.zeros(8000, np.float32), 16000, lingua)
    w = falar._whisper
    from faster_whisper.tokenizer import Tokenizer
    from faster_whisper.transcribe import get_ctranslate2_storage
    tk = Tokenizer(w.hf_tokenizer, True, task="transcribe", language=lingua)
    x = np.concatenate([np.zeros(4800, np.float32), a, np.zeros(4800, np.float32)])
    f = w.feature_extractor(x)
    n = f.shape[-1]
    cheia = np.zeros((f.shape[0], w.feature_extractor.nb_max_frames), dtype=np.float32)
    cheia[:, :min(n, cheia.shape[1])] = f[:, :cheia.shape[1]]
    ouvido = w.model.encode(get_ctranslate2_storage(cheia[None]))
    r = []
    for p in palavras:
        # com inicial maiúscula e ponto, como o Whisper escreve uma palavra solta; vale a melhor das duas grafias
        jeitos = [tk.encode(" " + y) for y in {p[:1].upper() + p[1:] + ".", p}]
        r.append(max(float(np.log(np.maximum(w.model.align(ouvido, tk.sot_sequence, [j], [min(n, cheia.shape[1])])[0].text_token_probs, 1e-9)).sum()) for j in jeitos))
    return r


def pares(lista, pasta, saida):
    with open(lista, encoding="utf-8") as f:
        itens = [json.loads(x) for x in f if x.strip()]
    certos, por_voz = 0, collections.defaultdict(lambda: [0, 0])
    with open(saida, "w", encoding="utf-8") as fora:
        for x in itens:
            som = ler(os.path.join(pasta, x["k"] + ".mp3"))
            p = probabilidades(som)
            wa, wb = chances(som, (x["t"], x["contra"]), x["l"])
            a, b = (pedidos(x[c], x["l"]) for c in ("t", "contra"))
            # a diferença de comprimento entre as duas palavras não pode decidir sozinha: a perda é por palavra inteira
            pa, pb = perda(p, a), perda(p, b)
            certo = pa < pb
            certos += certo
            por_voz[x["voz"]][0] += certo
            por_voz[x["voz"]][1] += 1
            fora.write(json.dumps({**x, "certo": certo, "margem": round(pb - pa, 2), "palavra": round(wa - wb, 2), "ouviu": " ".join(ouvidos(p)), "quer": " ".join(a), "contra_sons": " ".join(b)}, ensure_ascii=False) + "\n")
    print(f"{certos} de {len(itens)} mais perto da palavra certa; " + "; ".join(f"{v} {c}/{n}" for v, (c, n) in sorted(por_voz.items())), flush=True)


# devagar, a vogal se abre; depressa, a consoante se marca. As vozes que sorteiam mudam também na mesma velocidade
JEITOS = [1.0, 0.92, 0.85, 1.08, 0.78, 0.96, 0.88, 1.0, 0.82, 1.04]


def nota(m, w):
    """Uma nota só para as duas opiniões. Passar muito de certo não compensa a outra opinião em dúvida."""
    return min(m, 3.0) / 2 + min(w, 5.0) / 4


def regravar(lista, pasta, saida):
    import falar
    with open(lista, encoding="utf-8") as f:
        itens = [json.loads(x) for x in f if x.strip()]
    os.makedirs(pasta, exist_ok=True)
    melhores = 0
    with open(saida, "w", encoding="utf-8") as fora, open(os.path.join(pasta, "relatorio-1.jsonl"), "w", encoding="utf-8") as rel:
        for i, x in enumerate(itens, 1):
            lingua, vizinhas = x["l"], x["contras"]
            quer, outras = pedidos(x["t"], lingua), [pedidos(c["contra"], lingua) for c in vizinhas]
            cand = []
            for vez, f in enumerate(JEITOS):
                a, taxa = falar.sintetizar(x["voz"], x.get("le") or x["t"], float(x.get("v", 1.0)) * f, vez=vez)
                a = falar.aparar(np.asarray(a, dtype=np.float32), taxa)
                a16 = np.interp(np.linspace(0, len(a) - 1, int(len(a) * 16000 / taxa)), np.arange(len(a)), a).astype(np.float32)
                p = probabilidades(a16)
                if p.shape[0] < len(quer) + 1:
                    continue
                certa = perda(p, quer)
                cand.append((min(perda(p, o) - certa for o in outras) - 0.3 * certa / len(quer), a, taxa, a16, [perda(p, o) - certa for o in outras], " ".join(ouvidos(p))))
            # o Whisper demora: só ouve as quatro que os sons mais aprovaram
            cand.sort(key=lambda c: -c[0])
            antes = min(nota(c["margem"], c["palavra"]) for c in vizinhas)
            melhor = None
            for _, a, taxa, a16, ms, ouviu in cand[:4]:
                w = chances(a16, (x["t"], *(c["contra"] for c in vizinhas)), lingua)
                ws = [w[0] - y for y in w[1:]]
                n = min(nota(m, y) for m, y in zip(ms, ws))
                if melhor is None or n > melhor[0]:
                    melhor = (n, a, taxa, ms, ws, ouviu)
            if melhor and melhor[0] > antes + 0.2:
                melhores += 1
                _, a, taxa, ms, ws, ouviu = melhor
                falar.gravar_mp3(a, taxa, os.path.join(pasta, x["k"] + ".mp3"), int(x.get("kbps", 32)))
                rel.write(json.dumps({"k": x["k"], "voz": x["voz"], "t": x["t"], "ouviu": ouviu, "erro": 0, "ms": round(1000 * len(a) / taxa)}, ensure_ascii=False) + "\n")
                for c, m, w in zip(vizinhas, ms, ws):
                    fora.write(json.dumps({"k": x["k"], "l": lingua, "voz": x["voz"], "t": x["t"], **c, "certo": m > 0, "margem": round(m, 2), "palavra": round(w, 2), "ouviu": ouviu}, ensure_ascii=False) + "\n")
            if i % 20 == 0:
                print(f"{i} de {len(itens)}, {melhores} melhores", flush=True)
    print(f"pronto: {melhores} de {len(itens)} saíram melhores", flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "banca":
        banca(sys.argv[2], sys.argv[3], sys.argv[4:])
    elif sys.argv[1] == "regravar":
        regravar(*sys.argv[2:5])
    else:
        pares(*sys.argv[2:5])
