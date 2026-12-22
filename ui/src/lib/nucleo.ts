// Ritfer: a interface fala com o núcleo só por aqui (contrato JSON do ritfer-core).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Três transportes, a mesma API:
//   - Tauri: comando `ritfer` (Windows, depois Android);
//   - WebAssembly (PWA, compilado com `vite build --mode pwa`): o núcleo roda na página (wasm.ts);
//   - desenvolvimento no navegador: POST /ritfer, encaminhado pelo Vite ao servidor_dev.

import { COLECAO, importarArquivo, lerBackupWasm, pedirWasm, persistir, tirarTemporarioWasm, urlMidiaWasm, zipDaGuardadaWasm } from "./wasm";

export interface Contagens { novos: number; aprendizado: number; revisao: number }

export interface Cartao {
  id: number;
  note_id?: number;
  /** qual modelo do tipo de nota (0 = o primeiro); o Anki põe `card{ord+1}` no body */
  ord?: number;
  /** as opções de áudio da predefinição do baralho (Opções, Áudio) */
  audio?: { tocar_sozinho: boolean; repetir_pergunta: boolean };
  lapsos?: number;
  /** quantos dias o cartão esperou antes de cada volta, a última é a de hoje (vazio: nunca visto) */
  voltas?: number[];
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

/** Entrega um backup como arquivo. No PWA o backup está num banco próprio do IndexedDB (rodada 3,
 *  01-C4), e a leitura é assíncrona: no iPhone, a folha de compartilhar só abre dentro de um
 *  toque, então a tela lê antes (`lerBackup`) e entrega noutro toque (`entregarArquivo`). */
export async function baixarBackup(nome: string): Promise<"salvo" | "cancelado"> {
  return entregarArquivo(await lerBackupWasm(nome), nome);
}
/** Os bytes de um backup do PWA, para entregar depois num toque. */
export const lerBackup = (nome: string) => lerBackupWasm(nome);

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
  baralhos: () => pedir<{ atual: number; baralhos: Baralho[]; voltas?: Record<string, number> }>({ m: "baralhos" }),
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
    // a resposta traz o erro da mídia no campo `erro`, que pedir() leria como falha do próprio
    // pedido: a linha "a última sincronização falhou" nunca aparecia. Falha do pedido não tem `estado`.
    const r = JSON.parse(await transportar({ m: "estado_midia" })) as EstadoMidia | { erro?: unknown };
    if (!r || typeof r !== "object" || !("estado" in r)) {
      throw new ErroNucleo(String((r as { erro?: unknown } | null)?.erro ?? "estado_midia sem resposta").replace(/[\u2068\u2069]/g, ""));
    }
    // no PWA a mídia baixada em segundo plano fica só na memória até a próxima gravação, e
    // estado_midia é leitura: quando ela termina, grava
    if (emPwa && midiaAtiva && !r.ativa) void persistir();
    midiaAtiva = r.ativa;
    return r;
  },
};
let midiaAtiva = false;

// ---------------------------------------------------------------- importar .apkg e CSV
// Rodada 3, pacote I (crates/ritfer-core/src/importar.rs). O arquivo vai ao núcleo em partes, em
// base64, pelo contrato JSON: o mesmo caminho no PWA, no app do Windows e no desenvolvimento, e a
// interface nunca passa caminho. O núcleo guarda na pasta temporária do sistema (no PWA, /tmp,
// fora do IndexedDB) e apaga depois de importar.

/** Notas que entraram, que foram atualizadas e que ficaram de fora, com o backup feito antes. */
export interface ResumoImportacao {
  novas: number;
  atualizadas: number;
  ignoradas: number;
  motivos: { iguais: number; conflito: number; mesmo_primeiro_campo: number; sem_tipo: number; sem_baralho: number; primeiro_campo_vazio: number };
  encontradas: number;
  exemplos: { novas: string[]; atualizadas: string[] };
  backup: string;
}

