// Ritfer: a língua que está na tela. Os exercícios, o leitor e a voz perguntam aqui, e não supõem o
// inglês. Fica guardada no aparelho: o app reabre na língua em que a pessoa estava.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { LINGUAS, ehLingua, type IdLingua } from "./linguas";

const CHAVE = "ritfer:lingua";
function ler(): IdLingua {
  try { const x = localStorage.getItem(CHAVE); return ehLingua(x) ? x : "en"; } catch { return "en"; }
}
let l = $state<IdLingua>(typeof localStorage === "undefined" ? "en" : ler());

export const lingua = {
  get id() { return l; },
  get ficha() { return LINGUAS[l]; },
  /** o `lang` do HTML para o texto na língua */
  get tag() { return LINGUAS[l].tag; },
  /** o nome em português, minúsculo: "espanhol" */
  get nome() { return LINGUAS[l].nome; },
  trocar(nova: IdLingua) { l = nova; try { localStorage.setItem(CHAVE, nova); } catch { /* vale até fechar */ } },
};
