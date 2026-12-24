// Ritfer: o app no Safari do simulador do iPhone (só em macOS), pelo safaridriver.
//   node ui/tools/iphone.mjs [URL] [PASTA das fotos] [nome do aparelho]
// Abre o app do zero, faz a primeira sessão pelo toque, abre as áreas e o teclado, e mede: rolagem
// lateral, alvo de toque menor que 44 px, campo escondido pelo teclado e o "Tamanho do Texto" do aparelho.
// O Safari não deixa testar por aqui microfone, notificação e app instalado: isso é no aparelho.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { spawn, execFileSync } from "node:child_process";
import { request } from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [URL0 = "http://localhost:8788", FOTOS = "fotos-iphone", APARELHO = ""] = process.argv.slice(2);
mkdirSync(FOTOS, { recursive: true });
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const lista = JSON.parse(execFileSync("xcrun", ["simctl", "list", "devices", "available", "-j"], { encoding: "utf8" })).devices;
const iphones = Object.entries(lista).filter(([s]) => s.includes("iOS")).sort(([a], [b]) => (a < b ? 1 : -1)).flatMap(([s, l]) => l.filter((d) => d.name.startsWith("iPhone")).map((d) => ({ ...d, sistema: s.split(".").at(-1) })));
const ap = iphones.find((d) => d.name === APARELHO) ?? iphones.find((d) => /^iPhone 1[67]$/.test(d.name)) ?? iphones[0];
console.log("aparelho:", ap.name, ap.sistema);
execFileSync("xcrun", ["simctl", "bootstatus", ap.udid, "-b"], { stdio: "ignore", timeout: 600000 });
// a janela do simulador já aberta: a sessão desiste em 30 s se ela ainda estiver abrindo (visto no GitHub em 23/12/2026)
try { execFileSync("open", ["-a", "Simulator", "--args", "-CurrentDeviceUDID", ap.udid], { stdio: "ignore", timeout: 240000 }); } catch (e) { console.log("abrir o simulador antes:", String(e.message).split("\n")[0]); }
// o Safari aberto antes: a primeira partida dele no simulador é lenta
try { execFileSync("xcrun", ["simctl", "openurl", ap.udid, URL0], { stdio: "ignore", timeout: 240000 }); } catch (e) { console.log("abrir o Safari antes:", String(e.message).split("\n")[0]); }
const t0 = Date.now(), seg = () => `${Math.round((Date.now() - t0) / 1000)} s`;
const driver = spawn("safaridriver", ["-p", "4444", "--diagnose"], { stdio: "inherit" });
// node:http, e não fetch: o fetch do Node desiste em 5 min, e abrir a sessão pode passar disso
const pedir = (m, c, corpo, prazo = 900000) => new Promise((ok, nao) => {
  const r = request({ host: "127.0.0.1", port: 4444, method: m, path: c, headers: { "Content-Type": "application/json" }, timeout: prazo }, (x) => { let t = ""; x.on("data", (d) => (t += d)); x.on("end", () => { try { ok(JSON.parse(t)); } catch { nao(new Error(`resposta ${x.statusCode}: ${t.slice(0, 200)}`)); } }); });
  r.on("timeout", () => r.destroy(new Error(`sem resposta em ${prazo / 1000} s`))); r.on("error", nao);
  r.end(corpo ? JSON.stringify(corpo) : m === "POST" ? "{}" : undefined);
});
const req = async (m, c, corpo, prazo) => { const j = await pedir(m, c, corpo, prazo); if (j.value?.error) throw new Error(`${j.value.error}: ${j.value.message}`.slice(0, 300)); return j.value; };
for (let k = 0; k < 60; k++) { try { await req("GET", "/status", undefined, 3000); break; } catch { await esperar(1000); } }
console.log("safaridriver pronto em", seg());
let falhas = 0, s;
const item = async (nome, fn) => { try { const r = await fn(); console.log(`ok     ${nome}${r ? `: ${r}` : ""}`); } catch (e) { falhas++; console.log(`FALHOU ${nome}: ${String(e.message ?? e).split("\n")[0].slice(0, 260)}`); } };
try {
  for (let vez = 1; !s; vez++) {
    try { s = (await req("POST", "/session", { capabilities: { alwaysMatch: { browserName: "Safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceUDID": ap.udid } } })).sessionId; }
    catch (e) {
      // só a máquina lenta ganha outra vez; qualquer outra recusa é falha
      if (vez === 4 || !/timed out|Booting/i.test(String(e.message))) throw e;
      console.log(`sessão, tentativa ${vez}: ${String(e.message).slice(0, 160)}`); await esperar(25000);
    }
  }
  console.log("sessão aberta em", seg());
  const S = `/session/${s}`;
  const js = (f, ...args) => req("POST", `${S}/execute/sync`, { script: `return (${f}).apply(null, arguments)`, args });
  const foto = (n) => { try { execFileSync("xcrun", ["simctl", "io", ap.udid, "screenshot", join(FOTOS, `${n}.png`)], { stdio: "ignore", timeout: 60000 }); } catch { /* segue sem a foto */ } };
  const achar = async (texto, seg = 40) => { for (let k = 0; k < seg * 2; k++) { const e = await js((t) => [...document.querySelectorAll("button,a,summary,label,[role=tab],[data-tela]")].find((x) => { const b = x.getBoundingClientRect(); return b.width && b.height && ((x.getAttribute("aria-label") || x.innerText || "").replace(/\s+/g, " ").trim().startsWith(t) || x.dataset.tela === t); }) ?? null, texto); if (e) return e; await esperar(500); } throw new Error(`não apareceu "${texto}"`); };
  // o toque é o do sistema; no simulador lento ele pode durar o bastante para virar "segurar", e aí o clique não sai
  const tocar = async (t, seg) => {
    let e;
    for (let vez = 1; ; vez++) {
      e = await achar(t, seg);
      await js((el) => { window.__tocou = false; el.addEventListener("click", () => (window.__tocou = true), { once: true, capture: true }); }, e);
      try { await req("POST", `${S}/element/${Object.values(e)[0]}/click`); break; }
      // logo depois de a letra do sistema mudar, o Safari ainda refaz a página e recusa o toque (visto no GitHub em 24/12/2026)
      catch (x) { if (vez === 5 || !/not interactable/.test(String(x.message))) throw x; console.log(`aviso  "${t}" ainda não aceita toque, tentativa ${vez}`); await esperar(1500); }
    }
    for (let k = 0; k < 8; k++) { if (await js(() => window.__tocou).catch(() => true)) return esperar(900); await esperar(400); }
    const sel = await js(() => String(getSelection()));
    console.log(`aviso  o toque em "${t}" não virou clique${sel ? `, e selecionou "${sel}"` : ""}`);
    if (sel) throw new Error(`segurar "${t}" seleciona o texto`);
    await js((el) => el.click(), e); await esperar(900);
  };
  const medir = () => js(() => { const r = []; if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) r.push(`página larga ${document.documentElement.scrollWidth} em ${document.documentElement.clientWidth}`); for (const e of document.querySelectorAll("button,input:not([type=checkbox],[type=radio],[type=range]),select,summary")) { const b = e.getBoundingClientRect(); if (!b.width || !b.height || b.bottom < 0 || b.top > innerHeight || !e.checkVisibility?.() || getComputedStyle(e).display.startsWith("inline") && e.matches(".palavra,.frase,.tok")) continue; const a = getComputedStyle(e, "::after"); const x = a.content !== "none" && a.position === "absolute" ? -2 * Math.min(0, parseFloat(a.top) || 0) : 0; if (b.width + x < 43.5 || b.height + x < 43.5) r.push(`alvo "${(e.getAttribute("aria-label") || e.innerText || e.id).trim().slice(0, 24)}" ${Math.round(b.width)}x${Math.round(b.height)}`); } return r; });
  const conferir = async (nome) => { foto(nome); const r = await medir(); if (r.length) throw new Error(r.slice(0, 6).join("; ")); };
  await req("POST", `${S}/timeouts`, { pageLoad: 120000, script: 60000, implicit: 0 });
  await item("abre do zero", async () => { await req("POST", `${S}/url`, { url: URL0 }); await achar("Já uso o Anki", 90); await conferir("01-boas-vindas"); });
  await item("primeiras perguntas", async () => { await tocar("Outra matéria"); await esperar(400); await tocar("Continuar"); await conferir("02-comeco"); });
  for (const [t, n] of [["inicio", "03-hoje"], ["baralhos", "05-materias"], ["relatorios", "06-progresso"]]) await item(`tela ${t}`, async () => { await tocar(t); await esperar(1500); await conferir(n); });
  // quem começa do zero ainda não tem língua: ela se escolhe em "Nova matéria"
  await item("nova matéria", async () => { await tocar("baralhos"); await tocar("Nova matéria"); await esperar(800); await conferir("04-nova-materia"); await tocar("Fechar"); });
  // o "Tamanho do Texto" dos Ajustes do iPhone: o app acompanha na hora, sem recarregar (lib/letra.svelte.ts)
  const tamanhoDoTexto = (v) => execFileSync("xcrun", ["simctl", "ui", ap.udid, "content_size", v], { stdio: "ignore", timeout: 60000 });
  const raiz = () => js(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  await item("letra do sistema maior: o app acompanha", async () => {
    await tocar("inicio"); const normal = await raiz();
    if (normal !== 16) throw new Error(`no tamanho normal a raiz é ${normal}`);
    const lidos = [];
    try {
      // a letra de texto do iPhone: 17 px no normal, 23 no maior tamanho comum, 33 num dos de acessibilidade
      for (const [v, px] of [["extra-extra-extra-large", 23], ["accessibility-large", 33]]) {
        tamanhoDoTexto(v);
        const quer = (16 * px) / 17; let r = 0;
        for (let k = 0; k < 20 && Math.abs((r = await raiz()) - quer) > 0.5; k++) await esperar(500);
        lidos.push(`${v} ${Math.round(r * 10) / 10}`);
        for (const [t, n] of [["inicio", "hoje"], ["baralhos", "materias"]]) { await tocar(t); await conferir(`08-letra-${px}-${n}`); }
        if (Math.abs(r - quer) > 0.5) throw new Error(`a raiz ficou em ${r}, e não em ${quer.toFixed(1)}`);
      }
    } finally { tamanhoDoTexto("large"); }
    for (let k = 0; k < 20 && (await raiz()) !== 16; k++) await esperar(500);
    if ((await raiz()) !== 16) throw new Error("de volta ao tamanho normal, a raiz não voltou a 16");
    return lidos.join(", ");
  });
  await item("teclado aberto não esconde o campo", async () => {
    await tocar("Criar cartão"); await esperar(800);
    const e = await js(() => document.querySelector("dialog[open] textarea, dialog[open] [contenteditable=true], textarea, [contenteditable=true]"));
    if (!e) throw new Error("sem campo de texto no novo cartão");
    await req("POST", `${S}/element/${Object.values(e)[0]}/click`); await esperar(1500); foto("07-teclado");
    const m = await js((el) => { const b = el.getBoundingClientRect(), v = visualViewport; return { topo: b.top - v.offsetTop, altura: v.height, janela: innerHeight }; }, e);
    if (m.topo < 0 || m.topo > m.altura - 24) throw new Error(`campo em ${Math.round(m.topo)} de ${Math.round(m.altura)} visíveis`);
    return `visível: ${Math.round(m.altura)} de ${Math.round(m.janela)} px`;
  });
} catch (e) {
  falhas++; console.log("FALHOU sessão do Safari:", seg(), e.code ?? "", String(e.message ?? e).slice(0, 400));
  // sem a sessão, ao menos a foto do app aberto de verdade no iPhone
  try { execFileSync("xcrun", ["simctl", "openurl", ap.udid, URL0], { stdio: "ignore", timeout: 120000 }); await esperar(45000); execFileSync("xcrun", ["simctl", "io", ap.udid, "screenshot", join(FOTOS, "00-sem-sessao.png")], { stdio: "ignore", timeout: 60000 }); } catch (x) { console.log("nem a foto:", String(x.message).split("\n")[0]); }
}
finally { if (s) await req("DELETE", `/session/${s}`).catch(() => {}); driver.kill(); }
process.exit(falhas ? 1 : 0);
