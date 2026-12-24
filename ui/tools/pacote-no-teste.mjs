// Ritfer: lê um pacote de língua publicado (ui/public/pacotes) de dentro dos testes: manifesto, arquivo, conteúdo.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const DO_APP = fileURLToPath(new URL("../public/pacotes/", import.meta.url));
/** RITFER_PACOTES: outra pasta, para provar uma língua antes de ela entrar no app; o que faltar lá vem do app */
export const PACOTES = process.env.RITFER_PACOTES ?? DO_APP;
export function pacote(l = "en") {
  const dir = existsSync(join(PACOTES, l)) ? join(PACOTES, l) : join(DO_APP, l), manifesto = JSON.parse(readFileSync(join(dir, "manifesto.json"), "utf8"));
  const bruto = (nome) => gunzipSync(readFileSync(join(dir, manifesto.arquivos[nome]))).toString("utf8");
  return { manifesto, bruto, ler: (nome) => JSON.parse(bruto(nome)) };
}
