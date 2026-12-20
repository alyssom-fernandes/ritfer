// Ritfer: a interface fala com o núcleo só por aqui (contrato JSON do ritfer-core).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Três transportes, a mesma API:
//   - Tauri: comando `ritfer` (Windows, depois Android);
//   - WebAssembly (PWA, compilado com `vite build --mode pwa`): o núcleo roda na página (wasm.ts);
//   - desenvolvimento no navegador: POST /ritfer, encaminhado pelo Vite ao servidor_dev.

import { COLECAO, importarArquivo, lerBackupWasm, pedirWasm, persistir, tirarTemporarioWasm, urlMidiaWasm } from "./wasm";

export interface Contagens { novos: number; aprendizado: number; revisao: number }

export interface Cartao {
  id: number;
  note_id?: number;
  /** qual modelo do tipo de nota (0 = o primeiro); o Anki põe `card{ord+1}` no body */
  ord?: number;
  /** as opções de áudio da predefinição do baralho (Opções, Áudio) */
  audio?: { tocar_sozinho: boolean; repetir_pergunta: boolean };
  lapsos?: number;
  fila: "novo" | "aprendizado" | "revisao";
  frente: string;
  verso: string;
  css: string;
  rotulos: string[];
  /** `{{type:Campo}}`: o app mostra um campo de texto fora do cartão. No verso, a marca
   *  `[[type:...]]` fica até o app pedir `comparar`. */
  digitar: { campo: string; fonte: string; tamanho: number } | null;
}

export interface Nota {
  note_id: number;
  tipo: string;
  campos: { nome: string; valor: string }[];
  etiquetas: string[];
  cartoes: number;
}

