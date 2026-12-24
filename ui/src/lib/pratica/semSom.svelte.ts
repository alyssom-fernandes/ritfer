// Ritfer: o som que não tocou. Um aviso só, na casca do exercício (Exercicio.svelte), para todos eles:
// sem internet (e volta sozinho quando ela voltar), sem o arquivo, ou sem voz na língua no aparelho.
// Enquanto o aviso está na tela, a pergunta que depende do som não conta: nem acerto, nem erro.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later

import { doAcervo } from "../acervo";

export type MotivoSemSom = "rede" | "arquivo" | "voz";
let motivo = $state<MotivoSemSom | null>(null);
let denovo: (() => Promise<unknown>) | null = null;
let vez = 0;

/** Por que o arquivo não veio: sem conexão, ou ele não existe (o servidor respondeu outra coisa). */
export async function porQue(url: string | null): Promise<MotivoSemSom> {
  if (!url) return "voz";
  if (navigator.onLine === false) return "rede";
  try {
    const r = await fetch(doAcervo(url), { method: "HEAD", cache: "no-store" });
    if (r.status >= 500) return "rede";
    return r.ok && /audio|octet/.test(r.headers.get("content-type") ?? "audio") ? "rede" : "arquivo";
  } catch { return "rede"; }
}

export const semSom = {
  get motivo() { return motivo; },
  /** o áudio de `url` (nulo: só a voz do sistema) falhou; `repetir` toca de novo. Quem já sabe o
   *  motivo o diz em `sabido` */
  async falhou(url: string | null, repetir: () => Promise<unknown>, sabido?: MotivoSemSom): Promise<MotivoSemSom> {
    const minha = ++vez;
    const m = sabido ?? await porQue(url);
    if (minha === vez) { motivo = m; denovo = repetir; }
    return m;
  },
  limpar() { vez++; motivo = null; denovo = null; },
  async tentar() { const f = denovo; if (f) await f(); },
};
if (typeof window !== "undefined") addEventListener("online", () => { if (motivo === "rede") void semSom.tentar(); });
