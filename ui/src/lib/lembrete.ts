// Ritfer: o lembrete da noite por push, para o app instalado no iPhone (e no Android ou no
// computador, onde o navegador tiver push).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// O PWA não agenda notificação sozinho: quem avisa é um Worker do Cloudflare
// (casca/cloudflare/lembrete), e só para quem liga o lembrete em Ajustes. Ele guarda o endereço
// de push deste aparelho (dado pela Apple ou pelo Google), a hora escolhida, o fuso, a hora da
// virada do dia e a data do último dia com estudo; nada de cartões. Na hora, se o dia ainda não
// teve estudo, manda um push sem conteúdo, e o service worker mostra o texto guardado aqui. Um
// aviso por dia; depois de 7 dias seguidos sem estudo, ele para.
// O número do lembrete vai também na coleção ("ritfer:lembrete"): estudar em outro aparelho avisa
// o servidor, e o iPhone não toca à toa.
// Sem VITE_RITFER_LEMBRETE no build, nada disto aparece.

import { nucleo } from "./nucleo";
import { ehApp, type Habito } from "./habito";
import type { Dias } from "./dias";
import type { Sequencia } from "./sequencia";

const SERVIDOR = (import.meta.env.VITE_RITFER_LEMBRETE ?? "").replace(/\/$/, "");
const LOCAL = "ritfer:lembrete-push";
const COLECAO = "ritfer:lembrete";
/** o cache que o service worker lê (sw.js não o apaga na troca de versão) */
const CACHE = "ritfer-lembrete-v1";

export interface LembretePush { ligado: boolean; hora: string; id?: string }

export function lerLembretePush(): LembretePush {
  // a mesma hora inicial do lembrete do Windows e do calendário (habito.ts)
  try { return { ligado: false, hora: "20:00", ...JSON.parse(localStorage.getItem(LOCAL) ?? "{}") }; }
  catch { return { ligado: false, hora: "20:00" }; }
}
function gravarLocal(l: LembretePush): void {
  try { localStorage.setItem(LOCAL, JSON.stringify(l)); } catch { /* vale só agora */ }
}

const instalado = () => typeof matchMedia !== "undefined" && (matchMedia("(display-mode: standalone)").matches
  || (navigator as Navigator & { standalone?: boolean }).standalone === true);

/** O aparelho recebe o lembrete por push? (servidor no build, app instalado, Push API; no app
 *  Windows o lembrete é o do próprio app, em habito.ts) */
export function pushDisponivel(): boolean {
  return !!SERVIDOR && !ehApp() && typeof window !== "undefined" && "serviceWorker" in navigator
    && "PushManager" in window && "Notification" in window && instalado();
}
/** Há servidor, mas o app não está instalado: no iPhone, o push só chega ao app da tela de início. */
export function pushPrecisaInstalar(): boolean {
  return !!SERVIDOR && !ehApp() && typeof window !== "undefined" && "serviceWorker" in navigator && !instalado();
}

