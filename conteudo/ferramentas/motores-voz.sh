#!/usr/bin/env bash
# Instala o que as vozes de uma lista pedem: o comum a todas e, só quando a lista usa, o Pocket TTS, o Kokoro em alemão e a
# Irodori (com o reconhecedor de sons do japonês). Os modelos vêm de modelos-voz.sh ou, na primeira fala, do Hugging Face.
#   bash motores-voz.sh LISTA.jsonl
set -euo pipefail
L=$1; T=https://download.pytorch.org/whl/cpu; AQUI=$(dirname "$0")
tem() { grep -qE "\"voz\": *\"($1)" "$L"; }
# a Irodori é provada com esta versão no processador; as outras não têm preferência
pip install --quiet "torch>=2.10,<2.11" "torchaudio>=2.10,<2.11" --index-url $T
pip install --quiet -r "$AQUI/falar-requisitos.txt" --extra-index-url $T
if tem "pocket:"; then pip install --quiet pocket-tts --extra-index-url $T; fi
if tem "kikiri:"; then pip install --quiet kokoro "misaki[en]" --extra-index-url $T; fi
if tem "irodori:|j[fm]_|gente:ja"; then pip install --quiet "transformers>=5.12.1,<6" praat-parselmouth --extra-index-url $T; fi
if tem "irodori:"; then
  # sem as dependências do treino (gradio, wandb, datasets) nem o limite de protobuf do audiotools, que briga com o onnx
  pip install --quiet --no-deps "irodori-tts @ git+$(sed -n 's/^REPOSITORIO = "\(.*\)"$/\1/p' "$AQUI/irodori.py")" \
    "dacvae @ git+https://github.com/facebookresearch/dacvae@414c20785fc3a28373073ea8ef7a1316eeeaca6e" descript-audiotools==0.7.2
  pip install --quiet safetensors sentencepiece pyyaml argbind pyloudnorm importlib-resources scipy julius ffmpy ipython rich \
    matplotlib librosa pystoi torch-stoi flatten-dict markdown2 randomname tensorboard tqdm einops --extra-index-url $T
fi
python -c "import torch, sys; print('torch', torch.__version__, 'python', sys.version.split()[0])"
