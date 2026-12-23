// Ritfer: a prática separada por língua, na ida e na volta entre uma versão antiga do app e esta.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Uso: node tools/regressao-linguas.mjs [http://127.0.0.1:5173]   (servidor de desenvolvimento)
// O histórico do inglês está no banco "ritfer-pratica" desde a primeira versão. ANTIGA é o código
// daquela versão que abre, lê e grava, congelado aqui: se ele deixar de abrir o que esta versão
// grava, quem voltar para um app antigo vê a prática vazia.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { motor, MOTOR } from "./motor.mjs";

const URL0 = (process.argv[2] ?? "http://127.0.0.1:5173").replace(/\/$/, "");
const SO = (process.env.RITFER_SO ?? "").split(",").filter(Boolean);
let falhas = 0, feitos = 0;
// No WebKit, a janela sem perfil em disco não guarda gravação de voz (Blob) no banco: a transação nunca acaba.
const emDisco = MOTOR === "webkit", b = emDisco ? null : await motor.launch();
const LIMITE = 90_000;
async function contexto(o = {}) {
  if (!emDisco) { const c = await b.newContext(o); return { c, fechar: () => c.close() }; }
  const perfil = mkdtempSync(join(tmpdir(), "ritfer-linguas-")), c = await motor.launchPersistentContext(perfil, o);
  return { c, fechar: async () => { await c.close(); try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5 }); } catch { /* o sistema apaga depois */ } } };
}

const ANTIGA = () => {
  const abrir = () => new Promise((ok, erro) => {
    const r = indexedDB.open("ritfer-pratica", 1);
    r.onupgradeneeded = () => {
      const db = r.result, ev = db.createObjectStore("eventos", { keyPath: "id", autoIncrement: true });
      ev.createIndex("em", "em"); ev.createIndex("tipo", "tipo");
      db.createObjectStore("candidatos", { keyPath: "lema" }); db.createObjectStore("erros", { keyPath: "padrao" });
      db.createObjectStore("gravacoes", { keyPath: "id", autoIncrement: true }).createIndex("chave", "chave"); db.createObjectStore("kv");
    };
    r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
  });
  const fim = (t) => new Promise((ok, erro) => { t.oncomplete = () => ok(); t.onabort = () => erro(t.error); });
  const pede = (r) => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
  window.antiga = {
    async gravar() {
      const db = await abrir(), t = db.transaction(["eventos", "candidatos", "erros", "gravacoes", "kv"], "readwrite");
      for (let i = 0; i < 40; i++) t.objectStore("eventos").add({ em: Date.now() - i * 3_600_000, tipo: i % 2 ? "ditado" : "contraste", item: "v" + i, ok: i % 3 > 0 });
      t.objectStore("candidatos").put({ lema: "harbor", forma: "harbors", frase: "The harbors were empty.", fonte: "teste", em: Date.now(), vezes: 2 });
      t.objectStore("erros").put({ padrao: "for-since", rotulo: "for × since", vezes: 3, ultimo: Date.now(), acertosDepois: 1, exemplos: [] });
      t.objectStore("gravacoes").add({ chave: "fala:q1", em: Date.now(), tipo: "fala", blob: new Blob([new Uint8Array(1000)], { type: "audio/webm" }) });
      t.objectStore("kv").put({ leitura: 120000, escuta: 60000, video: 0, fala: 0 }, "tempo:" + new Date().toLocaleDateString("sv"));
      t.objectStore("kv").put(["a", "b"], "preferencia");
      await fim(t); db.close();
    },
    async ler() {
      const db = await abrir(), t = db.transaction(["eventos", "candidatos", "erros", "gravacoes", "kv"]);
      const [eventos, candidatos, erros, gravacoes, chaves] = await Promise.all([pede(t.objectStore("eventos").getAll()), pede(t.objectStore("candidatos").getAll()), pede(t.objectStore("erros").getAll()), pede(t.objectStore("gravacoes").getAll()), pede(t.objectStore("kv").getAllKeys())]);
      db.close();
      return { eventos: eventos.map((e) => e.item), campos: [...new Set(eventos.flatMap((e) => Object.keys(e)))].sort().join(), candidatos: candidatos.map((c) => c.lema), erros: erros.map((e) => [e.padrao, e.vezes]), gravacoes: gravacoes.map((g) => g.blob.size), chaves };
    },
  };
};
async function comPagina(fn) {
  const { c, fechar } = await contexto({ viewport: { width: 1100, height: 800 } }), p = await c.newPage(), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  try {
    // uma página do mesmo endereço, sem o app: é nela que a versão antiga grava primeiro
    await p.goto(URL0 + "/creditos.txt").catch(() => p.goto(URL0 + "/manifest.webmanifest"));
    await p.evaluate(ANTIGA);
    const abrirApp = async () => { await p.goto(URL0 + "/#sem-guia", { timeout: 60000 }); await p.waitForSelector(".comecar, .em-dia, .v-boas-vindas", { timeout: 60000 }); await p.evaluate(ANTIGA); await p.evaluate(async () => { window.arm = await import("/src/lib/pratica/armazem.ts"); window.ling = (await import("/src/lib/lingua/atual.svelte.ts")).lingua; }); };
    const r = await fn(p, abrirApp);
    return r || (erros.length ? "erro de script: " + erros[0] : "");
  } finally { await fechar(); }
}
const comLimite = (fn) => { let t; return Promise.race([fn(), new Promise((_, nao) => { t = setTimeout(() => nao(new Error(`sem resposta em ${LIMITE / 1000} s`)), LIMITE); })]).finally(() => clearTimeout(t)); };
async function item(nome, fn) {
  if (SO.length && !SO.some((s) => nome.includes(s))) return;
  feitos++;
  let r; try { r = await comLimite(() => comPagina(fn)); } catch (e) { r = String(e.message ?? e).split("\n")[0]; }
  if (r) { falhas++; console.log(`FALHOU ${nome}: ${String(r).slice(0, 300)}`); } else console.log(`ok     ${nome}`);
}
const igual = (a, b2, o) => (JSON.stringify(a) === JSON.stringify(b2) ? "" : `${o}: esperava ${JSON.stringify(b2)}, veio ${JSON.stringify(a)}`);

