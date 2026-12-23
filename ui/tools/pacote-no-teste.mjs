// Ritfer: lê um pacote de língua publicado (ui/public/pacotes) de dentro dos testes: manifesto, arquivo, conteúdo.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

export const PACOTES = fileURLToPath(new URL("../public/pacotes/", import.meta.url));
export function pacote(l = "en") {
  const dir = join(PACOTES, l), manifesto = JSON.parse(readFileSync(join(dir, "manifesto.json"), "utf8"));
  const bruto = (nome) => gunzipSync(readFileSync(join(dir, manifesto.arquivos[nome]))).toString("utf8");
  return { manifesto, bruto, ler: (nome) => JSON.parse(bruto(nome)) };
}
