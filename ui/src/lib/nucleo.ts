// Ritfer: a interface fala com o núcleo só por aqui (contrato JSON do ritfer-core).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Três transportes, a mesma API:
//   - Tauri: comando `ritfer` (Windows, depois Android);
//   - WebAssembly (PWA, compilado com `vite build --mode pwa`): o núcleo roda na página (wasm.ts);
//   - desenvolvimento no navegador: POST /ritfer, encaminhado pelo Vite ao servidor_dev.

import type { Contas as ContasDaProva } from "./prova/conta";
import { anotarVirada } from "./diaDoAnki";
import { formulasNaLinha } from "./formulas";
import { colecao, REPARTE, SO_LEEM } from "./mudancas";
import { COLECAO, importarArquivo, lerBackupWasm, pedirWasm, persistir, tirarTemporarioWasm, urlMidiaWasm, zipDaGuardadaWasm } from "./wasm";

export interface Contagens { novos: number; aprendizado: number; revisao: number }

export interface Cartao {
  id: number;
  note_id?: number;
  /** o baralho dele (num filtrado, o de origem) */
  baralho?: number;
  /** qual modelo do tipo de nota (0 = o primeiro); o Anki põe `card{ord+1}` no body */
  ord?: number;
  /** as opções de áudio da predefinição do baralho (Opções, Áudio) */
  audio?: { tocar_sozinho: boolean; repetir_pergunta: boolean };
  /** o cronômetro e o avanço automático da mesma predefinição (Opções, Cronômetros e Avanço automático); 0 s = aquele lado espera a pessoa */
  tempo?: { mostrar: boolean; parar_na_resposta: boolean; teto_s: number; pergunta_s: number; resposta_s: number;
    na_pergunta: "resposta" | "aviso"; na_resposta: "adiar" | "1" | "2" | "3" | "aviso"; espera_audio: boolean };
  /** a bandeira do Anki, de 1 a 7; 0 = nenhuma */
  bandeira?: number;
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
  tipo: string; tipo_id: number;
  campos: { nome: string; valor: string }[];
  etiquetas: string[];
  cartoes: number;
}

export interface Busca {
  total: number;
  /** "nota" quando a coleção está no modo de notas do navegador do Anki: aí o id é de nota */
  por: "cartao" | "nota";
  itens: { id: number; pergunta: string; resposta: string; baralho: string; vence: string;
           /** "suspenso", "adiado", "marcado" ou nada */ estado: string; /** 0 = sem bandeira, 1 a 7 */ bandeira?: number;
           lapsos?: string; revisoes?: string; intervalo?: string; recuperabilidade?: string }[];
}

/** `prova`: o cartão é da revisão final, e responder não muda a data dele */
export interface Fila { cartao: Cartao | null; contagens: Contagens; prova?: boolean }

export interface Baralho {
  id: number; nome: string; novos: number; aprendizado: number; revisao: number;
  total: number; filtrado: boolean; recolhido: boolean; filhos: Baralho[];
  /** quantos novos (com os subbaralhos) existem e o limite do dia segurou; 0 = nenhum */
  novos_segurados?: number;
  /** o mesmo para as revisões vencidas */
  revisoes_seguradas?: number;
}

