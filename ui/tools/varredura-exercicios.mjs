// Ritfer: abre todos os exercícios de cada língua no app montado, com o pacote de verdade, dá os primeiros
// passos de cada um e acusa tela vazia, erro, texto quebrado, nome de outra língua e fala na voz do sistema
// quando deveria tocar a gravação.
//   node tools/servir-pwa.mjs dist-pwa 8788 &  node tools/varredura-exercicios.mjs http://127.0.0.1:8788 [es,en] [2/3]
// O último argumento divide a lista em partes, para rodar uma de cada vez.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { motor, pagina } from "./motor.mjs";

const [URL0 = "http://127.0.0.1:8788", QUAIS = "", PARTE = "1/1"] = process.argv.slice(2);
const [parte, partes] = PARTE.split("/").map(Number);
const todas = await (await fetch(`${URL0}/pacotes/linguas.json`)).json();
const linguas = todas.filter((x) => !QUAIS || QUAIS.split(",").includes(x.lingua));
let ruins = 0, abertos = 0;

/** as frases do próprio pacote que falam de inglês ("O senhor fala inglês?"): são da língua, não um texto da interface */
const liso = (t) => t.replace(/\s+/g, " ").trim();
function frasesSobreIngles(lingua) {
  const pasta = new URL(`../public/pacotes/${lingua}/`, import.meta.url), achadas = new Set();
  const olhar = (v) => { if (typeof v === "string") { if (/\bingl(ê|e)s/i.test(v)) achadas.add(liso(v)); } else if (v && typeof v === "object") Object.values(v).forEach(olhar); };
  for (const f of readdirSync(pasta)) {
    if (!/^(frases|pratica|textos)-/.test(f)) continue;
    const t = gunzipSync(readFileSync(new URL(f, pasta))).toString("utf8");
    if (/^[[{]/.test(t)) olhar(JSON.parse(t)); else for (const linha of t.split("\n")) if (/ingl(ê|e)s/i.test(linha)) linha.split("\t").forEach(olhar);
  }
  return [...achadas].sort((a, b) => b.length - a.length);
}

for (const l of linguas) {
  const doConteudo = l.lingua === "en" ? [] : frasesSobreIngles(l.lingua);
  const perfil = mkdtempSync(join(tmpdir(), "ritfer-varre-"));
  const ctx = await motor.launchPersistentContext(perfil, { semLingua: true, ...pagina(390, 844) });
  try {
    await ctx.addInitScript(() => {
      window.__sons = []; window.__vozes = [];
      const p = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () { window.__sons.push(String(this.src).slice(0, 5)); return p.call(this).catch(() => {}); };
      if (window.speechSynthesis) { const f = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { window.__vozes.push(`${u.lang}: ${u.text.slice(0, 40)}`); return f(u); }; }
    });
    const p = ctx.pages()[0] ?? (await ctx.newPage()), erros = [];
    p.on("pageerror", (e) => erros.push(String(e.message).slice(0, 160)));
    p.on("console", (m) => { if (m.type() === "error" && !/favicon|net::ERR/.test(m.text())) erros.push(m.text().slice(0, 160)); });
    await p.goto(URL0 + "/");
    await p.locator(".linha", { hasText: "Outra matéria" }).click({ timeout: 60000 }); await p.getByRole("button", { name: "Continuar" }).click();
    // quem começa do zero escolhe a língua pelo Hoje (a área Línguas virou uma matéria, 23/12/2026)
    await p.getByRole("button", { name: "Estudar uma língua" }).click();
    // dois toques em menos de 350 ms no mesmo lugar contam como um (lib/toqueDuplo.ts), e a língua abre onde estava o botão
    await p.waitForTimeout(450);
    await p.getByRole("button", { name: new RegExp(`^${l.nome}`) }).click();
    await p.getByRole("tab", { name: "Praticar" }).click({ timeout: 90000 });
    await p.locator(".praticar .ex").first().waitFor({ state: "attached", timeout: 30000 });
    const abrirTudo = () => p.evaluate(() => { for (const d of document.querySelectorAll(".praticar details")) d.open = true; });
    await abrirTudo();
    const nomes = await p.locator(".praticar .ex > span").evaluateAll((xs) => xs.map((x) => [x.firstChild?.textContent?.trim() ?? "", x.closest("details")?.querySelector("summary")?.innerText.split("\n")[0] ?? ""]));
    console.log(`${l.nome}: ${nomes.length} exercícios`);
    for (const [i, [nome, grupo]] of nomes.entries()) {
      if (i % partes !== parte - 1) continue;
      erros.length = 0; abertos++;
      const falhas = [], texto = () => p.evaluate(() => (document.querySelector("main") ?? document.body).innerText);
      await p.evaluate(() => { window.__sons.length = 0; window.__vozes.length = 0; });
      await abrirTudo();
      await p.locator(".praticar .ex").nth(i).click();
      await p.locator(".praticar .ex").first().waitFor({ state: "detached", timeout: 8000 }).catch(() => falhas.push("não abriu"));
      await p.waitForTimeout(700);
      const t1 = await texto();
      // até dois passos: começar ou escolher o nível, e responder a primeira
      const passos = [];
      for (let k = 0; k < 2; k++) {
        const ok = await p.evaluate(() => {
          const vale = (b) => b.offsetParent && !b.disabled && b.role !== "tab" && !b.hasAttribute("aria-pressed") && !b.closest("header, nav, .v-topo, details:not([open])") && !/^(Praticar|Voltar|Sons|Como funciona|\?|Enviar|Apagar)/i.test((b.ariaLabel || b.innerText).trim()) && !/^https?:/.test(b.href ?? "");
          const bs = [...document.querySelectorAll("main button")].filter(vale);
          const b = bs.find((x) => /^(Começar|Ligar|Nível|Ouvir|Tocar|As 300|Até 800)/i.test((x.ariaLabel || x.innerText).trim())) ?? bs[0];
          if (!b) return null;
          b.click(); return (b.ariaLabel || b.innerText).trim().split("\n")[0].slice(0, 30);
        });
        if (ok === null) break;
        passos.push(ok); await p.waitForTimeout(1300);
      }
      const t2 = await texto(), sons = await p.evaluate(() => [window.__sons.slice(), window.__vozes.slice()]);
      for (const t of [t1, t2]) {
        if (t.trim().length < 25) falhas.push("tela vazia");
        const m = t.match(/undefined|\[object|\bNaN\b|\bnull\b/); if (m) falhas.push(`texto quebrado: ${m[0]}`);
        const daTela = doConteudo.reduce((x, f) => x.replaceAll(f, ""), liso(t));
        if (l.lingua !== "en" && /\bingl(ê|e)s(a|es)?\b/i.test(daTela)) falhas.push(`fala em inglês: ${daTela.match(/.{0,30}\bingl(?:ê|e)s.{0,20}/i)[0]}`);
      }
      if (sons[1].length) falhas.push(`voz do sistema: ${sons[1][0]}`);
      if (/^Ouvir/.test(grupo) && !sons[0].length) falhas.push("nada tocou");
      if (erros.length) falhas.push(`erro: ${erros[0]}`);
      if (falhas.length) ruins++;
      console.log(`${falhas.length ? "FALHOU" : "ok    "} ${nome} [${passos.join(" > ")}] ${sons[0].length} som(ns)${falhas.length ? ` ${[...new Set(falhas)].join("; ")}` : ""}`);
      // a volta: pelo botão da casca, quantas vezes precisar
      for (let k = 0; k < 4 && !(await p.locator(".praticar .ex").count()); k++) {
        await p.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && /^(Praticar|Voltar|Ler)$/.test((x.ariaLabel || x.innerText).trim()) && x.role !== "tab"); b ? b.click() : history.back(); });
        await p.waitForTimeout(700);
        const sair = p.getByRole("button", { name: /^(Sair|Descartar|Encerrar)/ }); if (await sair.count()) await sair.first().click().catch(() => {});
        if (!(await p.locator(".praticar .ex").count()) && (await p.getByRole("tab", { name: "Praticar" }).count())) await p.getByRole("tab", { name: "Praticar" }).click().catch(() => {});
        await p.waitForTimeout(300);
      }
      if (!(await p.locator(".praticar .ex").count())) { console.log("FALHOU não voltou para a lista depois de", nome); ruins++; break; }
    }
  } finally { await ctx.close(); rmSync(perfil, { recursive: true, force: true }); }
}
console.log(ruins ? `${ruins} de ${abertos} com falha` : `varredura: ${abertos} exercícios abertos, tudo certo`);
process.exit(ruins ? 1 : 0);