export interface Busca {
  total: number;
  /** "nota" quando a coleção está no modo de notas do navegador do Anki: aí o id é de nota */
  por: "cartao" | "nota";
  itens: { id: number; pergunta: string; resposta: string; baralho: string; vence: string; estado: string;
           lapsos?: string; revisoes?: string; intervalo?: string; recuperabilidade?: string }[];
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

export interface Relatorios {
  retencao: { dias: number; revisoes: number; acertos: number }[];
  por_hora: { hora: number; revisoes: number; acertos: number }[];
  por_nota: { de_novo: number; dificil: number; bom: number; facil: number };
  tempo_por_dia: { dias_atras: number; ms: number }[];
  novos_primeira_semana: { novos: number; sem_erro: number };
  problemas: { card_id: number; lapsos: number; revisoes: number; frente: string; suspenso: boolean; motivo: "lapsos" | "precoce"; erros_iniciais?: number }[];
  carga: { dia: number; cartoes: number }[];
  maduros: { dia_ms: number; total: number }[];
  total_revisoes: number;
}
export interface CartaoEstudo { ivl: number; reps: number; lapsos: number; fila: number; tipo: number; id?: number; due?: number }
export interface NotaEstudo { note_id: number; mid: number; campos: string[]; cartoes: CartaoEstudo[] }
export interface NotasEstudo { tipos: { id: number; nome: string; campos: string[] }[]; notas: NotaEstudo[] }
/** Uma linha do arquivo de marcas do aparelho (_ritfer-<aparelho>.jsonl). */
export interface Marca { t: string; lema?: string; lemas?: string[]; faixa?: number; nid?: number; texto?: string; em: number; aparelho?: string }
export interface Plano { modo: "prazo" | "tempo"; dias: number; minutos: number; inicio_dia?: number; mtime?: number }

export interface Estado {
  aberta: boolean;
  servidor: { endpoint: string | null; usuario: string } | null;
  pode_importar: boolean;
}

export interface Backup { nome: string; quando_ms: number; bytes: number }
/** A lista de backups com o total ocupado e o limite deste aparelho (5 no PWA, 30 no app). */
export interface Backups { itens: Backup[]; total_bytes: number; limite: number; teto_bytes: number | null }

/** A sincronização de mídia, que o Anki faz em segundo plano depois da normal. */
export interface EstadoMidia {
  ativa: boolean;
  estado: "sincronizando" | "em_dia" | "erro" | "parada";
  erro?: string;
  erro_ms?: number;
}

export interface ItemSync {
  tipo: "normal" | "completa-enviar" | "completa-receber";
  resultado: string;
  quando_ms: number;
  subiram?: number;
  desceram?: number;
  juncao?: string[];
  snapshot?: string;
  erro?: string;
  /** a sincronização deu certo, mas regravar os ajustes do app falhou (sobem na próxima) */
  erro_juncao?: string;
  /** a segunda sincronização, a que leva os ajustes regravados, pediu outra coisa */
  segunda?: string;
}

export type ResultadoSync = "feita" | "pede_completa" | "pede_receber_tudo" | "pede_enviar_tudo";

export interface Saude {
  revisoes: number;
  dificil: number;
  fatia_dificil: number;
  passou_depois_dificil: number | null;
  passou_depois_bom: number | null;
  amostra: number;
  aviso: boolean;
}

type Pedido = Record<string, unknown> & { m: string };

const emTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
export const emPwa = import.meta.env.VITE_RITFER_MODO === "pwa";

async function transportar(pedido: Pedido): Promise<string> {
  if (emPwa) return pedirWasm(JSON.stringify(pedido));
  if (emTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("ritfer", { pedido: JSON.stringify(pedido) });
  }
  // o servidor de desenvolvimento só aceita application/json: um POST text/plain de outra
  // página chegaria sem preflight
  const r = await fetch("/ritfer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pedido) });
  if (!r.ok) throw new Error(`núcleo respondeu ${r.status}`);
  return r.text();
}

export class ErroNucleo extends Error {}

export async function pedir<T>(pedido: Pedido): Promise<T> {
  const resposta = JSON.parse(await transportar(pedido));
  if (resposta && typeof resposta === "object" && "erro" in resposta) {
    // as mensagens do Anki em pt-BR vêm com marcas de isolamento (U+2068/U+2069) em volta dos valores
    throw new ErroNucleo(String(resposta.erro).replace(/[\u2068\u2069]/g, ""));
  }
  return resposta as T;
}

/** Endereço de um arquivo de mídia da coleção (áudio, imagem). */
export function urlMidia(nome: string): string {
  if (emPwa) return urlMidiaWasm(nome);
  const n = encodeURIComponent(nome);
  // no Windows, o protocolo próprio do Tauri aparece como http://<esquema>.localhost/
  return emTauri ? `http://midia.localhost/${n}` : `/midia/${n}`;
}

export function origemMidia(): string {
  // no PWA a mídia vem de endereços blob: criados a partir do IndexedDB
  return emPwa ? `${location.origin} blob:` : emTauri ? "http://midia.localhost" : location.origin;
}

/** Endereço de uma tela do próprio Anki (`graphs`, os gráficos). No app e no servidor de
 *  desenvolvimento ela tem origem própria (o protocolo `anki` do Tauri; a porta do servidor),
 *  separada da interface; no PWA é a mesma origem, e o service worker leva /_anki/ ao núcleo. */
export function urlTelaAnki(rota: string): string {
  if (emPwa) return `/${rota}`;
  if (emTauri) return `http://anki.localhost/${rota}`;
  return `http://127.0.0.1:27800/${rota}`;
}

export const emApp = emTauri;
export { emTauri };
/** No app e no PWA dá para importar um backup; no servidor de desenvolvimento, não. */
export const podeImportar = emTauri || emPwa;

/** Importar um backup do Anki. No app, a casca abre a janela de arquivo (lado Rust);
 *  no PWA, o arquivo vem de um seletor de arquivo da página. */
export async function importarColecao(arquivo?: File): Promise<{ cancelado?: boolean; ok?: boolean }> {
  if (emPwa) {
    if (!arquivo) return { cancelado: true };
    const r = JSON.parse(await importarArquivo(arquivo));
    if (r.erro) throw new ErroNucleo(r.erro);
    return r;
  }
  if (!emTauri) throw new ErroNucleo("Importar um backup só funciona no app instalado.");
  const { invoke } = await import("@tauri-apps/api/core");
  const r = JSON.parse(await invoke<string>("importar_colecao"));
  if (r.erro) throw new ErroNucleo(r.erro);
  return r;
}


/** No PWA, um backup pode sair do aparelho como arquivo (para o Anki do computador). */
export const podeBaixarBackup = emPwa;

/** Entrega um backup como arquivo. Tudo antes do share é síncrono: o iPhone só abre a folha de
 *  compartilhar (Salvar em Arquivos, AirDrop) dentro do toque. No computador, baixa direto. */
export async function baixarBackup(nome: string): Promise<"salvo" | "cancelado"> {
  return entregarArquivo(lerBackupWasm(nome).slice(), nome);
}

/** "Levar para o Anki" no PWA: o núcleo grava o .colpkg em /tmp, fora do IndexedDB e da lista
 *  de backups, e os bytes saem de lá na hora (o arquivo é apagado). Quem chama guarda os bytes
 *  até o toque em Salvar: o iPhone só abre a folha de compartilhar dentro de um toque. */
export async function exportarParaAnki(): Promise<{ nome: string; dados: Uint8Array }> {
  const r = await pedir<{ caminho: string; nome: string; bytes: number }>({ m: "exportar_anki" });
  return { nome: r.nome, dados: tirarTemporarioWasm(r.caminho) };
}

/** Entrega bytes como arquivo: a folha de compartilhar no toque, o download no computador. */
export async function entregarArquivo(dados: Uint8Array, nome: string): Promise<"salvo" | "cancelado"> {
  const arquivo = new File([dados as BlobPart], nome, { type: "application/octet-stream" });
  const toque = matchMedia("(pointer: coarse)").matches;
  if (toque && navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] });
      return "salvo";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelado";
    }
  }
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "salvo";
}

