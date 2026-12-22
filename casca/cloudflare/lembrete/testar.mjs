// Ritfer: testes do Worker do lembrete, sem rede e sem conta do Cloudflare.
//   node casca/cloudflare/lembrete/testar.mjs
// O KV e o serviço de push são de mentira; a assinatura VAPID é conferida com a chave pública.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import worker, { alvoEmMinutos, diaDoAnki, rodada } from "./worker.js";

let falhas = 0, total = 0;
function igual(obtido, esperado, nome) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) {
    falhas++;
    console.error(`FALHOU: ${nome}\n  esperado: ${JSON.stringify(esperado)}\n  obtido:   ${JSON.stringify(obtido)}`);
  }
}

// KV de mentira, com list paginado como o do Cloudflare
function kvFalso() {
  const m = new Map();
  return {
    m,
    async get(k, tipo) { const v = m.get(k); return v === undefined ? null : tipo === "json" ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, v); },
    async delete(k) { m.delete(k); },
    async list({ prefix = "", cursor } = {}) {
      const todas = [...m.keys()].filter((k) => k.startsWith(prefix)).sort();
      const ini = cursor ? Number(cursor) : 0;
      const pagina = todas.slice(ini, ini + 2);
      const fim = ini + 2 >= todas.length;
      return { keys: pagina.map((name) => ({ name })), list_complete: fim, cursor: fim ? undefined : String(ini + 2) };
    },
  };
}

// chaves VAPID de teste
const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const publicaBruta = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
const b64u = (b) => Buffer.from(b).toString("base64url");
const env = {
  LEMBRETES: kvFalso(),
  VAPID_PUBLICA: b64u(publicaBruta),
  VAPID_PRIVADA: JSON.stringify(await crypto.subtle.exportKey("jwk", par.privateKey)),
  ORIGENS: "https://app.exemplo",
  CONTATO: "https://app.exemplo",
  TESTE: "1",
};

// o serviço de push de mentira: guarda cada pedido; o endereço "sumiu" responde 410
const pushes = [];
globalThis.fetch = async (url, init) => {
  pushes.push({ url, init });
  return new Response(null, { status: String(url).includes("sumiu") ? 410 : 201 });
};

const pedir = (caminho, corpo, origem = "https://app.exemplo") => worker.fetch(new Request(`https://lembrete.exemplo${caminho}`, {
  method: corpo ? "POST" : "GET",
  headers: { Origin: origem, "Content-Type": "application/json" },
  body: corpo ? JSON.stringify(corpo) : undefined,
}), env);

// datas: 22/12/2026 em São Paulo (UTC-3, sem horário de verão)
const em = (iso) => Date.parse(iso);

igual(alvoEmMinutos("21:00", 4), 17 * 60, "21h é 17 horas depois da virada das 4h");
igual(alvoEmMinutos("01:00", 4), 21 * 60, "1h da manhã ainda é do dia anterior");
igual(diaDoAnki(em("2026-12-22T00:30:00Z"), "America/Sao_Paulo", 4), { data: "2026-12-21", minutos: 17 * 60 + 30 }, "21h30 de 21/12 em São Paulo");
igual(diaDoAnki(em("2026-12-22T05:30:00Z"), "America/Sao_Paulo", 4), { data: "2026-12-21", minutos: 22 * 60 + 30 }, "2h30 ainda é o dia 21 no Anki");

igual((await pedir("/chave", null, "https://outro.exemplo")).status, 403, "outra origem é recusada");
igual(await (await pedir("/chave")).json(), { chave: env.VAPID_PUBLICA }, "a chave pública sai para o app");
igual((await pedir("/assinar", { endpoint: "https://malicioso.exemplo/x", hora: "21:00", fuso: "America/Sao_Paulo", virada: 4 })).status, 400, "endereço de push desconhecido é recusado");
igual((await pedir("/assinar", { endpoint: "http://127.0.0.1/push/1", hora: "25:00", fuso: "America/Sao_Paulo", virada: 4 })).status, 400, "hora inválida é recusada");

const r1 = await pedir("/assinar", { endpoint: "http://127.0.0.1/push/1", hora: "21:00", fuso: "America/Sao_Paulo", virada: 4 });
const { id } = await r1.json();
igual([r1.status, typeof id, id.length >= 20], [200, "string", true], "assinar devolve um número");
// o "ligado depois da hora" depende do relógio de agora; para o teste, zera o aviso
const k = `a:${id}`;
await env.LEMBRETES.put(k, JSON.stringify({ ...JSON.parse(env.LEMBRETES.m.get(k)), aviso: null }));

igual(await rodada(env, em("2026-12-22T23:00:00Z")), [], "antes da hora (20h), nada");
igual((await rodada(env, em("2026-12-23T00:05:00Z"))).length, 1, "às 21h05, sem estudo no dia, um aviso");
const p = pushes.at(-1);
igual([p.url, p.init.headers.TTL, p.init.body ?? null], ["http://127.0.0.1/push/1", "14400", null], "o push vai vazio, com validade");
// a assinatura VAPID confere com a chave pública e o aud é a origem do serviço de push
const [, cab] = /vapid t=([^,]+), k=(.+)/.exec(p.init.headers.Authorization);
const [h64, c64, a64] = cab.split(".");
const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, par.publicKey, Buffer.from(a64, "base64url"), new TextEncoder().encode(`${h64}.${c64}`));
const claims = JSON.parse(Buffer.from(c64, "base64url").toString());
igual([ok, claims.aud, claims.sub, claims.exp > Date.now() / 1000], [true, "http://127.0.0.1", "https://app.exemplo", true], "JWT VAPID válido");
igual(await rodada(env, em("2026-12-23T00:20:00Z")), [], "um aviso por dia");

// no dia seguinte (23/12), estudou antes da hora: não avisa
igual((await pedir("/estudei", { id, dia: "2026-12-23" })).status, 200, "avisar que estudou");
igual(await rodada(env, em("2026-12-24T00:05:00Z")), [], "dia com estudo não tem aviso");
igual(JSON.parse(env.LEMBRETES.m.get(k)).seguidos, 0, "estudar zera a conta de avisos seguidos");

// nove dias sem estudo (24/12 a 01/01, às 21h05): sete avisos, e depois nenhum
let n = 0;
for (let i = 0; i < 9; i++) n += (await rodada(env, em("2026-12-25T00:05:00Z") + i * 86_400_000)).length;
igual(n, 7, "depois de 7 dias seguidos sem estudo, o lembrete para");

// endereço que o serviço de push dá como sumido sai do registro
const r2 = await (await pedir("/assinar", { endpoint: "http://127.0.0.1/push/sumiu", hora: "21:00", fuso: "America/Sao_Paulo", virada: 4 })).json();
await env.LEMBRETES.put(`a:${r2.id}`, JSON.stringify({ ...JSON.parse(env.LEMBRETES.m.get(`a:${r2.id}`)), aviso: null }));
await rodada(env, em("2027-01-10T00:05:00Z"));
igual(env.LEMBRETES.m.has(`a:${r2.id}`), false, "o endereço que sumiu é apagado");

igual((await pedir("/cancelar", { id })).status, 200, "cancelar");
igual(env.LEMBRETES.m.has(k), false, "cancelar apaga o registro");
igual((await pedir("/estudei", { id, dia: "2026-12-22" })).status, 404, "depois de cancelar, o número não vale");

console.log(falhas ? `${falhas} de ${total} testes falharam` : `${total} de ${total} testes passaram`);
process.exit(falhas ? 1 : 0);
