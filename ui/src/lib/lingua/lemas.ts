// Ritfer: a forma de dicionário de cada palavra, e o caminho de volta.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import type { IdLingua } from "./linguas";

/** a tabela do pacote: cada grafia aponta para a forma de dicionário (ou para as várias que cabem) */
export type Formas = Record<string, string | string[]>;

/** "built" -> "build", "children" -> "child", "corrió" -> "correr". */
export function baseDe(l: IdLingua, formas: Formas, w: string): string {
  const p = w.normalize("NFC").toLowerCase().replace(/[’‘]/g, "'").replace(l === "en" ? /'s$/ : /$^/, "");
  const f = formas[p];
  if (f) return Array.isArray(f) ? f[0] : f;
  if (l === "en" && p.endsWith("n't")) return baseDe(l, formas, p.slice(0, -3));
  return p;
}

/** As grafias de cada forma de dicionário: "build" -> builds, built, building. */
export function grafiasPorBase(formas: Formas): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [grafia, bases] of Object.entries(formas)) for (const b of [bases].flat()) (out.get(b) ?? out.set(b, []).get(b)!).push(grafia);
  return out;
}
