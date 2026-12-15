// Ritfer: quais botões de nota aparecem no estudo.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Quatro botões (padrão do Anki) ou dois: um para "não lembrei" e um para "lembrei".
// O FAQ do FSRS no manual do Anki responde que usar só De novo e Bom funciona e, em
// alguns casos, é até mais preciso. O revlog continua com as notas normais (1 a 4):
// esconder um botão não muda o que ele grava. As teclas 1 a 4 seguem valendo todas.
//
// A preferência fica na configuração da coleção ("ritfer:botoes") e sincroniza; uma
// cópia em localStorage deixa o estudo abrir já com os botões certos.

import { nucleo } from "./nucleo";

export type Nota = 1 | 2 | 3 | 4;
export interface PrefBotoes {
  modo: "quatro" | "dois";
  /** O botão de "não lembrei" no modo de dois: De novo (1) ou Difícil (2). */
  negativo: 1 | 2;
  /** O botão de "lembrei" no modo de dois: Bom (3) ou Fácil (4). */
  positivo: 3 | 4;
  mtime?: number;
}

export const PADRAO: PrefBotoes = { modo: "quatro", negativo: 1, positivo: 3 };
const CHAVE = "ritfer:botoes";

function valida(v: unknown): PrefBotoes {
  const o = (v ?? {}) as Partial<PrefBotoes>;
  return {
    modo: o.modo === "dois" ? "dois" : "quatro",
    negativo: o.negativo === 2 ? 2 : 1,
    positivo: o.positivo === 4 ? 4 : 3,
    mtime: typeof o.mtime === "number" ? o.mtime : undefined,
  };
}

/** A última preferência conhecida neste aparelho (sem esperar o núcleo). */
export function prefLocal(): PrefBotoes {
  try {
    const t = localStorage.getItem(CHAVE);
    return t ? valida(JSON.parse(t)) : PADRAO;
  } catch {
    return PADRAO;
  }
}

function guardarLocal(p: PrefBotoes) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(p));
  } catch {
    // sem localStorage: fica só na coleção
  }
}

/** Lê da coleção (a fonte que sincroniza); sem valor gravado, fica a cópia local. */
export async function lerBotoes(): Promise<PrefBotoes> {
  try {
    const v = await nucleo.lerConfig(CHAVE);
    if (v) {
      const p = valida(v);
      guardarLocal(p);
      return p;
    }
  } catch {
    // coleção fechada ou núcleo indisponível
  }
  return prefLocal();
}

export async function gravarBotoes(p: PrefBotoes): Promise<PrefBotoes> {
  const limpa = valida(p);
  guardarLocal(limpa);
  const r = await nucleo.gravarConfig(CHAVE, { modo: limpa.modo, negativo: limpa.negativo, positivo: limpa.positivo });
  return valida(r.valor ?? limpa);
}

/** As notas que ganham botão, em ordem. */
export function visiveis(p: PrefBotoes): Nota[] {
  return p.modo === "dois" ? [p.negativo, p.positivo] : [1, 2, 3, 4];
}

/** A nota de Espaço e Enter com a resposta à mostra: Bom, ou Fácil se ele for o positivo. */
export function notaDoEspaco(p: PrefBotoes): Nota {
  return p.modo === "dois" ? p.positivo : 3;
}
