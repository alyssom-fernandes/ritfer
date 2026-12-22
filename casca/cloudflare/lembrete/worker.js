// Ritfer: o lembrete da noite por push (Cloudflare Worker, plano grátis).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Só existe para quem liga o lembrete em Ajustes (ui/src/lib/lembrete.ts). Guarda, por aparelho:
// o endereço de push (da Apple, do Google, da Mozilla ou da Microsoft), a hora escolhida, o fuso,
// a hora em que o dia vira no Anki e as datas do último estudo e do último aviso. Nada de
// cartões, textos, nome ou conta. O registro some sozinho depois de 60 dias sem notícia.
// A cada 15 minutos (cron), avisa quem passou da hora e ainda não estudou no dia: um aviso por
// dia, e para depois de 7 dias seguidos sem estudo (o próprio Duolingo para no sétimo). O push vai
// sem conteúdo, só com a assinatura VAPID; o texto quem põe é o service worker do app.
//
// Rotas, só da origem do app: GET /chave; POST /assinar, /estudei, /cancelar e /testar.
// Segredo: VAPID_PRIVADA (a chave privada, em JWK). Variáveis: VAPID_PUBLICA (a pública, em
// base64url), ORIGENS e CONTATO (o "sub" do VAPID: um endereço https, sem e-mail de ninguém).

const TTL_REGISTRO = 60 * 86_400; // segundos
const MAX_SEGUIDOS = 7;
const SERVICOS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.notify\.windows\.com)$/i;

const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uTexto = (t) => b64u(new TextEncoder().encode(t));

function endpointValido(u, env) {
  try {
    const x = new URL(u);
    if (env.TESTE === "1" && x.hostname === "127.0.0.1") return true;
    return x.protocol === "https:" && SERVICOS.test(x.hostname);
  } catch {
    return false;
  }
}

function fusoValido(f) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: f });
    return typeof f === "string" && f.length < 64;
  } catch {
    return false;
  }
}

/** O dia do Anki num instante: a data em que ele começou (no fuso da pessoa) e quantos minutos
 *  já se passaram desde a virada. */
export function diaDoAnki(ms, fuso, virada) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(ms - virada * 3_600_000)).map((x) => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, minutos: Number(p.hour) * 60 + Number(p.minute) };
}

/** A hora do aviso em minutos desde a virada (um aviso à 1h, com a virada às 4h, é do dia anterior). */
export function alvoEmMinutos(hora, virada) {
  const [h, m] = hora.split(":").map(Number);
  return (((h * 60 + m - virada * 60) % 1440) + 1440) % 1440;
}

async function jwtVapid(aud, env) {
  const cabeca = b64uTexto(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const corpo = b64uTexto(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.CONTATO || "https://ritfer.retransmissor.workers.dev" }));
  const chave = await crypto.subtle.importKey("jwk", JSON.parse(env.VAPID_PRIVADA), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const ass = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, chave, new TextEncoder().encode(`${cabeca}.${corpo}`));
  return `${cabeca}.${corpo}.${b64u(new Uint8Array(ass))}`;
}

