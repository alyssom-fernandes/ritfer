// Ritfer: a voz do Google (Cloud Text-to-Speech) gerando o áudio dos cartões, como o AwesomeTTS.
// O áudio vira um arquivo da mídia da coleção e um [sound:...] no campo: toca offline, no
// Ritfer e no próprio Anki.
//
// A trava (o autor pediu: nenhuma cobrança, de modo algum):
// - o Google dá, por mês e por família de voz, uma franquia grátis de caracteres
//   (Neural2 e Chirp 3 HD: 1 milhão; WaveNet e Standard, juntas: 4 milhões); passou, cobra;
// - o app guarda um contador por família, no mês do Google (o faturamento fecha no horário
//   do Pacífico), e conta em bytes UTF-8, que nunca são menos que os caracteres cobrados;
// - cada pedido é reservado no contador ANTES de sair (um pedido que falha também conta);
// - acima do teto, o app recusa. O teto padrão é 80% da franquia e não passa de 90%;
// - voz de família desconhecida (sem franquia conhecida) é recusada.
// O contador só vê o que este aparelho gera: a chave não deve ser usada em outro lugar.
// A chave fica só neste aparelho (localStorage), fora da coleção, e nunca sincroniza.

import { emTauri } from "./nucleo";
import { textoFalado } from "./voz";

const GOOGLE = "https://texttospeech.googleapis.com/v1/";
const CHAVE = "ritfer:tts-chave";
const USO = "ritfer:tts-uso";
const PREF = "ritfer:tts-voz";
/** Limite da API por pedido (bytes do texto). */
export const MAX_POR_PEDIDO = 5000;

export type Familia = "neural2" | "chirp-hd" | "wavenet";
export const FAMILIAS: Record<Familia, { nome: string; franquia: number }> = {
  neural2: { nome: "Neural2", franquia: 1_000_000 },
  "chirp-hd": { nome: "Chirp 3 HD", franquia: 1_000_000 },
  wavenet: { nome: "WaveNet e Standard", franquia: 4_000_000 },
};

export function familiaDaVoz(nome: string): Familia | null {
  if (/-Chirp3-HD-/i.test(nome)) return "chirp-hd";
  if (/-Neural2-/i.test(nome)) return "neural2";
  if (/-(Wavenet|Standard)-/i.test(nome)) return "wavenet";
  return null; // Studio, Polyglot, News, Journey...: franquias diferentes, o app não usa
}

export const tetoMaximo = (f: Familia) => Math.floor(FAMILIAS[f].franquia * 0.9);
export const tetoPadrao = (f: Familia) => Math.floor(FAMILIAS[f].franquia * 0.8);

/** O mês do faturamento do Google (horário do Pacífico), como "2026-12". */
export function mesDoGoogle(agora = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit" })
    .formatToParts(agora);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  return `${v("year")}-${v("month")}`;
}

/** Quanto um texto conta: bytes UTF-8 (nunca menos que os caracteres que o Google cobra). */
export const contar = (texto: string) => new TextEncoder().encode(texto).length;

interface Uso { mes: string; uso: Partial<Record<Familia, number>>; teto: Partial<Record<Familia, number>> }
function lerUso(): Uso {
  let u: Uso = { mes: mesDoGoogle(), uso: {}, teto: {} };
  try {
    const g = JSON.parse(localStorage.getItem(USO) ?? "null");
    if (g && typeof g === "object") u = { mes: g.mes, uso: g.uso ?? {}, teto: g.teto ?? {} };
  } catch { /* começa do zero */ }
  if (u.mes !== mesDoGoogle()) u = { mes: mesDoGoogle(), uso: {}, teto: u.teto }; // mês novo: zera o uso, mantém os tetos
  return u;
}
function gravarUso(u: Uso) {
  localStorage.setItem(USO, JSON.stringify(u));
}

export function usoDoMes(f: Familia) {
  const u = lerUso();
  const teto = Math.min(u.teto[f] ?? tetoPadrao(f), tetoMaximo(f));
  return { mes: u.mes, usado: u.uso[f] ?? 0, teto, franquia: FAMILIAS[f].franquia };
}
export function mudarTeto(f: Familia, valor: number) {
  const u = lerUso();
  u.teto[f] = Math.max(0, Math.min(Math.floor(valor), tetoMaximo(f)));
  gravarUso(u);
}

export class ErroTrava extends Error {}

