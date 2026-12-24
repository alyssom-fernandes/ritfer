// Ritfer: que dia é hoje para o Anki. O dia dele vira na hora escolhida (4h por padrão), e quem estuda depois da
// meia-noite ainda está no dia anterior. Toda data ou nome de dia que a tela escreve a partir de "hoje mais N dias" sai
// daqui; pelo relógio puro, entre 0h e 4h a semana inteira aparecia um dia adiantada (visto em 24/12/2026, 0h00).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

const DIA = 86_400_000;
let fim = 0;

/** O fim do dia de hoje (ms), que cada resumo do núcleo traz (lib/nucleo.ts). */
export function anotarVirada(ms: number | undefined): void { if (ms && ms > 0) fim = ms; }

/** A data de hoje mais `i` dias, ao meio-dia. Um dia do Anki leva o nome da data em que está o meio dele. */
export function dataDoDia(i = 0, agora = Date.now()): Date {
  let f = fim;
  // ainda sem resumo: a virada de sempre, às 4h
  if (!f) { const d = new Date(agora); d.setHours(4, 0, 0, 0); f = d.getTime(); }
  while (f <= agora) f += DIA;
  while (f - agora > DIA) f -= DIA;
  const d = new Date(f - DIA / 2);
  d.setDate(d.getDate() + i);
  d.setHours(12, 0, 0, 0);
  return d;
}