export interface Resumo {
  vencidos: number;
  dias_sem_estudar: number | null;
  media_ms_resposta: number | null;
  respostas_na_media: number;
  cartoes: number;
  dia_do_anki: number;
  proximo_dia_ms: number;
  /** na coleção toda: novos e revisões de hoje que ficaram de fora pelo limite do dia */
  novos_segurados?: number;
  revisoes_seguradas?: number;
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
/** `baralho`: o de origem, mesmo quando o cartão está num filtrado */
export interface CartaoEstudo { baralho?: number; ivl: number; reps: number; lapsos: number; fila: number; tipo: number; id?: number; due?: number }
export interface NotaEstudo { note_id: number; mid: number; campos: string[]; cartoes: CartaoEstudo[] }
export interface NotasEstudo { tipos: { id: number; nome: string; campos: string[] }[]; notas: NotaEstudo[] }
/** Uma linha do arquivo de marcas do aparelho (_ritfer-<aparelho>.jsonl). */
export interface Marca { t: string; /** a língua; sem ela, inglês (de antes dos pacotes) */ l?: string; lema?: string; lemas?: string[]; faixa?: number; nid?: number; texto?: string; em: number; aparelho?: string }
export interface Plano { modo: "prazo" | "tempo"; dias: number; minutos: number; inicio_dia?: number; mtime?: number }

export interface Estado {
  aberta: boolean;
  servidor: { endpoint: string | null; usuario: string } | null;
  pode_importar: boolean;
}

/** `pratica`: o backup levou junto as palavras guardadas, os erros e o histórico dos exercícios. */
export interface Backup { nome: string; quando_ms: number; bytes: number; pratica?: boolean }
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

/** Os pedidos que fazem um backup antes (ou são um): levam a prática deste aparelho junto (D7). */
const FAZEM_BACKUP = new Set(["backup_criar", "backup_restaurar", "sincronizar_completa", "importar_apkg", "importar_csv", "verificar_banco"]);

/** A prática que não pôde ser lida não impede o backup da coleção: a resposta e a lista dizem se ela foi. */
async function comPratica(pedido: Pedido): Promise<Pedido> {
  const pratica = await import("./pratica/armazem").then((a) => a.praticaParaBackup()).catch(() => null);
  return pratica ? { ...pedido, pratica } : pedido;
}

/** Leituras iguais ao mesmo tempo (três quadros do Progresso pedem o resumo) saem uma vez só. Cada um recebe a
 *  sua cópia, e a que começou antes de uma mudança não serve para quem pergunta depois dela. */
const emCurso = new Map<string, Promise<string>>();
function repartir(pedido: Pedido): Promise<string> {
  const chave = `${colecao.mudancas} ${JSON.stringify(pedido)}`;
  let r = emCurso.get(chave);
  if (!r) {
    r = transportar(pedido).finally(() => emCurso.delete(chave));
    emCurso.set(chave, r);
  }
  return r;
}

/** Avisados depois de cada pedido: o aviso de "Desfazer" sai quando outra ação passa por cima da dele. */
export const aoPedir = new Set<() => void>();
export async function pedir<T>(pedido: Pedido): Promise<T> {
  if (FAZEM_BACKUP.has(pedido.m)) pedido = await comPratica(pedido);
  // escolher o baralho só muda qual é o atual, e soltar os irmãos diz por si quando soltou alguma coisa
  const muda = !SO_LEEM.has(pedido.m) && pedido.m !== "escolher_baralho" && pedido.m !== "liberar_irmaos";
  if (muda) colecao.mudancas++;
  let resposta;
  try { resposta = JSON.parse(await (REPARTE.has(pedido.m) ? repartir(pedido) : transportar(pedido))); } finally { if (muda) colecao.mudancas++; }
  if (pedido.m === "escolher_baralho" && !resposta?.erro) colecao.atual = pedido.deck_id as number;
  else if (pedido.m === "liberar_irmaos" && resposta?.liberados) colecao.mudancas++;
  if (resposta && typeof resposta === "object" && "erro" in resposta) {
    // as mensagens do Anki em pt-BR vêm com marcas de isolamento (U+2068/U+2069) em volta dos valores
    throw new ErroNucleo(String(resposta.erro).replace(/[\u2068\u2069]/g, ""));
  }
  if (pedido.m !== "desfazer_estado") for (const f of aoPedir) f();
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
    colecao.mudancas++;
    if (r.erro) throw new ErroNucleo(r.erro);
    return r;
  }
  if (!emTauri) throw new ErroNucleo("Importar um backup só funciona no app instalado.");
  const { invoke } = await import("@tauri-apps/api/core");
  const r = JSON.parse(await invoke<string>("importar_colecao"));
  colecao.mudancas++;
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

/** Quem começa sem trazer nada: cria uma coleção vazia neste aparelho e a abre. No PWA, o Anki cria o
 *  arquivo ao abrir o caminho de sempre; no app, a casca faz o mesmo no lugar de sempre. */
export async function criarColecao(): Promise<void> {
  let r: { erro?: string };
  if (emPwa) r = JSON.parse(await pedirWasm(JSON.stringify({ m: "abrir", caminho: COLECAO })));
  else if (emTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    r = JSON.parse(await invoke<string>("criar_colecao"));
  } else throw new ErroNucleo("Criar uma coleção só funciona no app instalado ou no navegador (PWA).");
  colecao.mudancas++;
  if (r.erro) throw new ErroNucleo(r.erro);
}

/** Um tipo de nota, com os campos, para escolher o que a voz lê. */
export interface TipoNota { id: number; nome: string; campos: string[]; notas: number }
/** Uma nota candidata a ganhar áudio: o valor bruto do campo escolhido. */
export interface Candidata { note_id: number; valor: string; tem_som: boolean }

/** as células do Anki vêm com marcas de isolamento (U+2068/U+2069) em volta dos números */
const limpar = (t: string) => t.replace(/[\u2068\u2069]/g, "");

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
  /** Se resolveu, a resposta FOI gravada. `proximo` é o que `fila()` devolveria. Só quando montar o
   *  próximo cartão falhou depois da gravação ele vem nulo, com o motivo em `proximo_erro`: aí se
   *  chama `fila()` de novo, nunca `responder`. Se rejeitou, a resposta não foi gravada. */
  responder: (card_id: number, nota: 1 | 2 | 3 | 4, tempo_ms: number) =>
    pedir<{ ok: boolean; volta_ms: number | null; proximo: Fila | null; proximo_erro?: string }>({ m: "responder", card_id, nota, tempo_ms, proximo: true }),
  comparar: (card_id: number, digitado: string) =>
    pedir<{ verso: string; certo: boolean | null }>({ m: "comparar", card_id, digitado }),
  notaLer: (alvo: { card_id?: number; note_id?: number }) => pedir<Nota>({ m: "nota_ler", ...alvo }),
  notaGravar: (note_id: number, campos: string[], etiquetas: string[]) =>
    pedir<{ ok: boolean; mudou: boolean }>({ m: "nota_gravar", note_id, campos, etiquetas }),
  buscar: async (busca: string, limite = 100, inicio = 0) => {
    const r = await pedir<Busca>({ m: "buscar", busca, limite, ...(inicio ? { inicio } : {}) });
    r.itens = r.itens.map((i) => ({ ...i, pergunta: formulasNaLinha(limpar(i.pergunta)), resposta: formulasNaLinha(limpar(i.resposta)),
                                     baralho: limpar(i.baralho), vence: limpar(i.vence),
                                     intervalo: i.intervalo && limpar(i.intervalo), recuperabilidade: i.recuperabilidade && limpar(i.recuperabilidade) }));
    return r;
  },
  /** com `note_id`, a nota inteira (o "=" e o "!" do Anki) */
  adiar: (card_id: number, note_id?: number) => pedir<{ ok: boolean; cartoes?: number }>({ m: "adiar", card_id, note_id }),
  suspender: (card_id: number, note_id?: number) => pedir<{ ok: boolean; cartoes?: number }>({ m: "suspender", card_id, note_id }),
  /** Desfaz a última ação da coleção, seja qual for (responder, mover, etiquetar, suspender,
   *  excluir, importar, editar, opções...). `acao` é o nome dela em português, do nosso
   *  vocabulário ("Excluir cartões"); `desfeito` é o mesmo texto (nome antigo do campo). */
  /** Com `passo` (o de `desfazerEstado`), só desfaz se ele ainda for o último; senão `motivo: "outra"`. */
  desfazer: (passo?: number) => pedir<{ ok: boolean; acao?: string; desfeito?: string; motivo?: string }>({ m: "desfazer", passo }),
  /** o que o próximo `desfazer` desfaria, em português; nulo = nada para desfazer */
  desfazerEstado: () => pedirNovo<{ acao: string | null; passo?: number | null }>({ m: "desfazer_estado" }),
  historico: (dias: number) => pedir<{ dia_do_anki: number; dias: DiaHistorico[] }>({ m: "historico", dias }),
  resumo: async () => { const r = await pedir<Resumo>({ m: "resumo" }); anotarVirada(r.proximo_dia_ms); return r; },
  relatorios: () => pedir<Relatorios>({ m: "relatorios" }),
  lerPlano: async () => (await pedir<{ valor: Plano | null }>({ m: "config_ler", chave: "ritfer:plano" })).valor,
  gravarPlano: (valor: Plano) => pedir({ m: "config_gravar", chave: "ritfer:plano", valor }),
  // estudo de idioma (crates/ritfer-core/src/idioma.rs)
  notasEstudo: (busca = "") => pedir<NotasEstudo>({ m: "notas_estudo", busca }),
  /** a nota de idioma: 4 cartões (reconhecer, lacuna, ouvir, produzir); só o primeiro nasce ativo */
  notaIdiomaCriar: (baralho: string, campos: { frase: string; lacuna: string; palavra: string; significado: string; portugues: string; audio: string; /** o tipo de nota é o da língua; sem ela, o do inglês */ lingua?: string }, etiquetas: string[] = []) =>
    pedir<{ note_id: number; deck_id: number; cartoes: number; esperando: number }>({ m: "nota_idioma_criar", baralho, ...campos, etiquetas }),
  /** solta o próximo cartão das notas de idioma cujo anterior já tem 7 dias de intervalo */
  liberarIrmaos: () => pedir<{ liberados: number; notas: number; completas: number }>({ m: "liberar_irmaos" }),
  notaCriar: (baralho: string, frente: string, verso: string, etiquetas: string[] = [], tipo: "basico" | "digitar" = "basico") =>
    pedir<{ note_id: number; deck_id: number }>({ m: "nota_criar", baralho, frente, verso, etiquetas, tipo }),
  filaEscuta: (modo: "vencidos" | "revisados" | "hoje" | "busca", limite = 60, busca = "") =>
    pedir<{ cartoes: { id: number; frente: string; verso: string; css?: string; baralho?: number }[] }>({ m: "fila_escuta", modo, limite, busca }),
  bandeira: (card_ids: number[], bandeira: number) => pedir({ m: "bandeira", card_ids, bandeira }),
  adiarBloco: (dia: number, quantos: number, para: number) =>
    pedir<{ ok: boolean; movidos: number; para_dia?: number }>({ m: "adiar_bloco", dia, quantos, para }),
  /** muda só o limite de novos de hoje (negativo segura; o mesmo valor positivo devolve) */
  novosHoje: (delta: number, deck_id?: number) => pedir<{ ok: boolean; deck_id: number; delta: number }>({ m: "novos_hoje", delta, ...(deck_id ? { deck_id } : {}) }),
  calibracao: (busca = "") => pedir<{ log_loss: number; rmse: number; otimizados: boolean; baralho: string }>({ m: "calibracao", busca }),
  oclusaoCriar: (p: { nome: string; dados: string; mascaras: { forma?: "rect" | "ellipse" | "polygon"; left: number; top: number; width: number; height: number; pontos?: [number, number][]; nome?: string }[];
                    cabecalho: string; extra: string; baralho: string; etiquetas: string[] }) =>
    pedir<{ ok: boolean; cartoes: number; deck_id: number }>({ m: "oclusao_criar", ...p }),
  // ------- onda 2, pacote C1 (crates/ritfer-core/src/{gestao,tabela,manutencao,tipos}.rs)
  /** Troca só o último pedaço do nome ("A::B" com `nome` "C" vira "A::C"); "::" dentro de `nome`
   *  é recusado (para mudar de lugar, `baralhoMover`). Nome repetido ganha "+", como no Anki. */
  baralhoRenomear: (id: number, nome: string) => pedirNovo<{ ok: boolean; nome: string }>({ m: "baralho_renomear", deck_id: id, nome }),
  /** Põe os baralhos dentro de `paiId`; `null` = no topo. */
  baralhoMover: (ids: number[], paiId: number | null) => pedirNovo<{ ok: boolean; baralhos: number }>({ m: "baralho_mover", deck_ids: ids, pai_id: paiId }),
  /** Exclui os baralhos, os subbaralhos e os cartões deles. O baralho padrão (id 1) é recusado.
   *  Com `previa`, só conta. Num filtrado, os cartões voltam ao baralho de origem (cartoes: 0). */
  baralhoExcluir: (ids: number[], previa = false) => pedirNovo<{ ok: boolean; cartoes: number; baralhos: number }>({ m: "baralho_excluir", deck_ids: ids, previa }),
  /** Grava o arquivo na pasta temporária do núcleo. Para entregar, use `exportarArquivo` (logo
   *  abaixo de `nucleo`), que devolve os bytes nos três jeitos de rodar. */
  exportar: (o: OpcoesExportar) => pedirNovo<{ caminho: string; nome: string; bytes: number; cartoes: number }>({ m: "exportar", ...o }),
  /** Todos os ids da busca, na ordem pedida (sem ordem: os mais novos primeiro). */
  buscarIds: (busca: string, ordem: Ordem = {}) =>
    pedirNovo<{ total: number; por: "cartao" | "nota"; ids: number[] }>({ m: "buscar", busca, so_ids: true, ...ordem }),
  /** Uma linha por cartão, na ordem dos ids recebidos (até 500 por vez); id que não existe mais
   *  não vem. Aceita ids de cartão; no modo de notas, passe `por: "nota"` e vem o primeiro cartão. */
  linhas: async (ids: number[], por: "cartao" | "nota" = "cartao") =>
    (await pedirNovo<{ linhas: LinhaCartao[] }>({ m: "linhas", ids, por })).linhas,
  /** Uma ação em vários cartões, um só desfazer. */
  lote: ((ids: number[], acao: AcaoLote, dados: Record<string, unknown> = {}) =>
    pedirNovo<{ ok: boolean; cartoes: number }>({ m: "lote", card_ids: ids, acao, ...dados })) as Lote,
  cartaoInfo: (id: number) => pedirNovo<CartaoInfo>({ m: "cartao_info", card_id: id }),
  /** O "Somente hoje" das opções do Anki: o limite TOTAL de hoje deste baralho (não um acréscimo);
   *  `null` volta ao limite normal; o que não vier fica como está. Para "liberar os N segurados",
   *  `novosHoje(N, id)` é melhor: soma ao limite do baralho e dos pais dele. */
  limiteHoje: (baralhoId: number, limites: { novos?: number | null; revisoes?: number | null }) =>
    pedirNovo<LimitesHoje>({ m: "limite_hoje", deck_id: baralhoId, ...limites }),
  /** os limites que valem hoje, sem mudar nada */
  /** Solta, só por hoje, o que o limite segurou no baralho e nos assuntos dele, num desfazer só. */
  liberarHoje: (baralhoId: number, oque: "novos" | "revisoes") => pedirNovo<{ ok: boolean; soltos: number; segurados: number }>({ m: "liberar_hoje", deck_id: baralhoId, oque }),
  limiteHojeLer: (baralhoId: number) => pedirNovo<LimitesHoje>({ m: "limite_hoje", deck_id: baralhoId }),
  /** Várias notas de uma vez, um só desfazer. As de primeiro campo vazio (ou sem lacuna, num tipo de
   *  lacuna) ficam de fora e vêm em `recusadas`; as repetidas entram e vêm em `repetidas`, a não
   *  ser com `pularRepetidas`. Os números são posições em `notas`, a partir de 0. */
  notasCriar: (baralho: number | string, tipo: number | { estoque: number }, notas: NotaNova[], opcoes: { pularRepetidas?: boolean } = {}) =>
    pedirNovo<{ ok: boolean; criadas: number; cartoes: number; note_ids: number[]; deck_id: number; tipo_id: number; recusadas: number[]; repetidas: number[] }>({
      m: "notas_criar",
      ...(typeof baralho === "number" ? { deck_id: baralho } : { baralho }),
      ...(typeof tipo === "number" ? { tipo_id: tipo } : { estoque: tipo.estoque }),
      notas, pular_repetidas: !!opcoes.pularRepetidas,
    }),
  /** Os ids das notas do mesmo tipo com o mesmo primeiro campo (o "duplicada" do Anki). */
  notaRepetida: async (tipo: number, primeiroCampo: string) =>
    (await pedirNovo<{ ids: number[] }>({ m: "nota_repetida", tipo_id: tipo, campo: primeiroCampo })).ids,
  /** Localizar e substituir nas notas (todas, ou só as dos cartões ou notas de `alvo`). */
  substituir: (o: { alvo?: Alvo; procurar: string; trocar: string; regex?: boolean; maiusculas?: boolean; campo?: string }) =>
    pedirNovo<{ ok: boolean; notas: number }>({ m: "substituir", ...(o.alvo ?? {}), procurar: o.procurar, trocar: o.trocar, regex: !!o.regex, maiusculas: !!o.maiusculas, campo: o.campo ?? "" }),
  // manutenção
  /** Faz um backup, confere e conserta a coleção. Limpa o desfazer, como no Anki. */
  verificarBanco: () => pedirNovo<{ ok: boolean; problemas: string[]; backup: string }>({ m: "verificar_banco" }),
  /** Só confere: nada sai da pasta. */
  verificarMidia: () => pedirNovo<RelatorioMidia>({ m: "verificar_midia" }),
  /** para a lixeira da mídia (dá para restaurar); só aceita nomes que a verificação deu como sem uso */
  midiaLixeira: (nomes: string[]) => pedirNovo<{ ok: boolean; arquivos: number }>({ m: "midia_lixeira", nomes }),
  /** apaga de vez o que está na lixeira da mídia */
  midiaLixeiraEsvaziar: () => pedirNovo<{ ok: boolean }>({ m: "midia_lixeira_esvaziar" }),
  midiaLixeiraRestaurar: () => pedirNovo<{ ok: boolean }>({ m: "midia_lixeira_restaurar" }),
  /** cartões sem frente (o modelo não gera mais nada); `apaga_nota`: era o último cartão dela */
  cartoesVazios: () => pedirNovo<{ cartoes: number; notas: { note_id: number; card_ids: number[]; apaga_nota: boolean; texto: string }[] }>({ m: "cartoes_vazios" }),
  cartoesVaziosExcluir: (card_ids: number[]) => pedirNovo<{ ok: boolean; cartoes: number }>({ m: "cartoes_vazios_excluir", card_ids }),
  // tipos de nota
  tiposLer: async () => (await pedirNovo<{ tipos: TipoResumo[] }>({ m: "tipos_ler" })).tipos,
  tipoLer: (id: number) => pedirNovo<TipoCompleto>({ m: "tipo_ler", tipo_id: id }),
  /** Um tipo novo igual a este: não muda a estrutura do que existe. */
  tipoCopiar: async (id: number, nome: string) => (await pedirNovo<{ tipo: TipoCompleto }>({ m: "tipo_copiar", tipo_id: id, nome })).tipo,
  /** Só um tipo que nenhum cartão usa; também pede a sincronização completa. */
  tipoExcluir: (id: number, opcoes: { aceitaCompleta?: boolean } = {}) =>
    pedirNovo<{ ok: boolean; pede_completa: boolean }>({ m: "tipo_excluir", tipo_id: id, aceita_completa: !!opcoes.aceitaCompleta }),
  /** Grava só o que vier. Mexer em nome, CSS e no texto dos modelos não muda a estrutura. Criar,
   *  tirar ou reordenar campo ou modelo (e trocar `campo_ordem`) obriga a próxima sincronização a
   *  ser completa: sem `aceitaCompleta`, nada é gravado e volta `{ ok: false, pede_completa: true }`. */
  tipoGravar: (id: number, m: MudancaTipo, opcoes: { aceitaCompleta?: boolean } = {}) =>
    pedirNovo<{ ok: boolean; pede_completa: boolean; tipo?: TipoCompleto }>({ m: "tipo_gravar", tipo_id: id, ...m, aceita_completa: !!opcoes.aceitaCompleta }),
  /** Como um modelo ficaria, sem gravar: com os campos de `note_id`, ou de exemplo. */
  tipoPrevia: (id: number, modelo: { ord: number; frente: string; verso: string; css: string; note_id?: number }) =>
    pedirNovo<{ frente: string; verso: string; css: string }>({ m: "tipo_previa", tipo_id: id, ...modelo }),
  /** Trocar o tipo das notas: o mapa que o Anki sugere (para cada campo e modelo novo, a posição do
   *  antigo; -1 = vazio). Todas as notas têm de ser do mesmo tipo. */
  tipoTrocaLer: (quais: { note_ids: number[] } | { card_ids: number[] }, para: number) => pedirNovo<TrocaTipo>({ m: "tipo_troca_ler", ...quais, para }),
  /** Obriga a próxima sincronização a ser completa. */
  tipoTrocar: (quais: { note_ids: number[] } | { card_ids: number[] }, para: number, mapa: { campos: number[]; modelos: number[] }) =>
    pedirNovo<{ ok: boolean; notas: number }>({ m: "tipo_trocar", ...quais, para, ...mapa }),
  // ------- fim do bloco C1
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
  /** quantos novos cada baralho do topo tem para hoje depois que a cota do plano sai dele */
  planoNovos: (cota: number) => pedir<{ baralhos: { id: number; novos: number }[] }>({ m: "plano_novos", cota }),
  // a prova com data (prova.rs): as contas do baralho, a parte do dia da revisão final, que não muda data nenhuma,
  // e os novos por dia só deste baralho
  provaContas: (baralhoId: number, dias: number, desde: number) =>
    pedirNovo<ContasDaProva>({ m: "prova_contas", deck_id: baralhoId, dias, desde }),
  /** junta a parte de hoje e a torna o baralho atual; 0 cartões = não falta nenhum */
  provaMontar: (baralhoId: number, desde: number, cota: number) =>
    pedirNovo<{ deck_id?: number; cartoes: number }>({ m: "prova_montar", deck_id: baralhoId, desde, cota }),
  provaGuardar: () => pedirNovo<{ havia: boolean }>({ m: "prova_guardar" }),
  /** `antes`: o limite que era só dele (nulo = nenhum); `novos`: o que vale agora. Sem o segundo número, só lê */
  provaRitmo: (baralhoId: number, novos?: number | null) =>
    pedirNovo<{ antes: number | null; novos: number }>({ m: "prova_ritmo", deck_id: baralhoId, ...(novos === undefined ? {} : { novos }) }),
  saude: () => pedir<Saude>({ m: "saude" }),
  // backups
  backups: async () => (await pedir<Backups>({ m: "backups" })).itens,
  /** a lista com o total ocupado e o limite deste aparelho */
  backupsTudo: () => pedir<Backups>({ m: "backups" }),
  backupCriar: () => pedir<{ nome: string; bytes: number; pratica?: boolean }>({ m: "backup_criar" }),
  /** Junta neste aparelho a prática guardada com o backup (nada do que já está aqui se perde).
   *  Nulo: o backup não tem. Separado de `backupRestaurar`: a tela oferece um, outro ou os dois. */
  backupRestaurarPratica: async (nome: string) => {
    const { dados } = await pedirNovo<{ dados: string | null }>({ m: "backup_pratica_ler", nome });
    return dados ? (await import("./pratica/armazem")).importarPratica(dados) : null;
  },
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

// ---------------------------------------------------------------- onda 2, pacote C1: os tipos

export interface OpcoesExportar {
  /** id do baralho (com os subbaralhos); sem ele e sem `busca`, a coleção inteira */
  baralho?: number;
  /** uma busca do Anki: só os cartões dela */
  busca?: string;
  formato: "apkg" | "txt";
  /** levar o histórico e as datas (só no .apkg) */
  agendamento?: boolean;
  /** levar imagens e áudios (só no .apkg) */
  midia?: boolean;
}

/** As colunas pelas quais a busca ordena. */
export type Coluna =
  | "criado" | "modificado" | "nota_modificada" | "frente" | "verso" | "primeiro_campo" | "baralho" | "tipo" | "modelo" | "vencimento"
  | "intervalo" | "facilidade" | "dificuldade" | "estabilidade" | "lembranca" | "lapsos" | "revisoes" | "etiquetas" | "posicao";
export interface Ordem { coluna?: Coluna; inversa?: boolean }

export interface LinhaCartao {
  id: number; note_id: number; deck_id: number; tipo_id: number;
  /** texto corrido, sem HTML */
  frente: string; verso: string;
  baralho: string; tipo: string; modelo: string;
  /** qual modelo (ou lacuna, ou parte da imagem), a partir de 0 */
  ord: number;
  /** cartão de imagem com partes escondidas */
  oclusao: boolean;
  /** numa imagem com partes, o nome da que o cartão pergunta; vazio se ela não tem nome */
  parte: string;
  estado: "novo" | "aprendendo" | "revisao" | "reaprendendo";
  suspenso: boolean; adiado: boolean; marcado: boolean;
  /** 0 = sem bandeira, 1 a 7 */
  bandeira: number;
  /** quando vence, pronto para a tela: "hoje", "em 3 dias", "há 2 dias", "novo, nº 12" */
  vencimento: string;
  /** o começo do dia (ou a hora, no aprendizado) em que vence; nulo nos novos */
  vence_ms: number | null;
  /** dias; 0 enquanto o cartão é novo ou está aprendendo */
  intervalo: number;
  /** % do SM-2 (250 = 250%); nula nos novos */
  facilidade: number | null;
  /** 0 a 100, só com o FSRS ligado e o cartão já estudado */
  dificuldade: number | null;
  lapsos: number; revisoes: number;
  criado_ms: number; modificado_ms: number;
  etiquetas: string[];
}

export type AcaoLote = "enterrar" | "suspender" | "reativar" | "bandeira" | "vencimento" | "zerar";
export interface Lote {
  (ids: number[], acao: "enterrar" | "suspender" | "reativar"): Promise<{ ok: boolean; cartoes: number }>;
  /** 0 tira a bandeira; 1 vermelha, 2 laranja, 3 verde, 4 azul, 5 rosa, 6 turquesa, 7 roxa */
  (ids: number[], acao: "bandeira", dados: { bandeira: number }): Promise<{ ok: boolean; cartoes: number }>;
  /** a sintaxe do Anki: "3" (daqui a 3 dias), "1-7" (sorteado no intervalo), "5!" (muda também o intervalo) */
  (ids: number[], acao: "vencimento", dados: { dias: string }): Promise<{ ok: boolean; cartoes: number }>;
  /** volta a ser novo; `posicao`: no lugar de origem na fila; `contagens`: zera revisões e lapsos */
  (ids: number[], acao: "zerar", dados?: { posicao?: boolean; contagens?: boolean }): Promise<{ ok: boolean; cartoes: number }>;
}

export interface CartaoInfo {
  id: number; note_id: number;
  baralho: string; baralho_origem: string | null; tipo: string; modelo: string; predefinicao: string;
  criado_ms: number; primeira_ms: number | null; ultima_ms: number | null;
  /** nulo nos novos, suspensos e adiados */
  vence_ms: number | null;
  /** a posição na fila dos novos */
  posicao: number | null;
  intervalo_dias: number; facilidade: number | null;
  revisoes: number; lapsos: number;
  media_s: number; total_s: number;
  /** só com o FSRS: estabilidade em dias, dificuldade de 0 a 100, chance de lembrar hoje de 0 a 100 */
  fsrs: { estabilidade: number; dificuldade: number; lembranca: number | null } | null;
  /** do mais novo ao mais antigo; `nota` 0 = mudança à mão (sem botão) */
  historico: { quando_ms: number; tipo: "aprender" | "revisar" | "reaprender" | "filtrado" | "manual" | "reagendado"; nota: number; intervalo_s: number; facilidade: number | null; tempo_s: number }[];
}

export interface LimitesHoje {
  ok: boolean;
  /** o limite que vale hoje */
  novos: number; revisoes: number;
  /** o limite de hoje foi posto à mão? */
  novos_so_hoje: boolean; revisoes_so_hoje: boolean;
  /** quantos ainda ficam de fora hoje, neste baralho e nos subbaralhos */
  novos_segurados: number; revisoes_seguradas: number;
}

export interface NotaNova { campos: string[]; etiquetas?: string[] }

export interface RelatorioMidia {
  /** usados em cartões e ausentes da pasta */
  faltando: string[];
  /** as notas que usam os que faltam */
  notas_faltando: number[];
  sem_uso: string[];
  tem_lixeira: boolean;
}

/** Uma linha da lista de tipos: `campos` e `modelos` só em número. */
export interface TipoResumo { id: number; nome: string; cloze: boolean; oclusao: boolean; notas: number; cartoes: number; campos: number; modelos: number }
export interface TipoCompleto {
  id: number; nome: string; cloze: boolean; oclusao: boolean; css: string;
  /** quantas notas e cartões usam este tipo, e até 20 notas dele */
  notas: number; cartoes: number; exemplos: number[];
  /** o campo pelo qual o navegador ordena (e que não pode sair) */
  campo_ordem: number;
  campos: { ord: number; nome: string }[];
  modelos: { ord: number; nome: string; frente: string; verso: string }[];
}
/** `ord`: a posição de hoje (de `tipoLer`); sem ele, é novo. A ordem da lista é a ordem final, e
 *  quem não vier na lista sai, com o conteúdo dele. */
export interface MudancaTipo {
  nome?: string; css?: string; campo_ordem?: number;
  campos?: { ord?: number; nome: string }[];
  modelos?: { ord?: number; nome: string; frente: string; verso: string }[];
}
export interface TrocaTipo {
  de: { id: number; nome: string; campos: string[]; modelos: string[] };
  para: { id: number; nome: string; campos: string[]; modelos: string[] };
  campos: number[]; modelos: number[];
}

/** Exporta e devolve os bytes, prontos para `entregarArquivo` (noutro toque: o iPhone só abre a
 *  folha de compartilhar dentro de um toque). O temporário do núcleo sai na hora. */
export async function exportarArquivo(o: OpcoesExportar): Promise<{ nome: string; dados: Uint8Array; cartoes: number }> {
  const r = await nucleo.exportar(o);
  if (emPwa) return { nome: r.nome, dados: tirarTemporarioWasm(r.caminho), cartoes: r.cartoes };
  const dados = new Uint8Array(r.bytes);
  try {
    for (let inicio = 0; inicio < r.bytes;) {
      const p = await pedirNovo<{ dados: string }>({ m: "exportado_ler", nome: r.nome, inicio });
      const pedaco = Uint8Array.from(atob(p.dados), (c) => c.charCodeAt(0));
      if (!pedaco.length) throw new ErroNucleo("o arquivo exportado veio incompleto");
      dados.set(pedaco, inicio);
      inicio += pedaco.length;
    }
  } finally {
    await pedirNovo({ m: "exportado_apagar", nome: r.nome }).catch(() => {});
  }
  return { nome: r.nome, dados, cartoes: r.cartoes };
}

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
  /** as colunas (1 = a primeira) que não vão para lugar nenhum com este mapa: a tela mostra */
  colunas_sobrando?: number[];
  /** a primeira linha parece ser o cabeçalho ("Termo", "Definição"...) */
  cabecalho_provavel?: boolean;
}

