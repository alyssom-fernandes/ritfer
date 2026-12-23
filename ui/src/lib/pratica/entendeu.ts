// Ritfer: "O que a máquina entendeu", a transcrição da sua gravação pelo Whisper da Groq.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// É inteligibilidade, não nota: o app mostra o texto que voltou ao lado da frase esperada e
// marca as palavras que a máquina não reconheceu, sem contar acertos. O reconhecimento de fala
// do Safari não é confiável no PWA instalado; por isso a Groq, com a chave que a pessoa já
// guardou para a IA (lib/idioma/ia.ts).
//
// Privacidade: é a única função que tira áudio do aparelho. Vai só a gravação (sem a frase
// esperada, que enviesaria o resultado para o "certo"), e só depois de a pessoa aceitar o aviso
// uma vez (`avisoAceito`). Em Ajustes, Privacidade, dá para desligar, e o aviso volta.

import { lingua } from "../lingua/atual.svelte";
import { lerChaveIa, temChaveIa } from "../idioma/ia";

export const MODELO_FALA = "whisper-large-v3-turbo";
const ENDERECO = "https://api.groq.com/openai/v1/audio/transcriptions";
const AVISO = "ritfer:fala-groq";
/** abaixo disto o gravador só guardou o cabeçalho do arquivo: não há o que transcrever */
const MINIMO_BYTES = 1000;
const PRAZO_MS = 30_000;

// O app do Windows (Tauri) tem uma CSP que só deixa o webview falar com o próprio app; a
// transcrição lá precisaria de um comando na casca (como o `ia_groq`). Até lá, só no PWA e no
// navegador.
const emTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** A função aparece só com a chave configurada e fora do app do Windows. */
export const temTranscricao = () => !emTauri && temChaveIa() && typeof FormData !== "undefined";

export const avisoAceito = () => { try { return localStorage.getItem(AVISO) === "sim"; } catch { return false; } };
export function aceitarAviso() { try { localStorage.setItem(AVISO, "sim"); } catch { /* sem armazenamento: o aviso volta da próxima vez */ } }
export function desligarEnvio() { try { localStorage.removeItem(AVISO); } catch { /* idem */ } }

/** Mensagens curtas em português; o JSON de erro da Groq não diz nada a quem usa o app. */
function erroGroq(status: number): Error {
  if (status === 401 || status === 403) return new Error("A chave da Groq foi recusada. Confira em Ajustes, seção IA.");
  if (status === 429) return new Error("Passou do limite de uso da Groq. Tente de novo em instantes.");
  if (status === 413) return new Error("A gravação ficou grande demais para enviar. Grave um trecho mais curto.");
  if (status === 400 || status === 422) return new Error("A Groq não conseguiu ler esta gravação. Grave de novo.");
  if (status >= 500) return new Error("A Groq está fora do ar agora. Tente mais tarde.");
  return new Error(`A Groq não respondeu (erro ${status}).`);
}

/** extensão pelo tipo: a Groq aceita webm, mp4/m4a, ogg e wav, e olha o nome do arquivo */
function nomeDoArquivo(tipo: string): string {
  const t = tipo.toLowerCase();
  if (t.includes("mp4") || t.includes("m4a") || t.includes("aac")) return "gravacao.mp4";
  if (t.includes("ogg")) return "gravacao.ogg";
  if (t.includes("wav")) return "gravacao.wav";
  if (t.includes("mpeg") || t.includes("mp3")) return "gravacao.mp3";
  return "gravacao.webm";
}

/** Envia a gravação e devolve o texto que a máquina entendeu (já sem espaços nas pontas). */
export async function transcrever(audio: Blob): Promise<string> {
  const chave = lerChaveIa();
  if (!chave) throw new Error("Configure a chave da Groq em Ajustes, seção IA.");
  if (!audio.size || audio.size < MINIMO_BYTES) throw new Error("A gravação ficou vazia. Grave de novo, falando perto do microfone.");
  const corpo = new FormData();
  corpo.append("file", audio, nomeDoArquivo(audio.type));
  corpo.append("model", MODELO_FALA);
  corpo.append("language", lingua.id);
  corpo.append("response_format", "json");
  corpo.append("temperature", "0");
  const parar = new AbortController();
  const relogio = setTimeout(() => parar.abort(), PRAZO_MS);
  let r: Response;
  try {
    r = await fetch(ENDERECO, { method: "POST", headers: { Authorization: `Bearer ${chave}` }, body: corpo, signal: parar.signal });
  } catch {
    // "Failed to fetch" (sem rede ou bloqueado no caminho) ou o prazo acabou
    throw new Error("Sem conexão com a Groq. Confira a internet e tente de novo.");
  } finally {
    clearTimeout(relogio);
  }
  if (!r.ok) throw erroGroq(r.status);
  let texto: unknown;
  try { texto = ((await r.json()) as { text?: unknown }).text; } catch { throw new Error("A Groq respondeu fora do formato. Tente de novo."); }
  const t = typeof texto === "string" ? texto.trim() : "";
  if (!t) throw new Error("A máquina não ouviu fala nesta gravação. Grave de novo, mais perto do microfone.");
  return t;
}