/** Reserva no contador antes de pedir; acima do teto, recusa. */
function reservar(f: Familia, n: number) {
  const u = lerUso();
  const { teto } = usoDoMes(f);
  const usado = u.uso[f] ?? 0;
  if (usado + n > teto) {
    throw new ErroTrava(
      `O teto deste mês para as vozes ${FAMILIAS[f].nome} chegou: ${usado.toLocaleString("pt-BR")} de ${teto.toLocaleString("pt-BR")} caracteres. ` +
        `Nada foi enviado ao Google. O contador zera no começo do mês que vem.`,
    );
  }
  u.uso[f] = usado + n;
  gravarUso(u);
}

// chave e preferências: só neste aparelho
export const lerChave = () => localStorage.getItem(CHAVE) ?? "";
export const gravarChave = (c: string) => localStorage.setItem(CHAVE, c.trim());
export const apagarChave = () => localStorage.removeItem(CHAVE);
export interface PrefGoogle { idioma: string; voz: string }
export function lerPref(): PrefGoogle {
  try {
    const p = JSON.parse(localStorage.getItem(PREF) ?? "null");
    if (p?.idioma && p?.voz) return p;
  } catch { /* padrão */ }
  return { idioma: "en-US", voz: "en-US-Neural2-F" };
}
export const gravarPref = (p: PrefGoogle) => localStorage.setItem(PREF, JSON.stringify(p));

/** Uma chamada à API: pelo lado Rust no app (a janela não fala com a internet), direto no navegador. */
async function chamar(rota: string, corpo?: unknown): Promise<any> {
  const chave = lerChave();
  if (!chave) throw new Error("Falta a chave da API do Google: escreva-a em Dados, na seção Voz do Google.");
  if (emTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    const texto = await invoke<string>("tts_google", { rota, chave, corpo: corpo ? JSON.stringify(corpo) : null });
    return JSON.parse(texto);
  }
  // só no desenvolvimento: um servidor falso local (ui/tools/google-falso.mjs), para testar sem chave
  const falso = import.meta.env.DEV ? localStorage.getItem("ritfer:tts-url") : null;
  const r = await fetch((falso ?? GOOGLE) + rota, {
    method: corpo ? "POST" : "GET",
    headers: { "X-Goog-Api-Key": chave, ...(corpo ? { "Content-Type": "application/json; charset=utf-8" } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`O Google recusou (${r.status}): ${json?.error?.message ?? r.statusText}`);
  return json;
}

export interface VozGoogle { nome: string; genero: string; familia: Familia }
/** As vozes do idioma que o app sabe travar (listar vozes não é cobrado). */
export async function listarVozes(idioma: string): Promise<VozGoogle[]> {
  const r = await chamar(`voices?languageCode=${encodeURIComponent(idioma)}`);
  const lista: VozGoogle[] = [];
  for (const v of r.voices ?? []) {
    const familia = familiaDaVoz(v.name);
    if (familia && (v.languageCodes ?? []).includes(idioma)) {
      lista.push({ nome: v.name, genero: v.ssmlGender === "FEMALE" ? "feminina" : v.ssmlGender === "MALE" ? "masculina" : "neutra", familia });
    }
  }
  const ordem: Familia[] = ["chirp-hd", "neural2", "wavenet"];
  return lista.sort((a, b) => ordem.indexOf(a.familia) - ordem.indexOf(b.familia) || a.nome.localeCompare(b.nome));
}

/** O texto que a voz lê de um campo: sem HTML, sem marcas de áudio, lacunas com a resposta. */
export function textoDoCampo(valor: string): string {
  return textoFalado(valor.replace(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g, "$1"));
}

/** Gera o MP3 de um texto (base64). Reserva os caracteres no contador antes de pedir. */
export async function sintetizar(texto: string, pref: PrefGoogle): Promise<string> {
  const familia = familiaDaVoz(pref.voz);
  if (!familia) throw new ErroTrava(`A voz ${pref.voz} não tem franquia conhecida; o app não a usa.`);
  const n = contar(texto);
  if (!n) throw new Error("O texto está vazio.");
  if (n > MAX_POR_PEDIDO) throw new Error(`O texto passa do limite de ${MAX_POR_PEDIDO} bytes por pedido.`);
  reservar(familia, n);
  const r = await chamar("text:synthesize", {
    input: { text: texto },
    voice: { languageCode: pref.idioma, name: pref.voz },
    audioConfig: { audioEncoding: "MP3" },
  });
  if (!r.audioContent) throw new Error("O Google respondeu sem áudio.");
  return r.audioContent as string;
}

/** Nome do arquivo: o mesmo texto com a mesma voz dá o mesmo arquivo. */
export async function nomeDoArquivo(texto: string, voz: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`${voz}\n${texto}`));
  const hex = [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `ritfer-tts-${hex.slice(0, 16)}.mp3`;
}
