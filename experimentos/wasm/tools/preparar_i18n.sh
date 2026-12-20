#!/bin/bash
# Recria experimentos/wasm/dependencias/anki/: uma cópia do crate anki_i18n do Anki
# (anki-upstream/rslib/i18n) e uma cópia podada de anki-upstream/ftl, só com o inglês (os
# modelos, `core` e `qt`) e o pt-BR. O build do wasm usa essa cópia pelo [patch] do Cargo.toml.
#
# Por quê (auditoria r11, 02-M1): o gather.rs do Anki junta as traduções de todas as ~70 línguas
# em ../../ftl, um caminho fixo a partir do crate; no wasm, isso dava 18 MB de dados, e o app
# só usa o pt-BR (com o inglês por trás). Com a cópia ao lado de uma pasta ftl podada, o mesmo
# gather.rs, sem mudança, só acha pt-BR. Nada no anki-upstream é alterado, e o app do
# computador continua com todas as línguas.
#
# Uso: bash tools/preparar_i18n.sh (de novo a cada atualização do anki-upstream).
set -euo pipefail
W=$(cd "$(dirname "$0")/.." && pwd)
A=$(cd "$W/../../anki-upstream" && pwd)
D="$W/dependencias/anki"
LINGUAS="pt-BR"
rm -rf "$D"
mkdir -p "$D/rslib/i18n" "$D/ftl/core-repo/core" "$D/ftl/qt-repo/desktop"
cp -r "$A/rslib/i18n/src" "$D/rslib/i18n/"
cp "$A"/rslib/i18n/*.rs "$D/rslib/i18n/"
cp "$W/patches/anki_i18n.Cargo.toml" "$D/rslib/i18n/Cargo.toml"
# o inglês: os modelos das mensagens (o gather.rs lê de ftl/core e ftl/qt)
cp -r "$A/ftl/core" "$A/ftl/qt" "$D/ftl/"
for l in $LINGUAS; do
    cp -r "$A/ftl/core-repo/core/$l" "$D/ftl/core-repo/core/"
    cp -r "$A/ftl/qt-repo/desktop/$l" "$D/ftl/qt-repo/desktop/"
done
echo "ok: anki_i18n com $LINGUAS e inglês em $D"
