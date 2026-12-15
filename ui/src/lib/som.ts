// Ritfer: o som opcional da batida.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Um tique curto, sintetizado com WebAudio (sem arquivo de áudio), com uma altura para
// cada nota: "De novo" é o mais grave e "Fácil", o mais agudo (as quatro formam um acorde
// aberto, então uma sessão soa como um ritmo, não como alarme). Desligado por padrão.
// A preferência é deste aparelho (localStorage): não vai para a coleção nem sincroniza.

const CHAVE = "ritfer:som-da-batida";

/** Mi, sol, si e mi da oitava de cima (Hz). */
export const ALTURAS = { 1: 329.63, 2: 392.0, 3: 493.88, 4: 659.25 } as const;

export function somLigado(): boolean {
  try {
    return localStorage.getItem(CHAVE) === "ligado";
  } catch {
    return false;
  }
}

export function gravarSom(ligado: boolean): void {
  try {
    localStorage.setItem(CHAVE, ligado ? "ligado" : "desligado");
  } catch {
    // sem localStorage (modo privado restrito): o som fica desligado
  }
}

let contexto: AudioContext | null = null;

/** Toca o tique da nota, `atrasoS` segundos depois (para soar quando a batida pousa). */
export function tique(nota: 1 | 2 | 3 | 4, atrasoS = 0, forcar = false): void {
  if (!forcar && !somLigado()) return;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  contexto ??= new Ctx();
  if (contexto.state === "suspended") void contexto.resume();
  const t = contexto.currentTime + atrasoS;
  const f = ALTURAS[nota];
  const osc = contexto.createOscillator();
  const volume = contexto.createGain();
  osc.type = "triangle";
  // um ataque que desce meio tom em 12 ms dá a cara de tique, não de bipe
  osc.frequency.setValueAtTime(f * 1.06, t);
  osc.frequency.exponentialRampToValueAtTime(f, t + 0.012);
  volume.gain.setValueAtTime(0.0001, t);
  volume.gain.exponentialRampToValueAtTime(0.16, t + 0.004);
  volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
  osc.connect(volume).connect(contexto.destination);
  osc.start(t);
  osc.stop(t + 0.12);
}
