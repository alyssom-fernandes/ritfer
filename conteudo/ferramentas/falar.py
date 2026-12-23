# Ritfer: gera a voz de uma lista de falas e confere cada uma com um reconhecedor.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
#
# Uso: python falar.py LISTA.jsonl SAIDA [parte/total]
#   LISTA: uma fala por linha: {"k": chave, "voz": "ef_dora", "t": "texto", "v": 1.0, "kbps": 32, "le": "leitura"}
#          (v, kbps e le são opcionais; "le" é o texto que a voz lê quando ele difere do que se mostra)
#   SAIDA/<k>.mp3 e SAIDA/relatorio-<parte>.jsonl (o que o reconhecedor ouviu e a taxa de erro)
# Vozes: Kokoro-82M (Apache-2.0) pelo nome; "ef_dora+if_sara" mistura os dois timbres em partes iguais e
#        "ef_dora*0+if_sara" usa só o segundo, com a pronúncia da língua do primeiro ("*n" é o peso);
#        "piper:<modelo>" usa um modelo do Piper na pasta de modelos ("#n" escolhe o falante).
# Variáveis: RITFER_MODELOS (pasta com kokoro-v1.0.onnx, voices-v1.0.bin e os modelos do Piper),
#            RITFER_OUVIR=0 desliga a conferência, RITFER_WHISPER (padrão "small").
# Roda no GitHub (.github/workflows/audio.yml) e no PC. Pula o que já existe em SAIDA.
import json
import os
import re
import subprocess
import sys
import time
import unicodedata

import numpy as np
import soundfile as sf

sys.stdout.reconfigure(encoding="utf-8")
MODELOS = os.environ.get("RITFER_MODELOS", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".ferramentas", "kokoro"))
# espanhol da América Latina (es-419): o "es" do espeak fala o z da Espanha
KOKORO_LINGUA = {"a": "en-us", "b": "en-gb", "e": "es-419", "f": "fr-fr", "i": "it", "p": "pt-br"}
LINGUA_DE = {"a": "en", "b": "en", "e": "es", "f": "fr", "j": "ja", "p": "pt"}

_kokoro = None
_piper = {}
_ja = None


def kokoro():
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro
        _kokoro = Kokoro(os.path.join(MODELOS, "kokoro-v1.0.onnx"), os.path.join(MODELOS, "voices-v1.0.bin"))
    return _kokoro


def fonemas_ja(texto):
    global _ja
    if _ja is None:
        from misaki import ja
        _ja = ja.JAG2P()
    f = _ja(texto)
    return f[0] if isinstance(f, tuple) else f


def fonemas_espeak(texto, lingua):
    """Os fonemas sem a marca de troca de língua: "(en)pʊl(fr)" viraria som, porque o Kokoro conhece essas letras."""
    from phonemizer import phonemize
    k = kokoro()
    f = phonemize(texto.strip(), lingua, preserve_punctuation=True, with_stress=True, language_switch="remove-flags")
    return "".join(p for p in f if p in k.tokenizer.vocab).strip()


def estilo(voz):
    """O nome de uma voz do Kokoro, ou a média pesada dos timbres de uma mistura."""
    if "+" not in voz:
        return voz
    soma, total = 0, 0.0
    for parte in voz.split("+"):
        nome, _, peso = parte.partition("*")
        p = float(peso) if peso else 1.0
        soma, total = soma + p * kokoro().get_voice_style(nome), total + p
    return (soma / total).astype(np.float32)


def sintetizar(voz, texto, velocidade):
    if voz.startswith("piper:"):
        from piper import PiperVoice, SynthesisConfig
        nome = voz[6:]
        nome, _, falante = nome.partition("#")
        if nome not in _piper:
            _piper[nome] = PiperVoice.load(os.path.join(MODELOS, nome + ".onnx"))
        cfg = SynthesisConfig(length_scale=1.0 / velocidade, speaker_id=int(falante) if falante else None)
        partes = [c.audio_float_array for c in _piper[nome].synthesize(texto, syn_config=cfg)]
        return np.concatenate(partes), _piper[nome].config.sample_rate
    if voz.startswith("j"):
        return kokoro().create(fonemas_ja(texto), voice=estilo(voz), speed=velocidade, is_phonemes=True)
    return kokoro().create(fonemas_espeak(texto, KOKORO_LINGUA[voz[0]]), voice=estilo(voz), speed=velocidade, is_phonemes=True)


