// Ritfer: quem escreve japonês monta a palavra em kana e aperta Enter para confirmar os kanji. Esse
// Enter é do teclado, não do app: sem esta guarda, ele enviava a resposta no meio da palavra.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uma guarda só, na janela, antes de qualquer tela: vale para todos os campos e atalhos, de hoje e
// futuros. No Safari a composição termina antes da tecla, e o que sobra para reconhecer é o código 229.

export function guardarComposicao(janela: Window = window): () => void {
  const ouvir = (e: KeyboardEvent) => { if (e.isComposing || e.keyCode === 229) e.stopImmediatePropagation(); };
  for (const t of ["keydown", "keyup", "keypress"] as const) janela.addEventListener(t, ouvir, true);
  return () => { for (const t of ["keydown", "keyup", "keypress"] as const) janela.removeEventListener(t, ouvir, true); };
}
