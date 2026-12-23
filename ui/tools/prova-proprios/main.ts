// Ritfer: página de prova dos exercícios próprios, com o conteúdo lido direto de conteudo/<língua>/proprios.
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import "@fontsource-variable/mona-sans/wdth.css";
import "../../src/tokens.css";
import "../../src/controles.css";
import "../../src/linguas.css";
import { mount } from "svelte";
import { guardarComposicao } from "../../src/lib/lingua/ime";
import { instalarToqueDuplo } from "../../src/lib/toqueDuplo";
import Prova from "./Prova.svelte";

const q = new URLSearchParams(location.search);
if (q.get("tema") === "escuro") document.documentElement.dataset.tema = "escuro";
// Sem o pacote montado não há gravação: uma voz de mentira diz o que seria dito e anota em window.falas.
// Com ?voz=nenhuma, o aparelho não tem voz e a tela tem de se virar.
const falas: string[] = [];
const marcas = ["es-MX", "de-DE", "fr-FR", "ja-JP"];
const falsa = {
  getVoices: () => (q.get("voz") === "nenhuma" ? [] : marcas.map((lang) => ({ lang, name: lang, default: false, localService: true, voiceURI: lang }))),
  cancel() {}, onvoiceschanged: null,
  speak(u: { text: string; lang: string; onstart?: () => void; onend?: () => void }) { falas.push(`${u.lang}|${u.text}`); u.onstart?.(); setTimeout(() => u.onend?.(), 30); },
};
Object.defineProperty(window, "speechSynthesis", { value: falsa, configurable: true });
Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class { text: string; lang = ""; rate = 1; voice = null; constructor(t: string) { this.text = t; } }, configurable: true });
Object.assign(window, { falas });
guardarComposicao();
instalarToqueDuplo();
mount(Prova, { target: document.getElementById("app")! });
