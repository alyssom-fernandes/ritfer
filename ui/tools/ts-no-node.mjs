// Ritfer: deixa um teste do Node importar os módulos .ts do app sem a extensão, como o Vite faz.
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
// Os módulos de estado (`atual.svelte.ts`) entram com `$state` valendo o próprio valor: aqui não há tela para redesenhar.
import { registerHooks } from "node:module";
registerHooks({
  resolve(alvo, contexto, seguir) {
    if (/^\.{1,2}\//.test(alvo) && !/\.(?!svelte$)\w+$/.test(alvo)) { try { return seguir(alvo + ".ts", contexto); } catch { /* fica o nome como veio */ } }
    return seguir(alvo, contexto);
  },
  // o `import.meta.env` é do Vite: aqui fica vazio, como num build sem modo
  load(url, contexto, seguir) {
    const r = seguir(url, contexto);
    if (/\/ui\/src\/.*\.ts$/.test(url) && r.source && String(r.source).includes("import.meta.env")) r.source = String(r.source).replaceAll("import.meta.env", "({})");
    return r;
  },
});
globalThis.$state ??= Object.assign((x) => x, { raw: (x) => x, snapshot: (x) => x });