export type Delimitador = "tab" | "barra" | "ponto-e-virgula" | "dois-pontos" | "virgula" | "espaco";
export type Duplicadas = "atualizar" | "manter" | "duplicar";

/** O que o Anki leu da planilha (as colunas começam em 1; 0 é "nenhuma"). */
export interface MetadadosCsv {
  delimitador: Delimitador;
  html: boolean;
  /** os nomes das colunas, quando o arquivo traz; senão, textos vazios (um por coluna) */
  colunas: string[];
  /** as primeiras linhas (o Anki lê até 5) */
  previa: string[][];
  tipo: { id: number; campos: number[] } | { coluna: number } | null;
  baralho: { id: number } | { coluna: number } | { nome: string } | null;
  coluna_etiquetas: number;
  coluna_guid: number;
  etiquetas: string[];
  duplicadas: Duplicadas;
  alcance: "tipo" | "tipo_e_baralho";
  tipos: { id: number; nome: string; campos: string[] }[];
  baralhos: { id: number; nome: string }[];
}

/** As escolhas da tela para importar a planilha. */
export interface EscolhasCsv {
  delimitador: Delimitador;
  html: boolean;
  tipo_id?: number;
  coluna_tipo?: number;
  campos?: number[];
  baralho_id?: number;
  baralho_nome?: string;
  coluna_baralho?: number;
  coluna_etiquetas: number;
  etiquetas: string[];
  duplicadas: Duplicadas;
}

/** 2 MB por parte (2,7 MB em base64): pequeno para a memória do iPhone, grande para não fazer
 *  centenas de pedidos num baralho com áudio. */
const PARTE_IMPORTAR = 2 * 1024 * 1024;

function emBase64(bytes: Uint8Array): string {
  const nativo = (bytes as Uint8Array & { toBase64?: () => string }).toBase64;
  if (nativo) return nativo.call(bytes);
  let texto = "";
  // String.fromCharCode com muitos argumentos estoura a pilha: de 32 KB em 32 KB
  for (let i = 0; i < bytes.length; i += 0x8000) texto += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(texto);
}

export const importacao = {
  /** Manda o arquivo escolhido ao núcleo, em partes. Devolve o nome que os outros pedidos usam. */
  enviar: async (arquivo: File, progresso?: (feito: number, total: number) => void): Promise<string> => {
    const nome = arquivo.name;
    let inicio = 0;
    progresso?.(0, arquivo.size);
    do {
      const pedaco = new Uint8Array(await arquivo.slice(inicio, inicio + PARTE_IMPORTAR).arrayBuffer());
      await pedir({ m: "importar_parte", nome, inicio, dados: emBase64(pedaco) });
      inicio += pedaco.length;
      progresso?.(inicio, arquivo.size);
    } while (inicio < arquivo.size);
    return nome;
  },
  /** Junta um .apkg à coleção; `agendamento` traz o histórico de estudo do baralho. */
  apkg: (nome: string, agendamento: boolean) => pedir<ResumoImportacao>({ m: "importar_apkg", nome, agendamento }),
  /** Lê a planilha de novo com outro separador, tipo de nota ou baralho (o Anki refaz o mapeamento). */
  csvMetadados: (nome: string, opcoes: { delimitador?: Delimitador; tipo_id?: number; baralho_id?: number; html?: boolean } = {}) =>
    pedir<MetadadosCsv>({ m: "csv_metadados", nome, ...opcoes }),
  csv: (nome: string, escolhas: EscolhasCsv) => pedir<ResumoImportacao>({ m: "importar_csv", nome, ...escolhas }),
  /** A pessoa desistiu: o temporário sai do aparelho. */
  descartar: (nome: string) => pedir<{ ok: boolean }>({ m: "importar_descartar", nome }),
};

// ---------------------------------------------------------------- pacote P da rodada 3
// Paridade com o Anki (crates/ritfer-core/src/paridade.rs): criar cartão de qualquer tipo
// de nota e as ações do navegador em vários cartões. Tudo entra no desfazer do Anki.

