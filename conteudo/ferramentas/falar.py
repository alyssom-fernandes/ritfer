# Ritfer: gera a voz de uma lista de falas e confere cada uma com um reconhecedor.
# Copyright (C) 2026 Alyssom Fernandes
# Licença: GNU AGPL-3.0-or-later
#
# Uso: python falar.py LISTA.jsonl SAIDA [parte/total]
#   LISTA: uma fala por linha: {"k": chave, "voz": "ef_dora", "t": "texto", "v": 1.0, "kbps": 32, "le": "leitura"}
#          (v, kbps e le são opcionais; "le" é o texto que a voz lê quando ele difere do que se mostra; no japonês, é a
#          leitura em kana, palavra por palavra, que leituras.py escreve e que a conferência usa)
#          "outras": ["voz", …] são as vozes a experimentar quando a primeira não acerta: só para palavra solta,
#          porque numa conversa ou num texto a voz não pode trocar no meio
#   SAIDA/<k>.mp3 e SAIDA/relatorio-<parte>.jsonl (o que o reconhecedor ouviu e a taxa de erro)
# Vozes: Kokoro-82M (Apache-2.0) pelo nome; "ef_dora+if_sara" mistura os dois timbres em partes iguais e
#        "ef_dora*0+if_sara" usa só o segundo, com a pronúncia da língua do primeiro ("*n" é o peso);
#        "piper:<modelo>" usa um modelo do Piper na pasta de modelos ("#n" escolhe o falante);
#        "pocket:german_24l#anna" usa o Pocket TTS (Kyutai) e "irodori:aoi#2" uma voz japonesa desenhada (irodori.py).
# Variáveis: RITFER_MODELOS (pasta com kokoro-v1.0.onnx, voices-v1.0.bin e os modelos do Piper),
#            RITFER_OUVIR=0 desliga a conferência, RITFER_WHISPER (padrão "small"),
#            RITFER_TENTATIVAS (padrão 3): quantas vezes refazer uma fala que o reconhecedor não entendeu.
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


def kokoro():
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro
        _kokoro = Kokoro(os.path.join(MODELOS, "kokoro-v1.0.onnx"), os.path.join(MODELOS, "voices-v1.0.bin"))
    return _kokoro


def lingua_da_voz(voz):
    if voz.startswith("piper:"):
        return voz[6:8]
    if voz.startswith("irodori:"):
        return "ja"
    if voz.startswith("pocket:"):
        return {"german": "de", "french": "fr", "spanish": "es", "english": "en"}[re.match("[a-z]+", voz[7:])[0]]
    return LINGUA_DE.get(voz[0], "en")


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


_pocket = {}


def esticar(a, taxa, velocidade):
    """Mais devagar ou mais depressa sem mudar a altura da voz, para o motor que não tem esse ajuste."""
    if abs(velocidade - 1) < 0.01:
        return a
    cru = ["-f", "f32le", "-ar", str(taxa), "-ac", "1"]
    r = subprocess.run(["ffmpeg", "-loglevel", "error", *cru, "-i", "-", "-filter:a", f"atempo={velocidade}", *cru, "-"],
                       input=np.asarray(a, dtype=np.float32).tobytes(), stdout=subprocess.PIPE, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32)


def pocket(voz, texto, velocidade):
    """Pocket TTS (Kyutai, CC BY 4.0): "german_24l#anna". Sorteia a cada vez."""
    modelo, _, nome = voz.partition("#")
    if modelo not in _pocket:
        from pocket_tts import TTSModel
        _pocket[modelo] = (TTSModel.load_model(language=modelo), {})
    m, estados = _pocket[modelo]
    if nome not in estados:
        estados[nome] = m.get_state_for_audio_prompt(nome)
    a = m.generate_audio(estados[nome], texto).detach().cpu().numpy().reshape(-1)
    return esticar(a, m.sample_rate, velocidade), m.sample_rate