/** Uma coluna nova feita de outras. `campo`: o nome dela; `colunas`: quais (1 = a primeira), na
 *  ordem; `rotular`: cada parte com o nome da coluna de origem na frente ("Onde fica: ..."). */
export interface JuntarColunas { campo: string; colunas: number[]; rotular?: boolean }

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
  /** Reescreve a planilha enviada: sem a primeira linha e com colunas juntas num campo só (a coluna
   *  nova fica no lugar da primeira que entrou nela). Devolve os metadados do arquivo preparado e o
   *  `nome` dele: é esse nome que vai em `csvMetadados`, `csv` e `descartar`. A planilha enviada
   *  fica intacta: preparar de novo parte sempre dela (passe sempre o nome de `enviar`). */
  csvPreparar: (nome: string, o: { pular_primeira?: boolean; juntar?: JuntarColunas[]; delimitador?: Delimitador; tipo_id?: number }) =>
    pedirNovo<MetadadosCsv & { nome: string; linhas: number }>({ m: "csv_preparar", nome, ...o }),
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
  /** uma matéria pronta (lib/prontos), num passo só do desfazer; `novos` por dia vale só para a que nasce agora */
  baralhoPronto: (id: string, nome: string, cartoes: object[], midia: object, novos: number) =>
    pedirNovo<{ deck_id: number; criadas: number; cartoes: number; ja_tinha: number }>({ m: "baralho_pronto", id, nome, cartoes, midia, novos }),
  /** as prontas que já estão na coleção: quantas notas e um baralho em que há cartões delas */
  prontosTem: () => pedirNovo<{ tem: Record<string, { notas: number; deck_id: number }> }>({ m: "prontos_tem" }),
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
  buscarPagina: async (busca: string, inicio: number, limite: number, ordem: Ordem = {}) => {
    const r = await pedir<Busca & { inicio?: number }>({ m: "buscar", busca, limite, inicio, ...ordem });
    r.itens = r.itens.map((i) => ({ ...i, pergunta: formulasNaLinha(limpar(i.pergunta)), resposta: formulasNaLinha(limpar(i.resposta)),
                                     baralho: limpar(i.baralho), vence: limpar(i.vence),
                                     intervalo: i.intervalo && limpar(i.intervalo), recuperabilidade: i.recuperabilidade && limpar(i.recuperabilidade) }));
    return r;
  },
  /** os ids de todos os resultados, sem as linhas ("Selecionar todos") */
  buscarIds: (busca: string, ordem: Ordem = {}) => nucleo.buscarIds(busca, ordem),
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
  const m = nome.match(/-(manual|antes-da-completa|antes-de-restaurar|antes-de-importar|antes-de-verificar)\.colpkg$/)?.[1];
  return { manual: "Criado por você", "antes-da-completa": "Antes da sincronização completa",
           "antes-de-restaurar": "Antes de restaurar", "antes-de-importar": "Antes de importar",
           "antes-de-verificar": "Antes de verificar a coleção" }[m ?? ""] ?? "Backup";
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
