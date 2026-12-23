// Ritfer: a voz do cartão (texto-para-fala) e o gravador para treinar a pronúncia.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// - As marcas {{tts}} do Anki chegam do rslib como `[anki:tts lang=en_US ...]texto[/anki:tts]`.
//   Como no Anki, o texto sai do cartão e é falado com uma voz daquele idioma.
// - Leitura automática (opcional, desligada por padrão): a pergunta com uma voz e a resposta
//   com outra, para cartões sem áudio próprio. Útil para inglês na frente e português no verso.
// - As vozes são as do sistema (speechSynthesis): no Windows, as da Microsoft (as "Natural"
//   são neurais); no Chrome, também as do Google; no iPhone, as da Apple. Nada é enviado
//   pelo Ritfer a um serviço de voz.
// - Preferências deste aparelho (localStorage), como o som da batida.

import { semFormulas } from "./formulas";

export interface Fala { texto: string; lang?: string; vozes?: string[]; velocidade?: number }

export const TTS = /\[anki:tts([^\]]*)\]([\s\S]*?)\[\/anki:tts\]/g;

/** As marcas {{tts}} do HTML, na ordem. */
export function falasDoCartao(html: string): Fala[] {
  return [...html.matchAll(TTS)].map((m) => {
    const opcoes = Object.fromEntries(
      [...m[1].matchAll(/(\w+)=([^\s\]]*)/g)].map((o) => [o[1], o[2]]),
    );
    return {
      texto: textoFalado(m[2]),
      lang: opcoes.lang?.replace("_", "-"),
      vozes: opcoes.voices ? opcoes.voices.split(",").filter(Boolean) : undefined,
      velocidade: opcoes.speed ? Number(opcoes.speed) : undefined,
    };
  }).filter((f) => f.texto);
}

/** Tira as marcas {{tts}} do HTML que vai para o cartão (o Anki também não mostra o texto). */
export function semFalas(html: string): string {
  return html.replace(TTS, "");
}

/** O texto que se ouve: sem HTML, sem marcas de áudio, a lacuna vira uma pausa. */
export function textoFalado(html: string): string {
  const limpo = semFormulas(html)
    .replace(/\[sound:[^\]]+\]/g, " ")
    .replace(TTS, " ")
    .replace(/<br\s*\/?>/gi, ". ")
    .replace(/<\/(p|div|li|h\d)>/gi, ". ");
  const doc = new DOMParser().parseFromString(limpo, "text/html");
  doc.querySelectorAll("style, script, .ritfer-digitado").forEach((e) => e.remove());
  return (doc.body.textContent ?? "")
    .replace(/\[\.\.\.\]|\[…\]/g, " … ")
    .replace(/(\.\s*){2,}/g, ". ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+/, "")
    .trim();
}

/** No verso, só a parte da resposta (depois da linha), para não repetir a pergunta. */
export function parteDaResposta(html: string): string {
  const i = html.search(/<hr id=["']?answer["']?\s*\/?>/i);
  return i >= 0 ? html.slice(i) : html;
}

// ---------------------------------------------------------------- preferências

export interface PrefVoz {
  /** ler a pergunta e a resposta sozinho, nos cartões sem áudio próprio */
  automatica: boolean;
  /** voiceURI da voz da pergunta e da resposta ("" = não ler aquele lado) */
  pergunta: string;
  resposta: string;
  velocidade: number;
  /** mostrar o gravador no estudo */
  gravador: boolean;
}

const CHAVE = "ritfer:voz";
const PADRAO: PrefVoz = { automatica: false, pergunta: "", resposta: "", velocidade: 1, gravador: false };

export function lerPrefVoz(): PrefVoz {
  try {
    return { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) ?? "{}") };
  } catch {
    return { ...PADRAO };
  }
}

export function gravarPrefVoz(p: PrefVoz): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(p));
  } catch {
    // sem localStorage: a preferência vale só nesta abertura
  }
}

// ---------------------------------------------------------------- vozes do sistema

