"""Ritfer: vozes japonesas da Irodori-TTS v5 (código e pesos MIT; a ficha pede para não imitar ninguém).

As vozes não copiam pessoa: cada uma nasce de uma descrição (VOZES) e de uma semente. O modelo grande desenha uma amostra
de meio minuto, que fica guardada, e o rápido (quatro passos) fala tudo com ela:
  python irodori.py PASTA aoi#1 aoi#2 ...    desenha as amostras em PASTA/<nome>-<semente>.wav
  falar("aoi#1", texto, velocidade, semente)
A leitura do kanji é do modelo, e às vezes sai outra: falar.py confere os sons e, se preciso, manda a palavra em kana.
O código é instalado do repositório oficial, no commit de REPOSITORIO (vozes.yml, audio.yml).

Copyright (C) 2026 Alyssom Fernandes
Licença: GNU AGPL-3.0-or-later
"""
import os
import re
import sys

import numpy as np

REPOSITORIO = "https://github.com/Aratako/Irodori-TTS@92a16b7d851bcf9492ffe49131cc96b31a35c729"
DESENHA, FALA = "Aratako/Irodori-TTS-v5-Small", "Aratako/Irodori-TTS-v5-Small-MF"
SOM = "Aratako/Semantic-DACVAE-Japanese-32dim-Fast-Decoder"
AMOSTRAS = os.environ.get("RITFER_AMOSTRAS", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "ja", "vozes"))
VOZES = {
    "aoi": "明るく澄んだ響きを持つ、やや高めの若い女性の声。濁りのない、なめらかでクリアな質感。",
    "haruka": "落ち着いた中音域の大人の女性の声。温かみのある響きで、なめらかで聞き取りやすい質感。",
    "yui": "はっきりとして親しみやすい、中音域の若い女性の声。澄んだ響きで、雑音のない、なめらかな質感。",
    "naomi": "ニュースを読むような、明瞭で落ち着いた、やや低めの大人の女性の声。厚みのある響きで、雑音のない質感。",
    "sota": "明るく若々しい、中音域の若い男性の声。よく通る響きで、なめらかでクリアな質感。",
    "kenji": "低めの音域を持つ大人の男性の声。温かみのある落ち着いた響きで、なめらかで聞き取りやすい質感。",
    "mio": "スタジオで録音したような、明るく澄んだ、中音域の若い女性の声。やわらかく、なめらかな響き。",
    "ren": "スタジオで録音したような、澄んで聞き取りやすい、中音域の若い男性の声。親しみのある、なめらかな響き。",
    "daichi": "スタジオで録音したような、落ち着いた低めの大人の男性の声。深みがあり、輪郭のはっきりした響き。",
}
ESTILO = "はっきりした発音で、自然な抑揚をつけて、落ち着いた中くらいの速さで話す。"
AMOSTRA = ("今日は、日本の町を歩きながら、よく使う言葉を一緒に練習しましょう。駅の近くには、小さなパン屋さんと、古い本屋さんがあります。"
           "朝の空気は少し冷たいですが、歩いていると、だんだん体が温かくなってきます。次の角を右に曲がると、大きな公園が見えますよ。"
           "ゆっくりで大丈夫ですから、声に出して言ってみてください。")
# Palavra solta e letra: sozinhas, o modelo estica o fim (箸 saía "hashii", あ saía "awa"). Ditas depois de uma frase, saem
# como numa conversa; a frase sai no corte, feito na pausa entre as duas. "@solto" pede sem o apoio (a banca compara).
CURTA = 5  # moras
ANTES = "次の言葉を聞いてください。"
_motor = {}


def moras(le):
    return sum(c not in "ぁぃぅぇぉゃゅょゎ" and ("ぁ" <= c <= "ゔ" or c in "ーヴ") for c in le)


