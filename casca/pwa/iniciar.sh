#!/bin/bash
# Ritfer como PWA (Git Bash). Compila o que faltar, sobe o servidor de sincronização,
# o retransmissor e o Caddy, e encerra tudo no Ctrl+C.
#   bash casca/pwa/iniciar.sh            -> http://localhost:8443/
# Para o iPhone (Tailscale conectado no PC e no iPhone): tailscale serve --bg 8443
set -euo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
PY="$RAIZ/.venv-oraculo/Scripts/python.exe"
W="$RAIZ/experimentos/wasm"
export PYTHONIOENCODING=utf-8

if [ ! -f "$W/target/wasm32-unknown-emscripten/release/ritfer_wasm.wasm" ]; then
    [ -d "$W/dependencias" ] || bash "$W/tools/preparar_dependencias.sh"
    (cd "$W" && source ./ambiente.sh && cargo build --release)
fi
(cd "$RAIZ/ui" && npx vite build --mode pwa --outDir dist-pwa --emptyOutDir)
cp "$W/target/wasm32-unknown-emscripten/release/ritfer-wasm.js" "$RAIZ/ui/dist-pwa/ritfer_wasm.js"
cp "$W/target/wasm32-unknown-emscripten/release/ritfer_wasm.wasm" "$RAIZ/ui/dist-pwa/ritfer_wasm.wasm"

pids=()
# taskkill /T leva junto os processos filhos (o servidor.py abre o anki.syncserver)
encerrar() {
    echo; echo "encerrando..."
    for p in "${pids[@]}"; do
        w=$(cat "/proc/$p/winpid" 2>/dev/null || true)
        [ -n "$w" ] && taskkill //F //T //PID "$w" >/dev/null 2>&1 || kill "$p" 2>/dev/null || true
    done
    wait 2>/dev/null
}
trap encerrar EXIT INT TERM

mkdir -p "$RAIZ/dados/pwa"
(cd "$RAIZ/oraculo" && "$PY" servidor.py "$RAIZ/dados/pwa/servidor") & pids+=($!)
(cd "$RAIZ/experimentos/wasm/web" && "$PY" -u retransmissor.py 27702) & pids+=($!)
(cd "$RAIZ/casca/pwa" && RITFER_PWA="$(cygpath -w "$RAIZ/ui/dist-pwa")" "$RAIZ/.ferramentas/caddy/caddy.exe" run --config Caddyfile --adapter caddyfile) & pids+=($!)

echo
echo "Ritfer PWA: http://localhost:8443/   (Ctrl+C encerra)"
echo "Servidor de sincronização de teste: http://127.0.0.1:27701/ (usuário ritfer, senha teste-local)"
wait
