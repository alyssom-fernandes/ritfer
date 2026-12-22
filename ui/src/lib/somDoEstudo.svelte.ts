// Ritfer: o som do estudo, ligado ou desligado neste aparelho (o botão de som no topo do estudo e a
// tecla M). Desligado, nada toca sozinho: nem o áudio do cartão, nem a leitura em voz alta, nem o
// vídeo, nem o tique da resposta e o som de marco. "Ouvir de novo" (R ou o menu) toca quando pedido.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

const CHAVE = "ritfer:estudo-mudo";

function ler(): boolean {
  try { return localStorage.getItem(CHAVE) === "1"; } catch { return false; }
}

export const somDoEstudo = $state({ mudo: ler() });

/** Liga ou desliga o som do estudo; devolve se ficou mudo. */
export function alternarSomDoEstudo(): boolean {
  somDoEstudo.mudo = !somDoEstudo.mudo;
  try { localStorage.setItem(CHAVE, somDoEstudo.mudo ? "1" : "0"); } catch { /* vale só agora */ }
  return somDoEstudo.mudo;
}
