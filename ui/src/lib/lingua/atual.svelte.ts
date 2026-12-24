// Ritfer: a língua que está na tela. Os exercícios, o leitor e a voz perguntam aqui, e não supõem o
// inglês. Fica guardada no aparelho: o app reabre na língua em que a pessoa estava.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { colecao } from "../mudancas";
import { LINGUAS, ehLingua, type IdLingua } from "./linguas";

const CHAVE = "ritfer:lingua";
function ler(): IdLingua {
  try { const x = localStorage.getItem(CHAVE); return ehLingua(x) ? x : "en"; } catch { return "en"; }
}
let l = $state<IdLingua>(typeof localStorage === "undefined" ? "en" : ler());
// quem já abriu a área de inglês antes dos pacotes também já escolheu
let escolhida = $state((() => { try { return ehLingua(localStorage.getItem(CHAVE)) || !!localStorage.getItem("ritfer-ingles-aba"); } catch { return false; } })());

export const lingua = {
  get id() { return l; },
  get ficha() { return LINGUAS[l]; },
  /** o `lang` do HTML para o texto na língua */
  get tag() { return LINGUAS[l].tag; },
  /** o nome em português, minúsculo: "espanhol" */
  get nome() { return LINGUAS[l].nome; },
  /** o mesmo nome, para título e botão: "Espanhol" */
  get titulo() { return LINGUAS[l].nome[0].toUpperCase() + LINGUAS[l].nome.slice(1); },
  /** a pessoa já escolheu uma língua para estudar */
  get escolhida() { return escolhida; },
  /** como a área se chama no menu: até a pessoa escolher, "Línguas" */
  get area() { return escolhida ? this.titulo : "Línguas"; },
  trocar(nova: IdLingua) { if (nova !== l) colecao.mudancas++; l = nova; escolhida = true; try { localStorage.setItem(CHAVE, nova); } catch { /* vale até fechar */ } },
};
