// Ritfer: prova do app com uma língua nova (docs/pacote-de-lingua.md): baixa o pacote de prova, mostra a
// leitura em cima dos kanji, toca a gravação, corrige o ditado e não deixa o Enter do teclado japonês
// enviar a resposta. Uso: node tools/teste-lingua.mjs PASTA_DO_PACOTE [ja|es] [--fotos PASTA]
// Precisa do Vite no ar (npm run dev). RITFER_MOTOR=webkit roda no motor do iPhone.
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import { readFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { motor, MOTOR } from "./motor.mjs";
const [pasta, l = "ja"] = process.argv.slice(2), fotos = process.argv.includes("--fotos") ? process.argv[process.argv.indexOf("--fotos") + 1] : null;
const BASE = process.env.VITE ?? "http://127.0.0.1:5173";
let n = 0, ruins = 0;
const certo = (nome, ok, extra = "") => { n++; if (!ok) ruins++; console.log(`${ok ? "ok  " : "ERRO"} ${nome}${ok ? "" : "  " + extra}`); };
// perfil em disco: o que o app guarda tem de estar lá depois de fechar o navegador
const perfil = mkdtempSync(join(tmpdir(), "ritfer-lingua-")), erros = [];
let cx, p;
async function abrirNavegador() {
cx = await motor.launchPersistentContext(perfil, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await cx.route("**/pacotes/**", (r) => { const a = join(pasta, new URL(r.request().url()).pathname.split("/").pop()); return existsSync(a) ? r.fulfill({ body: readFileSync(a), contentType: a.endsWith("json") ? "application/json" : "application/octet-stream" }) : r.fulfill({ body: "<!doctype html>", contentType: "text/html" }); });
p = cx.pages()[0] ?? (await cx.newPage());
p.on("pageerror", (e) => erros.push(String(e))); p.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
await p.goto(`${BASE}/tools/prova-lingua/index.html?l=${l}`, { waitUntil: "load" });
}
const foto = async (nome) => { if (fotos) { mkdirSync(fotos, { recursive: true }); await p.screenshot({ path: join(fotos, `${l}-${nome}-${MOTOR}.png`), fullPage: true }); } };
try {
  await abrirNavegador();
  await p.getByRole("button", { name: "Baixar" }).click();
  await p.locator("#texto .par").first().waitFor({ timeout: 15000 });
  const [a, b] = (await p.locator("#andamento").textContent()).split(" de ");
  certo("baixou e abriu o pacote", a === b && +b > 1000, `${a} de ${b}`);
  await foto("texto");
  if (l === "ja") {
    const ruby = await p.locator("#texto .leitura").allTextContents();
    certo("os kanji têm a leitura", ruby.includes("きょう") && ruby.includes("あめ"), ruby.slice(0, 8).join());
    const tortas = await p.evaluate(() => [...document.querySelectorAll("#texto .kanji")].filter((k) => {
      const b = k.getBoundingClientRect(), l = k.querySelector(".leitura").getBoundingClientRect(), em = parseFloat(getComputedStyle(k).fontSize);
      const irmao = k.nextSibling?.nodeType === 3 && k.nextSibling.data.trim() ? k.nextSibling : null, r = document.createRange();
      if (irmao) r.selectNodeContents(irmao);
      return l.bottom > b.top + 1.5 || b.top - l.top > em * 0.75 || Math.abs(l.left + l.right - b.left - b.right) > 3 || (irmao && Math.abs(r.getBoundingClientRect().bottom - b.bottom) > em * 0.45);
    }).map((k) => k.textContent));
    certo("a leitura fica em cima do kanji, no meio, e o kanji na linha do texto", !tortas.length, `${tortas.length}: ${tortas.slice(0, 5).join(" ")}`);
    const alt = () => p.locator("#texto .par").first().evaluate((e) => e.getBoundingClientRect().height);
    const com = await alt(); await p.locator("label input").uncheck(); const sem = await alt();
    certo("a leitura não empurra as linhas", Math.abs(com - sem) < 1, `${com} × ${sem}`);
    certo("sem a leitura, o texto fica", (await p.locator("#texto .par").first().innerText()).includes("今日は雨です。") && (await p.locator("#texto .leitura").count()) === 0);
    await p.locator("label input").check();
    await p.locator("#texto button.palavra", { hasText: "入" }).first().click();
    certo("a palavra tocada traz a forma de dicionário e a leitura", (await p.locator("#tocada").textContent()) === "入ります|入る|はいります", await p.locator("#tocada").textContent());
    certo("o texto está marcado como japonês", (await p.locator("#texto h2").getAttribute("lang")) === "ja-JP");
    // copiar não leva a leitura junto
    const copia = await p.evaluate(() => { const s = getSelection(); s.selectAllChildren(document.querySelector("#texto .par span")); return s.toString().replace(/\s/g, ""); });
    certo("copiar leva só o texto", !copia.includes("きょう") && copia.includes("今日は雨です"), copia);
  }
  // o som é a gravação do pacote, com a duração do índice
  await p.locator("#ditado button", { hasText: "Ouvir" }).click();
  await p.waitForFunction(() => document.querySelector("#tocou").textContent || document.querySelector("#erro").textContent, null, { timeout: 8000 });
  const tocou = await p.locator("#tocou").textContent(), semSom = tocou === "NotSupportedError" && MOTOR === "webkit";
  // o WebKit do Playwright no Windows não toca MP3; no iPhone toca
  if (semSom) console.log("     (este motor não toca MP3: o som se confere no iPhone)");
  else { const ms = await p.evaluate(async (x) => { const { duracaoDaFala } = await import("/src/lib/lingua/som.ts"); const { pratica } = await import("/src/lib/lingua/conteudo.ts"); return duracaoDaFala(x, (await pratica(x)).ditado[0].a); }, l); certo("toca a gravação, com a duração do índice", Math.abs(parseInt(tocou) - ms) < 120, `${tocou} × ${ms}`); }

  const campo = p.locator("#ditado input[type=text]");
  if (l === "ja") {
    await campo.focus();
    if (MOTOR === "chromium") {
      const cdp = await cx.newCDPSession(p);
      await cdp.send("Input.imeSetComposition", { text: "あしたともだちと", selectionStart: 8, selectionEnd: 8 });
      await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Process", code: "Enter", windowsVirtualKeyCode: 229 });
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
      certo("o Enter do teclado japonês não envia", (await p.locator("#envios").textContent()) === "0", await p.locator("#envios").textContent());
      await cdp.send("Input.insertText", { text: "明日友だちと" });
      certo("os kanji confirmados entram no campo", (await campo.inputValue()) === "明日友だちと", await campo.inputValue());
    }
    // no Safari a composição acaba antes da tecla: só o código 229 a denuncia
    await campo.evaluate((e) => { const k = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 229, which: 229, bubbles: true, cancelable: true }); e.dispatchEvent(k); });
    certo("nem o do Safari", (await p.locator("#envios").textContent()) === "0", await p.locator("#envios").textContent());
    const alvo = await p.evaluate(async () => { const m = await import("/src/lib/lingua/conteudo.ts"); return (await m.pratica("ja")).ditado[0].t; });
    const kana = await p.evaluate(async (t) => { const m = await import("/src/lib/lingua/conteudo.ts"); const { lerCorte } = await import("/src/lib/lingua/texto.ts"); return lerCorte((await m.cortes("ja"))[t]).map((x) => (x.leitura ?? [[x.t, null]]).map(([a, b]) => b ?? a).join("")).join("").replace(/[。、]/g, ""); }, alvo);
    await campo.fill(kana); await campo.press("Enter");
    certo("o ditado em kana vale", (await p.locator("#resultado").getAttribute("data-certo")) === "true" && (await p.locator("#envios").textContent()) === "1", kana);
    await campo.fill(kana.replace("ともだちと", "ともだちが")); await campo.press("Enter");
    certo("a partícula trocada aparece", (await p.locator("#resultado .troca").allTextContents()).join() === "と" && (await p.locator("#resultado").getAttribute("data-certo")) === "false", await p.locator("#resultado").innerHTML());
    await foto("ditado");
  } else {
    const alvo = await p.evaluate(async (x) => (await (await import("/src/lib/lingua/conteudo.ts")).pratica(x)).ditado[0].t, l);
    await campo.fill(alvo.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "")); await campo.press("Enter");
    certo("o ditado sem pontuação vale", (await p.locator("#resultado").getAttribute("data-certo")) === "true", alvo);
    await campo.fill("a b"); await campo.evaluate((e) => e.setSelectionRange(1, 1));
    await p.locator(".letras button").first().click();
    await p.waitForTimeout(60);
    certo("a letra entra onde está o cursor", (await campo.inputValue()) === `a${await p.locator(".letras button").first().textContent()} b` && (await campo.evaluate((e) => e === document.activeElement && e.selectionStart === 2)), await campo.inputValue());
  }
  await p.locator("#cartao button").click();
  certo("o cartão vira com a frase completa", !(await p.locator("#cartao .face").innerText()).includes("___"));
  if (l === "ja") certo("e o verso também tem a leitura", (await p.locator("#cartao .leitura").allTextContents()).join() === "えき,とも", (await p.locator("#cartao .leitura").allTextContents()).join());
  await foto("cartao");
  // nenhuma linha começa com pontuação ou partícula solta
  for (const largura of [320, 390, 640]) {
    await p.setViewportSize({ width: largura, height: 800 });
    const ruins = await p.evaluate(() => [...document.querySelectorAll("#texto .tl")].flatMap((e) => {
      const pecas = [...e.querySelectorAll(".g")].map((g) => ({ t: g.innerText.replace(/\s/g, ""), y: Math.round(g.getBoundingClientRect().bottom), linhas: g.getBoundingClientRect().height > parseFloat(getComputedStyle(g).fontSize) * 2.6 ? 2 : 1, larga: g.scrollWidth }));
      return pecas.filter((g, i) => (i && g.y > pecas[i - 1].y + 4 && /^[。、！？」』）.,;:!?»”はがをにでとのも](?!.)/u.test(g.t)) || g.linhas > 1).map((g) => g.t);
    }));
    certo(`quebra de linha em ${largura}`, ruins.length === 0, ruins.join(" "));
  }
  for (const largura of [320, 1280]) {
    await p.setViewportSize({ width: largura, height: 800 });
    certo(`nada passa da largura em ${largura}`, await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  }
  await cx.close(); await abrirNavegador();
  await p.locator("#texto .par").first().waitFor({ timeout: 20000 });
  certo("fechar e abrir o navegador: o pacote continua no aparelho", true);
  await p.getByRole("button", { name: "Remover" }).click();
  await p.waitForFunction(() => document.querySelector("#andamento").textContent === "0", null, { timeout: 5000 });
  certo("remover tira tudo", (await p.locator("#texto").count()) === 0);
  certo("sem erro no console", erros.length === 0, erros.join(" | "));
} catch (e) { certo("roteiro até o fim", false, String(e).slice(0, 400) + " | " + erros.join(" | ")); await foto("erro"); }
await cx?.close().catch(() => {});
rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
console.log(ruins ? `${ruins} de ${n} falharam` : `${n} certos`);
process.exitCode = ruins ? 1 : 0;