function bytesDe(b64u: string): Uint8Array {
  const b = atob(b64u.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64u.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

function enviar(caminho: string, corpo: object): Promise<Response> {
  return fetch(`${SERVIDOR}${caminho}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), keepalive: true,
  });
}

/** O texto que aparece no aviso (o push chega vazio; o service worker lê daqui). */
export async function guardarTextoLembrete(corpo: string): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const c = await caches.open(CACHE);
    await c.put("/__lembrete/texto", new Response(JSON.stringify({ titulo: "Ritfer", corpo }), { headers: { "Content-Type": "application/json" } }));
  } catch { /* o aviso usa o texto padrão do service worker */ }
}

async function textoAtual(): Promise<void> {
  const { lerSequencia, textoLembrete } = await import("./dias");
  const { seq, habito } = await lerSequencia();
  await guardarTextoLembrete(textoLembrete(seq, habito));
}

/** Liga o lembrete, ou muda a hora. Precisa do toque da pessoa: o iPhone só pede a permissão assim. */
export async function ligarLembretePush(hora: string): Promise<{ ok: boolean; motivo?: string }> {
  if (!pushDisponivel()) return { ok: false, motivo: "Este aparelho não recebe o lembrete por push." };
  let permissao = Notification.permission;
  try { if (permissao === "default") permissao = await Notification.requestPermission(); } catch { permissao = "denied"; }
  if (permissao !== "granted") {
    return { ok: false, motivo: "Sem a permissão de notificação, o lembrete não chega. Dá para liberar nos ajustes do aparelho, em Notificações, Ritfer." };
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const resp = await fetch(`${SERVIDOR}/chave`);
    if (!resp.ok) throw new Error(`o servidor respondeu ${resp.status}`);
    const { chave } = (await resp.json()) as { chave: string };
    const sub = (await reg.pushManager.getSubscription())
      ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDe(chave) as BufferSource }));
    const r = await nucleo.resumo();
    const atual = lerLembretePush();
    const res = await enviar("/assinar", {
      id: atual.id, endpoint: sub.endpoint, hora,
      fuso: Intl.DateTimeFormat().resolvedOptions().timeZone,
      virada: new Date(r.proximo_dia_ms).getHours(),
    });
    if (!res.ok) throw new Error((await res.text()) || `o servidor respondeu ${res.status}`);
    const { id } = (await res.json()) as { id: string };
    gravarLocal({ ligado: true, hora, id });
    await nucleo.gravarConfig(COLECAO, { id }).catch(() => {});
    await textoAtual().catch(() => {});
    void avisarSeJaContou();
    return { ok: true };
  } catch (e) {
    return { ok: false, motivo: `O lembrete não ligou: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export async function desligarLembretePush(): Promise<void> {
  const atual = lerLembretePush();
  try { await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); } catch { /* já saiu */ }
  if (atual.id) await enviar("/cancelar", { id: atual.id }).catch(() => {});
  gravarLocal({ ligado: false, hora: atual.hora });
  await nucleo.gravarConfig(COLECAO, { id: "" }).catch(() => {});
}

/** Pede ao servidor um aviso agora (para ver como chega). */
export async function testarLembretePush(): Promise<{ ok: boolean; motivo?: string }> {
  const l = lerLembretePush();
  if (!l.ligado || !l.id) return { ok: false, motivo: "O lembrete não está ligado." };
  await textoAtual().catch(() => {});
  try {
    const r = await enviar("/testar", { id: l.id });
    return r.ok ? { ok: true } : { ok: false, motivo: (await r.text()) || `o servidor respondeu ${r.status}` };
  } catch (e) {
    return { ok: false, motivo: `Sem resposta do servidor: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** Diz ao servidor que o dia (AAAA-MM-DD do dia do Anki) já teve estudo: o lembrete de hoje não
 *  toca. Vale de qualquer aparelho com a mesma coleção; uma vez por dia. */
export async function avisarEstudo(data: string): Promise<void> {
  if (!SERVIDOR) return;
  try { if (localStorage.getItem("ritfer:lembrete-avisado") === data) return; } catch { /* segue */ }
  let id = lerLembretePush().id;
  if (!id) {
    try { id = ((await nucleo.lerConfig(COLECAO)) as { id?: string } | null)?.id || undefined; } catch { /* sem coleção */ }
  }
  if (!id) return;
  try {
    const r = await enviar("/estudei", { id, dia: data });
    if (r.ok) localStorage.setItem("ritfer:lembrete-avisado", data);
  } catch { /* sem internet: avisa na próxima vez */ }
}

/** Com os dias já lidos (o Hoje, o fim da sessão): atualiza o texto do aviso e, se hoje já teve
 *  estudo, avisa o servidor. */
export async function atualizarLembrete(d: { dias: Dias; seq: Sequencia; habito: Habito }): Promise<void> {
  if (!SERVIDOR) return;
  try {
    const { textoLembrete, dataDe } = await import("./dias");
    if (lerLembretePush().ligado) await guardarTextoLembrete(textoLembrete(d.seq, d.habito));
    if (d.seq.hojeFeito) await avisarEstudo(dataDe(d.dias.hoje, d.dias));
  } catch { /* fica para a próxima abertura */ }
}

/** O mesmo, lendo os dias agora. */
export async function avisarSeJaContou(): Promise<void> {
  if (!SERVIDOR) return;
  try {
    const { lerSequencia } = await import("./dias");
    await atualizarLembrete(await lerSequencia());
  } catch { /* fica para a próxima abertura */ }
}