/** Um tipo de nota da coleção, para o "Novo cartão". `estoque`: qual tipo padrão do Anki ele
 *  é (0 Básico, 1 e invertido, 2 invertido opcional, 3 digitar, 4 Cloze), se for. */
export interface TipoCriar {
  id: number; nome: string; campos: string[]; cloze: boolean; oclusao: boolean;
  estoque: number | null; notas: number; baralho_id: number | null;
}
/** Um tipo padrão que a coleção não tem: nasce no primeiro cartão criado com ele. */
export interface TipoFaltando { estoque: number; nome: string; campos: string[]; cloze: boolean }
export interface OpcoesNovoCartao {
  tipos: TipoCriar[];
  faltam: TipoFaltando[];
  baralhos: { id: number; nome: string }[];
  padrao: { tipo_id: number; deck_id: number };
  /** a preferência do Anki "Ao adicionar, usar o baralho atual" desligada: trocar de tipo
   *  troca o baralho pelo último usado com ele */
  baralho_segue_tipo: boolean;
}
/** Os cartões ou as notas de uma ação do navegador (no modo de notas, os ids são de notas). */
export type Alvo = { card_ids: number[] } | { note_ids: number[] };

/** Um núcleo antigo (o de desenvolvimento antes de recompilar, ou um app desatualizado) não
 *  conhece os pedidos novos: a mensagem diz isso, em vez de "pedido desconhecido". */
async function pedirNovo<T>(pedido: Pedido): Promise<T> {
  try {
    return await pedir<T>(pedido);
  } catch (e) {
    if (e instanceof ErroNucleo && e.message.startsWith("pedido desconhecido")) {
      throw new ErroNucleo(`o núcleo em uso é anterior a este recurso (${pedido.m}). Reinicie o núcleo ou atualize o app.`);
    }
    throw e;
  }
}

/** As opções principais de um baralho (opcoes.rs). `retencao` é nula sem o FSRS. */
export interface Opcoes {
  nome: string; novos: number; revisoes: number; retencao: number | null;
  predefinicao: string; baralhos: number; dias_sem_otimizar: number | null;
}

