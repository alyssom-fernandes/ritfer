// Ritfer: a letra dos cartões, deste aparelho (Ajustes > Aparência).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O tamanho (80% a 150%) vale para todos os cartões. A letra do Ritfer só existe nos cartões que
// ainda têm o visual padrão do Anki: desligada, eles ficam com a letra do próprio modelo (como no
// Anki), ainda no cartão do Ritfer. Os cartões rodam em quadros separados e leem daqui.

const CHAVE_TAMANHO = "ritfer:letra-tamanho";
const CHAVE_RITFER = "ritfer:letra-ritfer";
export const TAMANHO = { min: 80, max: 150, passo: 5, padrao: 100 };

function lerTamanho(): number {
  try {
    const v = Number(localStorage.getItem(CHAVE_TAMANHO));
    return Number.isInteger(v) && v >= TAMANHO.min && v <= TAMANHO.max && v % TAMANHO.passo === 0 ? v : TAMANHO.padrao;
  } catch {
    return TAMANHO.padrao;
  }
}
function lerRitfer(): boolean {
  try {
    return localStorage.getItem(CHAVE_RITFER) !== "nao";
  } catch {
    return true;
  }
}

let tamanho = $state(lerTamanho());
let ritfer = $state(lerRitfer());

export const letra = {
  /** em porcentagem: 100 é o tamanho de fábrica */
  get tamanho() { return tamanho; },
  set tamanho(v: number) {
    tamanho = Math.min(TAMANHO.max, Math.max(TAMANHO.min, Math.round(v / TAMANHO.passo) * TAMANHO.passo));
    try { localStorage.setItem(CHAVE_TAMANHO, String(tamanho)); } catch { /* vale só agora */ }
  },
  /** a letra do Ritfer nos cartões com o visual padrão do Anki */
  get ritfer() { return ritfer; },
  set ritfer(v: boolean) {
    ritfer = v;
    try { localStorage.setItem(CHAVE_RITFER, v ? "sim" : "nao"); } catch { /* vale só agora */ }
  },
};
