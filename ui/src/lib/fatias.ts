// Ritfer: conta longa em fatias. Enquanto um laço roda, a tela não responde; de poucos em poucos milissegundos ele
// passa a vez, e o toque nunca espera mais que uma fatia.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

/** Devolve a vez à tela e volta logo depois (o setTimeout, num laço, espera 4 ms a cada volta). */
const respirar = (): Promise<void> => new Promise((ok) => {
  const c = new MessageChannel();
  c.port1.onmessage = () => { c.port1.close(); ok(); };
  c.port2.postMessage(0);
});

/** Para usar no laço: `const folga = fatias(); for (…) { const p = folga(); if (p) await p; … }`. */
export function fatias(ms = 12): () => Promise<void> | undefined {
  let desde = performance.now();
  return () => (performance.now() - desde < ms ? undefined : respirar().then(() => { desde = performance.now(); }));
}
