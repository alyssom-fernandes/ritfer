// Ritfer: os sons de retorno da prática (acerto, erro, quase, fim de rodada, marco).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Sintetizados com WebAudio (sem arquivo), com um harmônico fraco e envelope de percussão,
// para soarem como madeira, não como bipe. Poucos sons, sempre os mesmos, como pontuação.
// Três níveis (desligado, discreto, claro), desligado por padrão; o volume é separado do
// áudio de inglês, e o som de retorno nunca toca por cima de uma frase sendo lida.
// A preferência é deste aparelho.

export type NivelSom = "desligado" | "discreto" | "claro";
export type SomRetorno = "certo" | "erro" | "quase" | "fim" | "marco";
const CHAVE = "ritfer:sons-pratica";

export function nivelSom(): NivelSom {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === "discreto" || v === "claro" ? v : "desligado";
  } catch {
    return "desligado";
  }
}
export function gravarNivelSom(n: NivelSom): void {
  try { localStorage.setItem(CHAVE, n); } catch { /* vale só agora */ }
}

let contexto: AudioContext | null = null;
let ultimo = 0;

/** Mi5, Sol5, Si5... (Hz) */
const NOTAS: Record<SomRetorno, number[]> = {
  certo: [659.25, 783.99],
  erro: [174.61],
  quase: [493.88],
  fim: [659.25, 783.99, 987.77],
  marco: [329.63, 392.0, 493.88, 659.25],
};

function nota(ctx: AudioContext, f: number, inicio: number, dura: number, ganho: number) {
  const saida = ctx.createGain();
  saida.gain.setValueAtTime(0.0001, inicio);
  saida.gain.exponentialRampToValueAtTime(ganho, inicio + 0.008);
  saida.gain.exponentialRampToValueAtTime(0.0001, inicio + dura);
  saida.connect(ctx.destination);
  // a fundamental em triângulo e um harmônico fraco: timbre de madeira
  for (const [tipo, mult, g] of [["triangle", 1, 1], ["sine", 2, 0.18]] as const) {
    const osc = ctx.createOscillator();
    const v = ctx.createGain();
    osc.type = tipo;
    osc.frequency.setValueAtTime(f * mult, inicio);
    v.gain.value = g;
    osc.connect(v).connect(saida);
    osc.start(inicio);
    osc.stop(inicio + dura + 0.02);
  }
}

/** Toca o som de retorno, se o nível não for "desligado" e nenhuma frase estiver sendo lida. */
export function somRetorno(tipo: SomRetorno, lendo = false): void {
  const nivel = nivelSom();
  if (nivel === "desligado" || lendo) return;
  if (typeof speechSynthesis !== "undefined" && speechSynthesis.speaking) return;
  const agora = performance.now();
  if (agora - ultimo < 300) return; // sem repetir em sequência
  ultimo = agora;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  contexto ??= new Ctx();
  if (contexto.state === "suspended") void contexto.resume();
  const ganho = nivel === "claro" ? 0.12 : 0.05;
  const t = contexto.currentTime + 0.01;
  const notas = NOTAS[tipo];
  if (tipo === "marco") {
    // acorde curto, com as notas entrando quase juntas
    notas.forEach((f, i) => nota(contexto!, f, t + i * 0.03, 0.7, ganho * 0.7));
  } else {
    const passo = tipo === "fim" ? 0.15 : 0.07;
    const dura = tipo === "erro" ? 0.16 : tipo === "fim" ? 0.3 : 0.12;
    notas.forEach((f, i) => nota(contexto!, f, t + i * passo, dura, ganho));
  }
}
