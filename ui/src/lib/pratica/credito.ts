// Ritfer: de onde veio uma frase do ditado, para mostrar embaixo dela.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import type { FraseDitado } from "./conteudo";

export function creditoDe(f: Pick<FraseDitado, "fonte" | "ids" | "autores">): string {
  if (!f.ids?.length) return "";
  const [a, b] = f.ids, [x, y] = f.autores ?? [];
  const um = (n?: number, autor?: string) => `#${n}${autor ? ` (${autor})` : ""}`;
  return `Tatoeba ${um(a, x)}${b ? ` e ${um(b, y)}` : ""}, CC BY 2.0 FR${f.fonte !== "Tatoeba" ? ", adaptada" : ""}`;
}