export function temVoz(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Uma voz por endereço: o WebKit pode listar a mesma voz duas vezes, e a lista de escolha usa o endereço como chave. */
export function semRepetir(vozes: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  const vistas = new Set<string>();
  return vozes.filter((v) => !vistas.has(v.voiceURI) && vistas.add(v.voiceURI));
}

/** As vozes do sistema; algumas plataformas só as listam depois do evento voiceschanged. */
export function listarVozes(): Promise<SpeechSynthesisVoice[]> {
  if (!temVoz()) return Promise.resolve([]);
  const agora = semRepetir(speechSynthesis.getVoices());
  if (agora.length) return Promise.resolve(agora);
  return new Promise((ok) => {
    const fim = () => ok(semRepetir(speechSynthesis.getVoices()));
    speechSynthesis.addEventListener("voiceschanged", fim, { once: true });
    setTimeout(fim, 1500);
  });
}

/** Nome curto e honesto da voz: "Francisca (Microsoft, natural) · pt-BR". */
export function nomeDaVoz(v: SpeechSynthesisVoice): string {
  const natural = /natural|neural|online/i.test(v.name);
  const quem = /google/i.test(v.name) ? "Google" : /microsoft/i.test(v.name) ? "Microsoft" : "";
  const nome = v.name.replace(/^(Microsoft|Google)\s*/i, "").replace(/\s*(Online|\(Natural\)|- .*)$/gi, "").trim();
  return `${nome}${quem || natural ? ` (${[quem, natural ? "natural" : ""].filter(Boolean).join(", ")})` : ""} · ${v.lang}`;
}

function escolherVoz(vozes: SpeechSynthesisVoice[], f: Fala, preferida?: string): SpeechSynthesisVoice | undefined {
  if (preferida) {
    const v = vozes.find((x) => x.voiceURI === preferida);
    // a voz escolhida nos Ajustes só lê a língua dela: um cartão em espanhol não sai com a voz inglesa
    if (v && (!f.lang || v.lang.slice(0, 2).toLowerCase() === f.lang.slice(0, 2).toLowerCase())) return v;
  }
  if (f.vozes?.length) {
    const v = vozes.find((x) => f.vozes!.some((n) => x.name.toLowerCase().includes(n.toLowerCase())));
    if (v) return v;
  }
  if (f.lang) {
    const lang = f.lang.toLowerCase();
    const doIdioma = vozes.filter((x) => x.lang.toLowerCase().replace("_", "-") === lang)
      .concat(vozes.filter((x) => x.lang.toLowerCase().startsWith(lang.slice(0, 2))));
    // as vozes neurais primeiro: soam bem melhor
    return doIdioma.find((x) => /natural|neural|online|google/i.test(x.name)) ?? doIdioma[0];
  }
  return undefined;
}

/** Onde instalar uma voz, pelo sistema deste aparelho (o caminho do Windows não serve no iPhone). */
export function ondeInstalarVoz(): string {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) return "No iPhone: Ajustes > Acessibilidade > Conteúdo Falado > Vozes.";
  if (/Android/.test(ua)) return "No Android: Configurações > Acessibilidade > Saída de texto para fala.";
  if (/Macintosh/.test(ua)) return "No Mac: Ajustes do Sistema > Acessibilidade > Conteúdo Falado.";
  if (/Windows/.test(ua)) return "No Windows: Configurações > Hora e idioma > Fala.";
  return "Instale uma voz desse idioma nos ajustes do sistema.";
}

let fila = 0;

/** Os idiomas que têm voz neste aparelho ("pt-BR", "en-US"...), sem repetir. */
export async function idiomasComVoz(): Promise<string[]> {
  return [...new Set((await listarVozes()).map((v) => v.lang.replace("_", "-")))].sort();
}

/**
 * Fala a lista em sequência; uma chamada nova interrompe a anterior. Resolve ao terminar
 * com os idiomas que ficaram sem voz: esses trechos não são lidos (ler inglês com voz
 * portuguesa ensina a pronúncia errada).
 */