/** Manda um push vazio ao aparelho. */
export async function empurrar(endpoint, env) {
  const jwt = await jwtVapid(new URL(endpoint).origin, env);
  return fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLICA}`, TTL: "14400", Urgency: "high", Topic: "lembrete" },
  });
}

/** Uma passada do cron: avisa quem passou da hora, sem estudo no dia e sem aviso no dia. */
export async function rodada(env, agora = Date.now()) {
  const enviados = [];
  let cursor;
  do {
    const lista = await env.LEMBRETES.list({ prefix: "a:", cursor });
    for (const k of lista.keys) {
      const reg = await env.LEMBRETES.get(k.name, "json");
      if (!reg) continue;
      const { data, minutos } = diaDoAnki(agora, reg.fuso, reg.virada);
      if (minutos < alvoEmMinutos(reg.hora, reg.virada)) continue;
      if (reg.estudo === data || reg.aviso === data || (reg.seguidos ?? 0) >= MAX_SEGUIDOS) continue;
      let r;
      try { r = await empurrar(reg.endpoint, env); } catch { continue; }
      if (r.status === 404 || r.status === 410) { await env.LEMBRETES.delete(k.name); continue; }
      if (!r.ok) continue;
      enviados.push(k.name);
      await env.LEMBRETES.put(k.name, JSON.stringify({ ...reg, aviso: data, seguidos: (reg.seguidos ?? 0) + 1 }), { expirationTtl: TTL_REGISTRO });
    }
    cursor = lista.list_complete ? undefined : lista.cursor;
  } while (cursor);
  return enviados;
}

function cabecalhosCors(req, env) {
  const origem = req.headers.get("Origin") ?? "";
  const aceitas = (env.ORIGENS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!aceitas.includes(origem)) return null;
  return {
    "Access-Control-Allow-Origin": origem,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

const novoId = () => b64u(crypto.getRandomValues(new Uint8Array(18)));
const idValido = (id) => typeof id === "string" && /^[\w-]{20,40}$/.test(id);

export default {
  async fetch(req, env) {
    const cors = cabecalhosCors(req, env);
    if (!cors) return new Response("origem não permitida", { status: 403 });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const responder = (corpo, status = 200) => new Response(typeof corpo === "string" ? corpo : JSON.stringify(corpo), {
      status, headers: { ...cors, "Content-Type": typeof corpo === "string" ? "text/plain; charset=utf-8" : "application/json" },
    });
    const url = new URL(req.url);
    if (req.method === "GET" && url.pathname === "/chave") return responder({ chave: env.VAPID_PUBLICA });
    if (req.method !== "POST") return responder("rota desconhecida", 404);
    let p;
    try { p = await req.json(); } catch { return responder("pedido inválido", 400); }

    if (url.pathname === "/assinar") {
      const virada = Number(p.virada);
      if (!endpointValido(p.endpoint, env) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.hora ?? "") || !fusoValido(p.fuso)
          || !Number.isInteger(virada) || virada < 0 || virada > 23) return responder("dados do lembrete inválidos", 400);
      const id = idValido(p.id) && (await env.LEMBRETES.get(`a:${p.id}`)) ? p.id : novoId();
      const antes = (await env.LEMBRETES.get(`a:${id}`, "json")) ?? {};
      const { data, minutos } = diaDoAnki(Date.now(), p.fuso, virada);
      // ligado depois da hora: o primeiro aviso fica para amanhã, não para daqui a pouco
      const aviso = minutos >= alvoEmMinutos(p.hora, virada) ? data : (antes.aviso ?? null);
      const reg = { endpoint: p.endpoint, hora: p.hora, fuso: p.fuso, virada, estudo: antes.estudo ?? null, aviso, seguidos: 0 };
      await env.LEMBRETES.put(`a:${id}`, JSON.stringify(reg), { expirationTtl: TTL_REGISTRO });
      return responder({ id });
    }
    if (!idValido(p.id)) return responder("pedido inválido", 400);
    const chave = `a:${p.id}`;
    const reg = await env.LEMBRETES.get(chave, "json");
    if (url.pathname === "/cancelar") {
      await env.LEMBRETES.delete(chave);
      return responder({ ok: true });
    }
    if (!reg) return responder("lembrete não encontrado", 404);
    if (url.pathname === "/estudei") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.dia ?? "")) return responder("dia inválido", 400);
      const estudo = reg.estudo && reg.estudo > p.dia ? reg.estudo : p.dia;
      await env.LEMBRETES.put(chave, JSON.stringify({ ...reg, estudo, seguidos: 0 }), { expirationTtl: TTL_REGISTRO });
      return responder({ ok: true });
    }
    if (url.pathname === "/testar") {
      if (reg.teste && Date.now() - reg.teste < 60_000) return responder("Espere um minuto para testar de novo.", 429);
      await env.LEMBRETES.put(chave, JSON.stringify({ ...reg, teste: Date.now() }), { expirationTtl: TTL_REGISTRO });
      const r = await empurrar(reg.endpoint, env);
      if (r.status === 404 || r.status === 410) { await env.LEMBRETES.delete(chave); return responder("Este aparelho não aceita mais o lembrete. Desligue e ligue de novo.", 410); }
      return r.ok ? responder({ ok: true }) : responder(`O serviço de push respondeu ${r.status}.`, 502);
    }
    return responder("rota desconhecida", 404);
  },

  async scheduled(_evento, env, ctx) {
    ctx.waitUntil(rodada(env));
  },
};