/** "Começar do zero": cria uma coleção vazia neste aparelho e a abre. No PWA, o Anki cria o
 *  arquivo ao abrir o caminho de sempre; no app, a casca faz o mesmo no lugar de sempre. */
export async function criarColecao(): Promise<void> {
  let r: { erro?: string };
  if (emPwa) r = JSON.parse(await pedirWasm(JSON.stringify({ m: "abrir", caminho: COLECAO })));
  else if (emTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    r = JSON.parse(await invoke<string>("criar_colecao"));
  } else throw new ErroNucleo("Criar uma coleção só funciona no app instalado ou no navegador (PWA).");
  if (r.erro) throw new ErroNucleo(r.erro);
}

/** Um tipo de nota, com os campos, para escolher o que a voz lê. */
export interface TipoNota { id: number; nome: string; campos: string[]; notas: number }
/** Uma nota candidata a ganhar áudio: o valor bruto do campo escolhido. */
export interface Candidata { note_id: number; valor: string; tem_som: boolean }

export const nucleo = {
  ttsTipos: async () => (await pedir<{ tipos: TipoNota[] }>({ m: "tts_tipos" })).tipos,
  ttsCandidatos: async (tipo: number, campo: number, busca: string) =>
    (await pedir<{ notas: Candidata[] }>({ m: "tts_candidatos", tipo, campo, busca })).notas,
  midiaAdicionar: async (nome: string, dados: string) =>
    (await pedir<{ nome: string }>({ m: "midia_adicionar", nome, dados })).nome,
  ttsAnexar: (note_id: number, campo: number, som: string, trocar: boolean) =>
    pedir<{ ok: boolean; mudou: boolean }>({ m: "tts_anexar", note_id, campo, som, trocar }),
  estado: () => pedir<Estado>({ m: "estado" }),
  baralhos: () => pedir<{ atual: number; baralhos: Baralho[] }>({ m: "baralhos" }),
  escolherBaralho: (deck_id: number) => pedir({ m: "escolher_baralho", deck_id }),
  fila: () => pedir<Fila>({ m: "fila" }),
  responder: (card_id: number, nota: 1 | 2 | 3 | 4, tempo_ms: number) =>
    pedir<{ ok: boolean; volta_ms: number | null }>({ m: "responder", card_id, nota, tempo_ms }),
  comparar: (card_id: number, digitado: string) =>
    pedir<{ verso: string; certo: boolean | null }>({ m: "comparar", card_id, digitado }),
  notaLer: (alvo: { card_id?: number; note_id?: number }) => pedir<Nota>({ m: "nota_ler", ...alvo }),
  notaGravar: (note_id: number, campos: string[], etiquetas: string[]) =>
    pedir<{ ok: boolean; mudou: boolean }>({ m: "nota_gravar", note_id, campos, etiquetas }),
  buscar: async (busca: string, limite = 100) => {
    const r = await pedir<Busca>({ m: "buscar", busca, limite });
    // as células do Anki vêm com marcas de isolamento (U+2068/U+2069) em volta dos números
    const limpar = (t: string) => t.replace(/[\u2068\u2069]/g, "");
    r.itens = r.itens.map((i) => ({ ...i, pergunta: limpar(i.pergunta), resposta: limpar(i.resposta),
                                     baralho: limpar(i.baralho), vence: limpar(i.vence),
                                     intervalo: i.intervalo && limpar(i.intervalo), recuperabilidade: i.recuperabilidade && limpar(i.recuperabilidade) }));
    return r;
  },
  adiar: (card_id: number) => pedir<{ ok: boolean }>({ m: "adiar", card_id }),
  suspender: (card_id: number) => pedir<{ ok: boolean }>({ m: "suspender", card_id }),
  desfazer: () => pedir<{ ok: boolean; desfeito?: string; motivo?: string }>({ m: "desfazer" }),
  historico: (dias: number) => pedir<{ dia_do_anki: number; dias: DiaHistorico[] }>({ m: "historico", dias }),
  resumo: () => pedir<Resumo>({ m: "resumo" }),
  relatorios: () => pedir<Relatorios>({ m: "relatorios" }),
  lerPlano: async () => (await pedir<{ valor: Plano | null }>({ m: "config_ler", chave: "ritfer:plano" })).valor,
  gravarPlano: (valor: Plano) => pedir({ m: "config_gravar", chave: "ritfer:plano", valor }),
  // estudo de idioma (crates/ritfer-core/src/idioma.rs)
  notasEstudo: (busca = "") => pedir<NotasEstudo>({ m: "notas_estudo", busca }),
  /** a nota de idioma: 4 cartões (reconhecer, lacuna, ouvir, produzir); só o primeiro nasce ativo */
  notaIdiomaCriar: (baralho: string, campos: { frase: string; lacuna: string; palavra: string; significado: string; portugues: string; audio: string }, etiquetas: string[] = []) =>
    pedir<{ note_id: number; deck_id: number; cartoes: number; esperando: number }>({ m: "nota_idioma_criar", baralho, ...campos, etiquetas }),
  /** solta o próximo cartão das notas de idioma cujo anterior já tem 7 dias de intervalo */
  liberarIrmaos: () => pedir<{ liberados: number; notas: number; completas: number }>({ m: "liberar_irmaos" }),
  notaCriar: (baralho: string, frente: string, verso: string, etiquetas: string[] = [], tipo: "basico" | "digitar" = "basico") =>
    pedir<{ note_id: number; deck_id: number }>({ m: "nota_criar", baralho, frente, verso, etiquetas, tipo }),
  filaEscuta: (modo: "vencidos" | "revisados" | "hoje" | "busca", limite = 60, busca = "") =>
    pedir<{ cartoes: { id: number; frente: string; verso: string; css?: string }[] }>({ m: "fila_escuta", modo, limite, busca }),
  bandeira: (card_ids: number[], bandeira: number) => pedir({ m: "bandeira", card_ids, bandeira }),
  adiarBloco: (dia: number, quantos: number, para: number) =>
    pedir<{ ok: boolean; movidos: number; para_dia?: number }>({ m: "adiar_bloco", dia, quantos, para }),
  /** muda só o limite de novos de hoje (negativo segura; o mesmo valor positivo devolve) */
  novosHoje: (delta: number, deck_id?: number) => pedir<{ ok: boolean; deck_id: number; delta: number }>({ m: "novos_hoje", delta, ...(deck_id ? { deck_id } : {}) }),
  calibracao: (busca = "") => pedir<{ log_loss: number; rmse: number; otimizados: boolean; baralho: string }>({ m: "calibracao", busca }),
  oclusaoCriar: (p: { nome: string; dados: string; mascaras: { forma?: "rect" | "ellipse" | "polygon"; left: number; top: number; width: number; height: number; pontos?: [number, number][] }[];
                    cabecalho: string; extra: string; baralho: string; etiquetas: string[] }) =>
    pedir<{ ok: boolean; cartoes: number; deck_id: number }>({ m: "oclusao_criar", ...p }),
  ordenarNovos: (card_ids: number[]) => pedir<{ ok: boolean; mudou: number }>({ m: "ordenar_novos", card_ids }),
  marcasLer: async () => (await pedir<{ linhas: Marca[] }>({ m: "marcas_ler" })).linhas,
  marcasGravar: (aparelho: string, linhas: Marca[]) => pedir({ m: "marcas_gravar", aparelho, linhas }),
  /** Estado próprio do app na configuração da coleção (só chaves "ritfer:*"); sincroniza. */
  lerConfig: async (chave: string) => (await pedir<{ valor: unknown }>({ m: "config_ler", chave })).valor,
  gravarConfig: (chave: string, valor: object) =>
    pedir<{ ok: boolean; valor: unknown }>({ m: "config_gravar", chave, valor }),
  planoAplicar: (cota: number) =>
    pedir<{ deck_id?: number; nome?: string; cartoes?: number; em_outros_filtrados?: number; encerrado?: boolean }>(
      { m: "plano_aplicar", cota }),
  planoEncerrar: () => pedir({ m: "plano_encerrar" }),
  saude: () => pedir<Saude>({ m: "saude" }),
  // backups
  backups: async () => (await pedir<Backups>({ m: "backups" })).itens,
  /** a lista com o total ocupado e o limite deste aparelho */
  backupsTudo: () => pedir<Backups>({ m: "backups" }),
  backupCriar: () => pedir<{ nome: string; bytes: number }>({ m: "backup_criar" }),
  /** Funciona também sem coleção aberta (a tela de falha): aí a coleção que não abre fica
   *  guardada de lado, com outro nome (`guardada`), e `backup_anterior` vem nulo. */
  backupRestaurar: (nome: string) =>
    pedir<{ backup_anterior: string | null; guardada?: string | null; aberta?: boolean }>({ m: "backup_restaurar", nome }),
  backupApagar: (nome: string) => pedir<{ ok: boolean }>({ m: "backup_apagar", nome }),
  /** cartões suspensos ou adiados de volta à fila (entra no desfazer) */
  reativar: (card_ids: number[]) => pedir<{ ok: boolean; cartoes: number }>({ m: "reativar", card_ids }),
  /** os adiados de um baralho (o atual, sem deck_id) voltam hoje; "usuario" só os adiados à mão */
  desenterrarBaralho: (deck_id?: number, modo: "todos" | "usuario" | "agendador" = "todos") =>
    pedir<{ ok: boolean; deck_id: number }>({ m: "desenterrar_baralho", ...(deck_id ? { deck_id } : {}), modo }),
  // sincronização
  entrar: (endpoint: string, usuario: string, senha: string) =>
    pedir({ m: "entrar", endpoint: endpoint || null, usuario, senha }),
  sair: () => pedir({ m: "sair" }),
  sincronizar: () => pedir<ItemSync & { resultado: ResultadoSync }>({ m: "sincronizar" }),
  sincronizarCompleta: (sentido: "enviar" | "receber") =>
    pedir<ItemSync>({ m: "sincronizar_completa", sentido }),
  historicoSync: async () => (await pedir<{ itens: ItemSync[] }>({ m: "historico_sync" })).itens,
  estadoMidia: async () => {
    const r = await pedir<EstadoMidia>({ m: "estado_midia" });
    // no PWA a mídia baixada em segundo plano fica só na memória até a próxima gravação, e
    // estado_midia é leitura: quando ela termina, grava
    if (emPwa && midiaAtiva && !r.ativa) void persistir();
    midiaAtiva = r.ativa;
    return r;
  },
};
let midiaAtiva = false;