_kikiri = {}
KIKIRI = {
    "victoria": ("kikiri-tts/kikiri-german-victoria", "kikiri_german_victoria_ep10.pth", "voices/victoria.pt"),
    "martin": ("kikiri-tts/kikiri-german-martin", "kikiri_german_martin_ep10.pth", "voices/martin.pt"),
    "kerstin": ("cryptomilk/kokoro-german-kerstin", None, "voices/df_kerstin.pt"),
}


def kikiri(nome, texto, velocidade):
    """Kokoro treinado em alemão (Apache-2.0), com os fonemas do espeak ajeitados pelo misaki."""
    if nome not in _kikiri:
        from huggingface_hub import hf_hub_download
        from kokoro import KModel, KPipeline
        from misaki import espeak
        repo, pesos, voz = KIKIRI[nome]
        m = KModel(repo_id="hexgrad/Kokoro-82M", model=hf_hub_download(repo, pesos) if pesos else None).eval()
        p = KPipeline(lang_code="e", repo_id="hexgrad/Kokoro-82M", model=m)
        p.g2p = espeak.EspeakG2P(language="de")
        _kikiri[nome] = (p, hf_hub_download(repo, voz))
    p, voz = _kikiri[nome]
    return np.concatenate([r.audio.detach().cpu().numpy() for r in p(texto, voice=voz, speed=velocidade)]), 24000


# ------------------------------------------------------------------ Piper
# As vozes do Piper aprenderam com frase comprida e falam uma frase por vez: a curta ("Ja.", "Bitte!", "Ça va ?") saía
# embolada, e o reconhecedor não a entendia (medido em 23/12: Kerstin, 67% de erro nas curtas e 2% nas outras). Agora a
# frase curta é dita na mesma respiração da vizinha ou, quando está sozinha, de uma frase de apoio, que depois sai: o
# modelo diz quanto dura cada som, e o corte cai no silêncio entre as duas.
CURTA = 20  # sons: abaixo disso a frase não se sustenta sozinha
ANTES = {"de": "Guten Tag, Frau Weber, wie geht es Ihnen heute?", "fr": "Bonjour, madame Martin, comment allez-vous ?",
         "es": "Buenos días, señora Gómez, ¿cómo está hoy?", "en": "Good morning, Mrs. Baker, how are you today?"}
PAUSA = 0.32  # segundos entre duas frases ditas juntas; dentro de uma inferência só, o Piper quase não para


def piper(nome):
    if nome not in _piper:
        import onnx
        from piper_tts import PiperVoice
        from piper_tts.patch_voice_with_alignment import add_alignment_output
        origem = os.path.join(MODELOS, nome + ".onnx")
        # o mesmo modelo com mais uma saída, a duração de cada som
        medido = os.path.join(MODELOS, nome + ".tempos.onnx")
        if not os.path.exists(medido):
            m = onnx.load(origem)
            add_alignment_output(m)
            onnx.save(m, medido + ".parte")
            os.replace(medido + ".parte", medido)
        _piper[nome] = PiperVoice.load(medido, config_path=origem + ".json")
    return _piper[nome]


def e_som(c):
    """As marcas de acento e de duração contam como letra para o Python, mas não são som."""
    return c.isalpha() and c not in "ˈˌː"


def sons(frase):
    return sum(e_som(c) for c in "".join(frase))


def silencio(a, taxa, de, ate):
    """O ponto mais quieto entre duas amostras: o meio dos 20 ms de menor energia."""
    n = max(1, int(taxa * 0.02))
    de, ate = max(0, de), min(len(a), max(ate, de + n + 1))
    e = np.convolve(np.square(a[de:ate].astype(np.float64)), np.ones(n), "same")
    return de + int(np.argmin(e))


