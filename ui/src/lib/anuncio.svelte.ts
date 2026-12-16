// Ritfer: a região viva única do app. Quem tem um resultado para o leitor de tela (o retorno
// de um exercício, um aviso) chama anunciar() com uma frase limpa; a casca mantém um só
// elemento aria-live sempre presente, que é o que os leitores de tela anunciam com segurança.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

let texto = $state("");
let vez = 0;
export const anuncio = { get texto() { return texto; } };

/** Anuncia a frase (troca o texto mesmo que se repita, para ser lida de novo). */
export function anunciar(frase: string): void {
  const minha = ++vez;
  texto = "";
  setTimeout(() => { if (minha === vez) texto = frase; }, 60);
}
