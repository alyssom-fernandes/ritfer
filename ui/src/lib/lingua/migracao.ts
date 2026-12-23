// Ritfer: quem usava o app antes dos pacotes por língua tinha o inglês dentro dele. Aqui se reconhece essa
// pessoa, para o inglês vir sozinho e nada do que ela fez parecer perdido.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { eventos, linguasComPratica, tempoTotal } from "../pratica/armazem";
import type { IdLingua } from "./linguas";
import { CACHE } from "./pacotes";

/** Já houve estudo nesta língua neste aparelho (exercício, tempo de leitura ou a área aberta alguma vez)? */
export async function jaEstudava(l: IdLingua): Promise<boolean> {
  if (l === "en") try { if (localStorage.getItem("ritfer-ingles-aba")) return true; } catch { /* sem localStorage, vale o resto */ }
  try {
    if (!(await linguasComPratica()).includes(l)) return false;
    return (await eventos({}, l)).length > 0 || Object.values(await tempoTotal(0, l)).some((x) => x > 0);
  } catch { return false; }
}

/** Tinha áudio da versão antiga guardado para usar sem internet? */
export async function tinhaAudio(l: IdLingua): Promise<boolean> {
  try { return (await (await caches.open(CACHE)).keys()).some((r) => new URL(r.url).pathname.startsWith(`/pacotes/${l}/pratica/audio/`)); } catch { return false; }
}