def aparar(a, taxa, folga=0.12):
    """Tira o silêncio das pontas, deixando uma folga curta, e nivela o pico."""
    lim = max(0.008, 0.02 * float(np.max(np.abs(a))) if len(a) else 0.008)
    fortes = np.flatnonzero(np.abs(a) > lim)
    if len(fortes):
        n = int(folga * taxa)
        a = a[max(0, fortes[0] - n): fortes[-1] + n]
    pico = float(np.max(np.abs(a))) if len(a) else 0
    return a * (0.89 / pico) if pico > 0 else a


def gravar_mp3(a, taxa, destino, kbps):
    tmp = destino + ".wav"
    sf.write(tmp, a, taxa)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", tmp, "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame",
                    "-b:a", f"{kbps}k", "-write_xing", "0", "-id3v2_version", "0", destino], check=True)
    os.remove(tmp)


# ------------------------------------------------------------------ conferência
_whisper = None


def ouvir(a, taxa, lingua):
    global _whisper
    if _whisper is None:
        from faster_whisper import WhisperModel
        _whisper = WhisperModel(os.environ.get("RITFER_WHISPER", "small"), device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)
    x = a.astype(np.float32)
    if taxa != 16000:
        n = int(len(x) * 16000 / taxa)
        x = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)
    x = np.concatenate([np.zeros(4800, np.float32), x, np.zeros(4800, np.float32)])
    partes, _ = _whisper.transcribe(x, language=lingua, beam_size=3, condition_on_previous_text=False, without_timestamps=True)
    return " ".join(p.text.strip() for p in partes)


# Palavra solta não dá contexto ao reconhecedor, que chuta ("ajo" virava "Nacho", "jarra" virava "Esa es la verdad").
# Ela é ouvida também depois de uma frase da mesma voz, e vale a melhor das duas escutas.
APOIO = {"es": "La palabra es", "fr": "Le mot est", "de": "Das Wort ist", "en": "The word is", "ja": "この言葉は"}
_apoio = {}


def ouvir_curta(a, taxa, lingua, voz, alvo):
    if (voz, lingua) not in _apoio:
        b, tb = sintetizar(voz, APOIO[lingua], 1.0)
        _apoio[voz, lingua] = (aparar(np.asarray(b, dtype=np.float32), tb), normal(ouvir(aparar(np.asarray(b, dtype=np.float32), tb), tb, lingua), lingua))
    b, antes = _apoio[voz, lingua]
    ouviu = ouvir(np.concatenate([b, np.zeros(int(taxa * 0.3), np.float32), a]), taxa, lingua)
    return distancia(antes + alvo, normal(ouviu, lingua)) / max(1, len(alvo)), ouviu


POR_CENTO = {"es": " por ciento ", "fr": " pour cent ", "de": " prozent ", "en": " percent "}


def por_extenso(m, lingua):
    from num2words import num2words
    d = m.group()
    # telefone, código e hora lidos algarismo por algarismo
    return " " + " ".join(num2words(int(c), lang=lingua) for c in (d if d[0] == "0" and len(d) > 1 or len(d) > 6 else [d])) + " "


