"""Ritfer: o que uma voz japonesa disse, ouvido sem olhar o texto.

O Whisper escreve kanji e completa pelo sentido: 市場 lido "shijou" ou "ichiba" sai igual. Aqui um reconhecedor de fonemas
(prj-beatrice/japanese-hubert-base-phoneme-ctc-v4, Apache-2.0) escreve só os sons, e a altura da voz diz a entonação.

  fones(a, taxa)          os fonemas ouvidos
  tom(texto, a, taxa)     de cada grupo de palavras, se a voz sobe e desce onde o japonês pede (箸 e 橋 só mudam nisso):
                          {"grupos", "ordem", "quedas"}; ordem é a correlação entre a altura esperada e a ouvida, e
                          quedas conta os grupos em que a queda caiu na mora certa. A régua é gente lendo.
A entonação esperada vem do OpenJTalk (pyopenjtalk-plus, MIT), que também erra: vale comparar vozes, não um número só.

Copyright (C) 2026 Alyssom Fernandes
Licença: GNU AGPL-3.0-or-later
"""
import re

import numpy as np

MODELO, REVISAO = "prj-beatrice/japanese-hubert-base-phoneme-ctc-v4", "f5fe07043bcb0b77a86faf72ac6d8fc1ae558f99"
FORA = {"PAD", "UNK", "SOS", "EOS", "pau", "sil"}
_m = None


def modelo():
    global _m
    if _m is None:
        import json
        from huggingface_hub import hf_hub_download
        from transformers import AutoFeatureExtractor, AutoModelForCTC
        with open(hf_hub_download(MODELO, "vocab.json", revision=REVISAO), encoding="utf-8") as f:
            vocab = json.load(f)
        _m = (AutoFeatureExtractor.from_pretrained(MODELO, revision=REVISAO), AutoModelForCTC.from_pretrained(MODELO, revision=REVISAO).eval(),
              vocab, {v: k for k, v in vocab.items()})
    return _m


