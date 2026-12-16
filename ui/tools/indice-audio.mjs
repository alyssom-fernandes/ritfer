// Ritfer: o índice dos pacotes de áudio da prática (public/pacotes/en/pratica/audio/indice.json),
// usado por Ajustes > Áudio sem internet (PWA) para baixar cada pacote de uma vez.
// Rodar de novo sempre que o áudio mudar: node tools/indice-audio.mjs
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const raiz = new URL("../public/pacotes/en/pratica/audio/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const NOMES = {
  ditado: "Ditado", conectada: "Fala conectada", pares: "Sons parecidos (6 vozes)", dialogos: "Diálogos",
  roleplay: "Situações", fala: "Perguntas para falar", textos: "Textos e histórias (frase a frase)",
};
function arquivos(pasta) {
  return readdirSync(pasta).flatMap((n) => {
    const p = join(pasta, n);
    return statSync(p).isDirectory() ? arquivos(p) : n.endsWith(".mp3") ? [p] : [];
  });
}
const pacotes = readdirSync(raiz).filter((d) => statSync(join(raiz, d)).isDirectory()).map((d) => {
  const lista = arquivos(join(raiz, d)).sort();
  return {
    id: d, nome: NOMES[d] ?? d,
    bytes: lista.reduce((s, p) => s + statSync(p).size, 0),
    arquivos: lista.map((p) => relative(raiz, p).replaceAll("\\", "/")),
  };
});
writeFileSync(join(raiz, "indice.json"), JSON.stringify({ base: "/pacotes/en/pratica/audio/", pacotes }));
console.log(pacotes.map((p) => `${p.id}: ${p.arquivos.length} arquivos, ${(p.bytes / 1e6).toFixed(1)} MB`).join("\n"));
