// Ritfer: o app no Safari do simulador do iPhone (só em macOS), pelo safaridriver.
//   node ui/tools/iphone.mjs [URL] [PASTA das fotos] [nome do aparelho]
// Abre o app do zero, faz a primeira sessão pelo toque, abre as áreas e o teclado, e mede: rolagem
// lateral, alvo de toque menor que 44 px e campo escondido pelo teclado. Uma linha por item.
// O Safari não deixa testar por aqui microfone, notificação e app instalado: isso é no aparelho.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { spawn, execFileSync } from "node:child_process";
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
const driver = spawn("safaridriver", ["-p", "4444"], { stdio: "ignore" });
await esperar(2000);
const W = "http://127.0.0.1:4444";
const req = async (m, c, corpo) => { const r = await fetch(W + c, { method: m, headers: { "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : m === "POST" ? "{}" : undefined }); const j = await r.json(); if (j.value?.error) throw new Error(`${j.value.error}: ${j.value.message}`.slice(0, 300)); return j.value; };
let falhas = 0, s;
const item = async (nome, fn) => { try { const r = await fn(); console.log(`ok     ${nome}${r ? `: ${r}` : ""}`); } catch (e) { falhas++; console.log(`FALHOU ${nome}: ${String(e.message ?? e).split("\n")[0].slice(0, 260)}`); } };
try {
  s = (await req("POST", "/session", { capabilities: { alwaysMatch: { browserName: "Safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceUDID": ap.udid } } })).sessionId;
  const S = `/session/${s}`;
  const js = (f, ...args) => req("POST", `${S}/execute/sync`, { script: `return (${f}).apply(null, arguments)`, args });
  const foto = (n) => { try { execFileSync("xcrun", ["simctl", "io", ap.udid, "screenshot", join(FOTOS, `${n}.png`)], { stdio: "ignore", timeout: 60000 }); } catch { /* segue sem a foto */ } };
  const achar = async (texto, seg = 40) => { for (let k = 0; k < seg * 2; k++) { const e = await js((t) => [...document.querySelectorAll("button,a,summary,[role=tab],[data-tela]")].find((x) => { const b = x.getBoundingClientRect(); return b.width && b.height && ((x.getAttribute("aria-label") || x.innerText || "").replace(/\s+/g, " ").trim().startsWith(t) || x.dataset.tela === t); }) ?? null, texto); if (e) return e; await esperar(500); } throw new Error(`não apareceu "${texto}"`); };
  const tocar = async (t, seg) => { const e = await achar(t, seg); await req("POST", `${S}/element/${Object.values(e)[0]}/click`); await esperar(900); };
  const medir = () => js(() => { const r = []; if (document.documentElement.scrollWidth > innerWidth + 1) r.push(`página larga ${document.documentElement.scrollWidth} em ${innerWidth}`); for (const e of document.querySelectorAll("button,input:not([type=checkbox],[type=radio],[type=range]),select,summary")) { const b = e.getBoundingClientRect(); if (!b.width || !b.height || b.bottom < 0 || b.top > innerHeight || !e.checkVisibility?.() || getComputedStyle(e).display.startsWith("inline") && e.matches(".palavra,.frase,.tok")) continue; const a = getComputedStyle(e, "::after"); const x = a.content !== "none" && a.position === "absolute" ? -2 * Math.min(0, parseFloat(a.top) || 0) : 0; if (b.width + x < 43.5 || b.height + x < 43.5) r.push(`alvo "${(e.getAttribute("aria-label") || e.innerText || e.id).trim().slice(0, 24)}" ${Math.round(b.width)}x${Math.round(b.height)}`); } return r; });
  const conferir = async (nome) => { foto(nome); const r = await medir(); if (r.length) throw new Error(r.slice(0, 6).join("; ")); };
  await req("POST", `${S}/timeouts`, { pageLoad: 120000, script: 60000, implicit: 0 });
  await item("abre do zero", async () => { await req("POST", `${S}/url`, { url: URL0 }); await achar("Começar do zero", 90); await conferir("01-boas-vindas"); });
  await item("primeiras perguntas", async () => { await tocar("Começar do zero"); await conferir("02-objetivo"); await tocar("Agora não"); });
  for (const [t, n] of [["inicio", "03-hoje"], ["ler", "04-linguas"], ["baralhos", "05-baralhos"], ["relatorios", "06-progresso"]]) await item(`tela ${t}`, async () => { await tocar(t); await esperar(1500); await conferir(n); });
  await item("teclado aberto não esconde o campo", async () => {
    await tocar("Novo cartão"); await esperar(800);
    const e = await js(() => document.querySelector("dialog[open] textarea, dialog[open] [contenteditable=true], textarea, [contenteditable=true]"));
    if (!e) throw new Error("sem campo de texto no novo cartão");
    await req("POST", `${S}/element/${Object.values(e)[0]}/click`); await esperar(1500); foto("07-teclado");
    const m = await js((el) => { const b = el.getBoundingClientRect(), v = visualViewport; return { topo: b.top - v.offsetTop, altura: v.height, janela: innerHeight }; }, e);
    if (m.topo < 0 || m.topo > m.altura - 24) throw new Error(`campo em ${Math.round(m.topo)} de ${Math.round(m.altura)} visíveis`);
    return `visível: ${Math.round(m.altura)} de ${Math.round(m.janela)} px`;
  });
} catch (e) { falhas++; console.log("FALHOU sessão do Safari:", String(e.message ?? e).slice(0, 400)); }
finally { if (s) await req("DELETE", `/session/${s}`).catch(() => {}); driver.kill(); }
process.exit(falhas ? 1 : 0);
