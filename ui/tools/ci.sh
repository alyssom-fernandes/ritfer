#!/usr/bin/env bash
# Ritfer: sobe o que um teste precisa e o roda, no GitHub ou no Linux.
#   bash ui/tools/ci.sh dev node tools/verificar-visual.mjs     núcleo nativo (saida/servidor_dev) + Vite, com uma cópia da demonstração
#   bash ui/tools/ci.sh pwa node tools/regressao.mjs            a montagem do PWA (ui/dist-pwa) na 8788
#   bash ui/tools/ci.sh tudo ...                                os dois
set -euo pipefail
R=$(cd "$(dirname "$0")/../.." && pwd); modo=$1; shift; cd "$R"
espera() { for _ in $(seq 1 120); do curl -sf -o /dev/null "$1" && return 0; sleep 0.5; done; echo "não subiu: $1"; tail -20 /tmp/ritfer-*.log; exit 1; }
if [ "$modo" != pwa ]; then
  rm -rf dados/ci; mkdir -p dados/ci/aparelho; cp -r dados/demo dados/ci/col; chmod +x saida/servidor_dev
  saida/servidor_dev dados/ci/col/collection.anki2 dados/ci/col/collection.media dados/ci/aparelho > /tmp/ritfer-nucleo.log 2>&1 &
  (cd ui && exec node node_modules/vite/bin/vite.js > /tmp/ritfer-vite.log 2>&1) &
  espera http://127.0.0.1:5173/
fi
if [ "$modo" != dev ]; then node ui/tools/servir-pwa.mjs ui/dist-pwa 8788 > /tmp/ritfer-pwa.log 2>&1 & espera http://127.0.0.1:8788/; fi
export RITFER_COL_BASE="$R/dados/demo"
cd ui; "$@"