def em16k(a, taxa):
    x = np.asarray(a, dtype=np.float32)
    if taxa == 16000:
        return x
    n = int(len(x) * 16000 / taxa)
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def pausas(x, taxa=16000, minima=0.5):
    """O meio de cada silêncio de `minima` segundos ou mais entre duas falas, em quadros de 20 ms."""
    q = taxa // 50
    e = np.sqrt(np.square(x[:len(x) // q * q].astype(np.float64)).reshape(-1, q).mean(1)) if len(x) >= q else np.zeros(0)
    fala = np.flatnonzero(e > 0.02 * e.max()) if len(e) and e.max() > 0 else []
    return [int(a + b + 1) // 2 * q for a, b in zip(fala[:-1], fala[1:]) if b - a - 1 >= minima * 50]


def partes(x, taxa=16000, minimo=4.0, maximo=8.0):
    """O áudio partido nas pausas, em pedaços de até `maximo` segundos: (início, fim), sempre em quadros de 20 ms.
    Medido em 24/12: até 7,5 s o reconhecedor ouve bem; numa fala de 15 s ele perdia a metade da frente. E, com uma pausa
    de quase 1 s entre duas frases, não escrevia a primeira: toda pausa comprida também parte."""
    cortes = [0, *pausas(x, taxa), len(x)]
    return [(de + i, de + f) for de, ate in zip(cortes[:-1], cortes[1:]) for i, f in _curtas(x[de:ate], taxa, minimo, maximo)]


def _curtas(x, taxa, minimo, maximo):
    q, saida, i = taxa // 50, [], 0
    while len(x) - i > maximo * taxa:
        de, ate = i + int(minimo * taxa), i + int(maximo * taxa)
        e = np.convolve(np.square(x[de:ate].astype(np.float64)), np.ones(taxa // 5), "same")
        fim = i + (de + int(np.argmin(e)) - i) // q * q
        saida.append((i, fim))
        i = fim
    return saida + [(i, len(x))]


def quadros(a, taxa):
    """A probabilidade (log) de cada fonema a cada 20 ms."""
    import torch
    fe, m, _, _ = modelo()
    x = np.concatenate([np.zeros(3200, np.float32), em16k(a, taxa), np.zeros(3200, np.float32)])
    saida = []
    for de, ate in partes(x):
        # 80 amostras a mais: cada quadro olha 400 e anda 320, e sem elas faltaria um quadro em cada emenda
        y = np.concatenate([x[de:ate + 80], np.zeros(max(0, 80 - (len(x) - ate)), np.float32)])
        with torch.no_grad():
            saida.append(torch.log_softmax(m(fe(y, sampling_rate=16000, return_tensors="pt").input_values).logits[0], -1).numpy())
    return np.concatenate(saida)


def fones(a, taxa, p=None):
    p = quadros(a, taxa) if p is None else p
    nomes, saida, antes = modelo()[3], [], None
    for i in p.argmax(-1):
        if i != antes and nomes[int(i)] not in FORA:
            # I e U são o i e o u sem voz: o mesmo som, dito baixinho
            saida.append({"I": "i", "U": "u"}.get(nomes[int(i)], nomes[int(i)]))
        antes = i
    return saida


def alinhar(p, alvos):
    """Onde cada fonema pedido começa e acaba, em quadros (o caminho mais provável do CTC, com o PAD entre eles)."""
    seq = np.zeros(2 * len(alvos) + 1, int)
    seq[1::2] = alvos
    T, S = len(p), len(seq)
    pula = np.zeros(S, bool)
    pula[3::2] = seq[3::2] != seq[1:-2:2]
    custo, de = np.full((T, S), -np.inf), np.zeros((T, S), np.int8)
    custo[0, :2] = p[0, seq[:2]]
    for t in range(1, T):
        fica = custo[t - 1]
        anda = np.concatenate([[-np.inf], fica[:-1]])
        salta = np.where(pula, np.concatenate([[-np.inf, -np.inf], fica[:-2]]), -np.inf)
        opcoes = np.stack([fica, anda, salta])
        de[t] = opcoes.argmax(0)
        custo[t] = opcoes.max(0) + p[t, seq]
    s = S - 1 if custo[-1, -1] > custo[-1, -2] else S - 2
    ate, desde = {}, {}
    for t in range(T - 1, -1, -1):
        ate.setdefault(s, t)
        desde[s] = t
        s -= int(de[t, s])
    return [(desde.get(2 * i + 1), ate.get(2 * i + 1)) for i in range(len(alvos))]


def esperado(texto):
    """As moras do texto, com o grupo de cada uma e se a voz está no alto (1) ou embaixo (0)."""
    import pyopenjtalk
    moras, grupo, antes = [], -1, None
    for rot in pyopenjtalk.make_label(pyopenjtalk.run_frontend(texto)):
        f = re.search(r"-(.+?)\+", rot)[1]
        a = re.search(r"/A:(-?\d+|xx)\+(\d+|xx)\+(\d+|xx)/", rot)
        if f in ("sil", "pau") or a[1] == "xx":
            antes = None
            continue
        dist, pos, _ = (int(x) for x in a.groups())
        n, nucleo = (int(x) for x in re.search(r"/F:(\d+)_(\d+)", rot).groups())
        if antes is None or pos < antes:
            grupo += 1
        if not moras or moras[-1]["grupo"] != grupo or moras[-1]["pos"] != pos:
            alto = pos == 1 if nucleo == 1 else pos > 1 and (nucleo == 0 or pos <= nucleo)
            moras.append({"grupo": grupo, "pos": pos, "alto": int(alto), "nucleo": nucleo % n, "n": n, "fones": []})
        moras[-1]["fones"].append(f)
        antes = pos
    return moras


def altura(a, taxa):
    """A altura da voz em semitons, a cada 5 ms (nan onde não há voz)."""
    import parselmouth
    t = parselmouth.Sound(em16k(a, taxa).astype(np.float64), 16000).to_pitch_ac(time_step=0.005, pitch_floor=65, pitch_ceiling=500)
    f = t.selected_array["frequency"]
    with np.errstate(divide="ignore"):
        return t.xs(), np.where(f > 0, 12 * np.log2(np.maximum(f, 1e-9) / 100), np.nan)


def tom(texto, a, taxa, p=None, le=None):
    """`le` é a nossa leitura: se o OpenJTalk lê outra coisa (市場 como しじょう), a entonação dele não serve de régua."""
    p = quadros(a, taxa) if p is None else p
    vocab, moras = modelo()[2], esperado(texto)
    alvos = [vocab.get(f, vocab["UNK"]) for m in moras for f in m["fones"]]
    if le:
        from kana_sons import fonemas
        outra = [{"I": "i", "U": "u"}.get(f, f) for m in moras for f in m["fones"]] != fonemas(le)
    if len(alvos) * 2 >= len(p) or not alvos or le and outra:
        return {"grupos": 0, "ordem": 0.0, "quedas": 0}
    trechos, xs_st = iter(alinhar(p, alvos)), altura(a, taxa)
    xs, st = xs_st
    for m in moras:
        ts = [next(trechos) for _ in m["fones"]]
        # a altura da mora é a da vogal (ou do ん), do meio para o fim; os 200 ms de silêncio da frente saem da conta
        de, ate = ts[-1]
        if de is None:
            m["st"] = np.nan
            continue
        janela = (xs >= de * 0.02 - 0.2 - 0.01) & (xs <= (ate + 2) * 0.02 - 0.2)
        v = st[janela]
        m["st"] = float(np.nanmedian(v)) if np.isfinite(v).sum() >= 2 else np.nan
    ordens, quedas, grupos = [], 0, 0
    for g in sorted({m["grupo"] for m in moras}):
        do_grupo = [m for m in moras if m["grupo"] == g]
        bons = [m for m in do_grupo if np.isfinite(m["st"])]
        if len(do_grupo) < 3 or len(bons) < max(3, 0.6 * len(do_grupo)):
            continue
        x, y = np.array([m["alto"] for m in bons], float), np.array([m["st"] for m in bons])
        if x.std() == 0 or y.std() == 0:
            continue
        grupos += 1
        ordens.append(float(np.corrcoef(x, y)[0, 1]))
        saltos = y[:-1] - y[1:]
        k = int(np.argmax(saltos))
        caiu = bons[k]["pos"] if saltos[k] >= 2 else 0
        quedas += caiu == bons[0]["nucleo"]
    return {"grupos": grupos, "ordem": round(float(np.mean(ordens)), 3) if ordens else 0.0, "quedas": quedas}