def piper_juntas(v, frases, cfg, taxa, velocidade):
    """Várias frases (listas de fonemas) numa fala só; devolve o som de cada uma, cortado nas emendas."""
    todas = []
    for i, f in enumerate(frases):
        todas += ([" "] if i else []) + f
    ids = v.phonemes_to_ids(todas)
    a, tempos = v.phoneme_ids_to_audio(ids, cfg, include_alignments=True)
    ate = np.cumsum(tempos)
    # cada fonema ocupa os ids dele mais o do intervalo que vem depois
    pos, n = [], 2
    mapa = v.config.phoneme_id_map
    for f in todas:
        pos.append(n)
        n += len(mapa.get(f, [])) + (1 if f in mapa else 0)
    pos.append(n)
    cortes, k = [0], 0
    for f in frases[:-1]:
        k += len(f)
        # do fim do último som da frase até o começo do primeiro da seguinte
        ultimo = max(j for j in range(k) if e_som(todas[j]) or todas[j] == "ː")
        primeiro = next(j for j in range(k, len(todas)) if e_som(todas[j]) or todas[j] in "ˈˌ")
        cortes.append(silencio(a, taxa, int(ate[pos[ultimo + 1] - 2]), int(ate[pos[primeiro] - 1])))
        k += 1
    cortes.append(len(a))
    return [a[x:y] for x, y in zip(cortes, cortes[1:])]


def falar_piper(voz, texto, velocidade, jeito):
    from piper_tts import SynthesisConfig
    nome, _, falante = voz.partition("#")
    v = piper(nome)
    taxa = v.config.sample_rate
    calma = {"noise_scale": 0.4, "noise_w_scale": 0.5} if "calmo" in jeito else {}
    cfg = SynthesisConfig(length_scale=1.0 / velocidade, speaker_id=int(falante) if falante else None, **calma)
    frases = [f for f in v.phonemize(texto) if sons(f)]
    if "solto" in jeito or not frases or all(sons(f) >= CURTA for f in frases):
        return np.concatenate([c.audio_float_array for c in v.synthesize(texto, syn_config=cfg)]), taxa
    # a curta vai com a de antes, ou com a de depois quando abre a fala
    grupos = []
    for f in frases:
        if grupos and (sons(f) < CURTA or sum(map(sons, grupos[-1])) < CURTA):
            grupos[-1].append(f)
        else:
            grupos.append([f])
    saida = []
    for g in grupos:
        apoio = []
        if sum(map(sons, g)) < CURTA:
            apoio = [x for x in v.phonemize(ANTES[nome[:2]]) if sons(x)]
        partes = piper_juntas(v, apoio + g, cfg, taxa, velocidade) if len(apoio + g) > 1 else [v.phoneme_ids_to_audio(v.phonemes_to_ids(g[0]), cfg)]
        saida += partes[len(apoio):]
    vazio = np.zeros(int(taxa * PAUSA / velocidade), np.float32)
    return np.concatenate([y for i, p in enumerate(saida) for y in ([vazio] if i else []) + [enxuta(p, taxa)]]), taxa


def enxuta(a, taxa, folga=0.03):
    """Sem o silêncio das pontas e com 8 ms de subida e descida, para a emenda não estalar."""
    lim = max(0.006, 0.02 * float(np.max(np.abs(a))) if len(a) else 0.006)
    fortes = np.flatnonzero(np.abs(a) > lim)
    if not len(fortes):
        return a
    n, r = int(folga * taxa), int(0.008 * taxa)
    a = np.array(a[max(0, fortes[0] - n): fortes[-1] + n], dtype=np.float32)
    if len(a) > 2 * r:
        a[:r] *= np.linspace(0, 1, r, dtype=np.float32)
        a[-r:] *= np.linspace(1, 0, r, dtype=np.float32)
    return a


# ------------------------------------------------------------------ japonês
def leitura(texto):
    from leituras import pronuncia
    return pronuncia(texto)


def conferir_ja(a, taxa, le):
    """O que se ouviu, fonema por fonema, e quanto difere da leitura pedida (de 0 a 1)."""
    from kana_sons import diferenca, fonemas
    from ouvir_ja import fones
    ouviu, pedido = fones(a, taxa), fonemas(le)
    # a palavra solta acaba num corte seco da garganta, e a sílaba sozinha se diz comprida: nada disso é erro
    while ouviu and ouviu[-1] == "cl":
        ouviu.pop()
    while len(pedido) <= 2 and len(ouviu) > 1 and ouviu[-1] == ouviu[-2]:
        ouviu.pop()
    return diferenca(pedido, ouviu), " ".join(ouviu)


