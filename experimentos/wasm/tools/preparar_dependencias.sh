#!/bin/bash
# Recria experimentos/wasm/dependencias/: baixa do crates.io as versões exatas que
# os patches do Kioku esperam, confere o SHA-256 com o índice oficial e aplica
# patches/*.patch. Uso: bash tools/preparar_dependencias.sh
set -euo pipefail
W=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$W/dependencias"
cd "$W/dependencias"
for cv in mio:1.2.4 tokio:1.54.1 socket2:0.6.5 reqwest:0.12.23 ring:0.17.14; do
    c=${cv%%:*}; v=${cv##*:}
    case ${#c} in 1) p="1/$c";; 2) p="2/$c";; 3) p="3/${c:0:1}/$c";; *) p="${c:0:2}/${c:2:2}/$c";; esac
    esperado=$(curl -sSf "https://index.crates.io/$p" | grep "\"vers\":\"$v\"" | sed 's/.*"cksum":"\([0-9a-f]*\)".*/\1/')
    curl -sSfL -o "$c-$v.crate" "https://static.crates.io/crates/$c/$c-$v.crate"
    obtido=$(sha256sum "$c-$v.crate" | cut -d' ' -f1)
    [ "$esperado" = "$obtido" ] || { echo "hash diferente: $c $v"; exit 1; }
    rm -rf "$c-$v"; tar xzf "$c-$v.crate"; rm "$c-$v.crate"
    patch -s -p0 -d "$c-$v" < "$W/patches/$c-$v.patch"
    echo "ok: $c $v"
done