await item("o que o app antigo gravou aparece inteiro, como inglês", (p, abrirApp) => (async () => {
  await p.evaluate(() => window.antiga.gravar());
  await abrirApp();
  const v = await p.evaluate(async () => ({ ev: (await arm.eventos()).length, cand: (await arm.candidatos()).map((c) => c.lema), erros: (await arm.errosPendentes()).map((e) => e.padrao), gr: (await arm.gravacoes("fala:q1")).map((g) => g.blob.size), t: (await arm.tempoTotal(0)).leitura, pref: await arm.lerKv("preferencia", []) }));
  return igual(v, { ev: 40, cand: ["harbor"], erros: ["for-since"], gr: [1000], t: 120000, pref: ["a", "b"] }, "inglês");
})());

await item("espanhol tem o seu banco, e o app antigo continua lendo o inglês", (p, abrirApp) => (async () => {
  await p.evaluate(() => window.antiga.gravar());
  await abrirApp();
  const antes = await p.evaluate(async () => (await indexedDB.databases()).map((d) => [d.name, d.version]).filter(([n]) => /pratica/.test(n)));
  const semVazio = igual(antes, [["ritfer-pratica", 1]], "bancos antes de escolher outra língua");
  if (semVazio) return semVazio;
  await p.evaluate(async () => {
    await arm.registrar({ tipo: "ditado", item: "novo-en", ok: true });
    ling.trocar("es");
    await arm.registrar({ tipo: "ditado", item: "novo-es", ok: true });
    await arm.guardarCandidato({ lema: "apellido", forma: "apellido", frase: "¿Cuál es tu apellido?", fonte: "teste" });
    await arm.registrarErro("por-para", "por × para");
    await arm.guardarGravacao({ chave: "fala:q1", tipo: "fala", blob: new Blob([new Uint8Array(77)]) });
    await arm.somarTempo("escuta", 5000);
    ling.trocar("en");
  });
  const es = await p.evaluate(async () => ({ ev: (await arm.eventos({}, "es")).map((e) => e.item), cand: (await arm.candidatos(false, "es")).map((c) => c.lema), er: (await arm.erros("es")).map((e) => e.padrao), gr: (await arm.gravacoes("fala:q1", "es")).map((g) => g.blob.size), t: (await arm.tempoTotal(0, "es")).escuta }));
  const r1 = igual(es, { ev: ["novo-es"], cand: ["apellido"], er: ["por-para"], gr: [77], t: 5000 }, "espanhol");
  if (r1) return r1;
  const todas = await p.evaluate(async () => ({ ev: (await arm.eventosDeTodas()).length, t: (await arm.tempoDeTodas(0)).escuta, l: await arm.linguasComPratica() }));
  const r2 = igual(todas, { ev: 42, t: 65000, l: ["en", "es"] }, "todas as línguas juntas");
  if (r2) return r2;
  const v = await p.evaluate(() => window.antiga.ler());
  return igual([v.eventos.length, v.eventos.includes("novo-en"), v.eventos.includes("novo-es"), v.candidatos, v.erros, v.gravacoes, v.campos], [41, true, false, ["harbor"], [["for-since", 3]], [1000], "em,id,item,ok,tipo"], "o app antigo");
})());

