// Ritfer: prova das telas dos exercícios próprios (src/lib/lingua/exercicios) no navegador. Sobe o próprio Vite
// na porta 5191 e o encerra no fim. Na raiz do repositório:
//   node dados/nivel-mundial/ferramentas/trava.mjs navegador X -- node ui/tools/regressao-proprios.mjs [--fotos PASTA] [--so rodadas|pares|cabe|teclado|frances|alemao|japones|fotos] [--lingua fr]
// RITFER_MOTOR=webkit roda no motor do iPhone.
// Copyright (C) 2026 Alyssom Fernandes. Licença: GNU AGPL-3.0-or-later
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { motor, MOTOR, pagina } from "./motor.mjs";

const UI = join(dirname(fileURLToPath(import.meta.url)), ".."), op = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const FOTOS = op("--fotos"), SO = op("--so"), LINGUA = op("--lingua"), quer = (x) => !SO || SO === x;
// duas provas ao mesmo tempo: a segunda leva RITFER_PORTA
const PORTA = Number(process.env.RITFER_PORTA ?? 5191);
const cache = mkdtempSync(join(tmpdir(), "ritfer-proprios-"));
const vite = await createServer({ root: UI, configFile: join(UI, "vite.config.ts"), cacheDir: cache, logLevel: "error", server: { port: PORTA, strictPort: true, hmr: false, watch: null, fs: { allow: [join(UI, "..")] } } });
await vite.listen();
const BASE = `http://127.0.0.1:${PORTA}/tools/prova-proprios/index.html`;

let n = 0, ruins = 0;
const certo = (nome, ok, extra = "") => { n++; if (!ok) ruins++; if (!ok || !/^\s/.test(nome)) console.log(`${ok ? "ok  " : "ERRO"} ${nome}${ok ? "" : "  " + extra}`); };
const TELAS = [["celular", 390, 844], ["pequeno", 320, 568], ["computador", 1280, 720]];
const PROVAS = [["es", "falsos-amigos"], ["es", "gemelas"], ["es", "por-para"], ["es", "pronombres"], ["es", "tratamiento"], ["ja", "prova"], ["de", "prova"], ["fr", "prova"]];
PROVAS.push(["fr", "lettres-muettes"], ["fr", "liaison"], ["fr", "genre"], ["fr", "homophones"], ["fr", "y-en"], ["fr", "corte"]);
const MOTOR_FR = { "lettres-muettes": "tocar", liaison: "tocar", genre: "escolha", homophones: "escolha", "y-en": "escolha", corte: "tocar" };
for (const ex of ["artikel", "kasus", "satzbau", "trennbar", "komposita"]) PROVAS.push(["de", ex]);
Object.assign(MOTOR_FR, { artikel: "escolha", kasus: "duplo", satzbau: "montar", trennbar: "montar", komposita: "tocar" });
for (const ex of ["furigana", "particulas", "contadores", "formalidade"]) PROVAS.push(["ja", ex]);
Object.assign(MOTOR_FR, { furigana: "escolha", particulas: "escolha", contadores: "escolha", formalidade: "escolha" });
/** as duas perguntas do duplo, na ordem em que aparecem: com lema, o papel vem antes */
const duas = (x) => { const l = [{ o: x.o, c: x.c }, { o: x.o2, c: x.c2 }]; return x.lema ? l.reverse() : l; };
if (LINGUA) PROVAS.splice(0, PROVAS.length, ...PROVAS.filter(([l]) => l === LINGUA));
const letras = (s) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
/** as peças, na ordem, que fazem a primeira resposta */
function ordem(pecas, r) {
  const usa = (resto, feitas) => { if (!resto) return feitas; for (let k = 0; k < pecas.length; k++) { const y = letras(pecas[k]); if (!feitas.includes(k) && resto.startsWith(y)) { const m = usa(resto.slice(y.length), [...feitas, k]); if (m) return m; } } return null; };
  // "-lo" só serve colada: das ordens possíveis, a que respeita o hífen
  const todas = []; const anda = (resto, feitas) => { if (!resto) { todas.push(feitas); return; } for (let k = 0; k < pecas.length; k++) { const y = letras(pecas[k]); if (!feitas.includes(k) && resto.startsWith(y)) anda(resto.slice(y.length), [...feitas, k]); } };
  anda(letras(r), []);
  const junta = (l) => l.reduce((s, k) => s + (pecas[k].startsWith("-") || !s ? "" : " ") + pecas[k].replace(/^-/, ""), "");
  const seca = (s) => s.toLowerCase().replace(/[¿?.,!]/g, "");
  return todas.find((l) => seca(junta(l)) === seca(r)) ?? todas[0] ?? usa(letras(r), []);
}
const nav = await motor.launch();
let p, cx; const erros = [];
async function abrir(w, h, q, tema, parado = false) {
  await cx?.close();
  cx = await nav.newContext({ ...pagina(w, h, { deviceScaleFactor: FOTOS ? 2 : 1, colorScheme: tema === "escuro" ? "dark" : "light", reducedMotion: parado ? "reduce" : "no-preference" }) });
  p = await cx.newPage();
  // esta página é só o exercício: o núcleo, a quem o app pergunta a que horas vira o dia, responde vazio
  await p.route(/\/ritfer$/, (r) => r.fulfill({ json: {} }));
  // a palavra como se escreve: sem a leitura que o japonês põe em cima dela (kana ou letras latinas)
  await p.addInitScript(() => { window.escrita = (x) => { const c = (x.querySelector(".tl") ?? x).cloneNode(true); c.querySelectorAll(".leitura").forEach((y) => y.remove()); return c.textContent.trim(); }; });
  p.on("pageerror", (e) => erros.push(String(e))); p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") erros.push(`${m.text()} ${m.location().url ?? ""}`); });
  await p.goto(`${BASE}?${q}${tema ? `&tema=${tema}` : ""}`, { waitUntil: "load" });
  await p.locator(".v-ex").waitFor({ timeout: 60000 });
  await p.evaluate(() => document.fonts.ready);
}
const trocar = async (ex, so) => { await p.evaluate(([a, b]) => window.abrir(a, b), [ex, so]); await p.waitForTimeout(40); };
const itens = () => p.evaluate(() => window.itens());
const respostas = () => p.evaluate(() => window.respostas);
/** o que passa da tela, o que é pequeno demais para o dedo, o texto cortado */
const medir = (toque) => p.evaluate((toque) => {
  const de = document.documentElement, out = [];
  if (de.scrollWidth > document.documentElement.clientWidth) out.push(`largura ${de.scrollWidth} > ${document.documentElement.clientWidth}`);
  if (de.scrollHeight > innerHeight + 1) out.push(`altura ${de.scrollHeight} > ${innerHeight}`);
  for (const b of document.querySelectorAll(".v-ex button")) {
    if (b.closest("[inert], [aria-hidden=true]") || getComputedStyle(b).visibility === "hidden") continue;
    const r = b.getBoundingClientRect();
    if (!r.width) continue;
    if (toque && (r.width < 43.9 || r.height < 43.9) && !b.closest(".dica") && !b.className.includes("dica")) out.push(`alvo ${Math.round(r.width)}×${Math.round(r.height)} "${b.textContent.trim().slice(0, 20)}"`);
    if (r.left < -0.5 || r.right > document.documentElement.clientWidth + 0.5) out.push(`fora da tela "${b.textContent.trim().slice(0, 20)}"`);
    if (!b.closest(".cab") && b.scrollWidth > b.clientWidth + 1) out.push(`texto passa do botão "${b.textContent.trim().slice(0, 30)}"`);
  }
  return out;
}, toque);
const virou = () => p.locator(".mesa:not(.partida) .cartao.virado").waitFor({ timeout: 4000 });