export async function falar(lista: (Fala & { voz?: string })[], velocidade = 1): Promise<string[]> {
  const semVoz: string[] = [];
  if (!temVoz() || !lista.length) return semVoz;
  const minha = ++fila;
  speechSynthesis.cancel();
  const vozes = await listarVozes();
  for (const f of lista) {
    if (minha !== fila) return semVoz;
    const v = escolherVoz(vozes, f, f.voz);
    if (!v && f.lang) { semVoz.push(f.lang); continue; }
    await new Promise<void>((ok) => {
      const u = new SpeechSynthesisUtterance(f.texto);
      if (v) { u.voice = v; u.lang = v.lang; }
      u.rate = Math.min(2, Math.max(0.5, (f.velocidade ?? 1) * velocidade));
      u.onend = () => ok();
      u.onerror = () => ok();
      speechSynthesis.speak(u);
    });
  }
  return semVoz;
}

export function calar(): void {
  fila++;
  if (temVoz()) speechSynthesis.cancel();
}

// ---------------------------------------------------------------- gravador (treino de fala)

export function temGravador(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
}

export interface Gravacao { parar: () => Promise<Blob> }

/** Começa a gravar o microfone; `parar` devolve o áudio. O microfone é solto ao parar. */
export async function gravar(): Promise<Gravacao> {
  const fluxo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const pedacos: Blob[] = [];
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(fluxo);
  } catch (e) {
    // o gravador não nasceu: o microfone não pode ficar aberto
    fluxo.getTracks().forEach((t) => t.stop());
    throw e;
  }
  rec.ondataavailable = (e) => e.data.size && pedacos.push(e.data);
  rec.start();
  return {
    parar: () => new Promise<Blob>((ok) => {
      const fim = () => {
        fluxo.getTracks().forEach((t) => t.stop());
        ok(new Blob(pedacos, { type: rec.mimeType || "audio/webm" }));
      };
      // o microfone desligado no meio já encerrou o gravador
      if (rec.state === "inactive") return fim();
      rec.onstop = fim;
      rec.stop();
    }),
  };
}

/** O microfone de uma tela. `gravar` abre uma gravação por vez (um segundo toque enquanto o sistema
 *  pede a permissão devolve nulo); `soltar` para o que estiver gravando e também o que ainda estiver
 *  abrindo. A tela chama `soltar` ao desmontar e ao trocar de vista: o microfone não fica ligado. */
export function microfone() {
  let atual: Gravacao | null = null;
  let abrindo = false;
  let vez = 0;
  return {
    async gravar(): Promise<Gravacao | null> {
      if (abrindo || atual) return null;
      const minha = vez;
      abrindo = true;
      try {
        const g = await gravar();
        // a tela saiu durante a espera pela permissão
        if (minha !== vez) { void g.parar(); return null; }
        const desta: Gravacao = { parar: () => { if (atual === desta) atual = null; return g.parar(); } };
        atual = desta;
        return desta;
      } finally {
        if (minha === vez) abrindo = false;
      }
    },
    soltar(): void {
      vez++;
      abrindo = false;
      void atual?.parar();
      atual = null;
    },
  };
}
export const MICROFONE_FECHADO = "O microfone não abriu. Confira a permissão do microfone para o Ritfer.";
/** a gravação foi feita e dá para ouvir, mas não ficou guardada (quase sempre, falta de espaço) */
export const GRAVACAO_NAO_GUARDADA = "Esta gravação não foi guardada: falta espaço no aparelho. Dá para ouvir agora; ao sair daqui, ela some.";

/** Toca um áudio gravado e resolve quando ele termina. */
export function tocarGravacao(audio: Blob): Promise<void> {
  return new Promise((ok) => {
    const url = URL.createObjectURL(audio);
    const a = new Audio(url);
    const fim = () => { URL.revokeObjectURL(url); ok(); };
    a.onended = fim;
    a.onerror = fim;
    a.play().catch(fim);
  });
}