await item("exportar e importar: o inglês na raiz, as outras à parte, sem repetir", (p, abrirApp) => (async () => {
  await p.evaluate(() => window.antiga.gravar());
  await abrirApp();
  const texto = await p.evaluate(async () => { await arm.registrar({ tipo: "pares", item: "pero-perro", ok: true }, "es"); await arm.guardarCandidato({ lema: "niño", forma: "niños", frase: "Los niños juegan.", fonte: "teste" }, "es"); return arm.praticaParaBackup(); });
  const d = JSON.parse(texto), r1 = igual([d.formato, d.versao, d.eventos.length, Object.keys(d.linguas), d.linguas.es.eventos.length], ["ritfer-pratica", 1, 40, ["es"], 1], "o arquivo");
  if (r1) return r1;
  const limpo = await p.evaluate(async (t) => {
    const n1 = await arm.importarPratica(t); // por cima de si mesmo: nada entra em dobro
    return [n1.eventos, n1.candidatos, (await arm.eventos()).length, (await arm.eventos({}, "es")).length];
  }, texto);
  const r2 = igual(limpo, [0, 0, 40, 1], "importar por cima");
  if (r2) return r2;
  // outro aparelho, vazio
  const { c, fechar } = await contexto(), q = await c.newPage();
  try {
    await q.goto(URL0 + "/#sem-guia"); await q.waitForSelector(".comecar, .em-dia, .v-boas-vindas", { timeout: 60000 });
    const v = await q.evaluate(async (t) => { const arm = await import("/src/lib/pratica/armazem.ts"); const n = await arm.importarPratica(t); return [n.eventos, n.candidatos, (await arm.eventos()).length, (await arm.eventos({}, "es")).map((e) => e.item), (await arm.candidatos(false, "es")).map((x) => x.lema)]; }, texto);
    return igual(v, [41, 2, 40, ["pero-perro"], ["niño"]], "num aparelho vazio");
  } finally { await fechar(); }
})());

await item("sem espaço em duas línguas: a faixa fica até as duas gravarem", (p, abrirApp) => (async () => {
  await abrirApp();
  return p.evaluate(async () => {
    const add = IDBObjectStore.prototype.add; let nega = true;
    IDBObjectStore.prototype.add = function (...a) { if (nega && this.name === "eventos") throw new DOMException("cheio", "QuotaExceededError"); return add.apply(this, a); };
    const r = [await arm.registrar({ tipo: "ditado", item: "x", ok: true }, "en"), await arm.registrar({ tipo: "ditado", item: "y", ok: true }, "es")];
    if (r.some(Boolean)) return "disse que gravou";
    if ((await arm.eventos({}, "es")).length !== 1) return "a leitura não conta o que está na fila";
    if (await arm.salvarPratica()) return "salvou sem espaço";
    nega = false;
    if (!(await arm.salvarPratica())) return "não gravou depois de ter espaço";
    IDBObjectStore.prototype.add = add;
    return [(await arm.eventos({}, "en")).length, (await arm.eventos({}, "es")).length].join() === "1,1" ? "" : "gravou em dobro ou perdeu";
  });
})());

await b?.close();
console.log(falhas ? `${falhas} de ${feitos} falharam` : `${feitos} passaram`);
process.exit(falhas ? 1 : 0);