/** Responde o item da vez. `modo`: "toque" ou "teclas". */
async function responder(x, motorDoEx, ok, modo) {
  const m = x.motor ?? motorDoEx, espera = () => p.waitForTimeout(modo === "toque" ? 380 : 20);
  const opcao = async (k) => { if (modo === "teclas") await p.keyboard.press(String(k + 1)); else await p.locator(".v-ops > button").nth(k).tap(); };
  await espera();
  if (m === "escolha") await opcao(ok ? x.c : (x.c + 1) % x.o.length);
  else if (m === "duplo") { const [a, b] = duas(x); await opcao(ok ? a.c : (a.c + 1) % a.o.length); await espera(); await opcao(b.c); }
  else if (m === "tocar") {
    const alvo = ok ? x.certas : [[...x.partes.keys()].find((k) => !x.certas.includes(k))];
    for (const k of alvo) { if (modo === "teclas") await p.keyboard.press(String(k + 1)); else await p.locator("[data-parte]").nth(k).tap(); await espera(); }
    if (x.certas.length > 1 || x.livres) { if (modo === "teclas") await p.keyboard.press("Enter"); else await p.getByRole("button", { name: "Conferir" }).tap(); }
  } else if (m === "montar") {
    const l = ordem(x.pecas, x.r[0]).filter((k) => x.pecas[k] !== x.inicio), feito = ok ? l : [...l].reverse();
    for (const k of feito) { if (modo === "teclas") await p.keyboard.press(String(k + 1)); else await p.locator(".banco button").nth(k).tap(); await p.waitForTimeout(30); }
    await espera();
    if (modo === "teclas") await p.keyboard.press("Enter"); else await p.getByRole("button", { name: "Conferir" }).tap();
  }
  await virou();
}
const seguir = async (modo) => { if (modo === "teclas") await p.keyboard.press("Enter"); else { await p.waitForTimeout(380); await p.locator(".pe .v-grande").tap(); } await p.waitForTimeout(40); };
const progresso = () => p.locator(".trilho .n").textContent();
const foto = async (nome) => { if (!FOTOS) return; mkdirSync(FOTOS, { recursive: true }); await p.waitForTimeout(450); await p.screenshot({ path: join(FOTOS, `${nome}.png`) }); };

