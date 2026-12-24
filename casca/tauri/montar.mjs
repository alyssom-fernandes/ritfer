// Ritfer: monta a interface do app do Windows em casca/tauri/app e, com --acervo PASTA, põe ao lado do programa os
// pacotes das línguas e os baralhos prontos (ligação de arquivo: não ocupa o disco de novo).
//   node casca/tauri/montar.mjs
//   cargo build --release -p ritfer-desktop --features custom-protocol
//   node casca/tauri/montar.mjs --acervo target/release/acervo
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, linkSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url)), UI = join(AQUI, "..", "..", "ui"), PUBLICO = join(UI, "public"), APP = join(AQUI, "app");
const ACERVO = ["pacotes", "baralhos"];
/** o que é do navegador: o app do Windows não tem service worker nem manifesto de instalação */
const FORA = new Set([...ACERVO, "sw.js", "manifest.webmanifest"]);

const i = process.argv.indexOf("--acervo");
if (i > 0) {
  const destino = resolve(process.argv[i + 1] ?? "target/release/acervo");
  let n = 0, bytes = 0;
  const leva = (de, para) => {
    mkdirSync(para, { recursive: true });
    const tem = new Set(readdirSync(de));
    // o que saiu do acervo (uma versão velha do pacote) sai daqui também
    for (const f of readdirSync(para)) if (!tem.has(f)) rmSync(join(para, f), { recursive: true });
    for (const f of tem) {
      const a = join(de, f), b = join(para, f), s = statSync(a);
      if (s.isDirectory()) { leva(a, b); continue; }
      n++; bytes += s.size;
      if (existsSync(b)) { const t = statSync(b); if (t.ino === s.ino || (t.size === s.size && t.mtimeMs >= s.mtimeMs)) continue; rmSync(b); }
      try { linkSync(a, b); } catch { copyFileSync(a, b); }
    }
  };
  for (const p of ACERVO) leva(join(PUBLICO, p), join(destino, p));
  console.log(`${destino}: ${n} arquivos, ${(bytes / 1e6).toFixed(0)} MB`);
} else {
  const r = spawnSync(process.execPath, [join(UI, "node_modules", "vite", "bin", "vite.js"), "build", "--outDir", APP, "--emptyOutDir"], { cwd: UI, stdio: "inherit", env: { ...process.env, RITFER_SEM_PUBLICO: "1" } });
  if (r.status !== 0) process.exit(r.status ?? 1);
  for (const f of readdirSync(PUBLICO)) if (!FORA.has(f)) cpSync(join(PUBLICO, f), join(APP, f), { recursive: true });
  if (!existsSync(join(APP, "anki-web"))) console.warn("sem as telas do Anki: rode `node ui/tools/telas-anki.mjs` antes, ou os gráficos completos não abrem");
  console.log("interface montada em casca/tauri/app");
}
