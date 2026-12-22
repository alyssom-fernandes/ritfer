#!/usr/bin/env bash
# Baixa os modelos de voz que a lista pede: Kokoro-82M (Apache-2.0) e vozes do Piper (licença no MODEL_CARD de cada uma).
#   bash modelos-voz.sh PASTA LISTA.jsonl
set -euo pipefail
P=$1; L=$2; mkdir -p "$P"
baixar() { [ -s "$2" ] || curl -fsSL --retry 4 -o "$2" "$1"; }
K=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
if grep -qv '"voz": *"piper:' "$L"; then baixar $K/kokoro-v1.0.onnx "$P/kokoro-v1.0.onnx"; baixar $K/voices-v1.0.bin "$P/voices-v1.0.bin"; fi
# piper:de_DE-thorsten-high -> de/de_DE/thorsten/high/de_DE-thorsten-high.onnx
{ grep -o '"piper:[^"#]*' "$L" || true; } | sort -u | sed 's/"piper://' | while read -r v; do
  loc=${v%%-*}; resto=${v#*-}; nome=${resto%-*}; q=${resto##*-}
  B=https://huggingface.co/rhasspy/piper-voices/resolve/main/${loc%%_*}/$loc/$nome/$q
  baixar "$B/$v.onnx" "$P/$v.onnx"; baixar "$B/$v.onnx.json" "$P/$v.onnx.json"; curl -fsSL "$B/MODEL_CARD" | head -30 || true
done
if grep -q '"voz": *"j[fm]_' "$L"; then python -m unidic download > /dev/null 2>&1 || true; fi