export const navegador = {
  /** cria um baralho vazio; "::" separa os subbaralhos */
  criarBaralho: (nome: string) => pedirNovo<{ id: number; existia: boolean }>({ m: "baralho_criar", nome }),
  opcoes: (deck_id: number) => pedirNovo<Opcoes>({ m: "opcoes_ler", deck_id }),
  gravarOpcoes: (deck_id: number, o: { novos?: number; revisoes?: number; retencao?: number }) => pedirNovo<Opcoes>({ m: "opcoes_gravar", deck_id, ...o }),
  /** dias leves do FSRS em todas as predefinições: `minimos` viram "mínimo", `normais` voltam ao
   *  normal (0 = segunda, como no Anki); os outros dias ficam como estão */
  diasLeves: (minimos: number[], normais: number[]) =>
    pedirNovo<{ predefinicoes: { nome: string; dias: number[] | null }[] }>({ m: "dias_leves", minimos, normais }),
  opcoesNovoCartao: () => pedirNovo<OpcoesNovoCartao>({ m: "novo_cartao_opcoes" }),
  /** `tipo`: o id de um tipo da coleção ou `{ estoque }` de um tipo padrão que falta;
   *  `baralho`: o id ou um nome (criado se não existir) */
  notaAdicionar: (tipo: number | { estoque: number }, baralho: number | string, campos: string[], etiquetas: string[] = []) =>
    pedirNovo<{ note_id: number; tipo_id: number; deck_id: number; cartoes: number; aviso: "duplicada" | "lacuna_sem_cloze" | "lacuna_fora" | null }>({
      m: "nota_adicionar",
      ...(typeof tipo === "number" ? { tipo_id: tipo } : { estoque: tipo.estoque }),
      ...(typeof baralho === "number" ? { deck_id: baralho } : { baralho }),
      campos, etiquetas,
    }),
  /** uma página da busca: `limite` linhas a partir de `inicio` */
  buscarPagina: async (busca: string, inicio: number, limite: number) => {
    const r = await pedir<Busca & { inicio?: number }>({ m: "buscar", busca, limite, inicio });
    const limpar = (t: string) => t.replace(/[\u2068\u2069]/g, "");
    r.itens = r.itens.map((i) => ({ ...i, pergunta: limpar(i.pergunta), resposta: limpar(i.resposta),
                                     baralho: limpar(i.baralho), vence: limpar(i.vence),
                                     intervalo: i.intervalo && limpar(i.intervalo), recuperabilidade: i.recuperabilidade && limpar(i.recuperabilidade) }));
    return r;
  },
  /** os ids de todos os resultados, sem as linhas ("Selecionar todos") */
  buscarIds: (busca: string) => pedir<{ total: number; por: "cartao" | "nota"; ids: number[] }>({ m: "buscar", busca, so_ids: true }),
  /** só conta: quantas notas e quantos cartões (os irmãos também saem) */
  excluirPrevia: (alvo: Alvo) => pedirNovo<{ notas: number; cartoes: number }>({ m: "notas_excluir", ...alvo, previa: true }),
  excluir: (alvo: Alvo) => pedirNovo<{ ok: boolean; notas: number; cartoes: number }>({ m: "notas_excluir", ...alvo }),
  mudarBaralho: (alvo: Alvo, baralho: number | string) =>
    pedirNovo<{ ok: boolean; cartoes: number; deck_id: number }>({ m: "cartoes_baralho", ...alvo, ...(typeof baralho === "number" ? { deck_id: baralho } : { baralho }) }),
  suspender: (alvo: Alvo) => pedirNovo<{ ok: boolean; cartoes: number }>({ m: "cartoes_suspender", ...alvo }),
  reativar: (alvo: Alvo) => pedirNovo<{ ok: boolean; cartoes: number }>({ m: "cartoes_reativar", ...alvo }),
  etiquetas: (alvo: Alvo, por: string[], tirar: string[] = []) =>
    pedirNovo<{ ok: boolean; notas: number; mudaram?: number }>({ m: "notas_etiquetas", ...alvo, por, tirar }),
};
// fim do bloco do pacote P

// ---------------------------------------------------------------- backups e coleção guardada de lado
// Rodada 3, pacote N (crates/ritfer-core/src/dados.rs e ui/src/lib/wasm.ts).

/** O motivo de um backup, que vem no fim do nome (ritfer-AAAAMMDD-HHMMSS[-N]-motivo.colpkg). */
export function motivoDoBackup(nome: string): string {
  const m = nome.match(/-(manual|antes-da-completa|antes-de-restaurar|antes-de-importar)\.colpkg$/)?.[1];
  return { manual: "Criado por você", "antes-da-completa": "Antes da sincronização completa",
           "antes-de-restaurar": "Antes de restaurar", "antes-de-importar": "Antes de importar" }[m ?? ""] ?? "Backup";
}

/** Uma coleção que não abriu e ficou guardada de lado quando um backup foi restaurado. */
export interface Guardada { carimbo: string; quando_ms: number; bytes: number; arquivos: string[] }

export const guardadas = {
  listar: () => pedir<{ itens: Guardada[]; total_bytes: number }>({ m: "guardadas" }),
  apagar: (carimbo: string) => pedir<{ ok: boolean; apagados: number; bytes: number }>({ m: "guardada_apagar", carimbo }),
  /** No PWA, os arquivos dela num .zip, entregues no mesmo toque. */
  baixar: (g: Guardada) => entregarArquivo(zipDaGuardadaWasm(g.arquivos), `ritfer-nao-abriu-${g.carimbo}.zip`),
};
// fim do bloco do pacote N
