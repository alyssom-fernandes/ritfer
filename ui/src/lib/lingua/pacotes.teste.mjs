// Ritfer: teste do pacote de língua no aparelho: baixar, conferir, continuar, trocar de versão, cortar a
// fala e remover. Usa um cache e uma rede de mentira e um pacote pequeno montado aqui mesmo.
// Rodar com Node 24, na pasta ui: node src/lib/lingua/pacotes.teste.mjs
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import "../../../tools/ts-no-node.mjs";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";

// ---- um servidor e um cache na memória
const servidor = new Map(), guardado = new Map();
let caiu = false, pedidos = [], estraga = null, cota = 1e9;
globalThis.fetch = async (url, op = {}) => {
  pedidos.push(url);
  if (op.signal?.aborted) throw Object.assign(new Error("parou"), { name: "AbortError" });
  if (caiu) throw new TypeError("Failed to fetch");
  const b = servidor.get(url);
  if (!b) return new Response("<!doctype html>", { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  return new Response(estraga === url ? Buffer.concat([b.subarray(0, b.length - 1), Buffer.from("x")]) : b, { status: 200, headers: { "Content-Type": "application/octet-stream" } });
};
globalThis.caches = { open: async () => ({
  match: async (u) => (guardado.has(String(u)) ? new Response(guardado.get(String(u)).b, { headers: guardado.get(String(u)).h }) : undefined),
  put: async (u, r) => { const b = Buffer.from(await r.arrayBuffer()); if ([...guardado.values()].reduce((s, x) => s + x.b.length, 0) + b.length > cota) throw Object.assign(new Error("cheio"), { name: "QuotaExceededError" }); guardado.set(String(u), { b, h: Object.fromEntries(r.headers) }); },
  delete: async (u) => guardado.delete(String(u)),
  keys: async () => [...guardado.keys()].map((u) => ({ url: "http://app" + u })),
}) };
Object.defineProperty(globalThis, "navigator", { value: {}, configurable: true });

const sha = (b) => createHash("sha256").update(b).digest("hex").slice(0, 12);
function publicar(versao, texto, sons) {
  for (const k of [...servidor.keys()]) if (k.startsWith("/pacotes/es/")) servidor.delete(k);
  const poe = (nome, bruto, gz = true) => { const b = gz ? gzipSync(bruto) : bruto, n = `${nome}-${sha(b)}.bin`; servidor.set("/pacotes/es/" + n, b); return [n, b.length, bruto.length, sha(b)]; };
  const lotes = sons.map((s) => poe("audio", Buffer.from(s), false));
  const base = [poe("textos", Buffer.from(JSON.stringify(texto))), poe("falas", Buffer.from(JSON.stringify({ lotes: lotes.map((x) => x[0]), f: { k1: [0, 0, 4, 900], k2: [0, 4, 4, 1100], k3: [1, 0, 4, 700] } })))];
  const m = { formato: 1, lingua: "es", versao, arquivos: { textos: base[0][0], falas: base[1][0] }, partes: { base, frases: [], audio: lotes } };
  servidor.set("/pacotes/es/manifesto.json", Buffer.from(JSON.stringify(m)));
  servidor.set("/pacotes/linguas.json", Buffer.from(JSON.stringify([{ lingua: "es", versao }])));
}
const { baixar, instalado, situacao, abrir, remover, temVersaoNova, disponiveis, ErroPacote } = await import("./pacotes.ts");
const { mp3DaFala, duracaoDaFala } = await import("./som.ts");
let n = 0, ruins = 0;
const certo = (nome, ok, extra = "") => { n++; if (!ok) { ruins++; console.log("ERRO", nome, extra); } };
const falha = async (p) => { try { await p; return null; } catch (e) { return e instanceof ErroPacote ? e.motivo : "outro: " + e; } };
const texto = async (b) => (b ? Buffer.from(await b.arrayBuffer()).toString() : null);

publicar("v1", [{ id: "a", titulo: "Dos cafés" }], ["AAAABBBB", "CCCC"]);
certo("nada instalado", (await instalado("es")) === null);
certo("abrir sem baixar diz que não há", (await falha(abrir("es", "textos"))) === "fora");

// parou no meio: continua do que falta, e a língua não fica "instalada" pela metade
estraga = "/pacotes/es/" + JSON.parse(servidor.get("/pacotes/es/manifesto.json")).partes.base[1][0];
certo("arquivo com defeito não entra", (await falha(baixar("es", ["base"]))) === "defeito");
certo("defeito: nada instalado", (await instalado("es")) === null && !guardado.has(estraga));
estraga = null; pedidos = [];
const passos = [];
await baixar("es", ["base"], (f, t) => passos.push([f, t]));
certo("continuou do que faltava", pedidos.filter((u) => u.endsWith(".bin")).length === 1, pedidos.join());
certo("o progresso chega ao total", passos.at(-1)[0] === passos.at(-1)[1] && passos[0][0] > 0, JSON.stringify(passos));
certo("abre os dados", (await abrir("es", "textos"))[0].titulo === "Dos cafés");
const s1 = await situacao("es");
certo("a base está inteira e o áudio não", s1.partes.base.tem === s1.partes.base.total && s1.partes.audio.tem === 0 && s1.partes.audio.total === 12);

// som: o trecho certo do lote, buscado na hora e guardado para depois
certo("a fala é o trecho dela", (await texto(await mp3DaFala("es", "k2"))) === "BBBB");
await disponiveis();
await new Promise((r) => setTimeout(r, 10));
caiu = true;
certo("sem internet, o lote já ouvido toca", (await texto(await mp3DaFala("es", "k1"))) === "AAAA");
certo("sem internet, o que falta avisa com nulo", (await mp3DaFala("es", "k3")) === null);
certo("fala sem gravação", (await mp3DaFala("es", "zz")) === null && (await duracaoDaFala("es", "zz")) === 0);
certo("duração do índice", (await duracaoDaFala("es", "k2")) === 1100);
certo("sem internet, a lista de línguas é a última vista", (await disponiveis()).length === 1);
certo("baixar sem internet", (await falha(baixar("es", ["audio"]))) === "rede");
certo("sem internet, não inventa versão nova", (await temVersaoNova("es")) === false);
caiu = false;

await baixar("es", ["audio"]);
certo("áudio inteiro", (await situacao("es")).partes.audio.tem === 12);

// versão nova: baixa só o que mudou, troca no fim e limpa a sobra
publicar("v2", [{ id: "a", titulo: "Tres cafés" }], ["AAAABBBB", "DDDD"]);
certo("vê a versão nova", await temVersaoNova("es"));
certo("antes de baixar, vale a velha", (await abrir("es", "textos"))[0].titulo === "Dos cafés");
caiu = true; await falha(baixar("es", ["base"])); caiu = false;
certo("queda na atualização não perde a velha", (await abrir("es", "textos"))[0].titulo === "Dos cafés" && (await texto(await mp3DaFala("es", "k3"))) === "CCCC");
pedidos = [];
await baixar("es", ["base"]);
certo("só o que mudou", pedidos.filter((u) => u.endsWith(".bin")).length === 3, pedidos.join());
certo("textos novos", (await abrir("es", "textos"))[0].titulo === "Tres cafés");
certo("o áudio que era inteiro continua inteiro", (await situacao("es")).partes.audio.tem === 12 && (await texto(await mp3DaFala("es", "k3"))) === "DDDD");
certo("sem sobra da versão velha", [...guardado.keys()].filter((k) => k.startsWith("/pacotes/es/")).length === 5, [...guardado.keys()].join());
certo("atualizado", (await temVersaoNova("es")) === false);

// espaço, desistência e remoção
await remover("es", ["audio"]);
certo("sai só o áudio", (await situacao("es")).partes.audio.tem === 0 && (await instalado("es"))?.versao === "v2");
cota = [...guardado.values()].reduce((s, x) => s + x.b.length, 0) + 6;
certo("sem espaço", (await falha(baixar("es", ["audio"]))) === "espaco");
cota = 1e9;
const parar = new AbortController(); parar.abort();
certo("quem desiste para na hora", (await falha(baixar("es", ["audio"], undefined, parar.signal))) === "parou");
guardado.set("/pacotes/en/pratica/audio/x.mp3", { b: Buffer.from("x"), h: {} });
await remover("es");
certo("remover tira tudo da língua e nada das outras", [...guardado.keys()].filter((k) => k.startsWith("/pacotes/es/")).length === 0 && guardado.has("/pacotes/en/pratica/audio/x.mp3"));
certo("fora do ar", (servidor.clear(), await falha(baixar("es", ["base"]))) === "fora");
console.log(ruins ? `${ruins} de ${n} falharam` : `${n} casos certos`);
process.exitCode = ruins ? 1 : 0;
