// Ritfer: a interface fala com o núcleo só por aqui (contrato JSON do ritfer-core).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Três transportes, a mesma API:
//   - Tauri: comando `ritfer` (Windows, depois Android);
//   - desenvolvimento no navegador: POST /ritfer, encaminhado pelo Vite ao servidor_dev;
//   - WebAssembly (PWA): fila do experimento 0.5, quando a interface for para lá.

export interface Contagens { novos: number; aprendizado: number; revisao: number }

export interface Cartao {
  id: number;
  fila: "novo" | "aprendizado" | "revisao";
  frente: string;
  verso: string;
  css: string;
  rotulos: string[];
}

export interface Fila { cartao: Cartao | null; contagens: Contagens }

export interface Baralho {
  id: number; nome: string; novos: number; aprendizado: number; revisao: number;
  total: number; filtrado: boolean; recolhido: boolean; filhos: Baralho[];
}

export interface Resumo {
  vencidos: number;
  dias_sem_estudar: number | null;
  media_ms_resposta: number | null;
  respostas_na_media: number;
  cartoes: number;
  dia_do_anki: number;
  proximo_dia_ms: number;
}

export interface DiaHistorico { dias_atras: number; revisoes: number; ms: number }

export interface Plano { modo: "prazo" | "tempo"; dias: number; minutos: number; inicio_dia?: number; mtime?: number }

type Pedido = Record<string, unknown> & { m: string };

const emTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function transportar(pedido: Pedido): Promise<string> {
  if (emTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("ritfer", { pedido: JSON.stringify(pedido) });
  }
  const r = await fetch("/ritfer", { method: "POST", body: JSON.stringify(pedido) });
  if (!r.ok) throw new Error(`núcleo respondeu ${r.status}`);
  return r.text();
}

export class ErroNucleo extends Error {}

export async function pedir<T>(pedido: Pedido): Promise<T> {
  const resposta = JSON.parse(await transportar(pedido));
  if (resposta && typeof resposta === "object" && "erro" in resposta) {
    throw new ErroNucleo(resposta.erro as string);
  }
  return resposta as T;
}

/** Endereço de um arquivo de mídia da coleção (áudio, imagem). */
export function urlMidia(nome: string): string {
  const n = encodeURIComponent(nome);
  // no Windows, o protocolo próprio do Tauri aparece como http://<esquema>.localhost/
  return emTauri ? `http://midia.localhost/${n}` : `/midia/${n}`;
}

export function origemMidia(): string {
  return emTauri ? "http://midia.localhost" : location.origin;
}

export const nucleo = {
  baralhos: () => pedir<{ atual: number; baralhos: Baralho[] }>({ m: "baralhos" }),
  escolherBaralho: (deck_id: number) => pedir({ m: "escolher_baralho", deck_id }),
  fila: () => pedir<Fila>({ m: "fila" }),
  responder: (card_id: number, nota: 1 | 2 | 3 | 4, tempo_ms: number) =>
    pedir({ m: "responder", card_id, nota, tempo_ms }),
  desfazer: () => pedir<{ ok: boolean; desfeito?: string; motivo?: string }>({ m: "desfazer" }),
  historico: (dias: number) => pedir<{ dia_do_anki: number; dias: DiaHistorico[] }>({ m: "historico", dias }),
  resumo: () => pedir<Resumo>({ m: "resumo" }),
  lerPlano: async () => (await pedir<{ valor: Plano | null }>({ m: "config_ler", chave: "ritfer:plano" })).valor,
  gravarPlano: (valor: Plano) => pedir({ m: "config_gravar", chave: "ritfer:plano", valor }),
};