def limite_ja(le):
    """Quanto se aceita de diferença. Gente falando fica em 2,5% (medido em gravações do FLEURS): numa frase, 6% já é uma
    palavra lida de outro jeito. Numa palavra de poucos sons, um só que o reconhecedor troque passa disso."""
    from kana_sons import fonemas
    return 0.06 if len(fonemas(le)) >= 16 else 0.12


def dentro(parte, todo):
    return any(todo[i:i + len(parte)] == parte for i in range(len(todo) - len(parte) + 1))


def com_kana(texto, le, ouviu=None):
    """O texto com kana no lugar dos kanji que a voz leu de outro jeito (ou de todos, sem `ouviu`): a Irodori lê o kanji
    sozinha, e às vezes lê outra palavra. A leitura escrita à mão (telefone, número de quarto) manda no texto inteiro."""
    from kana_sons import fonemas
    from leituras import RE_KANJI, chata, cortar, pronuncia
    if chata(pronuncia(texto)) != chata(le):
        solta = {"わ": "は", "え": "へ", "お": "を"}
        return "".join(solta.get(x, x) if i else x for i, x in enumerate(le.split()))
    falhou = lambda pr: ouviu is None or not dentro(fonemas("".join(pr)), ouviu.split())  # noqa: E731
    return "".join(lido if lido and RE_KANJI.search(s) and falhou(pr) else s for s, lido, _, _, pr in cortar(texto))


def sintetizar(voz, texto, velocidade, jeito="", le=None, vez=0):
    """`le` é a leitura em kana, para o japonês; `vez` muda o sorteio das vozes que sorteiam."""
    # "piper:de_DE-kerstin-low@solto" pede um jeito pelo nome da voz: é como a banca compara os jeitos
    voz, _, pedido = voz.partition("@")
    if voz.startswith("piper:"):
        return falar_piper(voz[6:], texto, velocidade, pedido or jeito)
    if voz.startswith("pocket:"):
        return pocket(voz[7:], texto, velocidade)
    if voz.startswith("kikiri:"):
        return kikiri(voz[7:], texto, velocidade)
    if voz.startswith("irodori:"):
        import irodori
        return irodori.falar(voz[8:], texto, velocidade, vez + 1, le=le, solto="solto" in (pedido or jeito))
    if voz.startswith("j"):
        from kana_sons import sons as sinais
        return kokoro().create(sinais(le or leitura(texto)), voice=estilo(voz), speed=velocidade, is_phonemes=True)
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


def ouvir_curta(a, taxa, lingua, voz, texto):
    if (voz, lingua) not in _apoio:
        b, tb = sintetizar(voz, APOIO[lingua], 1.0)
        b = aparar(np.asarray(b, dtype=np.float32), tb)
        _apoio[voz, lingua] = (b, ouvir(b, tb, lingua).rstrip(". "))
    b, antes = _apoio[voz, lingua]
    ouviu = ouvir(np.concatenate([b, np.zeros(int(taxa * 0.3), np.float32), a]), taxa, lingua)
    # o erro é da palavra, não da frase de apoio inteira
    alvo, frase = normal(texto, lingua), normal(antes, lingua)
    return quanto_errou(antes + " " + texto, ouviu, lingua) * len(frase + alvo) / max(1, len(alvo)), ouviu


POR_CENTO = {"es": " por ciento ", "fr": " pour cent ", "de": " prozent ", "en": " percent "}


def por_extenso(m, lingua):
    from num2words import num2words
    d = m.group()
    # telefone, código e hora lidos algarismo por algarismo
    return " " + " ".join(num2words(int(c), lang=lingua) for c in (d if d[0] == "0" and len(d) > 1 or len(d) > 6 else [d])) + " "


