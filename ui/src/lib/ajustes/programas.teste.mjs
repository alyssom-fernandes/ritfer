// Ritfer: tudo o que vai para dentro do app está na tela Fontes e licenças (programas.ts) e em THIRD_PARTY_NOTICES.md.
//   node ui/src/lib/ajustes/programas.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import "../../../tools/ts-no-node.mjs";
import { readFileSync } from "node:fs";
const { PROGRAMAS } = await import("./programas.ts");
const ler = (n) => readFileSync(new URL(n, import.meta.url), "utf8");
const pacote = JSON.parse(ler("../../../package.json")), avisos = ler("../../../../THIRD_PARTY_NOTICES.md");
const ditos = new Set(PROGRAMAS.flatMap((p) => p.pacotes ?? []));
const faltam = Object.keys(pacote.dependencies).filter((n) => !ditos.has(n)), semAviso = Object.keys(pacote.dependencies).filter((n) => !avisos.includes(n));
const semLicenca = PROGRAMAS.filter((p) => !p.licenca || !/^https:/.test(p.url));
if (faltam.length || semAviso.length || semLicenca.length) { console.log(`FALHOU: fora da tela: ${faltam.join(", ") || "nada"}; fora do THIRD_PARTY_NOTICES.md: ${semAviso.join(", ") || "nada"}; sem licença: ${semLicenca.map((p) => p.nome).join(", ") || "nada"}`); process.exit(1); }
console.log(`fontes: ${Object.keys(pacote.dependencies).length} pacotes do app, todos com crédito`);
