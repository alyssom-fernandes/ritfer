// Ritfer: o áudio da prática: tocar um arquivo (com velocidade sem mudar o tom), uma frase
// de cada vez, e cair para a voz do sistema, na língua em uso, quando não há arquivo.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { lingua } from "../lingua/atual.svelte";
import { LINGUAS, type IdLingua } from "../lingua/linguas";
import { semSom } from "./semSom.svelte";

let atual: HTMLAudioElement | null = null;

/** Para o que estiver tocando. */
export function parar(): void {
  if (atual) { atual.pause(); atual.src = ""; atual = null; }
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

/** Toca um arquivo e resolve quando termina. Falso só se ele não veio (e aí a casca do exercício
 *  avisa, por semSom); interrompido por outro som ou pela saída, não é falha. */
export async function tocar(url: string, velocidade = 1): Promise<boolean> {
  const ok = await tocarArquivo(url, velocidade);
  if (!ok) await semSom.falhou(url, () => tocar(url, velocidade));
  return ok;
}
export function tocarArquivo(url: string, velocidade: number): Promise<boolean> {
  parar();
  return new Promise((ok) => {
    const a = new Audio(url);
    atual = a;
    a.playbackRate = velocidade;
    // o tom fica o mesmo em qualquer velocidade (Chrome, Edge e Safari)
    (a as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }).preservesPitch = true;
    (a as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
    // o aviso de "sem som" sai quando o som começa, não quando acaba
    a.onplaying = () => { if (atual === a) semSom.limpar(); };
    a.onended = () => { if (atual === a) atual = null; ok(true); };
    a.onerror = () => { const parou = atual !== a; if (!parou) atual = null; ok(parou); };
    a.onpause = () => { if (atual !== a) ok(true); };
    // o navegador não deixa tocar antes do primeiro toque: também não é falta de áudio
    a.play().catch((e) => { if (atual !== a || (e as DOMException)?.name === "NotAllowedError") ok(true); });
  });
}

/** Toca um trecho [início, fim] (segundos) de um elemento de mídia já carregado. */
export function tocarTrecho(el: HTMLMediaElement, inicio: number, fim: number, velocidade = 1): Promise<void> {
  return new Promise((ok) => {
    el.playbackRate = velocidade;
    (el as HTMLMediaElement & { preservesPitch?: boolean }).preservesPitch = true;
    el.currentTime = inicio;
    const vigia = () => {
      if (el.currentTime >= fim - 0.03 || el.paused) {
        el.pause();
        el.removeEventListener("timeupdate", vigia);
        ok();
      }
    };
    el.addEventListener("timeupdate", vigia);
    el.play().catch(() => { el.removeEventListener("timeupdate", vigia); ok(); });
  });
}

const vozesDe = new Map<IdLingua, SpeechSynthesisVoice[]>();
/** as vozes do aparelho na língua, da região preferida para as outras (o Android escreve en_US) */
async function listar(l: IdLingua): Promise<SpeechSynthesisVoice[]> {
  const ja = vozesDe.get(l);
  if (ja) return ja;
  if (!("speechSynthesis" in window)) return [];
  const { vozes: ordem } = LINGUAS[l];
  const marca = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  const lugar = (v: SpeechSynthesisVoice) => { const i = ordem.findIndex((x) => x.toLowerCase() === marca(v)); return i < 0 ? ordem.length : i; };
  const pegar = () => speechSynthesis.getVoices().filter((v) => marca(v).split("-")[0] === l).sort((a, b) => lugar(a) - lugar(b));
  let lista = pegar();
  if (!lista.length) {
    await new Promise((ok) => { speechSynthesis.onvoiceschanged = () => ok(null); setTimeout(() => ok(null), 1200); });
    lista = pegar();
  }
  vozesDe.set(l, lista);
  return lista;
}

/** O aparelho tem voz nessa língua? (No app do Windows, em geral só há vozes pt-BR.) */
export const temVozNaLingua = async (l: IdLingua = lingua.id): Promise<boolean> => (await listar(l)).length > 0;

/** Fala um texto com a voz do aparelho. Resolve falso se não há voz nessa língua. */
export async function falarEm(l: IdLingua, texto: string, velocidade = 1, indiceVoz = 0): Promise<boolean> {
  const vozes = await listar(l);
  if (!vozes.length) return false;
  parar();
  return new Promise((ok) => {
    const u = new SpeechSynthesisUtterance(texto);
    u.voice = vozes[indiceVoz % vozes.length];
    u.lang = u.voice.lang;
    u.rate = velocidade;
    u.onstart = () => semSom.limpar();
    u.onend = () => ok(true);
    u.onerror = (e) => ok(e.error === "interrupted" || e.error === "canceled" || e.error === "not-allowed");
    speechSynthesis.speak(u);
  });
}

/** Toca o arquivo; se não houver, fala com a voz do sistema. */
export async function ouvir(url: string | null, texto: string, velocidade = 1): Promise<boolean> {
  if ((url && (await tocarArquivo(url, velocidade))) || (await falarEm(lingua.id, texto, velocidade))) return true;
  await semSom.falhou(url, () => ouvir(url, texto, velocidade));
  return false;
}

/** Fala em português com a voz do sistema (as vozes pt-BR existem em todo lugar). */
export function falarPortugues(texto: string, velocidade = 1): Promise<void> {
  if (!("speechSynthesis" in window)) return Promise.resolve();
  parar();
  return new Promise((ok) => {
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "pt-BR";
    const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith("pt"));
    if (v) u.voice = v;
    u.rate = velocidade;
    u.onend = () => ok();
    u.onerror = () => ok();
    speechSynthesis.speak(u);
  });
}

export const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