def normal(t, lingua):
    """Só o que se ouve: sem sinal, sem maiúscula, número por extenso e grafias de mesmo som juntas."""
    t = re.sub(r"(\d)[.:]00(?=\s?uhr)", r"\1", unicodedata.normalize("NFC", t).lower())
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


# A mesma fala tem mais de uma escrita ("C'est sale" e "C'est salle", "7h30" e "sept heures et demie"): o que
# vale é o som. As duas viram fonemas do espeak, e a vogal aberta e a fechada contam como uma.
ESPEAK = {"es": "es-419", "fr": "fr-fr", "de": "de", "en": "en-us"}
HORAS = {"fr": " heures ", "de": " Uhr ", "es": " horas ", "en": " "}
JUNTA = str.maketrans({"ɛ": "e", "ɔ": "o", "œ": "ø", "ə": None, "ɡ": "g", "ː": None, "‿": None, "-": None, " ": None, "ˈ": None, "ˌ": None})


_espeak = {}


def som(t, lingua):
    if lingua not in _espeak:
        import espeakng_loader
        from phonemizer.backend import EspeakBackend
        from phonemizer.backend.espeak.wrapper import EspeakWrapper
        EspeakWrapper.set_library(espeakng_loader.get_library_path())
        EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
        _espeak[lingua] = EspeakBackend(ESPEAK[lingua], preserve_punctuation=False, with_stress=False, language_switch="remove-flags")
    h = HORAS[lingua]
    t = re.sub(r"(\d)[.:]00(?=\s?Uhr)", r"\1", t)
    t = re.sub(r"(\d+)\s*h\s*(\d+)", rf"\1{h}\2", t) if lingua == "fr" else re.sub(r"(\d+)[:.](\d\d)\s*(?:Uhr)?(?!\d)", rf"\1{h}\2", t)
    if lingua == "fr":
        t = re.sub(r"(\d)\s*h\b", r"\1 heures", t).replace(" et demie", " 30").replace("M. ", "monsieur ").replace("Mme ", "madame ")
        t = re.sub(r"\b(?:septante|soixante[- ]dix)\b", "70", t)
    t = re.sub(r"(\d+)[,.](\d\d)\s*€", r"\1 euros \2", t).replace("€", " euros ").replace("m²", " mètres carrés " if lingua == "fr" else " m² ")
    t = re.sub(r"(?<=\d)[- ](?=\d)", " ", t)
    f = _espeak[lingua].phonemize([t], strip=True)
    return (f[0] if f else "").replace("œ̃", "ɛ̃").translate(JUNTA)


MOEDA = {
    "en": {"$": ("dollars", "cents"), "£": ("pounds", "pence"), "€": ("euros", "cents")},
    "de": {"$": ("Dollar", "Cent"), "€": ("Euro", "Cent")},
    "fr": {"$": ("dollars", "cents"), "€": ("euros", "centimes")},
    "es": {"$": ("pesos", "centavos"), "€": ("euros", "céntimos")},
}


