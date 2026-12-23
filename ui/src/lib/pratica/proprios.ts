// Ritfer: os exercícios próprios de cada língua no histórico: em que tipo cada um grava, e de qual é um registro.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// No inglês, quatro deles já existiam antes dos pacotes e gravavam em tipos próprios: continuam nos mesmos,
// para o que a pessoa já fez valer. Os outros gravam em "proprio", com o exercício na frente do item.

import type { Evento, TipoPratica } from "./armazem";

const ANTIGOS: Record<string, TipoPratica> = { pares: "pares", acento: "acento", conectada: "conectada" };
export const tipoDoProprio = (ex: string): TipoPratica => ANTIGOS[ex] ?? "proprio";
export const itemDoProprio = (ex: string, item: string): string => (ANTIGOS[ex] ? item : `${ex}:${item}`);

/** O exercício próprio de que um registro veio; nulo quando é de um exercício comum. */
export function doProprio(e: Pick<Evento, "tipo" | "item">): string | null {
  if (e.tipo === "proprio") return e.item.slice(0, e.item.indexOf(":"));
  if (e.tipo === "ditado" && e.item.startsWith("fracas:")) return "fracas";
  return ANTIGOS[e.tipo] ? e.tipo : null;
}
/** O item do registro como o exercício o conhece (sem o nome do exercício na frente). */
export const itemDoRegistro = (e: Pick<Evento, "tipo" | "item">): string => (e.tipo === "proprio" || (e.tipo === "ditado" && e.item.startsWith("fracas:")) ? e.item.slice(e.item.indexOf(":") + 1) : e.item);
