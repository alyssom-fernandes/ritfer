// Ritfer: frases geradas por IA para a fábrica, com a chave do próprio usuário (Groq).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Só entra quando o acervo não tem frase com a palavra. A chave fica neste aparelho
// (localStorage), nunca na coleção. Vai para a Groq só a palavra e o nível pedido, nunca
// dados da coleção. Toda frase passa por validação antes de aparecer: contém a palavra
// (em alguma forma), tem de 4 a 16 palavras e no máximo 2 palavras novas além dela.
// A fábrica mostra que a frase é gerada, e a nota leva a etiqueta "fonte::ia".

import { emTauri } from "../nucleo";
import { CONHECIDOS, lema, type Conhecimento } from "./conhecidas";
import type { Candidata } from "./fabrica";
import { palavras, tokens } from "./pacote";

const CHAVE = "ritfer:ia-chave";
export const MODELO = "llama-3.3-70b-versatile";
export const lerChaveIa = () => { try { return localStorage.getItem(CHAVE) ?? ""; } catch { return ""; } };
export const gravarChaveIa = (c: string) => localStorage.setItem(CHAVE, c.trim());
export const apagarChaveIa = () => localStorage.removeItem(CHAVE);

/** O erro da Groq em português e curto: o JSON cru da resposta não diz nada a quem usa o app. */
function erroGroq(status: number): Error {
  if (status === 401 || status === 403) return new Error("A chave da Groq foi recusada. Confira em Ajustes, seção IA.");
  if (status === 429) return new Error("Passou do limite da Groq por minuto. Tente de novo em instantes.");
  if (status >= 500) return new Error("A Groq está fora do ar agora. Tente mais tarde.");
  return new Error(`A Groq não respondeu (erro ${status}).`);
}
const FORA_DO_FORMATO = "A IA respondeu fora do formato. Tente de novo.";

async function chamar(corpo: object): Promise<string> {
  const chave = lerChaveIa();
  if (!chave) throw new Error("Configure a chave da Groq em Ajustes, seção IA.");
  if (emTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    try { return await invoke<string>("ia_groq", { chave, corpo: JSON.stringify(corpo) }); } catch (e) {
      const st = /\b(4\d\d|5\d\d)\b/.exec(String(e));
      throw st ? erroGroq(Number(st[1])) : new Error("Sem conexão com a Groq. Confira a internet.");
    }
  }
  let r: Response;
  try {
    r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}` }, body: JSON.stringify(corpo),
    });
  } catch {
    // "Failed to fetch": sem rede (ou bloqueado no caminho)
    throw new Error("Sem conexão com a Groq. Confira a internet.");
  }
  const t = await r.text();
  if (!r.ok) throw erroGroq(r.status);
  return t;
}
/** JSON.parse que troca "Unexpected token…" por uma frase que se entende */
function lerJson<T>(t: string): T {
  try { return JSON.parse(t) as T; } catch { throw new Error(FORA_DO_FORMATO); }
}

/** Pede frases simples com a palavra e devolve só as que passam na validação. */
export async function frasesIa(alvo: string, k: Conhecimento, quantas = 8): Promise<Candidata[]> {
  const l = lema(alvo);
  const corpo = {
    model: MODELO,
    temperature: 0.8,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: "You write short, natural American English sentences for Brazilian learners and translate them into natural Brazilian Portuguese. Answer only with JSON." },
      { role: "user", content: `Write ${quantas} different everyday sentences (A2 level, 5 to 12 words) that use the English word "${l}" in its most common meaning (any inflected form is fine). Use only very common words besides it. Avoid names of real people, brands and dates. Return {"frases":[{"en":"...","pt":"..."}]} with a natural Brazilian Portuguese translation (você, ônibus, celular).` },
    ],
  };
  const resposta = lerJson<{ choices?: { message?: { content?: string } }[] }>(await chamar(corpo));
  const conteudo = resposta.choices?.[0]?.message?.content ?? "{}";
  const frases = lerJson<{ frases?: unknown }>(conteudo).frases ?? [];
  if (!Array.isArray(frases)) throw new Error(FORA_DO_FORMATO);
  const lista = frases as { en?: string; pt?: string }[];
  const out: Candidata[] = [];
  lista.forEach((f, i) => {
    if (!f || typeof f.en !== "string" || typeof f.pt !== "string" || !f.en || !f.pt) return;
    const ws = palavras(f.en);
    const forma = tokens(f.en).find((t) => t.palavra && lema(t.t) === l)?.t;
    if (!forma || ws.length < 4 || ws.length > 16) return;
    const novas = [...new Set(ws.filter((w) => lema(w) !== l && w.length > 1 && !CONHECIDOS.includes(k.estado(w))).map(lema))];
    if (novas.length > 2) return;
    out.push({ frase: { en: f.en.trim(), pt: f.pt.trim(), enId: `ia-${Date.now()}-${i}`, enAutor: `IA (Groq, ${MODELO})`, ptId: "", ptAutor: "IA" }, forma, novas, tamanho: ws.length });
  });
  return out.sort((a, b) => a.novas.length - b.novas.length || a.tamanho - b.tamanho);
}

/** Uma resposta curta da IA (chave do usuário), para explicar, reformular ou montar diálogos.
 *  Quem chama decide o que vai: só a frase e o pedido, nunca dados da coleção. */
export async function respostaIa(sistema: string, usuario: string, emJson = false, temperatura = 0.4): Promise<string> {
  const corpo: Record<string, unknown> = {
    model: MODELO,
    temperature: temperatura,
    messages: [{ role: "system", content: sistema }, { role: "user", content: usuario }],
  };
  if (emJson) corpo.response_format = { type: "json_object" };
  const resposta = lerJson<{ choices?: { message?: { content?: string } }[] }>(await chamar(corpo));
  return String(resposta.choices?.[0]?.message?.content ?? "").trim();
}

export const temChaveIa = () => !!lerChaveIa();