def lidas(ouviu, lingua):
    """O reconhecedor escreve em algarismos o que ouve por extenso ("$5.50", "3. Mai", "1960", "2,80 Euro"). Devolve as
    leituras possíveis do que ele escreveu, para a comparação não acusar uma fala certa."""
    from num2words import num2words
    if lingua == "ja" or not re.search(r"\d", ouviu):
        return [ouviu]
    t, e = ouviu, {"en": " and ", "de": " ", "fr": " ", "es": " con "}[lingua]
    for sinal, (inteiro, parte) in MOEDA[lingua].items():
        s = re.escape(sinal)
        t = re.sub(s + r"\s?(\d[\d,. ]*?)[.,](\d\d)(?!\d)", lambda m: f"{m[1]} {inteiro}{e}{m[2]} {parte}", t)
        t = re.sub(s + r"\s?(\d+(?:[,.]\d{3})*)", rf"\1 {inteiro}", t)
        t = re.sub(r"(\d+(?:[,.]\d{3})*)\s?" + s, rf"\1 {inteiro}", t)
    t = re.sub(r"(\d)\s?GB\b", r"\1 gigabytes", t)
    # "2,80 Euro" e "2,50 Meter": a unidade vai no meio, como se fala
    t = re.sub(r"(\d+),(\d\d)\s+(Euro|Meter|euros|mètres|metros)\b", r"\1 \3 \2", t)
    t = re.sub(r"(?<=\d)[.,](?=\d{3}(?!\d))", "", t)

    def dito(m, jeito):
        n = int(m[1])
        if m[2] and lingua == "de" and n <= 31:
            return num2words(n, lang="de", to="ordinal") + ("n" if jeito % 2 == 0 else "")
        if m[2] and lingua == "en":
            return num2words(n, lang="en", to="ordinal")
        if 1100 <= n <= 1999 and jeito >= 2 and lingua in ("en", "de"):
            alto, baixo = divmod(n, 100)
            if lingua == "de":
                return num2words(alto, lang="de") + "hundert" + (num2words(baixo, lang="de") if baixo else "")
            if jeito == 2 and baixo:
                return num2words(alto, lang="en") + " " + num2words(baixo, lang="en")
            return num2words(alto, lang="en") + " hundred" + (" and " + num2words(baixo, lang="en") if baixo else "")
        if lingua == "fr" and jeito % 2 and 70 <= n % 100 <= 79 or lingua == "fr" and jeito % 2 and n % 100 >= 90:
            dezena, resto = ("septante", n % 100 - 70) if n % 100 < 80 else ("nonante", n % 100 - 90)
            antes = num2words(n - n % 100, lang="fr") + " " if n >= 100 else ""
            return antes + dezena + (" et un" if resto == 1 else "-" + num2words(resto, lang="fr") if resto else "")
        dito_todo = num2words(n, lang=lingua)
        # "Hundert Euro", "tausend Leute": o "ein" da frente é facultativo
        return re.sub(r"^ein(?=hundert|tausend)", "", dito_todo) if lingua == "de" and jeito % 2 else dito_todo

    ordinal = r"(\d{1,2})(\.)(?=\s+[A-ZÄÖÜ]|\s+bis)|(\d+)" if lingua == "de" else r"(\d+)(st|nd|rd|th)\b|(\d+)"
    saida = [ouviu]
    for jeito in range(4):
        try:
            saida.append(re.sub(ordinal, lambda m: dito([m[0], m[1] or m[3], m[2]], jeito), t))
        except Exception:
            pass
    return list(dict.fromkeys(saida))


def quanto_errou(texto, ouviu, lingua):
    """O menor entre a diferença das letras e a dos sons, de 0 a 1."""
    alvo, a, menor = normal(texto, lingua), None, None
    for dito in lidas(ouviu, lingua):
        erro = distancia(alvo, normal(dito, lingua)) / max(1, len(alvo))
        if erro and lingua in ESPEAK:
            a = a or som(texto, lingua)
            erro = min(erro, distancia(a, som(dito, lingua)) / max(1, len(a)))
        menor = erro if menor is None else min(menor, erro)
        if not menor:
            break
    return menor


def distancia(a, b):
    ant = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        lin = [i]
        for j, y in enumerate(b, 1):
            lin.append(min(ant[j] + 1, lin[-1] + 1, ant[j - 1] + (x != y)))
        ant = lin
    return ant[-1]


# a mesma fala um pouco mais devagar ou mais depressa sai com outra articulação
FATORES = [1.0, 0.93, 1.06, 0.88, 0.97, 1.03, 0.9, 0.95]