try {
  if (quer("rodadas")) for (const [tela, w, h] of TELAS) for (const [l, ex] of PROVAS) {
    const modo = w < 720 ? "toque" : "teclas", nome = `${tela} ${l}/${ex}`;
    await abrir(w, h, `l=${l}&ex=${ex}`, "", true);
    const d = await itens(), motorDoEx = { "falsos-amigos": "escolha", gemelas: "escolha", tratamiento: "escolha", "por-para": "duplo", pronombres: "montar", ...MOTOR_FR }[ex] ?? { ja: "escolha", de: "montar", fr: "tocar" }[l];
    const quais = d.length > 8 ? [0, 2, 12, 20, 28, 5].map((k) => d[k]) : d;
    await trocar(ex, quais.map((x) => x.id));
    // erra a primeira e acerta o resto: ela volta depois de três
    const fila = quais.map((x) => [x, false]); fila.splice(Math.min(4, fila.length), 0, [quais[0], true]);
    const problemas = [];
    for (const [i, [x, volta]] of fila.entries()) {
      for (const y of await medir(w < 720)) problemas.push(`${x.id} frente: ${y}`);
      const t = await progresso();
      if (/de novo/.test(t) !== volta) problemas.push(`${x.id}: progresso "${t}"`);
      const falou = await p.evaluate(() => window.falas.length);
      if (i && falou !== (x.ouveAntes ? 1 : 0)) problemas.push(`${x.id}: tocou antes da resposta`);
      await responder(x, motorDoEx, i !== 0, modo);
      await p.waitForTimeout(60);
      for (const y of await medir(w < 720)) problemas.push(`${x.id} verso: ${y}`);
      const r = (await respostas()).at(-1);
      if (r.item !== x.id || r.ok !== (i !== 0) || !!r.detalhe?.volta !== volta) problemas.push(`${x.id}: gravou ${JSON.stringify(r)}`);
      if (!(await p.evaluate(() => window.falas.splice(0).length))) problemas.push(`${x.id}: a resposta não tocou`);
      if (!(await p.evaluate(() => document.activeElement?.matches(".pe .v-grande")))) problemas.push(`${x.id}: o foco não foi ao botão`);
      await seguir(modo);
    }
    certo(`${nome}: errado volta depois de três, foco, som e medidas`, !problemas.length, problemas.join("\n       "));
    certo(`${nome}: o fim conta só a primeira`, (await p.locator(".fim h2").innerText()).replace(/\s+/g, " ").startsWith(`${quais.length - 1} de ${quais.length}`), await p.locator(".v-ex").innerText());
    const m = await medir(w < 720); certo(`  ${nome}: fim sem sobra`, !m.length, m.join());
  }

  if (quer("rodadas") || quer("pares")) for (const [tela, w, h] of TELAS) for (const [l, ex, grupo] of [["es", "sonidos", "r-rr"], ["fr", "sons", "an-on"], ["ja", "sons", "longo"], ["ja", "duracao", "vogal-longa"], ["de", "laute", "longa-breve"]].filter(([l]) => !LINGUA || l === LINGUA)) {
    const modo = w < 720 ? "toque" : "teclas";
    await abrir(w, h, `l=${l}&ex=${ex}`, "", true);
    const problemas = [];
    if (ex !== "sons" || l !== "ja") { for (const y of await medir(w < 720)) if (!y.startsWith("altura")) problemas.push("lista: " + y); await p.locator(".v-linhas button").first().click(); await p.waitForTimeout(400); }
    for (let i = 0; i < 20; i++) {
      // a fala e o par mudam em momentos diferentes: só vale responder com a tela já no par da fala
      await p.waitForFunction(() => { const d = window.falas.at(-1)?.split("|")[1]; return !!d && [...document.querySelectorAll(".v-ops > button")].some((x) => window.escrita(x) === d); }, null, { timeout: 5000 });
      const dita = (await p.evaluate(() => window.falas.splice(0).at(-1))).split("|")[1];
      const ops = await p.locator(".v-ops > button").evaluateAll((b) => b.map((x) => window.escrita(x)));
      const k = ops.indexOf(dita), alvo = i % 5 === 0 ? 1 - k : k;
      if (k < 0) problemas.push(`${dita} não está em ${ops}`);
      if (i < 2) for (const y of await medir(w < 720)) problemas.push(`frente: ${y}`);
      await p.waitForTimeout(modo === "toque" ? 380 : 20);
      if (modo === "teclas") await p.keyboard.press(String(alvo + 1)); else await p.locator(".v-ops > button").nth(alvo).tap();
      await virou();
      if (i < 2) for (const y of await medir(w < 720)) problemas.push(`verso: ${y}`);
      const r = (await respostas()).at(-1);
      if (r.ok !== (alvo === k) || !r.item.startsWith(grupo + ":") || r.detalhe.teste !== i >= 16) problemas.push(JSON.stringify(r));
      await seguir(modo);
    }
    certo(`${tela} ${l}/${ex}: 16 de treino e 4 de teste`, !problemas.length && (await p.locator(".fim h2").innerText()).replace(/\s+/g, " ").startsWith("12 de 16"), problemas.join("\n       ") + (await p.locator(".v-ex").innerText()));
  }

  const BAIXA = Number(process.env.RITFER_BAIXA ?? 0);
  if (quer("cabe")) for (const [w, h] of BAIXA ? [[320, 568 - BAIXA]] : [[320, 568], [375, 667], [390, 844]]) for (const [l, ex] of PROVAS) {
    await abrir(w, h, `l=${l}&ex=${ex}`, "", true);
    const d = await itens(), ruim = [], padrao = { "falsos-amigos": "escolha", gemelas: "escolha", tratamiento: "escolha", "por-para": "duplo", pronombres: "montar", ...MOTOR_FR }[ex] ?? { ja: "escolha", de: "montar", fr: "tocar" }[l];
    for (const x of d) {
      await trocar(ex, [x.id]);
      for (const y of await medir(true)) ruim.push(`${x.id} frente: ${y}`);
      const m = x.motor ?? padrao;
      if (m === "montar") { for (const k of x.pecas.keys()) await p.keyboard.press(String(k + 1)); await p.waitForTimeout(10); for (const y of await medir(true)) ruim.push(`${x.id} montada: ${y}`); await p.keyboard.press("Enter"); await virou(); }
      else { if (m === "duplo") { const [a] = duas(x); await p.keyboard.press(String(((a.c + 1) % a.o.length) + 1)); await p.waitForTimeout(20); for (const y of await medir(true)) ruim.push(`${x.id} motivo: ${y}`); } await responder(m === "duplo" ? { ...x, motor: "escolha", ...duas(x)[1] } : x, padrao, false, "teclas"); }
      await p.waitForTimeout(20);
      for (const y of await medir(true)) ruim.push(`${x.id} verso: ${y}`);
    }
    certo(`${w}×${h} ${l}/${ex}: os ${d.length} itens cabem sem rolar, errando`, !ruim.length, `${ruim.length}\n       ` + ruim.slice(0, 12).join("\n       "));
  }

  if (quer("teclado")) {
    await abrir(1280, 720, "l=es&ex=pronombres&so=p10-12");
    const naFrase = () => p.locator(".linha .v-palavra").count();
    await p.keyboard.press("1"); await p.keyboard.press("2"); await p.keyboard.press("Backspace");
    certo("Backspace tira a última peça", (await naFrase()) === 1);
    const caixa = () => p.locator(".banco button").evaluateAll((b) => b.map((x) => { const r = x.getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round).join(); }).join(" "));
    const antes = await caixa(); await p.keyboard.press("3"); await p.waitForTimeout(300);
    certo("nada pula de lugar no banco", antes === (await caixa()));
    await p.locator(".linha .v-palavra").first().focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
    certo("na frase, Enter devolve a peça e o foco vai com ela", (await naFrase()) === 1 && (await p.evaluate(() => !!document.activeElement?.closest(".banco"))));
    // as duas posições do pronome valem
    for (const k of [0, 1]) {
      await trocar("pronombres", ["p10-12"]);
      const x = (await itens()).find((y) => y.id === "p10-12");
      for (const q of ordem(x.pecas, x.r[k])) await p.keyboard.press(String(q + 1));
      await p.keyboard.press("Enter"); await virou();
      certo(`vale "${x.r[k]}"`, (await respostas()).at(-1).ok, JSON.stringify((await respostas()).at(-1)));
    }
    await abrir(1280, 720, "l=es&ex=falsos-amigos");
    certo("a rodada tem oito", (await progresso()) === "1 de 8", await progresso());
    await p.keyboard.press("Space");
    certo("Espaço ouve a frase antes de responder", (await p.evaluate(() => window.falas.length)) === 1);
    await p.keyboard.press("1"); await virou(); await p.waitForTimeout(80);
    const f0 = await p.evaluate(() => window.falas.length); await p.keyboard.press("Space"); await p.waitForTimeout(60);
    certo("Espaço no verso ouve de novo e não avança", (await p.evaluate(() => window.falas.length)) === f0 + 1 && (await p.locator(".mesa:not(.partida) .cartao.virado").count()) === 1);
    await p.keyboard.press("Enter"); await p.waitForTimeout(60);
    certo("a pergunta nova recebe o foco", await p.evaluate(() => !!document.activeElement?.matches(".px-frente")));
    await p.keyboard.press("Tab"); await p.keyboard.press("Tab");
    certo("Tab leva do Ouvir à primeira opção, com foco à vista", await p.evaluate(() => { const e = document.activeElement; return !!e?.closest(".v-ops") && getComputedStyle(e).outlineStyle !== "none"; }), await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 120)));
    await p.keyboard.press("Space"); await virou();
    certo("Espaço numa opção focada escolhe", (await respostas()).length === 2);
    await abrir(390, 844, "l=es&ex=por-para&voz=nenhuma");
    await p.locator(".v-ops > button").first().tap(); await p.waitForTimeout(400); await p.locator(".v-ops > button").first().tap(); await virou(); await p.waitForTimeout(1600);
    certo("sem voz no aparelho, o verso não reclama sozinho", (await p.locator(".sem-som").count()) === 0);
    await p.locator(".px-som").tap(); await p.locator(".sem-som").waitFor({ timeout: 4000 });
    certo("e avisa quando a pessoa pede para ouvir", true);
    await abrir(390, 844, "l=es&ex=por-para&licao=1&so=pp8-01,pp8-02");
    for (let i = 0; i < 2; i++) { const x = (await itens())[i]; await responder(x, "duplo", true, "toque"); await seguir("toque"); }
    certo("na lição, o resultado volta para quem chamou", (await p.locator("#estado").textContent()) === "2 de 2", await p.locator("#estado").textContent());
  }

  if (quer("frances")) {
    const marca = async (ex, id, ks) => { await trocar(ex, [id]); for (const k of ks) await p.keyboard.press(String(k + 1)); await p.keyboard.press("Enter"); await virou(); return { r: (await respostas()).at(-1), titulo: await p.locator(".verso .titulo").innerText() }; };
    await abrir(1280, 720, "l=fr&ex=liaison&so=l7-01");
    for (const [nome, id, ks, ok, titulo] of [["só a obrigatória vale", "l7-01", [0], true, "Certo"], ["a facultativa junto também vale", "l7-01", [0, 1], true, "Certo"], ["só a facultativa: faltou uma", "l7-01", [1], false, "Faltou uma"], ["ligar depois de et sobra", "l7-03", [0, 2], false, "Uma sobrou"], ["duas ligações", "l7-21", [0, 1], true, "Certo"]]) {
      const v = await marca("liaison", id, ks); certo(`liaison: ${nome}`, v.r.ok === ok && v.titulo === titulo, JSON.stringify(v));
    }
    await trocar("liaison", ["l7-01"]); await p.keyboard.press("3");
    certo("liaison: depois da última palavra não há vão", (await p.locator(".vao").count()) === 2 && (await p.locator('.vao[aria-pressed="true"]').count()) === 0);
    await p.locator(".vao").first().focus(); await p.keyboard.press("Space");
    certo("liaison: Espaço no vão focado marca", (await p.locator('.vao[aria-pressed="true"]').count()) === 1);
    await trocar("corte", ["co-1"]); await p.keyboard.press("2"); await virou();
    certo("corte: com um só, o toque responde", (await respostas()).at(-1).ok && (await respostas()).at(-1).certa === "ra|pluie", JSON.stringify((await respostas()).at(-1)));
    await abrir(1280, 720, "l=fr&ex=homophones&so=h10-01"); await p.waitForTimeout(100);
    certo("homophones: a frase inteira toca ao abrir", (await p.evaluate(() => window.falas.join())) === "fr-FR|Il est très fatigué.", await p.evaluate(() => window.falas.join()));
    await abrir(390, 844, "l=fr&ex=homophones&so=h10-01&voz=nenhuma"); await p.waitForTimeout(1600);
    certo("homophones: sem voz no aparelho, a frente não reclama sozinha", (await p.locator(".sem-som").count()) === 0);
    await abrir(1280, 720, "l=fr&ex=genre"); const ordens = new Set((await itens()).map((x) => x.o.join()));
    certo("genre: le e la, un e une, nesta ordem em todo item", [...ordens].sort().join(" ") === "le,la un,une", [...ordens].join(" "));
  }

  if (quer("alemao")) {
    await abrir(320, 568, "l=de&ex=trennbar&so=t8-13");
    const area = () => p.evaluate(() => { const a = document.querySelector(".mesa-frase"), r = a.getBoundingClientRect(), u = [...a.querySelectorAll(".linha .v-palavra")].at(-1).getBoundingClientRect(), b = [...document.querySelectorAll(".banco button")]; return { altura: Math.round(r.height), vista: u.top >= r.top - 1 && u.bottom <= r.bottom + 1, banco: b.map((x) => { const q = x.getBoundingClientRect(); return [q.x, q.y, q.width].map(Math.round).join(); }).join(" "), rola: a.scrollHeight > a.clientHeight }; });
    await p.locator(".banco button").first().tap(); await p.waitForTimeout(400); const a0 = await area(), passos = [a0];
    for (let k = 1; k < 7; k++) { await p.locator(".banco button").nth(k).tap(); await p.waitForTimeout(400); passos.push(await area()); }
    certo("320×568: a frase tem duas linhas, rola por dentro com a peça nova à vista, e o banco não se mexe", passos.at(-1).rola && passos.every((a) => a.altura <= 108 && a.vista && a.banco === a0.banco), JSON.stringify(passos));
    const monta = async (id, r) => { const x = (await itens()).find((y) => y.id === id); for (const w of r) await p.keyboard.press(String(x.pecas.indexOf(w) + 1)); await p.keyboard.press("Enter"); await virou(); return { ok: (await respostas()).at(-1).ok, titulo: await p.locator(".verso .titulo").innerText(), marcadas: (await p.locator(".verso .px-marca").allInnerTexts()).join() }; };
    await abrir(1280, 720, "l=de&ex=trennbar&so=t8-01");
    for (const [nome, id, r, ok, titulo, marcadas] of [
      ["separado, e as duas partes marcadas", "t8-01", ["ich", "stehe", "um sieben Uhr", "auf"], true, "Certo", "stehe,auf"],
      ["a outra ordem também vale", "t8-01", ["um sieben Uhr", "stehe", "ich", "auf"], true, "Certo", "stehe,auf"],
      ["com o verbo inteiro, diz que ele se separa", "t8-01", ["ich", "aufstehe", "um sieben Uhr"], false, "Aqui o verbo se separa", "stehe,auf"],
      ["verstehe em dois pedaços é uma palavra só", "t8-03", ["ich", "ver", "stehe", "dich", "gut"], false, "Aqui é uma palavra só", "verstehe"],
    ]) { await trocar("trennbar", [id]); const v = await monta(id, r); certo(`trennbar: ${nome}`, v.ok === ok && v.titulo === titulo && v.marcadas === marcadas, JSON.stringify(v)); }
    await trocar("satzbau", ["s7-17"]);
    certo("satzbau: o começo já está posto e não dá para conferir só com ele", (await p.locator(".inicio").innerText()) === "Ich bleibe zu Hause," && (await p.locator(".pe .v-grande").isDisabled()) && (await p.locator(".lugar.casa").count()) === 1);
    await p.keyboard.press("1"); await p.keyboard.press("Backspace"); await p.keyboard.press("Backspace"); await p.keyboard.press("5");
    certo("satzbau: Backspace e o número do começo não mexem nele", (await p.locator(".inicio").count()) === 1 && (await p.locator(".linha .v-palavra").count()) === 0);
    const v = await monta("s7-17", ["weil", "ich", "krank", "bin"]); certo("satzbau: o verbo no fim", v.ok && v.marcadas === "bin", JSON.stringify(v));
    // toda ordem aceita se monta e vale
    const ruim = [];
    for (const ex of ["satzbau", "trennbar"]) { await abrir(1280, 720, `l=de&ex=${ex}`, "", true); for (const x of await itens()) for (const r of x.r) { await trocar(ex, [x.id]); for (const k of ordem(x.pecas, r)) await p.keyboard.press(String(k + 1)); await p.keyboard.press("Enter"); await virou(); if (!(await respostas()).at(-1).ok) ruim.push(`${x.id} ${r}`); } }
    certo("satzbau e trennbar: toda ordem aceita vale na tela", !ruim.length, ruim.join(" | "));
    await abrir(1280, 720, "l=de&ex=kasus&so=k5-01");
    certo("kasus: primeiro o papel", /der Mann\s+Qual é o papel/.test(await p.locator(".frente").innerText()) && (await p.locator(".v-ops").innerText()).includes("quem faz"));
    await p.keyboard.press("2"); await p.keyboard.press("1"); await virou();
    certo("kasus: papel certo e artigo errado", (await p.locator(".verso .titulo").innerText()) === "O papel, sim. O artigo é “den”" && !(await respostas()).at(-1).ok && (await respostas()).at(-1).detalhe.motivo, JSON.stringify((await respostas()).at(-1)));
    await abrir(1280, 720, "l=de&ex=artikel"); const ordens = new Set((await itens()).map((x) => x.o.join())); certo("artikel: der, die, das, nesta ordem em todo item", [...ordens].join(" ") === "der,die,das", [...ordens].join(" "));
  }

  /** risca o traço d no quadro; `volta`: de trás para a frente */
  const riscar = async (d, volta = false) => {
    const c = await p.locator(".escrever svg").boundingBox(), larg = Number((await p.locator(".escrever svg").getAttribute("viewBox")).split(" ")[2]);
    const q = d.match(/-?\d+(?:\.\d+)?/g).map(Number), l = [[q[0], q[1]]];
    for (let i = 2; i < q.length; i += 6) { const [a, b] = l.at(-1); for (const t of [0.25, 0.5, 0.75, 1]) { const u = 1 - t, s = (k) => u ** 3 * [a, b][k] + 3 * u * u * t * q[i + k] + 3 * u * t * t * q[i + 2 + k] + t ** 3 * q[i + 4 + k]; l.push([s(0), s(1)]); } }
    if (volta) l.reverse();
    const xy = ([a, b]) => [c.x + (a / larg) * c.width, c.y + (b / 109) * c.height];
    await p.mouse.move(...xy(l[0])); await p.mouse.down(); for (const z of l.slice(1)) await p.mouse.move(...xy(z)); await p.mouse.up();
  };
  const escrever = async (x) => { for (const d of x.tracos) await riscar(d); await p.waitForTimeout(700); };
  const opcaoDe = async (t) => { const l = await p.locator(".v-ops > button > span").allInnerTexts(); return l.findIndex((s) => s.split("\n")[0].trim() === t); };
  const pergunta = () => p.locator(".px-como").innerText();
  if (quer("japones") && (!LINGUA || LINGUA === "ja")) {
    for (const [tela, w, h] of [...TELAS, ["medio", 375, 667]]) {
      const toque = w < 720, ruim = [], mede = async (o) => { for (const y of await p.evaluate(() => { const c = document.querySelector(".cartao"), l = c?.getBoundingClientRect(); return l ? [...c.querySelectorAll(c.matches(".virado") ? ".verso :is(p, button)" : ".frente :is(p, button, svg)")].filter((e) => { const r = e.getBoundingClientRect(); return r.height && (r.top < l.top + 4 || r.bottom > l.bottom - 4); }).map((e) => `cortado pelo cartão: ${e.className.baseVal ?? e.className} ${e.textContent.trim().slice(0, 20)}`) : []; })) ruim.push(`${o}: ${y}`); for (const y of await medir(toque)) ruim.push(`${o}: ${y}`); };
      const marcar = async (k) => { await p.waitForTimeout(toque ? 380 : 20); if (toque) await p.locator(".v-ops > button").nth(k).tap(); else await p.keyboard.press(String(k + 1)); await p.waitForTimeout(40); };
      await abrir(w, h, "l=ja&ex=kana", "", true);
      certo(`${tela} kana: a lista tem os seis grupos`, (await p.locator(".v-linhas button").count()) === 6);
      for (const id of ["ka-010", "ka-080", "ka-105", "ka-045"]) {
        await trocar("kana", [id]); const x = (await itens()).find((y) => y.id === id), alvo = x.mostra ?? x.sinal;
        await mede(`${id} conhecer`); if (!/nova/.test(await pergunta())) ruim.push(id + ": não começa pela letra nova");
        await escrever(x); await mede(`${id} ouvir`);
        if (!/ouviu/.test(await pergunta())) ruim.push(`${id}: depois de escrever, ${await pergunta()}`);
        const errada = await opcaoDe(x.confunde[0][0]); await marcar(errada); await mede(`${id} ouvir, errando`);
        if (!(await p.locator(".v-ops > button").nth(errada).innerText()).includes(x.confunde[0][1])) ruim.push(id + ": a errada não diz o som dela");
        await marcar(await opcaoDe(alvo)); await mede(`${id} ver`); await marcar(await opcaoDe(x.som));
        const v = (await respostas()).at(-1); if (v?.ok !== false || v.escolhida !== x.confunde[0][0]) ruim.push(`${id}: gravou ${JSON.stringify(v)}`);
        await mede(`${id} memória`); await escrever(x); await virou(); await p.waitForTimeout(60); await mede(`${id} verso`);
        if ((await respostas()).length !== 1) ruim.push(id + ": a escrita contou como resposta");
        if (!(await p.evaluate(() => document.activeElement?.matches(".pe .v-grande")))) ruim.push(id + ": o foco não foi ao botão");
      }
      certo(`${tela} kana: conhecer, ouvir, ver, escrever e verso, com medidas`, !ruim.length, ruim.join("\n       ")); ruim.length = 0;
      await abrir(w, h, "l=ja&ex=kanji", "", true); const todos = await itens();
      for (const id of [todos[2].id, todos[69].id, todos[103].id, todos.find((x) => /tarde \(/.test(x.pt + x.sentidos)).id]) {
        await trocar("kanji", [id]); const x = todos.find((y) => y.id === id);
        await mede(`${x.sinal} sentido`); await marcar(await opcaoDe(x.sentidos[0])); await marcar(await opcaoDe(x.pt));
        await mede(`${x.sinal} leitura`); if (await p.locator(".frente .leitura").count()) ruim.push(x.sinal + ": a leitura já estava à vista"); await marcar(await opcaoDe(x.palavra.k));
        await mede(`${x.sinal} achar`); if (toque) await p.waitForTimeout(380);
        await p.locator("[data-parte]").nth(x.certa).click(); await virou(); await p.waitForTimeout(60); await mede(`${x.sinal} verso`);
        const v = (await respostas()).at(-1); if (v?.ok !== false || v.escolhida !== x.sentidos[0]) ruim.push(`${x.sinal}: gravou ${JSON.stringify(v)}`);
        await p.waitForTimeout(400); await p.locator(".extra .escreva").click(); await p.waitForTimeout(60); await mede(`${x.sinal} escrever`); await escrever(x); await escrever(x); await virou();
      }
      certo(`${tela} kanji: sentido, leitura, achar, verso e escrever, com medidas`, !ruim.length, ruim.join("\n       "));
    }
    await abrir(1280, 720, "l=ja&ex=kana&so=ka-010,ka-011");
    const x = (await itens()).find((y) => y.id === "ka-010"), recado = () => p.locator(".escrever .recado").innerText();
    await riscar(x.tracos[0], true); certo("ao contrário, diz que é o outro sentido", /outro sentido/.test(await recado()), await recado());
    await riscar("M50,50C50.2,50,50.4,50,50.6,50"); certo("um toque no quadro não faz traço", (await p.locator(".feito").count()) === 0);
    certo("o traço que ficou certo não some, e o seguinte espera", (await riscar(x.tracos[0]), (await p.locator(".feito").count()) === 1 || x.tracos.length === 1));
    await p.keyboard.press("Enter"); certo("Enter pula a escrita", /ouviu/.test(await pergunta()), await pergunta());
    await p.keyboard.press("Space"); certo("Espaço ouve a letra", (await p.evaluate(() => window.falas.at(-1))) === `ja-JP|${x.sinal}`);
    await p.keyboard.press(String((await opcaoDe(x.sinal)) + 1)); await p.waitForTimeout(40); await p.keyboard.press(String((await opcaoDe(x.som)) + 1)); await virou();
    certo("pulada a escrita, o verso oferece escrever", (await respostas())[0].ok && (await p.locator(".extra .escreva").count()) === 1);
    await p.waitForTimeout(80); await p.keyboard.press("Enter"); await p.waitForTimeout(60);
    certo("a letra seguinte já não pede para escrever", (await p.locator(".escrever").count()) === 0 && /nova/.test(await pergunta()));
    await abrir(390, 844, "l=ja&ex=kana&so=ka-010", "", true);
    certo("com menos movimento, a ordem aparece numerada e parada", (await p.locator(".numero").count()) === x.tracos.length && (await p.locator(".mostra").count()) === 0);
    await abrir(390, 844, "l=ja&ex=kana&so=ka-010&voz=nenhuma"); await p.getByRole("button", { name: "Pular a escrita" }).tap(); await p.waitForTimeout(1700);
    certo("sem voz no aparelho, reconhece à vista e não reclama", /som é este/.test(await pergunta()) && (await p.locator(".sem-som").count()) === 0, await pergunta());
    // só as palavras com kanji: quem ainda não lê kana vê letras latinas em cima de は, e essas não entregam a resposta
    const comKanji = (onde) => p.locator(onde + " .kanji").evaluateAll((l) => l.filter((x) => x.querySelector(".leitura") && /\p{Script=Han}/u.test(x.firstChild.textContent)).length);
    await abrir(1280, 720, "l=ja&ex=furigana&so=f8-01"); const antes = await comKanji(".frente"); await p.keyboard.press("1"); await virou();
    certo("furigana: a leitura conhecida some até a resposta e volta no verso", antes === 0 && (await comKanji(".verso")) === 3, `${antes} e ${await comKanji(".verso")}`);
    await abrir(1280, 720, "l=ja&ex=contadores", "", true); const semDesenho = []; for (const y of await itens()) { await trocar("contadores", [y.id]); if (!(await p.locator(".frente svg[role=img]").count())) semDesenho.push(y.id); } certo("contadores: todo item tem o desenho", !semDesenho.length, semDesenho.join());
  }

  if (FOTOS && quer("fotos")) for (const [tela, w, h] of TELAS) for (const tema of tela === "pequeno" ? ["claro"] : ["claro", "escuro"]) {
    const tira = async (l, ex, id, motorDele, nome, certoOuNao = false) => {
      if (LINGUA && l !== LINGUA) return;
      await abrir(w, h, `l=${l}&ex=${ex}&so=${id}`, tema);
      const x = (await itens()).find((y) => y.id === id), b = `${tela}-${tema}-${nome}`;
      await foto(`${b}-1`);
      if (motorDele === "duplo") { const [a, z] = duas(x); await p.keyboard.press(String(((a.c + 1) % a.o.length) + 1)); await foto(`${b}-2`); await p.keyboard.press(String(z.c + 1)); await virou(); }
      else if (motorDele === "montar") { const l1 = ordem(x.pecas, x.r.at(-1)); for (const k of certoOuNao ? l1 : [...l1].reverse()) await p.keyboard.press(String(k + 1)); await foto(`${b}-2`); await p.keyboard.press("Enter"); await virou(); }
      else { if (x.vaos && x.livres) { await p.keyboard.press(String(x.certas[0] + 1)); await foto(`${b}-2`); await p.keyboard.press(String(x.certas[0] + 1)); } await responder(x, motorDele, certoOuNao, "teclas"); }
      await foto(`${b}-3`);
    };
    await tira("es", "falsos-amigos", "fa13-20", "escolha", "falsos");
    await tira("es", "gemelas", "g7-01", "escolha", "genero", true);
    await tira("es", "gemelas", "g7-15", "tocar", "silaba");
    await tira("es", "por-para", "pp8-15", "duplo", "duplo");
    await tira("es", "pronombres", "p10-12", "montar", "montar", true);
    await tira("es", "tratamiento", "t11-01", "escolha", "tratamento");
    await tira("ja", "prova", "ja-1", "escolha", "ja-particula");
    await tira("ja", "prova", "ja-3", "escolha", "ja-formal");
    await tira("ja", "prova", "ja-6", "montar", "ja-montar");
    await tira("de", "prova", "de-2", "montar", "de-casas");
    await tira("fr", "prova", "fr-1", "tocar", "fr-mudas");
    for (const [ex, id, nome, bem] of [["lettres-muettes", "lm15-17", "fr-lettres", true], ["liaison", "l7-20", "fr-liaison", true], ["liaison", "l7-03", "fr-liaison-erro"], ["genre", "g5-01", "fr-genre"], ["homophones", "h10-27", "fr-homophones"], ["y-en", "ye4-04", "fr-y-en", true], ["corte", "co-1", "fr-corte", true]]) await tira("fr", ex, id, MOTOR_FR[ex], nome, bem);
    for (const [ex, id, nome, bem, tipo] of [["artikel", "a7-07", "de-artikel"], ["kasus", "k5-21", "de-kasus"], ["satzbau", "s7-01", "de-satzbau", true], ["satzbau", "s7-17", "de-satzbau-fim"], ["trennbar", "t8-01", "de-trennbar", true], ["trennbar", "t8-13", "de-trennbar-modal"], ["komposita", "k9-02", "de-komposita", true], ["komposita", "k9-20", "de-komposita-dois"], ["komposita", "k9-28", "de-komposita-sentido", true, "escolha"]]) await tira("de", ex, id, tipo ?? MOTOR_FR[ex], nome, bem);
    for (const [ex, id, nome, bem] of [["furigana", "f8-05", "ja-furigana"], ["particulas", "p10-03", "ja-particulas", true], ["contadores", "c10-25", "ja-contadores"], ["contadores", "c10-38", "ja-andar", true], ["contadores", "c10-05", "ja-dez", true], ["contadores", "c10-43", "ja-velas", true], ["formalidade", "f11-14", "ja-formalidade", true]]) await tira("ja", ex, id, "escolha", nome, bem);
    if (!LINGUA || LINGUA === "ja") {
      const b = `${tela}-${tema}-ja`, marca = async (t) => { await p.keyboard.press(String((await opcaoDe(t)) + 1)); await p.waitForTimeout(60); };
      await abrir(w, h, "l=ja&ex=kana", tema); await foto(b + "-kana-0"); await trocar("kana", ["ka-024"]); let x = (await itens()).find((y) => y.id === "ka-024"); await p.waitForTimeout(500); await foto(b + "-kana-1");
      await riscar(x.tracos[0]); await riscar(x.tracos[1], true); await foto(b + "-kana-2"); for (const d of x.tracos.slice(1)) await riscar(d); await p.waitForTimeout(700);
      await marca(x.confunde[0][0]); await foto(b + "-kana-3"); await marca(x.sinal); await foto(b + "-kana-4"); await marca(x.som); await riscar(x.tracos[0]); await foto(b + "-kana-5"); await p.keyboard.press("Enter"); await virou(); await foto(b + "-kana-6");
      await trocar("kana", ["ka-080"]); await foto(b + "-kana-7");
      await abrir(w, h, "l=ja&ex=kanji", tema); await foto(b + "-kanji-0"); const id = (await itens())[69].id; await trocar("kanji", [id]); x = (await itens()).find((y) => y.id === id); await marca(x.sentidos[1]); await foto(b + "-kanji-1"); await marca(x.pt); await foto(b + "-kanji-2"); await marca(x.palavra.k); await foto(b + "-kanji-3"); await p.keyboard.press(String(x.certa + 1)); await virou(); await foto(b + "-kanji-4"); await p.locator(".extra .escreva").click(); await foto(b + "-kanji-5");
      await abrir(w, h, "l=ja&ex=duracao", tema); await p.locator(".v-linhas button").first().click(); await p.waitForTimeout(80); await p.keyboard.press("1"); await virou(); await foto(b + "-duracao-3");
    }
    if (LINGUA && LINGUA !== "es") continue;
    await abrir(w, h, "l=es&ex=sonidos", tema); await foto(`${tela}-${tema}-sons-0`);
    await p.locator(".v-linhas button").first().click(); await foto(`${tela}-${tema}-sons-1`); await p.keyboard.press("1"); await virou(); await foto(`${tela}-${tema}-sons-3`);
    await abrir(w, h, "l=es&ex=por-para&so=pp8-01,pp8-02,pp8-13,pp8-15,pp8-17", tema);
    for (let i = 0; i < 9 && (await p.locator(".fim").count()) === 0; i++) { await p.keyboard.press("1"); await p.waitForTimeout(30); await p.keyboard.press("1"); await virou(); await p.keyboard.press("Enter"); await p.waitForTimeout(50); }
    await p.waitForTimeout(900); await foto(`${tela}-${tema}-fim`);
  }
  certo("sem erro nem aviso no console", !erros.length, [...new Set(erros)].slice(0, 8).join(" | "));
} catch (e) { certo("roteiro até o fim", false, `${String(e.stack ?? e).slice(0, 900)} | ${[...new Set(erros)].slice(0, 5).join(" | ")}`); if (FOTOS) await foto("erro").catch(() => {}); }
await nav.close().catch(() => {});
await vite.close();
rmSync(cache, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
console.log(`${MOTOR}: ${ruins ? `${ruins} de ${n} falharam` : `${n} certos`}`);
process.exit(ruins ? 1 : 0);
