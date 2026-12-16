// Ritfer: o áudio da prática: tocar um arquivo (com velocidade sem mudar o tom), uma frase
// de cada vez, e cair para a voz do sistema em inglês quando não há arquivo.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

let atual: HTMLAudioElement | null = null;

/** Para o que estiver tocando. */
export function parar(): void {
  if (atual) { atual.pause(); atual.src = ""; atual = null; }
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

/** Toca um arquivo e resolve quando termina (ou falha). `velocidade` mantém o tom. */
export function tocar(url: string, velocidade = 1): Promise<boolean> {
  parar();
  return new Promise((ok) => {
    const a = new Audio(url);
    atual = a;
    a.playbackRate = velocidade;
    // o tom fica o mesmo em qualquer velocidade (Chrome, Edge e Safari)
    (a as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }).preservesPitch = true;
    (a as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
    a.onended = () => { if (atual === a) atual = null; ok(true); };
    a.onerror = () => { if (atual === a) atual = null; ok(false); };
    a.play().catch(() => ok(false));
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

let vozesIngles: SpeechSynthesisVoice[] | null = null;
async function listarIngles(): Promise<SpeechSynthesisVoice[]> {
  if (vozesIngles) return vozesIngles;
  if (!("speechSynthesis" in window)) return (vozesIngles = []);
  const pegar = () => speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  let lista = pegar();
  if (!lista.length) {
    await new Promise((ok) => { speechSynthesis.onvoiceschanged = () => ok(null); setTimeout(() => ok(null), 1200); });
    lista = pegar();
  }
  return (vozesIngles = lista);
}

/** Há voz do sistema em inglês? (No app do Windows, em geral só há vozes pt-BR.) */
export async function temVozIngles(): Promise<boolean> {
  return (await listarIngles()).length > 0;
}

/** Fala um texto em inglês com a voz do sistema. Resolve falso se não há voz em inglês. */
export async function falarIngles(texto: string, velocidade = 1, indiceVoz = 0): Promise<boolean> {
  const vozes = await listarIngles();
  if (!vozes.length) return false;
  parar();
  return new Promise((ok) => {
    const u = new SpeechSynthesisUtterance(texto);
    u.voice = vozes[indiceVoz % vozes.length];
    u.lang = u.voice.lang;
    u.rate = velocidade;
    u.onend = () => ok(true);
    u.onerror = () => ok(false);
    speechSynthesis.speak(u);
  });
}

/** Toca o arquivo; se não houver, fala com a voz do sistema. */
export async function ouvir(url: string | null, texto: string, velocidade = 1): Promise<boolean> {
  if (url && (await tocar(url, velocidade))) return true;
  return falarIngles(texto, velocidade);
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
