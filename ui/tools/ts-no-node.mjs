// Ritfer: deixa um teste do Node importar os módulos .ts do app sem a extensão, como o Vite faz.
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import { registerHooks } from "node:module";
registerHooks({
  resolve(alvo, contexto, seguir) {
    if (/^\.{1,2}\//.test(alvo) && !/\.\w+$/.test(alvo)) { try { return seguir(alvo + ".ts", contexto); } catch { /* fica o nome como veio */ } }
    return seguir(alvo, contexto);
  },
});