def sem_silencio(a, taxa):
    """A fala sem o silêncio das pontas, com 40 ms de folga."""
    n = int(taxa * 0.01)
    forca = np.sqrt(np.square(a[:len(a) // n * n].astype(np.float64)).reshape(-1, n).mean(1))
    com_voz = np.flatnonzero(forca > max(0.004, 0.04 * forca.max(initial=0)))
    return a[max(0, com_voz[0] - 4) * n:(com_voz[-1] + 5) * n] if len(com_voz) else a


def depois_da_pausa(a, taxa):
    """O que vem depois da maior pausa; None se não houver pausa que separe as duas frases."""
    n = int(taxa * 0.01)
    forca = np.sqrt(np.square(a[:len(a) // n * n].astype(np.float64)).reshape(-1, n).mean(1))
    com_voz = np.flatnonzero(forca > max(0.004, 0.04 * forca.max()))
    if len(com_voz) < 2:
        return None
    vaos = np.diff(com_voz)
    k = int(np.argmax(vaos))
    # menos de 150 ms é a parada de uma consoante, e não a pausa
    return a[(com_voz[k] + vaos[k] // 2) * n:] if vaos[k] >= 15 else None


def abrir(caminho, *_a, **_k):
    """A amostra, lida pelo soundfile: o torchaudio novo só abre arquivo com o torchcodec, que não instalamos."""
    import soundfile
    import torch
    a, taxa = soundfile.read(str(caminho), dtype="float32", always_2d=True)
    return torch.from_numpy(a.T.copy()), taxa


def motor(qual):
    if qual not in _motor:
        import torch
        import torchaudio
        torchaudio.load = abrir
        from irodori_tts.inference_runtime import InferenceRuntime, RuntimeKey, download_hf_checkpoint
        torch.set_num_threads(os.cpu_count() or 4)
        _motor[qual] = InferenceRuntime.from_key(RuntimeKey(checkpoint=download_hf_checkpoint(qual), model_device="cpu", codec_repo=SOM, codec_device="cpu"))
    return _motor[qual]


def pedir(qual, texto, **resto):
    from irodori_tts.inference_runtime import SamplingRequest
    r = motor(qual).synthesize(SamplingRequest(text=texto, style_caption=ESTILO, **resto))
    return r.audio.detach().cpu().float().numpy().reshape(-1), int(r.sample_rate)


def arquivo(voz):
    nome, _, semente = voz.partition("#")
    return os.path.join(AMOSTRAS, f"{nome}-{semente or 1}.wav")


def desenhar(voz):
    import soundfile as sf
    nome, _, semente = voz.partition("#")
    a, taxa = pedir(DESENHA, "[calm, clear]" + AMOSTRA, voice_caption=VOZES[nome], seed=int(semente or 1), t_schedule_mode="nonuniform")
    os.makedirs(AMOSTRAS, exist_ok=True)
    sf.write(arquivo(voz), np.clip(a, -1, 1), taxa)
    return len(a) / taxa


def frases(texto):
    """As frases do texto, cada uma com a sua pontuação; fala entre aspas não se parte."""
    if "「" in texto or "『" in texto:
        return [texto]
    return [x for x in re.findall(r"[^。？！?!]+[。？！?!]*", texto) if x.strip()]


def falar(voz, texto, velocidade=1.0, semente=1, le=None, solto=False):
    # do terceiro sorteio em diante, uma frase de cada vez: com duas curtas juntas, a voz às vezes engole a primeira
    pedacos = frases(texto) if semente > 2 and semente % 2 else [texto]
    if len(pedacos) > 1:
        partes = [pedir(FALA, p, ref_wavs=[arquivo(voz)], duration_scale=1.0 / velocidade, seed=int(semente)) for p in pedacos]
        taxa, vao = partes[0][1], np.zeros(int(partes[0][1] * 0.3), np.float32)
        return np.concatenate([x for a, _ in partes for x in (sem_silencio(a, taxa), vao)][:-1]), taxa
    resto = dict(ref_wavs=[arquivo(voz)], duration_scale=1.0 / velocidade, seed=int(semente))
    if le and not solto and moras(le) <= CURTA:
        a, taxa = pedir(FALA, ANTES + texto.rstrip("。") + ("" if texto[-1] in "？！?!" else "。"), **resto)
        a = depois_da_pausa(a, taxa)
        if a is not None:
            return a, taxa
    return pedir(FALA, texto, **resto)


if __name__ == "__main__":
    import time
    AMOSTRAS = sys.argv[1]
    for v in sys.argv[2:]:
        t = time.time()
        print(f"{v}: {desenhar(v):.1f} s de voz em {time.time() - t:.0f} s", flush=True)