def main():
    lista, saida = sys.argv[1], sys.argv[2]
    parte, total = (int(x) for x in (sys.argv[3] if len(sys.argv) > 3 else "1/1").split("/"))
    os.makedirs(saida, exist_ok=True)
    with open(lista, encoding="utf-8") as f:
        falas = [json.loads(x) for x in f if x.strip()]
    falas = falas[parte - 1::total]
    conferir = os.environ.get("RITFER_OUVIR", "1") != "0"
    tentativas = int(os.environ.get("RITFER_TENTATIVAS", "3"))
    t0 = time.time()
    seg_voz = seg_ouvir = seg_audio = 0.0
    refeitas = ruins = novas = 0
    with open(os.path.join(saida, f"relatorio-{parte}.jsonl"), "w", encoding="utf-8") as rel:
        for i, x in enumerate(falas, 1):
            destino = os.path.join(saida, x["k"] + ".mp3")
            if os.path.exists(destino):
                continue
            lingua = x.get("l") or lingua_da_voz(x["voz"])
            base, melhor = float(x.get("v", 1.0)), None
            # quem sorteia já sai diferente a cada vez; os outros mudam com a velocidade
            # o som solto, que o aluno imita, ganha o dobro de sorteios
            le = (x.get("le") or leitura(x["t"])) if lingua == "ja" else None
            vezes = tentativas * 2 if le and len(le.replace(" ", "")) <= 4 else tentativas
            fatores = [1.0] * vezes if x["voz"].startswith(("pocket:", "irodori:")) else FATORES[:tentativas]
            jeitos = [(x["voz"], f) for f in fatores] + [(v, f) for v in x.get("outras", []) for f in FATORES[:3]]
            dito = x["t"] if lingua == "ja" else x.get("le") or x["t"]
            limite = limite_ja(le) if lingua == "ja" else 0.12
            for tentativa, (voz, fator) in enumerate(jeitos):
                t = time.time()
                if voz.startswith("irodori:") and tentativa and melhor:
                    # primeiro só as palavras que saíram trocadas; na última vez, a frase toda em kana
                    dito = com_kana(x["t"], le, melhor[1] if tentativa < vezes - 1 else None)
                a, taxa = sintetizar(voz, dito, base * fator, le=le, vez=tentativa)
                a = aparar(np.asarray(a, dtype=np.float32), taxa)
                seg_voz += time.time() - t
                erro, ouviu = 0.0, None
                if conferir and lingua == "ja":
                    t = time.time()
                    erro, ouviu = conferir_ja(a, taxa, le)
                    seg_ouvir += time.time() - t
                elif conferir:
                    t = time.time()
                    ouviu = ouvir(a, taxa, lingua)
                    seg_ouvir += time.time() - t
                    erro = quanto_errou(x["t"], ouviu, lingua)
                    if erro > 0.12 and len(normal(x["t"], lingua)) <= 12 and lingua in APOIO:
                        com, outra = ouvir_curta(a, taxa, lingua, voz, x["t"])
                        if com < erro:
                            erro, ouviu = com, outra
                if melhor is None or erro < melhor[0]:
                    melhor = (erro, ouviu, a, taxa, tentativa, voz)
                if erro <= limite:
                    break
            erro, ouviu, a, taxa, tentativa, voz = melhor
            refeitas += tentativa > 0
            ruins += erro > limite
            novas += 1
            seg_audio += len(a) / taxa
            gravar_mp3(a, taxa, destino, int(x.get("kbps", 32)))
            rel.write(json.dumps({"k": x["k"], "voz": voz, "t": x["t"], "ouviu": ouviu, "erro": round(erro, 3), "limite": limite, "ms": round(1000 * len(a) / taxa)}, ensure_ascii=False) + "\n")
            if i % 50 == 0:
                print(f"{i}/{len(falas)} em {time.time() - t0:.0f} s", flush=True)
    print(f"pronto: {novas} falas, {seg_audio / 60:.1f} min de áudio, voz {seg_voz:.0f} s, conferência {seg_ouvir:.0f} s, total {time.time() - t0:.0f} s; {refeitas} melhoraram na segunda ou terceira tentativa, {ruins} acima de 12% de erro", flush=True)


if __name__ == "__main__":
    main()