def normal(t, lingua):
    """Só o que se ouve: sem sinal, sem maiúscula, número por extenso e grafias de mesmo som juntas."""
    t = unicodedata.normalize("NFC", t).lower()
    if lingua != "ja":
        try:
            t = re.sub(r"(?<=\d)[.\u202f\u00a0 ,](?=\d{3}(?!\d))", "", t).replace("%", POR_CENTO.get(lingua, "%"))
            t = re.sub(r"(?<=\d)-(?=\d)", "", t)
            t = re.sub(r"\d+", lambda m: por_extenso(m, lingua), t)
        except Exception:
            pass
    if lingua == "es":
        t = re.sub(r"[áàä]", "a", re.sub(r"[éè]", "e", re.sub(r"[íì]", "i", re.sub(r"[óò]", "o", re.sub(r"[úùü]", "u", t)))))
        t = re.sub(r"c(?=[eiéí])|z", "s", t)
        t = re.sub(r"qu(?=[ei])", "k", t).replace("c", "k").replace("v", "b").replace("ll", "y").replace("h", "")
    if lingua == "ja":
        try:
            import pyopenjtalk
            t = pyopenjtalk.g2p(t, kana=True)
        except Exception:
            pass
    return "".join(c for c in t if c.isalnum())


def distancia(a, b):
    ant = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        lin = [i]
        for j, y in enumerate(b, 1):
            lin.append(min(ant[j] + 1, lin[-1] + 1, ant[j - 1] + (x != y)))
        ant = lin
    return ant[-1]


def main():
    lista, saida = sys.argv[1], sys.argv[2]
    parte, total = (int(x) for x in (sys.argv[3] if len(sys.argv) > 3 else "1/1").split("/"))
    os.makedirs(saida, exist_ok=True)
    with open(lista, encoding="utf-8") as f:
        falas = [json.loads(x) for x in f if x.strip()]
    falas = falas[parte - 1::total]
    conferir = os.environ.get("RITFER_OUVIR", "1") != "0"
    t0 = time.time()
    seg_voz = seg_ouvir = seg_audio = 0.0
    refeitas = ruins = novas = 0
    with open(os.path.join(saida, f"relatorio-{parte}.jsonl"), "w", encoding="utf-8") as rel:
        for i, x in enumerate(falas, 1):
            destino = os.path.join(saida, x["k"] + ".mp3")
            if os.path.exists(destino):
                continue
            lingua = x.get("l") or (x["voz"][6:8] if x["voz"].startswith("piper:") else LINGUA_DE.get(x["voz"][0], "en"))
            base, melhor = float(x.get("v", 1.0)), None
            for tentativa, fator in enumerate([1.0, 0.93, 1.06]):
                t = time.time()
                a, taxa = sintetizar(x["voz"], x.get("le") or x["t"], base * fator)
                a = aparar(np.asarray(a, dtype=np.float32), taxa)
                seg_voz += time.time() - t
                erro, ouviu = 0.0, None
                if conferir:
                    t = time.time()
                    ouviu = ouvir(a, taxa, lingua)
                    seg_ouvir += time.time() - t
                    alvo = normal(x["t"], lingua)
                    erro = distancia(alvo, normal(ouviu, lingua)) / max(1, len(alvo))
                    if erro > 0.12 and len(alvo) <= (6 if lingua == "ja" else 12) and lingua in APOIO:
                        com, outra = ouvir_curta(a, taxa, lingua, x["voz"], alvo)
                        if com < erro:
                            erro, ouviu = com, outra
                if melhor is None or erro < melhor[0]:
                    melhor = (erro, ouviu, a, taxa, tentativa)
                if erro <= 0.12:
                    break
            erro, ouviu, a, taxa, tentativa = melhor
            refeitas += tentativa > 0
            ruins += erro > 0.12
            novas += 1
            seg_audio += len(a) / taxa
            gravar_mp3(a, taxa, destino, int(x.get("kbps", 32)))
            rel.write(json.dumps({"k": x["k"], "voz": x["voz"], "t": x["t"], "ouviu": ouviu, "erro": round(erro, 3), "ms": round(1000 * len(a) / taxa)}, ensure_ascii=False) + "\n")
            if i % 50 == 0:
                print(f"{i}/{len(falas)} em {time.time() - t0:.0f} s", flush=True)
    print(f"pronto: {novas} falas, {seg_audio / 60:.1f} min de áudio, voz {seg_voz:.0f} s, conferência {seg_ouvir:.0f} s, total {time.time() - t0:.0f} s; {refeitas} melhoraram na segunda ou terceira tentativa, {ruins} acima de 12% de erro", flush=True)


if __name__ == "__main__":
    main()
