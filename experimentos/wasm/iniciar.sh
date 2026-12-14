#!/bin/bash
# Ritfer, experimento 0.5: sobe tudo o que a página precisa e encerra tudo no Ctrl+C.
#   - servidor de sincronização oficial do Anki 26.11 em 127.0.0.1:27701
#   - cópia da coleção já enviada ao servidor (dados/e05/navegador), se ainda não existir
#   - retransmissor WebSocket -> TCP em 127.0.0.1:27702
#   - Caddy com COOP/COEP em 127.0.0.1:8443
# Para o iPhone (com o Tailscale conectado no PC e no iPhone):
#   tailscale serve --bg 8443   ->  https://<nome-do-pc>.<tailnet>.ts.net/
# Uso (Git Bash): bash experimentos/wasm/iniciar.sh [--nova-copia]
set -euo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
PY="$RAIZ/.venv-oraculo/Scripts/python.exe"
DADOS="$RAIZ/dados/e05"
WEB="$RAIZ/experimentos/wasm/web"
export PYTHONIOENCODING=utf-8

[ -f "$WEB/ritfer_wasm.wasm" ] || { echo "falta web/ritfer_wasm.wasm: compile antes (ver docs/fase-0.md)"; exit 1; }
if [ "${1:-}" = "--nova-copia" ]; then rm -rf "$DADOS"; fi
mkdir -p "$DADOS"

pids=()
encerrar() { echo; echo "encerrando..."; for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; done; wait 2>/dev/null; }
trap encerrar EXIT INT TERM

cd "$RAIZ/oraculo"
"$PY" servidor.py "$DADOS/servidor" & pids+=($!)
sleep 3
[ -f "$DADOS/navegador/collection.anki2" ] || "$PY" wasm_teste.py preparar "$DADOS"

cd "$WEB"
"$PY" -u retransmissor.py 27702 & pids+=($!)
RITFER_TESTE="$(cygpath -w "$DADOS/navegador")" "$RAIZ/.ferramentas/caddy/caddy.exe" run --config Caddyfile --adapter caddyfile & pids+=($!)

echo
echo "pronto: http://localhost:8443/   (Ctrl+C encerra tudo)"
echo "conferir no servidor: cd oraculo && ../.venv-oraculo/Scripts/python.exe wasm_teste.py conferir ../dados/e05"
wait
