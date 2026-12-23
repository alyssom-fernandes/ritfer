// Ritfer: quem pula a escrita não a vê de novo até fechar o app, ou até pedir para escrever.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
let pulou = $state(false);
export const pulo = { get sim() { return pulou; }, set sim(v: boolean) { pulou = v; } };
